/**
 * Pure dashboard aggregation.
 *
 * The dashboard handler lists entity customMetadata once into a
 * `DashboardSnapshot`, caches it, and derives every range (1/3/7/30 days)
 * from that same snapshot. Every number on the page therefore comes from one
 * point in time and one source (entity metadata), instead of mixing entity
 * listings with read-modify-write counters taken at different moments.
 */

import type { DailySummary } from '@shared/contracts/entity-contracts.js';
import type { GameSummary, TurnSummary, UserSummary } from './entity-metadata.js';

export interface MetadataCoverage {
    /** Objects listed under the prefix. */
    listed: number;
    /** Objects whose customMetadata could be parsed. */
    parsed: number;
}

export interface DashboardSnapshot {
    /** When the listing was taken. All ranges are computed relative to this. */
    builtAt: string;
    users: UserSummary[];
    games: GameSummary[];
    turns: TurnSummary[];
    coverage: {
        users: MetadataCoverage;
        games: MetadataCoverage;
        turns: MetadataCoverage;
    };
}

export interface DashboardResponse {
    period: { from: string; to: string };
    scopeDays: number;
    /** When the underlying data was read. Same for every range of one snapshot. */
    generatedAt: string;
    /** True when a cached snapshot past its freshness window was served while a refresh runs. */
    stale: boolean;
    totals: {
        users: { total: number; scope: number };
        readings: { total: number; scope: number };
        followUps: { total: number; scope: number };
    };
    daily: DailySummary[];
    topLanguages: Array<{ language: string; count: number }>;
    users: Array<{
        uid: string;
        name: string | null;
        alias: string | null;
        language: string;
        tone: string;
        totalReadings: number;
        totalFollowUps: number;
        readingsInPeriod: number;
        questionsInPeriod: number;
        followUpsInPeriod: number;
        lastSeenAt: string;
        lastCity: string | null;
        lastCountry: string | null;
        userTraits: Record<string, string[]>;
        recentGameIds: string[];
    }>;
    readings: Array<{
        gameId: string;
        uid: string;
        userName: string | null;
        userAlias: string | null;
        sessionId: string;
        spreadType: number;
        question: string | null;
        topic: string | null;
        language: string;
        tone: string;
        turnCount: number;
        followUpCount: number;
        city: string | null;
        country: string | null;
        createdAt: string;
    }>;
    locations: Array<{
        key: string;
        city: string | null;
        country: string | null;
        gameCount: number;
        userCount: number;
        lastPlayedAt: string;
        sampleGameIds: string[];
        sampleUserIds: string[];
    }>;
    performance: {
        avgResponseMs: number;
        totalTurns: number;
        providerBreakdown: Record<string, number>;
    };
    activeUsersToday: number;
    /**
     * Entities that exist but carry no readable metadata (written before the
     * v2.4.4 backfill, or rewritten without metadata). Non-zero means the
     * dashboard under-counts until `/api/admin/reindex {type:"metadata"}` runs.
     */
    missingMetadata: { users: number; readings: number; turns: number };
    schemaVersion: string;
    workerVersion: string;
}

export const SUPPORTED_DAYS = [1, 3, 7, 30] as const;

/** UTC dates (YYYY-MM-DD), newest first, covering `days` days ending at `now`. */
export function scopeDates(now: Date, days: number): string[] {
    const dates: string[] = [];
    const base = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    for (let i = 0; i < days; i++) {
        dates.push(new Date(base - i * 86_400_000).toISOString().slice(0, 10));
    }
    return dates;
}

export function buildLocationKey(city: string | null, country: string | null): string {
    return encodeURIComponent(`${city ?? ''}|${country ?? ''}`);
}

