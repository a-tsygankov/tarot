import type { Env } from './env.js';
import { handleReading } from './handlers/reading.js';
import { handleFollowUp } from './handlers/followup.js';
import { handleTts } from './handlers/tts.js';
import { handleSession } from './handlers/session.js';
import { handleEvent } from './handlers/event.js';
import { handleVersion } from './handlers/version.js';
import { handleExport } from './handlers/admin-export.js';
import { handleDashboard } from './handlers/admin-dashboard.js';
import {
    handleAdminGameDetail,
    handleAdminLocationDetail,
    handleAdminSessionDetail,
    handleAdminSetUserAlias,
    handleAdminUserDetail,
} from './handlers/admin-users.js';
import {
    handleSchemaActivate,
    handleSchemaRollback,
    handleSchemaMigrate,
    handleReindex,
} from './handlers/admin-migrate.js';
import { R2SchemaRepository } from './repositories/schema-repository.js';
import { SchemaService } from './services/schema-service.js';
import { R2UserRepository } from './repositories/user-repository.js';
import { R2UserTraitsRepository } from './repositories/user-traits-repository.js';
import { R2GameRepository } from './repositories/game-repository.js';
import { R2AnalyticsRepository } from './repositories/analytics-repository.js';
import { IndexWriter } from './services/index-writer.js';
import { SchemaUpgradeService } from './services/schema-upgrade-service.js';
import { checkRateLimit, rateLimitResponse } from './middleware/rate-limiter.js';
import { recordRequestTiming } from './services/request-timing.js';
import { WORKER_CONFIG } from './config.js';

/**
 * Tarot API — Cloudflare Worker entry point.
 * Routes requests to handlers with CORS support and rate limiting.
 */
