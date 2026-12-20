# Project rules for Claude

## Versioning

Every PR that ships user-visible or behavioral change bumps the patch
version of each module it changes, once (shared standard: modules are
versioned independently). The version sites are:

- Client: `client/package.json` → `version`, `client/package-lock.json`
  root `version` (both entries), and `client/src/app/config.ts` → `version`
- Worker: `workers/tarot-api/package.json` → `version`,
  `workers/tarot-api/package-lock.json` root `version` (both entries), and
  `workers/tarot-api/src/config.ts` → `WORKER_CONFIG.version`

Schema version (`WORKER_CONFIG.schemaVersion` in `workers/tarot-api/src/config.ts`)
follows the `YYYY.MM.DD-NN` scheme — bump the trailing `-NN` for same-day
revisions, or set the date to today with `-01` for a new day. Bumping it
re-runs the upgrade pipeline in `schema-upgrade-service.ts` (currently
idempotent: `runUserTraitsUpgrade`).

Client and worker versions move independently (for example client 2.4.14
with worker 2.4.10). The dashboard shows both; compatibility is checked with
`WORKER_CONFIG.minClientVersion` / `apiVersion`, not by equal versions.

Bumping `schemaVersion` re-runs the upgrade pipeline inside a live request.
It GETs and PUTs every user, game and turn, which likely exceeds
Cloudflare's 1000-subrequest limit at current data volume. Don't bump it
until that pipeline is batched (see the dashboard plan in handoff.md).

## Migrations for schema and index changes

Any PR that changes the schema (entity shape) or introduces / changes an
R2 index must ship a one-time migration script that updates **all existing
data, including historical** — not just data created after the change.

- Schema migrations: add a step to `runUserTraitsUpgrade` (or equivalent)
  in `workers/tarot-api/src/services/schema-upgrade-service.ts`. The
  pipeline runs automatically when `WORKER_CONFIG.schemaVersion` is bumped.
  The migration must be idempotent (safe to re-run).
- Index migrations: extend `/api/admin/reindex` in
  `workers/tarot-api/src/handlers/admin-migrate.ts` so the new index type
  can be rebuilt from entity data, and trigger it as part of the rollout.

A new index that only fills on subsequent writes is a known footgun (see
the v2.4.1 dashboard breakage, where date-based indexes were empty for
historical entities and the dashboard collapsed to empty scope tables).
