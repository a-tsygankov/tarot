import type { Env } from '../env.js';
import { loadJson, requireAdmin } from './admin-helpers.js';
import { listWithMetadata, type ListedEntity } from '../services/r2-adapter.js';
import {
    parseGameMeta,
    parseTurnMeta,
    parseUserMeta,
    type GameSummary,
    type TurnSummary,
    type UserSummary,
} from '../services/entity-metadata.js';
import {
    buildDashboard,
    SUPPORTED_DAYS,
    type DashboardSnapshot,
} from '../services/dashboard-aggregator.js';
import { WORKER_CONFIG } from '../config.js';

export type { DashboardResponse } from '../services/dashboard-aggregator.js';

/** A snapshot younger than this is served as-is. */
const FRESH_MS = 5 * 60 * 1000;
/** An older snapshot up to this age is served at once while a refresh runs in the background. */
const STALE_MAX_MS = 24 * 60 * 60 * 1000;

const snapshotKey = () => `cache/dashboard/${WORKER_CONFIG.version}/snapshot.json`;

/** One rebuild per isolate at a time; concurrent requests share it. */
let inFlightBuild: Promise<DashboardSnapshot> | null = null;

function parseAll<T>(entities: ListedEntity[], parse: (meta: Record<string, string>) => T | null): { items: T[]; listed: number } {
    const items: T[] = [];
    for (const e of entities) {
        const parsed = parse(e.meta);
        if (parsed !== null) items.push(parsed);
    }
    return { items, listed: entities.length };
}

/**
 * List every user, game and turn's customMetadata once (one subrequest per
 * page of up to 1000 objects, no body GETs) and store the parsed result.
 */
async function buildSnapshot(env: Env): Promise<DashboardSnapshot> {
    const builtAt = new Date().toISOString();
    const [userEntities, gameEntities, turnEntities] = await Promise.all([
        listWithMetadata(env.R2, 'entities/users/'),
        listWithMetadata(env.R2, 'entities/games/'),
        listWithMetadata(env.R2, 'entities/turns/'),
    ]);
    const users = parseAll<UserSummary>(userEntities, parseUserMeta);
    const games = parseAll<GameSummary>(gameEntities, parseGameMeta);
    const turns = parseAll<TurnSummary>(turnEntities, parseTurnMeta);

    const snapshot: DashboardSnapshot = {
        builtAt,
        users: users.items,
        games: games.items,
        turns: turns.items,
        coverage: {
            users: { listed: users.listed, parsed: users.items.length },
            games: { listed: games.listed, parsed: games.items.length },
            turns: { listed: turns.listed, parsed: turns.items.length },
        },
    };

    try {
        await env.R2.put(snapshotKey(), JSON.stringify(snapshot), {
            httpMetadata: { contentType: 'application/json' },
        });
    } catch (err) {
        console.warn('Dashboard snapshot write failed:', err instanceof Error ? err.message : err);
    }
    return snapshot;
}

function rebuild(env: Env): Promise<DashboardSnapshot> {
    if (!inFlightBuild) {
        inFlightBuild = buildSnapshot(env).finally(() => { inFlightBuild = null; });
    }
    return inFlightBuild;
}

/**
 * GET /api/admin/dashboard?days=1|3|7|30[&force=1]
 * Protected by ANALYTICS_KEY.
 *
 * Every range is derived from one cached snapshot, so switching 1d/3d/7d/30d
 * costs one R2 GET and the numbers agree with each other. A snapshot older
 * than 5 minutes is still served immediately (marked `stale`) while a fresh
 * one is built in the background. `force=1` rebuilds before answering.
 */
export async function handleDashboard(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const unauthorized = requireAdmin(request, env);
    if (unauthorized) return unauthorized;

    const url = new URL(request.url);
    const requestedDays = parseInt(url.searchParams.get('days') ?? '7', 10);
    const days = (SUPPORTED_DAYS as readonly number[]).includes(requestedDays) ? requestedDays : 7;
    const force = url.searchParams.get('force') === '1';
    const versions = { schemaVersion: WORKER_CONFIG.schemaVersion, workerVersion: WORKER_CONFIG.version };

    try {
        if (!force) {
            const cached = await loadJson<DashboardSnapshot>(env.R2, snapshotKey()).catch(() => null);
            if (cached?.builtAt && Array.isArray(cached.games)) {
                const age = Date.now() - new Date(cached.builtAt).getTime();
                if (age < FRESH_MS) {
                    return Response.json(buildDashboard(cached, days, versions));
                }
                if (age < STALE_MAX_MS && ctx) {
                    ctx.waitUntil(rebuild(env).then(() => undefined, err => {
                        console.error('Dashboard background rebuild failed:', err instanceof Error ? err.message : err);
                    }));
                    return Response.json(buildDashboard(cached, days, versions, true));
                }
            }
        }

        const snapshot = await rebuild(env);
        return Response.json(buildDashboard(snapshot, days, versions));
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error('Dashboard error:', message);
        return Response.json({ error: 'Dashboard failed', message }, { status: 500 });
    }
}