export default {
    async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
        const startedAt = Date.now();
        // Handle CORS preflight
        if (request.method === 'OPTIONS') {
            return corsResponse(env, new Response(null, { status: 204 }), request);
        }

        const url = new URL(request.url);
        const path = url.pathname;

        // Origin check
        if (!isAllowedOrigin(request, env)) {
            return new Response('Forbidden', { status: 403 });
        }

        // Ensure schema is initialized (cheap no-op after first call)
        const schemaRepo = new R2SchemaRepository(env.R2);
        const schemaService = new SchemaService(schemaRepo);
        const schemaUpgradeService = new SchemaUpgradeService(env.R2, schemaRepo);
        // A failed upgrade is recorded and retried later; it must not turn
        // every request into a 500.
        try {
            await schemaUpgradeService.ensureCurrentSchema();
        } catch (err) {
            console.error('Schema upgrade failed:', err instanceof Error ? err.message : err);
        }

        // Compose dependencies
        const users = new R2UserRepository(env.R2);
        const userTraits = new R2UserTraitsRepository(env.R2);
        const games = new R2GameRepository(env.R2);
        const analytics = new R2AnalyticsRepository(env.R2);
        const indexWriter = new IndexWriter(env.R2);
        const deps = { users, userTraits, games, analytics, indexWriter };

        let response: Response;

        // Rate limiting for reading/followup endpoints
        const clientIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
        if (path === '/api/reading' || path === '/api/followup') {
            const rl = checkRateLimit(`reading:${clientIp}`, {
                maxRequests: WORKER_CONFIG.rateLimit.readingsPerHour,
                windowMs: 3_600_000,
            });
            if (!rl.allowed) return corsResponse(env, rateLimitResponse(rl), request);
        }
        if (path === '/api/event') {
            const rl = checkRateLimit(`event:${clientIp}`, {
                maxRequests: WORKER_CONFIG.rateLimit.eventsPerMinute,
                windowMs: 60_000,
            });
            if (!rl.allowed) return corsResponse(env, rateLimitResponse(rl), request);
        }

        try {
            // Route matching
            if (path === '/api/reading' && request.method === 'POST') {
                response = await handleReading(request, env, deps);
            } else if (path === '/api/followup' && request.method === 'POST') {
                response = await handleFollowUp(request, env, deps);
            } else if (path === '/api/tts' && request.method === 'POST') {
                response = await handleTts(request, env);
            } else if (path === '/api/session' && request.method === 'POST') {
                response = await handleSession(request, env, deps);
            } else if (path === '/api/event' && request.method === 'POST') {
                response = await handleEvent(request, env);
            } else if (path === '/api/meta/version' && request.method === 'GET') {
                response = await handleVersion(request, env);
            } else if (path === '/api/geo' && request.method === 'GET') {
                const cfData = (request as unknown as { cf?: Record<string, unknown> }).cf;
                response = Response.json({
                    ip: request.headers.get('CF-Connecting-IP') ?? null,
                    country: request.headers.get('cf-ipcountry') ?? null,
                    city: (cfData?.city as string) ?? null,
                    region: (cfData?.region as string) ?? null,
                    timezone: (cfData?.timezone as string) ?? null,
                    latitude: (cfData?.latitude as string) ?? null,
                    longitude: (cfData?.longitude as string) ?? null,
                });
            } else if (path === '/api/health' && request.method === 'GET') {
                response = Response.json({ status: 'ok' });
            // ── Admin routes (X-Admin-Key protected) ──
            } else if (path === '/api/admin/auth' && request.method === 'POST') {
                const authKey = request.headers.get('X-Admin-Key');
                response = authKey === env.ANALYTICS_KEY
                    ? Response.json({ valid: true })
                    : Response.json({ valid: false, error: 'Invalid admin key' }, { status: 401 });
            } else if (path === '/api/admin/dashboard' && request.method === 'GET') {
                response = await handleDashboard(request, env, ctx);
            } else if (path.startsWith('/api/admin/user/') && path.endsWith('/alias') && request.method === 'POST') {
                const uid = path.slice('/api/admin/user/'.length, -'/alias'.length);
                response = await handleAdminSetUserAlias(request, env, uid);
            } else if (path.startsWith('/api/admin/user/') && request.method === 'GET') {
                const uid = path.slice('/api/admin/user/'.length);
                response = await handleAdminUserDetail(request, env, uid);
            } else if (path.startsWith('/api/admin/game/') && request.method === 'GET') {
                const gameId = path.slice('/api/admin/game/'.length);
                response = await handleAdminGameDetail(request, env, gameId);
            } else if (path.startsWith('/api/admin/session/') && request.method === 'GET') {
                const sessionId = path.slice('/api/admin/session/'.length);
                response = await handleAdminSessionDetail(request, env, sessionId);
            } else if (path.startsWith('/api/admin/location/') && request.method === 'GET') {
                const locationKey = path.slice('/api/admin/location/'.length);
                response = await handleAdminLocationDetail(request, env, locationKey);
            } else if (path === '/api/admin/export' && request.method === 'GET') {
                response = await handleExport(request, env);
            } else if (path === '/api/admin/schema/activate' && request.method === 'POST') {
                response = await handleSchemaActivate(request, env);
            } else if (path === '/api/admin/schema/rollback' && request.method === 'POST') {
                response = await handleSchemaRollback(request, env);
            } else if (path === '/api/admin/schema/migrate' && request.method === 'POST') {
                response = await handleSchemaMigrate(request, env);
            } else if (path === '/api/admin/reindex' && request.method === 'POST') {
                response = await handleReindex(request, env);
            } else if (path === '/api/admin/schema/status' && request.method === 'GET') {
                const active = await schemaService.ensureInitialized();
                const manifest = await schemaRepo.getLatestManifest();
                response = Response.json({ active, latestManifest: manifest });
            } else {
                response = Response.json(
                    { error: 'Not found', path },
                    { status: 404 },
                );
            }
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            console.error('Unhandled error:', message);
            response = Response.json(
                { error: 'Internal server error', message },
                { status: 500 },
            );
        }

        const finalResponse = corsResponse(env, response, request);
        // Record timing async — never blocks the response, swallows failures.
        ctx.waitUntil(recordRequestTiming(env.R2, {
            path,
            method: request.method,
            status: finalResponse.status,
            durationMs: Date.now() - startedAt,
            ts: new Date(startedAt).toISOString(),
        }));
        return finalResponse;
    },
} satisfies ExportedHandler<Env>;

// ── CORS helpers ────────────────────────────────────────────────────

function corsResponse(env: Env, response: Response, request?: Request): Response {
    const headers = new Headers(response.headers);

    // CORS spec requires a single origin in Access-Control-Allow-Origin.
    // Match the request's Origin against the allowed list and reflect it back.
    const origin = request?.headers.get('Origin');
    const allowed = env.ALLOWED_ORIGINS.split(',').map(s => s.trim());
    if (origin && allowed.includes(origin)) {
        headers.set('Access-Control-Allow-Origin', origin);
        headers.set('Vary', 'Origin');
    } else if (!origin) {
        // Non-browser request — allow with wildcard
        headers.set('Access-Control-Allow-Origin', '*');
    }
    // If origin is present but not allowed, no ACAO header → browser blocks

    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Key');
    headers.set('Access-Control-Max-Age', '86400');

    return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
    });
}

function isAllowedOrigin(request: Request, env: Env): boolean {
    const url = new URL(request.url);
    if (url.pathname === '/api/health' || url.pathname === '/api/meta/version') {
        return true;
    }

    const origin = request.headers.get('Origin');
    if (!origin) return true; // Non-browser requests

    const allowed = env.ALLOWED_ORIGINS.split(',').map(s => s.trim());
    return allowed.includes(origin);
}
