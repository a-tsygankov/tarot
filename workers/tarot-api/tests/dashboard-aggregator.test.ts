import { describe, it, expect } from 'vitest';
import { buildDashboard, scopeDates, type DashboardSnapshot } from '../src/services/dashboard-aggregator.js';
import type { GameSummary, TurnSummary, UserSummary } from '../src/services/entity-metadata.js';

const versions = { schemaVersion: 's', workerVersion: 'w' };

function user(uid: string, over: Partial<UserSummary> = {}): UserSummary {
    return {
        uid, firstSeenAt: '2026-11-01T00:00:00Z', lastSeenAt: '2026-11-01T00:00:00Z',
        name: `n-${uid}`, adminAlias: null, language: 'en', tone: 'warm',
        totalReadings: 1, totalFollowUps: 0, lastCity: null, lastCountry: null, ...over,
    };
}
function game(gameId: string, uid: string, createdAt: string, over: Partial<GameSummary> = {}): GameSummary {
    return {
        gameId, uid, sessionId: `s-${gameId}`, createdAt, date: createdAt.slice(0, 10),
        spreadType: 3, language: 'en', tone: 'warm', turnCount: 1, topic: null,
        question: null, city: 'Paris', country: 'FR', ...over,
    };
}
function turn(gameId: string, uid: string, n: number, type: string, createdAt: string, ms = 0): TurnSummary {
    return {
        gameId, uid, turnNumber: n, turnType: type, createdAt, date: createdAt.slice(0, 10),
        aiProvider: 'gemini', aiModel: 'm', responseTimeMs: ms, success: true,
    };
}
function snapshot(over: Partial<DashboardSnapshot>): DashboardSnapshot {
    const s: DashboardSnapshot = {
        builtAt: '2026-12-20T12:00:00Z', users: [], games: [], turns: [],
        coverage: { users: { listed: 0, parsed: 0 }, games: { listed: 0, parsed: 0 }, turns: { listed: 0, parsed: 0 } },
        ...over,
    };
    if (!over.coverage) {
        s.coverage = {
            users: { listed: s.users.length, parsed: s.users.length },
            games: { listed: s.games.length, parsed: s.games.length },
            turns: { listed: s.turns.length, parsed: s.turns.length },
        };
    }
    return s;
}

describe('scopeDates', () => {
    it('returns UTC dates newest first', () => {
        expect(scopeDates(new Date('2026-03-01T01:00:00Z'), 3)).toEqual(['2026-03-01', '2026-02-28', '2026-02-27']);
    });
});

describe('buildDashboard', () => {
    const snap = snapshot({
        users: [user('a', { lastSeenAt: '2026-12-20T10:00:00Z', firstSeenAt: '2026-12-19T00:00:00Z' }), user('b')],
        games: [
            game('g1', 'a', '2026-12-20T09:00:00Z', { language: 'ru', question: 'q?' }),
            game('g2', 'b', '2026-12-18T09:00:00Z'),
            game('g3', 'c', '2026-12-10T09:00:00Z', { city: 'Rome', country: 'IT' }),
        ],
        turns: [
            turn('g1', 'a', 1, 'reading', '2026-12-20T09:00:00Z', 4000),
            turn('g1', 'a', 2, 'followup', '2026-12-20T09:05:00Z'),
            turn('g2', 'b', 1, 'reading', '2026-12-18T09:00:00Z', 0),
            turn('g3', 'c', 1, 'reading', '2026-12-10T09:00:00Z', 2000),
        ],
    });

    it('derives every range from the same snapshot time', () => {
        const d1 = buildDashboard(snap, 1, versions);
        const d30 = buildDashboard(snap, 30, versions);
        expect(d1.generatedAt).toBe(d30.generatedAt);
        expect(d1.totals.readings).toEqual({ total: 3, scope: 1 });
        expect(d30.totals.readings).toEqual({ total: 3, scope: 3 });
        // Narrower ranges are always subsets of wider ones.
        const ids1 = new Set(d1.readings.map(r => r.gameId));
        for (const id of ids1) expect(d30.readings.some(r => r.gameId === id)).toBe(true);
    });

    it('includes users who have readings in scope even without user metadata', () => {
        const d = buildDashboard(snap, 30, versions);
        expect(d.users.map(u => u.uid).sort()).toEqual(['a', 'b', 'c']);
        const c = d.users.find(u => u.uid === 'c')!;
        expect(c.readingsInPeriod).toBe(1);
        expect(c.lastSeenAt).toBe('2026-12-10T09:00:00Z');
    });

    it('takes languages and daily counts from the same games', () => {
        const d = buildDashboard(snap, 3, versions);
        expect(d.topLanguages).toEqual([{ language: 'en', count: 1 }, { language: 'ru', count: 1 }]);
        expect(d.daily.map(x => x.date)).toEqual(['2026-12-18', '2026-12-19', '2026-12-20']);
        expect(d.daily.reduce((n, x) => n + x.readings, 0)).toBe(d.totals.readings.scope);
        expect(d.daily.find(x => x.date === '2026-12-20')!.followUps).toBe(1);
    });

    it('averages response time over timed reading turns only', () => {
        const d = buildDashboard(snap, 30, versions);
        expect(d.performance.avgResponseMs).toBe(3000);
        expect(d.performance.totalTurns).toBe(3);
    });

    it('counts active users today across users, games and turns', () => {
        expect(buildDashboard(snap, 7, versions).activeUsersToday).toBe(1);
    });

    it('counts all distinct users per location', () => {
        const many = snapshot({
            games: Array.from({ length: 7 }, (_, i) => game(`g${i}`, `u${i}`, '2026-12-20T08:00:00Z')),
        });
        const loc = buildDashboard(many, 1, versions).locations[0];
        expect(loc.userCount).toBe(7);
        expect(loc.sampleUserIds).toHaveLength(5);
    });

    it('reports entities missing metadata', () => {
        const d = buildDashboard(snapshot({
            coverage: { users: { listed: 3, parsed: 1 }, games: { listed: 5, parsed: 5 }, turns: { listed: 2, parsed: 0 } },
        }), 7, versions);
        expect(d.missingMetadata).toEqual({ users: 2, readings: 0, turns: 2 });
    });
});
