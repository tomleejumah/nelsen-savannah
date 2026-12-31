# Nelsen Savannah LMS API


## Course chats and school announcements

These endpoints are on `main`. [PR #88](https://github.com/tomleejumah/nelsen-savannah/pull/88) merged on 2026-11-03.

Authenticated endpoints (Firebase bearer token):

- `GET /chat/courses/mine`: assigned mentor's active-school courses.
- `POST /chat/course/:trackId/groups`: idempotently create/open `course_<trackId>` for an active assigned mentor; participants are derived from LMS enrollments and mentor assignments.
- `GET /chat/schools/announcements`: list active schools and their school announcement room IDs.
- `POST /chat/school/:schoolId/announcements`: active SchoolAdmin creates/opens `school_announcements_<schoolId>`.
- `POST /chat/message`: authorize the sender against room membership; direct recipients must belong to the room; group and school announcement notifications fan out to other room members. This is a notification endpoint, not the Firestore message write endpoint.

School status changes synchronize existing course and school announcement rooms. An API startup/15-minute reconciliation retries missed updates; set `COURSE_CHAT_RECONCILE=0` to disable. On multi-instance deployments, run reconciliation on one instance. It does not guarantee immediate revocation after Firestore outages. Firestore rules are managed separately and must enforce membership and school-announcement publishing permissions.

**Not yet verified:** FCM delivery and tap navigation, web announcement publishing, and multi-school device isolation. Web has no school-announcement screen yet. The old global `announcements` room is retained for migration; Android no longer auto-adds users to it.

## School assistant

Authenticated clients call `GET /lms/assistant`, `GET /lms/assistant/history`, and `POST /lms/assistant/chat`. The server chooses the model from `assistant_settings` or `ASSISTANT_MODEL`, defaulting to `gemini-3.5-flash-lite`. Set `GEMINI_API_KEY` on the API host. A platform admin can change the model with `PATCH /lms/assistant/settings` without an app release. The client config does not include the model name.

## Running

From `api/`: `npm ci && npm start`. Firebase Admin credentials and
`.env` must be configured on the server; see `.env.example`.
Without `DATABASE_URL`, the LMS uses sql.js SQLite stored in
`LMS_DATA_DIR/lms.sqlite`. Catalog seeding is opt-in.

## Create a school

Run from the API directory on the API host:

```bash
cd /home/server/Apis/nelsen-savannah
node scripts/lms-create-school.mjs
```

The interactive script prompts for the school name, an optional school ID, and
optional emails of existing users to assign as SchoolAdmins. Those admins are completely
transferred to the new school and removed from their previous schools.

```bash
node scripts/lms-create-school.mjs "Sunrise Academy"
node scripts/lms-create-school.mjs "Sunrise Academy" school-sunrise admin@example.com
```

The script rejects existing school names and IDs. It can run while the API is
running: SQLite writes are serialized across processes, and each process reloads
changes saved by the others. New schools appear immediately in the school
directory API. Open web and Android school lists refresh every 10 seconds while
visible.

## Move a user to another school

```bash
node scripts/lms-change-school.mjs "mentor@example.com" school-sunrise Mentor
```

This completely transfers the user to the destination school. Previous school
memberships, pending invitations, course mentor assignments, and cohort
memberships are removed, and chat access is updated. Historical enrollments,
learning progress, and payments are retained. Assigning an admin when creating a
school with `lms-create-school.mjs` performs the same transfer.

## Optional Redis school/course cache

Set `REDIS_URL=redis://127.0.0.1:6379/0` in the server `.env`, or
`rediss://...` for an encrypted remote connection, and restart the API.
The client uses bounded RESP2 TCP/TLS requests and fails open to the DB if
Redis is unavailable. There is a short circuit breaker during outages.

Cached: published per-school course *base*
(the same catalog metadata for everyone). The public school directory reads
directly from the primary database. Never cached: authentication,
member visibility decisions, a learner's enrollment/progress/likes, signed
lesson playback links, or mentor-specific course visibility. Redis entries
expire within 30–60 seconds; local hot copies are shorter. School changes,
course CMS changes, mentor assignments, and pricing updates bump the catalog
namespace version. Do **not** put learner-specific data into shared keys.

Check the cache protocol tests: `node --test scripts/test-redis-cache.mjs`.
Redis is optional for local and production development.

## SQLite snapshots, validation and recovery

Both GitHub self-hosted deployment workflows and
`scripts/manual-deploy.sh` run `node scripts/backup-lms.mjs "$APP_DIR"`
**before rsync**. The snapshot is written under `data/backups/`
(or `LMS_DATA_DIR/backups/`). Backups are private (0600); newest 14 are
kept unless `LMS_BACKUP_RETENTION` specifies another retention, up to 90.

After startup, deployments run `node scripts/check-lms-db.mjs "$APP_DIR"`.
It checks `PRAGMA integrity_check`, required LMS tables, and whether row
counts in schools, tracks, modules, lessons or enrollments unexpectedly fell
below the pre-deploy snapshot. Optional `LMS_MIN_TRACKS`,
`LMS_MIN_LESSONS`, etc. provide hard baselines. If a planned purge is
approved, `LMS_ALLOW_DATA_DECREASE=1` bypasses the relative count check
**only**; integrity validation still runs.

The sql.js file is persisted via fsynced temporary file and atomic rename,
not overwritten in place.

**Manual snapshot and check** (run on the server with the appropriate account):

```bash
cd /home/server/Apis/nelsen-savannah
node scripts/backup-lms.mjs "$PWD"
node scripts/check-lms-db.mjs "$PWD"
```

**Restore**: stop the API first; copy the current file to a quarantine
location, copy a verified snapshot from `data/backups/` to
`data/lms.sqlite`, secure its permissions, then restart the API and
rerun the integrity check. Never overwrite a live sql.js file while the
process runs. A SQLite snapshot does not back up PostgreSQL; use `pg_dump`
for PostgreSQL deployments.

These snapshots protect against deploy regressions but are on the same
server, **not** offsite disaster recovery. Copy encrypted snapshots to
separate storage according to your retention policy.

## Learner course outline

`GET /lms/tracks/:trackId/lessons` returns the authenticated course
outline with all modules and lessons in one HTTP request. Enrollment and
school access checks run before the query; no signed playback URLs are
returned. Clients fetch media URLs only when a lesson is actually opened.
If the primary database is unavailable, this endpoint responds 503 rather
than falling back to an unprotected source.

## CI tests

```bash
cd api
npm ci
node --test scripts/test-redis-cache.mjs
node --test scripts/test-db-safety.mjs
node --test scripts/test-security.mjs
```

Authenticated requests verify Firebase ID tokens and reject revoked sessions. Browser calls are limited to the public site origins unless `CORS_ORIGINS` adds another host.
