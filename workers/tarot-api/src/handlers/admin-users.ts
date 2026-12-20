import type { Env } from '../env.js';
import type { GameDocument, SessionDocument, TurnDocument, UserDocument, UserTraitsDocument } from '@shared/contracts/entity-contracts.js';
import { R2UserRepository } from '../repositories/user-repository.js';
import { listWithMetadata } from '../services/r2-adapter.js';
import { parseGameMeta, parseUserMeta, type GameSummary, type UserSummary } from '../services/entity-metadata.js';
import {
    buildLocationKey,
    listDocuments,
    loadJson,
    parseLocationKey,
    requireAdmin,
    resolveUid,
    summarizeGame,
} from './admin-helpers.js';

/**
 * POST /api/admin/user/:uid/alias  { alias: string | null }
 * Sets or clears the admin-assigned alias for a user.
 */
export async function handleAdminSetUserAlias(request: Request, env: Env, uidFragment: string): Promise<Response> {
    const unauthorized = requireAdmin(request, env);
    if (unauthorized) {
        return unauthorized;
    }

    try {
        const uid = await resolveUid(env.R2, uidFragment);
        if (!uid) {
            return Response.json({ error: 'User not found' }, { status: 404 });
        }

        const body = await request.json().catch(() => ({})) as { alias?: string | null };
        const alias = typeof body.alias === 'string' ? body.alias : null;

        const users = new R2UserRepository(env.R2);
        const updated = await users.setAlias(uid, alias);
        if (!updated) {
            return Response.json({ error: 'User not found' }, { status: 404 });
        }

        return Response.json({ ok: true, uid, alias: updated.adminAlias ?? null });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json({ error: 'Failed to set alias', message }, { status: 500 });
    }
}

/**
 * GET /api/admin/user/:uid
 * Returns a full user profile with games, sessions, locations, and extracted traits.
 */