export function buildDashboard(
    snapshot: DashboardSnapshot,
    days: number,
    versions: { schemaVersion: string; workerVersion: string },
    stale = false,
): DashboardResponse {
    const now = new Date(snapshot.builtAt);
    const dates = scopeDates(now, days);
    const today = dates[0];
    const scopeStart = dates[dates.length - 1];
    const inScope = (iso: string | null | undefined) => Boolean(iso && iso.slice(0, 10) >= scopeStart);

    const allUsers = snapshot.users;
    const allGames = snapshot.games;
    const allTurns = snapshot.turns;
    const userByUid = new Map(allUsers.map(u => [u.uid, u]));

    const scopedGames = allGames
        .filter(g => inScope(g.createdAt))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const scopedReadingTurns = allTurns.filter(t => t.turnType === 'reading' && inScope(t.createdAt));
    const scopedFollowUpTurns = allTurns.filter(t => t.turnType === 'followup' && inScope(t.createdAt));

    // Follow-up counts by game / user
    const followUpsByGameId = new Map<string, number>();
    const followUpsByUid = new Map<string, number>();
    for (const t of scopedFollowUpTurns) {
        followUpsByGameId.set(t.gameId, (followUpsByGameId.get(t.gameId) ?? 0) + 1);
        followUpsByUid.set(t.uid, (followUpsByUid.get(t.uid) ?? 0) + 1);
    }

    // Performance
    const providerBreakdown: Record<string, number> = {};
    let timedTurns = 0;
    let totalReadingMs = 0;
    for (const t of scopedReadingTurns) {
        if (t.responseTimeMs > 0) {
            totalReadingMs += t.responseTimeMs;
            timedTurns++;
        }
        if (t.aiProvider) providerBreakdown[t.aiProvider] = (providerBreakdown[t.aiProvider] ?? 0) + 1;
    }

    // Daily series and languages from the same games/turns as everything else
    const dailyByDate = new Map<string, { readings: number; followUps: number; uids: Set<string>; sessions: Set<string>; langs: Map<string, number> }>();
    for (const d of dates) {
        dailyByDate.set(d, { readings: 0, followUps: 0, uids: new Set(), sessions: new Set(), langs: new Map() });
    }
    const langMap = new Map<string, number>();
    for (const g of scopedGames) {
        const bucket = dailyByDate.get(g.createdAt.slice(0, 10));
        if (bucket) {
            bucket.readings++;
            if (g.uid) bucket.uids.add(g.uid);
            if (g.sessionId) bucket.sessions.add(g.sessionId);
            if (g.language) bucket.langs.set(g.language, (bucket.langs.get(g.language) ?? 0) + 1);
        }
        if (g.language) langMap.set(g.language, (langMap.get(g.language) ?? 0) + 1);
    }
    for (const t of scopedFollowUpTurns) {
        const bucket = dailyByDate.get(t.createdAt.slice(0, 10));
        if (bucket) bucket.followUps++;
    }
    const daily: DailySummary[] = Array.from(dailyByDate.entries())
        .map(([date, b]) => ({
            date,
            sessions: b.sessions.size,
            uniqueUsers: b.uids.size,
            readings: b.readings,
            followUps: b.followUps,
            topLanguages: Array.from(b.langs.entries())
                .map(([language, count]) => ({ language, count }))
                .sort((a, b) => b.count - a.count),
        }))
        .sort((a, b) => a.date.localeCompare(b.date));
    const topLanguages = Array.from(langMap.entries())
        .map(([language, count]) => ({ language, count }))
        .sort((a, b) => b.count - a.count || a.language.localeCompare(b.language));

    // Users table: everyone with a reading in scope, even when their own
    // user metadata is missing or its lastSeenAt lags behind the game.
    const gamesByUid = new Map<string, GameSummary[]>();
    for (const g of scopedGames) {
        const arr = gamesByUid.get(g.uid) ?? [];
        arr.push(g); // already newest first
        gamesByUid.set(g.uid, arr);
    }
    const usersTable = Array.from(gamesByUid.entries())
        .map(([uid, userGames]) => {
            const u = userByUid.get(uid);
            const latestGameAt = userGames[0]?.createdAt ?? '';
            const lastSeenAt = u && u.lastSeenAt > latestGameAt ? u.lastSeenAt : latestGameAt;
            return {
                uid,
                name: u?.name ?? null,
                alias: u?.adminAlias ?? null,
                language: u?.language || userGames[0]?.language || '',
                tone: u?.tone || userGames[0]?.tone || '',
                totalReadings: Math.max(u?.totalReadings ?? 0, userGames.length),
                totalFollowUps: Math.max(u?.totalFollowUps ?? 0, followUpsByUid.get(uid) ?? 0),
                readingsInPeriod: userGames.length,
                questionsInPeriod: userGames.filter(g => !!g.question).length,
                followUpsInPeriod: followUpsByUid.get(uid) ?? 0,
                lastSeenAt,
                lastCity: u?.lastCity ?? userGames[0]?.city ?? null,
                lastCountry: u?.lastCountry ?? userGames[0]?.country ?? null,
                userTraits: {}, // lazy-loaded by /api/admin/user/{uid}
                recentGameIds: userGames.slice(0, 5).map(g => g.gameId),
            };
        })
        .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));

    // Readings table
    const readingsTable = scopedGames.map(g => {
        const u = userByUid.get(g.uid);
        return {
            gameId: g.gameId,
            uid: g.uid,
            userName: u?.name ?? null,
            userAlias: u?.adminAlias ?? null,
            sessionId: g.sessionId,
            spreadType: g.spreadType,
            question: g.question,
            topic: g.topic,
            language: g.language,
            tone: g.tone,
            turnCount: g.turnCount,
            followUpCount: followUpsByGameId.get(g.gameId) ?? 0,
            city: g.city,
            country: g.country,
            createdAt: g.createdAt,
        };
    });

    // Locations (userCount counts every distinct user, samples are capped)
    const locationMap = new Map<string, DashboardResponse['locations'][number] & { uids: Set<string> }>();
    for (const g of scopedGames) {
        if (!g.city && !g.country) continue;
        const key = buildLocationKey(g.city, g.country);
        const current = locationMap.get(key) ?? {
            key, city: g.city, country: g.country,
            gameCount: 0, userCount: 0,
            lastPlayedAt: g.createdAt,
            sampleGameIds: [], sampleUserIds: [],
            uids: new Set<string>(),
        };
        current.gameCount += 1;
        if (g.createdAt > current.lastPlayedAt) current.lastPlayedAt = g.createdAt;
        if (current.sampleGameIds.length < 5) current.sampleGameIds.push(g.gameId);
        if (!current.uids.has(g.uid)) {
            current.uids.add(g.uid);
            if (current.sampleUserIds.length < 5) current.sampleUserIds.push(g.uid);
        }
        current.userCount = current.uids.size;
        locationMap.set(key, current);
    }
    const locations = Array.from(locationMap.values())
        .map(({ uids: _uids, ...l }) => l)
        .sort((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt));

    // Active today: anyone seen today (session, reading or follow-up), from the same snapshot.
    const activeToday = new Set<string>();
    for (const u of allUsers) if (u.lastSeenAt.slice(0, 10) === today) activeToday.add(u.uid);
    for (const g of allGames) if (g.createdAt.slice(0, 10) === today) activeToday.add(g.uid);
    for (const t of allTurns) if (t.createdAt.slice(0, 10) === today && t.uid) activeToday.add(t.uid);

    const { coverage } = snapshot;
    return {
        period: { from: scopeStart, to: today },
        scopeDays: days,
        generatedAt: snapshot.builtAt,
        stale,
        totals: {
            users: {
                total: allUsers.length,
                scope: allUsers.filter(u => inScope(u.firstSeenAt)).length,
            },
            readings: { total: allGames.length, scope: scopedGames.length },
            followUps: {
                total: allTurns.filter(t => t.turnType === 'followup').length,
                scope: scopedFollowUpTurns.length,
            },
        },
        daily,
        topLanguages,
        users: usersTable,
        readings: readingsTable,
        locations,
        performance: {
            avgResponseMs: timedTurns > 0 ? Math.round(totalReadingMs / timedTurns) : 0,
            totalTurns: scopedReadingTurns.length,
            providerBreakdown,
        },
        activeUsersToday: activeToday.size,
        missingMetadata: {
            users: coverage.users.listed - coverage.users.parsed,
            readings: coverage.games.listed - coverage.games.parsed,
            turns: coverage.turns.listed - coverage.turns.parsed,
        },
        schemaVersion: versions.schemaVersion,
        workerVersion: versions.workerVersion,
    };
}