export async function handleAdminUserDetail(request: Request, env: Env, uidFragment: string): Promise<Response> {
    const unauthorized = requireAdmin(request, env);
    if (unauthorized) {
        return unauthorized;
    }

    try {
        const uid = await resolveUid(env.R2, uidFragment);
        if (!uid) {
            return Response.json({ error: 'User not found' }, { status: 404 });
        }

        // Find this user's games from list metadata (no body GETs for other
        // users' games) plus the per-user index, which also covers games
        // written before metadata existed. Then GET only this user's games.
        const [user, gameEntities, userGamesIndex, userTraits] = await Promise.all([
            loadJson<UserDocument>(env.R2, `entities/users/${uid}.json`),
            listWithMetadata(env.R2, 'entities/games/'),
            loadJson<Array<{ id: string }>>(env.R2, `indexes/user-games/${uid}.json`).catch(() => null),
            loadJson<UserTraitsDocument>(env.R2, `entities/user-traits/traits-${uid}.json`),
        ]);
        if (!user) {
            return Response.json({ error: 'User not found' }, { status: 404 });
        }

        const gameIds = new Set<string>();
        for (const e of gameEntities) {
            const meta = parseGameMeta(e.meta);
            if (meta?.uid === uid) gameIds.add(meta.gameId);
        }
        for (const entry of userGamesIndex ?? []) {
            if (entry?.id) gameIds.add(entry.id);
        }
        const userGames = (await Promise.all(
            Array.from(gameIds, id => loadJson<GameDocument>(env.R2, `entities/games/${id}.json`)),
        ))
            .filter((game): game is GameDocument => game !== null && game.uid === uid)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

        // Sessions are no longer shown; only the latest one is read for the device line.
        const latestSessionId = userGames.at(-1)?.sessionId;
        const latestSession = latestSessionId
            ? await loadJson<SessionDocument>(env.R2, `entities/sessions/${latestSessionId}.json`).catch(() => null)
            : null;

        const locationMap = new Map<string, { country: string | null; city: string | null; timezone: string | null; lastSeen: string }>();
        for (const game of userGames) {
            if (!game.location?.country && !game.location?.city) {
                continue;
            }
            const key = `${game.location?.city ?? ''}|${game.location?.country ?? ''}`;
            const current = locationMap.get(key);
            if (!current || game.createdAt > current.lastSeen) {
                locationMap.set(key, {
                    country: game.location?.country ?? null,
                    city: game.location?.city ?? null,
                    timezone: game.location?.timezone ?? null,
                    lastSeen: game.createdAt,
                });
            }
        }

        return Response.json({
            user: {
                ...user,
                userTraits: userTraits?.traits ?? {},
                latestDevice: latestSession?.device ?? null,
            },
            games: userGames.slice().reverse().map(summarizeGame),
            sessions: [],
            locations: Array.from(locationMap.values()).sort((a, b) => b.lastSeen.localeCompare(a.lastSeen)),
            totalGames: userGames.length,
            totalSessions: new Set(userGames.map(game => game.sessionId)).size,
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json({ error: 'Failed to load user', message }, { status: 500 });
    }
}

/**
 * GET /api/admin/game/:gameId
 * Returns full game document, session context, and all turns.
 */
export async function handleAdminGameDetail(request: Request, env: Env, gameId: string): Promise<Response> {
    const unauthorized = requireAdmin(request, env);
    if (unauthorized) {
        return unauthorized;
    }

    try {
        const game = await loadJson<GameDocument>(env.R2, `entities/games/${gameId}.json`);
        if (!game) {
            return Response.json({ error: 'Game not found' }, { status: 404 });
        }

        const [session, user, userTraits] = await Promise.all([
            loadJson<SessionDocument>(env.R2, `entities/sessions/${game.sessionId}.json`),
            loadJson<UserDocument>(env.R2, `entities/users/${game.uid}.json`),
            loadJson<UserTraitsDocument>(env.R2, `entities/user-traits/traits-${game.uid}.json`),
        ]);

        const turns = await Promise.all(
            Array.from({ length: game.turnCount + 1 }, (_, index) =>
                loadJson<TurnDocument>(env.R2, `entities/turns/${game.gameId}/${index + 1}.json`),
            ),
        );

        return Response.json({
            game,
            session,
            user: user ? {
                uid: user.uid,
                name: user.name,
                alias: user.adminAlias ?? null,
                lastCity: user.locations.lastCity,
                lastCountry: user.locations.lastCountry,
                userTraits: userTraits?.traits ?? {},
            } : null,
            turns: turns.filter((turn): turn is TurnDocument => turn !== null),
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json({ error: 'Failed to load game', message }, { status: 500 });
    }
}

/**
 * GET /api/admin/session/:sessionId
 * Returns the session document, user, games in the session, and all session turns.
 */
export async function handleAdminSessionDetail(request: Request, env: Env, sessionId: string): Promise<Response> {
    const unauthorized = requireAdmin(request, env);
    if (unauthorized) {
        return unauthorized;
    }

    try {
        const session = await loadJson<SessionDocument>(env.R2, `entities/sessions/${sessionId}.json`);
        if (!session) {
            return Response.json({ error: 'Session not found' }, { status: 404 });
        }

        const [allGames, user, userTraits] = await Promise.all([
            listDocuments<GameDocument>(env.R2, 'entities/games/'),
            loadJson<UserDocument>(env.R2, `entities/users/${session.uid}.json`),
            loadJson<UserTraitsDocument>(env.R2, `entities/user-traits/traits-${session.uid}.json`),
        ]);
        const sessionGames = allGames
            .filter(game => game.sessionId === sessionId)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

        const turns = await Promise.all(
            sessionGames.flatMap(game =>
                Array.from({ length: game.turnCount + 1 }, (_, index) =>
                    loadJson<TurnDocument>(env.R2, `entities/turns/${game.gameId}/${index + 1}.json`),
                ),
            ),
        );

        return Response.json({
            session,
            user: user ? {
                ...user,
                userTraits: userTraits?.traits ?? {},
            } : null,
            games: sessionGames.map(summarizeGame),
            turns: turns.filter((turn): turn is TurnDocument => turn !== null)
                .sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json({ error: 'Failed to load session', message }, { status: 500 });
    }
}

/**
 * GET /api/admin/location/:locationKey
 * Returns all sessions, games, and users for a specific city/country combination.
 */
export async function handleAdminLocationDetail(request: Request, env: Env, locationKey: string): Promise<Response> {
    const unauthorized = requireAdmin(request, env);
    if (unauthorized) {
        return unauthorized;
    }

    try {
        const target = parseLocationKey(locationKey);
        // Metadata listings only (two list calls), then traits for the matched users.
        const [gameEntities, userEntities] = await Promise.all([
            listWithMetadata(env.R2, 'entities/games/'),
            listWithMetadata(env.R2, 'entities/users/'),
        ]);
        const allUsers = userEntities
            .map(e => parseUserMeta(e.meta))
            .filter((u): u is UserSummary => u !== null);
        const userByUid = new Map(allUsers.map(u => [u.uid, u]));

        const games = gameEntities
            .map(e => parseGameMeta(e.meta))
            .filter((g): g is GameSummary => g !== null && (g.city ?? null) === target.city && (g.country ?? null) === target.country)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        const userIds = Array.from(new Set(games.map(game => game.uid)));
        const traits = await Promise.all(
            userIds.map(id => loadJson<UserTraitsDocument>(env.R2, `entities/user-traits/traits-${id}.json`).catch(() => null)),
        );
        const traitsByUserId = new Map(userIds.map((id, i) => [id, traits[i]]));

        const users = userIds
            .map(id => {
                const user = userByUid.get(id);
                return {
                    uid: id,
                    name: user?.name ?? null,
                    alias: user?.adminAlias ?? null,
                    lastCity: user?.lastCity ?? null,
                    lastCountry: user?.lastCountry ?? null,
                    totalReadings: user?.totalReadings ?? games.filter(g => g.uid === id).length,
                    userTraits: traitsByUserId.get(id)?.traits ?? {},
                };
            })
            .sort((a, b) => b.totalReadings - a.totalReadings);

        return Response.json({
            location: {
                key: buildLocationKey(target.city, target.country),
                city: target.city,
                country: target.country,
            },
            sessions: [],
            games: games.map(game => ({
                gameId: game.gameId,
                uid: game.uid,
                sessionId: game.sessionId,
                spreadType: game.spreadType,
                question: game.question,
                topic: game.topic,
                language: game.language,
                tone: game.tone,
                turnCount: game.turnCount,
                createdAt: game.createdAt,
                location: { city: game.city, country: game.country, timezone: null },
                userName: userByUid.get(game.uid)?.name ?? null,
                userAlias: userByUid.get(game.uid)?.adminAlias ?? null,
            })),
            users,
        });
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return Response.json({ error: 'Failed to load location', message }, { status: 500 });
    }
}
