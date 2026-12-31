/**
 * LMS primary DB — Postgres if DATABASE_URL is set, else SQLite via sql.js
 * (WASM — no native addon; better-sqlite3 segfaults on the VPS Node 20 host).
 */

import fs from "fs";
import { AsyncLocalStorage } from "node:async_hooks";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";
import initSqlJs from "sql.js";
import pg from "pg";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
// resolve("sql.js") → …/dist/sql-wasm.js
const sqlJsDist = path.dirname(require.resolve("sql.js"));

let engine = null; // "postgres" | "sqlite"
let sqlite = null;
let sqlitePath = null;
let pgPool = null;
let sqlEngine = null;
let sqliteVersion = null;
let sqliteLock = null;

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function fileVersion(st) {
  return `${st.dev}:${st.ino}:${st.size}:${st.mtimeNs}:${st.ctimeNs}`;
}

function readSqliteFile() {
  const fd = fs.openSync(sqlitePath, "r");
  try {
    const version = fileVersion(fs.fstatSync(fd, { bigint: true }));
    return { data: fs.readFileSync(fd), version };
  } finally {
    fs.closeSync(fd);
  }
}

// Admin scripts and the API are separate processes. Reload whenever another
// process atomically replaces the database file.
function refreshSqlite() {
  if (!sqlite || !sqlitePath) return;
  let st;
  try {
    st = fs.statSync(sqlitePath, { bigint: true });
  } catch (err) {
    if (err.code === "ENOENT") {
      throw new Error("LMS SQLite file is missing; refusing to overwrite it");
    }
    throw err;
  }
  if (fileVersion(st) === sqliteVersion) return;
  const { data, version } = readSqliteFile();
  const next = new sqlEngine.Database(data);
  try {
    next.run("PRAGMA foreign_keys = ON;");
  } catch (err) {
    next.close();
    throw err;
  }
  const previous = sqlite;
  sqlite = next;
  sqliteVersion = version;
  previous.close();
}

function recoverStaleSqliteLock(lockPath) {
  const guard = `${lockPath}.recovery`;
  try {
    fs.mkdirSync(guard, { mode: 0o700 });
  } catch (err) {
    if (err.code === "EEXIST") return;
    throw err;
  }
  try {
    const content = fs.readFileSync(lockPath, "utf8");
    const pid = Number(content.split(":")[0]);
    if (!Number.isInteger(pid) || pid <= 0) return;
    try {
      process.kill(pid, 0);
    } catch (err) {
      if (err.code === "ESRCH") fs.unlinkSync(lockPath);
    }
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  } finally {
    fs.rmdirSync(guard);
  }
}

function tryAcquireSqliteLock() {
  const lockPath = `${sqlitePath}.lock`;
  const token = `${process.pid}:${Math.random().toString(36).slice(2)}-${Date.now()}`;
  const temp = `${lockPath}.${token.replace(":", "-")}`;
  try {
    fs.writeFileSync(temp, token, { mode: 0o600, flag: "wx" });
    // Linking publishes a complete lock file atomically.
    fs.linkSync(temp, lockPath);
    sqliteLock = { lockPath, token };
    return true;
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
    recoverStaleSqliteLock(lockPath);
    return false;
  } finally {
    try {
      fs.unlinkSync(temp);
    } catch (err) {
      if (err.code !== "ENOENT") throw err;
    }
  }
}

function releaseSqliteLock() {
  if (!sqliteLock) return;
  const { lockPath, token } = sqliteLock;
  sqliteLock = null;
  try {
    if (fs.readFileSync(lockPath, "utf8") === token) fs.unlinkSync(lockPath);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
  }
}

process.once("exit", () => {
  try {
    releaseSqliteLock();
  } catch {
    /* process is exiting */
  }
});

async function waitForSqliteLock(started) {
  if (Date.now() - started > 15000) {
    throw new Error("Timed out waiting for another process to finish writing the LMS database");
  }
  await new Promise((resolve) => setTimeout(resolve, 5 + Math.floor(Math.random() * 10)));
}

// sql.js writes the whole SQLite file on every commit. Never overwrite the
// only healthy copy in place: an interrupted write could truncate the database.
function persistSqlite() {
  if (!sqlite || !sqlitePath) return;
  const data = Buffer.from(sqlite.export());
  const tempPath = `${sqlitePath}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  let fd;
  try {
    fd = fs.openSync(tempPath, "wx", 0o600);
    fs.writeFileSync(fd, data);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tempPath, sqlitePath);
    sqliteVersion = fileVersion(fs.statSync(sqlitePath, { bigint: true }));
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
    if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
  }
}

const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS users_mirror (
  uid TEXT PRIMARY KEY,
  email TEXT,
  display_name TEXT,
  first_name TEXT,
  last_name TEXT,
  photo_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
  uid TEXT PRIMARY KEY,
  role TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (uid) REFERENCES users_mirror(uid)
);

CREATE TABLE IF NOT EXISTS tracks (
  track_id TEXT PRIMARY KEY,
  program_slug TEXT,
  title TEXT NOT NULL,
  does TEXT,
  course_image_url TEXT,
  tutor_id TEXT,
  tutor_name TEXT,
  tutor_avatar_url TEXT,
  duration TEXT,
  audience_json TEXT,
  sort_order INTEGER DEFAULT 0,
  published INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS modules (
  module_id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL,
  title TEXT NOT NULL,
  does TEXT,
  estimated_minutes INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  release_at INTEGER,
  due_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (track_id) REFERENCES tracks(track_id)
);

CREATE TABLE IF NOT EXISTS lessons (
  lesson_id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  title TEXT NOT NULL,
  does TEXT,
  type TEXT NOT NULL,
  estimated_minutes INTEGER DEFAULT 0,
  has_quiz INTEGER DEFAULT 0,
  has_assignment INTEGER DEFAULT 0,
  content_url TEXT,
  media_id TEXT,
  lab_json TEXT,
  sort_order INTEGER DEFAULT 0,
  release_at INTEGER,
  due_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (module_id) REFERENCES modules(module_id),
  FOREIGN KEY (track_id) REFERENCES tracks(track_id)
);

CREATE TABLE IF NOT EXISTS enrollments (
  uid TEXT NOT NULL,
  track_id TEXT NOT NULL,
  role TEXT,
  status TEXT NOT NULL,
  enrolled_at INTEGER NOT NULL,
  last_active_at INTEGER NOT NULL,
  track_percent INTEGER DEFAULT 0,
  modules_completed INTEGER DEFAULT 0,
  modules_total INTEGER DEFAULT 0,
  lessons_completed INTEGER DEFAULT 0,
  lessons_total INTEGER DEFAULT 0,
  mentor_id TEXT,
  platform TEXT,
  PRIMARY KEY (uid, track_id),
  FOREIGN KEY (uid) REFERENCES users_mirror(uid),
  FOREIGN KEY (track_id) REFERENCES tracks(track_id)
);

CREATE TABLE IF NOT EXISTS progress (
  uid TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  module_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  opened INTEGER DEFAULT 0,
  content_pct INTEGER DEFAULT 0,
  quiz_pct INTEGER DEFAULT 0,
  assignment_pct INTEGER DEFAULT 0,
  lesson_percent INTEGER DEFAULT 0,
  watch_seconds INTEGER DEFAULT 0,
  watch_pct INTEGER DEFAULT 0,
  status TEXT,
  last_platform TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (uid, lesson_id),
  FOREIGN KEY (uid) REFERENCES users_mirror(uid),
  FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id)
);

CREATE TABLE IF NOT EXISTS submissions (
  submission_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  module_id TEXT,
  body TEXT,
  media_urls_json TEXT,
  status TEXT NOT NULL,
  score INTEGER,
  feedback TEXT,
  mentor_id TEXT,
  submitted_at INTEGER NOT NULL,
  marked_at INTEGER,
  FOREIGN KEY (uid) REFERENCES users_mirror(uid),
  FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id)
);

CREATE TABLE IF NOT EXISTS certificates (
  uid TEXT NOT NULL,
  track_id TEXT NOT NULL,
  issued_at INTEGER NOT NULL,
  cert_url TEXT,
  track_percent INTEGER,
  PRIMARY KEY (uid, track_id),
  FOREIGN KEY (uid) REFERENCES users_mirror(uid),
  FOREIGN KEY (track_id) REFERENCES tracks(track_id)
);

CREATE TABLE IF NOT EXISTS certificate_exceptions (
  school_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  track_id TEXT NOT NULL,
  email TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  granted_by TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (school_id, uid, track_id)
);

CREATE TABLE IF NOT EXISTS media_assets (
  media_id TEXT PRIMARY KEY,
  uid TEXT,
  school_id TEXT,
  scope TEXT,
  scope_id TEXT,
  track_id TEXT,
  filename TEXT,
  mime_type TEXT,
  size_bytes INTEGER,
  storage_driver TEXT,
  bucket TEXT,
  object_key TEXT,
  storage_path TEXT,
  public_url TEXT,
  checksum TEXT,
  status TEXT NOT NULL,
  duration_sec INTEGER,
  finalized_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS track_likes (
  uid TEXT NOT NULL,
  track_id TEXT NOT NULL,
  liked INTEGER DEFAULT 1,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (uid, track_id)
);

CREATE TABLE IF NOT EXISTS schools (
  school_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  assignment_id TEXT PRIMARY KEY,
  school_id TEXT,
  track_id TEXT,
  lesson_id TEXT,
  title TEXT NOT NULL,
  prompt TEXT,
  assigned_by TEXT NOT NULL,
  assignee_uid TEXT,
  cohort TEXT,
  due_at INTEGER,
  created_at INTEGER NOT NULL
);
`;

const PG_SCHEMA = `
CREATE TABLE IF NOT EXISTS users_mirror (
  uid TEXT PRIMARY KEY,
  email TEXT,
  display_name TEXT,
  first_name TEXT,
  last_name TEXT,
  photo_url TEXT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS roles (
  uid TEXT PRIMARY KEY REFERENCES users_mirror(uid),
  role TEXT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS tracks (
  track_id TEXT PRIMARY KEY,
  program_slug TEXT,
  title TEXT NOT NULL,
  does TEXT,
  course_image_url TEXT,
  tutor_id TEXT,
  tutor_name TEXT,
  tutor_avatar_url TEXT,
  duration TEXT,
  audience_json TEXT,
  sort_order INTEGER DEFAULT 0,
  published INTEGER DEFAULT 1,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS modules (
  module_id TEXT PRIMARY KEY,
  track_id TEXT NOT NULL REFERENCES tracks(track_id),
  title TEXT NOT NULL,
  does TEXT,
  estimated_minutes INTEGER DEFAULT 0,
  sort_order INTEGER DEFAULT 0,
  release_at BIGINT,
  due_at BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS lessons (
  lesson_id TEXT PRIMARY KEY,
  module_id TEXT NOT NULL REFERENCES modules(module_id),
  track_id TEXT NOT NULL REFERENCES tracks(track_id),
  title TEXT NOT NULL,
  does TEXT,
  type TEXT NOT NULL,
  estimated_minutes INTEGER DEFAULT 0,
  has_quiz INTEGER DEFAULT 0,
  has_assignment INTEGER DEFAULT 0,
  content_url TEXT,
  media_id TEXT,
  lab_json TEXT,
  sort_order INTEGER DEFAULT 0,
  release_at BIGINT,
  due_at BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS enrollments (
  uid TEXT NOT NULL REFERENCES users_mirror(uid),
  track_id TEXT NOT NULL REFERENCES tracks(track_id),
  role TEXT,
  status TEXT NOT NULL,
  enrolled_at BIGINT NOT NULL,
  last_active_at BIGINT NOT NULL,
  track_percent INTEGER DEFAULT 0,
  modules_completed INTEGER DEFAULT 0,
  modules_total INTEGER DEFAULT 0,
  lessons_completed INTEGER DEFAULT 0,
  lessons_total INTEGER DEFAULT 0,
  mentor_id TEXT,
  platform TEXT,
  PRIMARY KEY (uid, track_id)
);

CREATE TABLE IF NOT EXISTS progress (
  uid TEXT NOT NULL REFERENCES users_mirror(uid),
  lesson_id TEXT NOT NULL REFERENCES lessons(lesson_id),
  module_id TEXT NOT NULL,
  track_id TEXT NOT NULL,
  opened INTEGER DEFAULT 0,
  content_pct INTEGER DEFAULT 0,
  quiz_pct INTEGER DEFAULT 0,
  assignment_pct INTEGER DEFAULT 0,
  lesson_percent INTEGER DEFAULT 0,
  watch_seconds INTEGER DEFAULT 0,
  watch_pct INTEGER DEFAULT 0,
  status TEXT,
  last_platform TEXT,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (uid, lesson_id)
);

CREATE TABLE IF NOT EXISTS submissions (
  submission_id TEXT PRIMARY KEY,
  uid TEXT NOT NULL REFERENCES users_mirror(uid),
  lesson_id TEXT NOT NULL REFERENCES lessons(lesson_id),
  track_id TEXT NOT NULL,
  module_id TEXT,
  body TEXT,
  media_urls_json TEXT,
  status TEXT NOT NULL,
  score INTEGER,
  feedback TEXT,
  mentor_id TEXT,
  submitted_at BIGINT NOT NULL,
  marked_at BIGINT
);

CREATE TABLE IF NOT EXISTS certificates (
  uid TEXT NOT NULL REFERENCES users_mirror(uid),
  track_id TEXT NOT NULL REFERENCES tracks(track_id),
  issued_at BIGINT NOT NULL,
  cert_url TEXT,
  track_percent INTEGER,
  PRIMARY KEY (uid, track_id)
);

CREATE TABLE IF NOT EXISTS certificate_exceptions (
  school_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  track_id TEXT NOT NULL,
  email TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  granted_by TEXT,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (school_id, uid, track_id)
);

CREATE TABLE IF NOT EXISTS media_assets (
  media_id TEXT PRIMARY KEY,
  uid TEXT,
  school_id TEXT,
  scope TEXT,
  scope_id TEXT,
  track_id TEXT,
  filename TEXT,
  mime_type TEXT,
  size_bytes BIGINT,
  storage_driver TEXT,
  bucket TEXT,
  object_key TEXT,
  storage_path TEXT,
  public_url TEXT,
  checksum TEXT,
  status TEXT NOT NULL,
  duration_sec INTEGER,
  finalized_at BIGINT,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS track_likes (
  uid TEXT NOT NULL,
  track_id TEXT NOT NULL,
  liked INTEGER DEFAULT 1,
  updated_at BIGINT NOT NULL,
  PRIMARY KEY (uid, track_id)
);

CREATE TABLE IF NOT EXISTS schools (
  school_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  assignment_id TEXT PRIMARY KEY,
  school_id TEXT,
  track_id TEXT,
  lesson_id TEXT,
  title TEXT NOT NULL,
  prompt TEXT,
  assigned_by TEXT NOT NULL,
  assignee_uid TEXT,
  cohort TEXT,
  due_at BIGINT,
  created_at BIGINT NOT NULL
);
`;

/** Additive columns for existing DBs (CREATE TABLE IF NOT EXISTS won't alter). */
async function ensureMigrations() {
  const alters = [
    "ALTER TABLE users_mirror ADD COLUMN school_id TEXT",
    "ALTER TABLE users_mirror ADD COLUMN active_school_id TEXT",
    "ALTER TABLE users_mirror ADD COLUMN bio TEXT",
    "ALTER TABLE hub_events ADD COLUMN live_availability TEXT DEFAULT 'unknown'",
    "ALTER TABLE submissions ADD COLUMN assignment_id TEXT",
    "ALTER TABLE tracks ADD COLUMN school_id TEXT",
    "ALTER TABLE enrollments ADD COLUMN school_id TEXT",
    "ALTER TABLE schools ADD COLUMN logo_url TEXT",
    "ALTER TABLE schools ADD COLUMN accent_color TEXT",
    "ALTER TABLE schools ADD COLUMN branding_json TEXT",
    "ALTER TABLE media_assets ADD COLUMN school_id TEXT",
    "ALTER TABLE media_assets ADD COLUMN scope TEXT",
    "ALTER TABLE media_assets ADD COLUMN scope_id TEXT",
    "ALTER TABLE media_assets ADD COLUMN track_id TEXT",
    "ALTER TABLE media_assets ADD COLUMN storage_driver TEXT",
    "ALTER TABLE media_assets ADD COLUMN bucket TEXT",
    "ALTER TABLE media_assets ADD COLUMN object_key TEXT",
    "ALTER TABLE media_assets ADD COLUMN checksum TEXT",
    engine === "postgres"
      ? "ALTER TABLE media_assets ADD COLUMN finalized_at BIGINT"
      : "ALTER TABLE media_assets ADD COLUMN finalized_at INTEGER",
    "ALTER TABLE assignments ADD COLUMN model_answer TEXT",
    "ALTER TABLE assignments ADD COLUMN attachments_json TEXT",
    "ALTER TABLE submissions ADD COLUMN attachments_json TEXT",
    engine === "postgres"
      ? "ALTER TABLE milestones ADD COLUMN due_at BIGINT"
      : "ALTER TABLE milestones ADD COLUMN due_at INTEGER",
    "ALTER TABLE milestones ADD COLUMN requires_previous_completion INTEGER NOT NULL DEFAULT 1",
    "ALTER TABLE event_reservations ADD COLUMN uid TEXT",
    engine === "postgres"
      ? "ALTER TABLE modules ADD COLUMN release_at BIGINT"
      : "ALTER TABLE modules ADD COLUMN release_at INTEGER",
    engine === "postgres"
      ? "ALTER TABLE modules ADD COLUMN due_at BIGINT"
      : "ALTER TABLE modules ADD COLUMN due_at INTEGER",
    "ALTER TABLE progress ADD COLUMN watch_seconds INTEGER DEFAULT 0",
    "ALTER TABLE progress ADD COLUMN watch_pct INTEGER DEFAULT 0",
    "ALTER TABLE lessons ADD COLUMN lab_json TEXT",
    engine === "postgres"
      ? "ALTER TABLE lessons ADD COLUMN release_at BIGINT"
      : "ALTER TABLE lessons ADD COLUMN release_at INTEGER",
    engine === "postgres"
      ? "ALTER TABLE lessons ADD COLUMN due_at BIGINT"
      : "ALTER TABLE lessons ADD COLUMN due_at INTEGER",
    "ALTER TABLE school_memberships ADD COLUMN invite_token TEXT",
    "ALTER TABLE tracks ADD COLUMN ide_enabled INTEGER DEFAULT 0",
    "ALTER TABLE hub_events ADD COLUMN audience_scope TEXT",
    "ALTER TABLE hub_events ADD COLUMN school_id TEXT",
    "ALTER TABLE hub_events ADD COLUMN track_id TEXT",
    engine === "postgres"
      ? "ALTER TABLE hub_events ADD COLUMN live_notified_at BIGINT"
      : "ALTER TABLE hub_events ADD COLUMN live_notified_at INTEGER",
  ];
  for (const sql of alters) {
    try {
      await dbRun(sql);
    } catch {
      /* column already exists */
    }
  }

  /* Pre-existing Nelsen coding courses get IDE attached. */
  try {
    await dbRun(
      `UPDATE tracks SET ide_enabled = 1
       WHERE COALESCE(ide_enabled, 0) = 0
         AND (
           track_id IN ('track-software-engineering', 'track-codelab')
           OR lower(COALESCE(title, '')) LIKE '%software engineering%'
           OR lower(COALESCE(program_slug, '')) LIKE '%software-engineering%'
           OR lower(COALESCE(program_slug, '')) LIKE '%codelab%'
         )`,
    );
  } catch {
    /* ignore if column unavailable */
  }

  const additiveTables = [
    `CREATE TABLE IF NOT EXISTS cohorts (
      cohort_id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL,
      name TEXT NOT NULL,
      status TEXT NOT NULL,
      starts_at BIGINT,
      ends_at BIGINT,
      created_by TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      FOREIGN KEY (school_id) REFERENCES schools(school_id)
    )`,
    `CREATE TABLE IF NOT EXISTS cohort_members (
      cohort_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      role TEXT NOT NULL,
      joined_at BIGINT NOT NULL,
      PRIMARY KEY (cohort_id, uid),
      FOREIGN KEY (cohort_id) REFERENCES cohorts(cohort_id),
      FOREIGN KEY (uid) REFERENCES users_mirror(uid)
    )`,
    `CREATE TABLE IF NOT EXISTS cohort_track_runs (
      run_id TEXT PRIMARY KEY,
      cohort_id TEXT NOT NULL,
      track_id TEXT NOT NULL,
      starts_at BIGINT,
      ends_at BIGINT,
      created_by TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      FOREIGN KEY (cohort_id) REFERENCES cohorts(cohort_id),
      FOREIGN KEY (track_id) REFERENCES tracks(track_id)
    )`,
    `CREATE TABLE IF NOT EXISTS milestones (
      milestone_id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      title TEXT,
      release_at BIGINT NOT NULL,
      due_at BIGINT,
      requires_previous_completion INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES cohort_track_runs(run_id),
      FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id)
    )`,
    `CREATE TABLE IF NOT EXISTS quizzes (
      quiz_id TEXT PRIMARY KEY,
      lesson_id TEXT NOT NULL UNIQUE,
      current_version INTEGER NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id)
    )`,
    `CREATE TABLE IF NOT EXISTS quiz_versions (
      quiz_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      prompt TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_option_id TEXT NOT NULL,
      passing_score INTEGER NOT NULL DEFAULT 80,
      created_by TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (quiz_id, version),
      FOREIGN KEY (quiz_id) REFERENCES quizzes(quiz_id)
    )`,
    `CREATE TABLE IF NOT EXISTS quiz_attempts (
      attempt_id TEXT PRIMARY KEY,
      quiz_id TEXT NOT NULL,
      quiz_version INTEGER NOT NULL,
      lesson_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      selected_option_id TEXT NOT NULL,
      score INTEGER NOT NULL,
      passed INTEGER NOT NULL,
      submitted_at BIGINT NOT NULL,
      FOREIGN KEY (quiz_id) REFERENCES quizzes(quiz_id),
      FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id),
      FOREIGN KEY (uid) REFERENCES users_mirror(uid)
    )`,
    `CREATE TABLE IF NOT EXISTS cohort_quiz_versions (
      run_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      version INTEGER NOT NULL,
      prompt TEXT NOT NULL,
      options_json TEXT NOT NULL,
      correct_option_id TEXT NOT NULL,
      passing_score INTEGER NOT NULL DEFAULT 80,
      created_by TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (run_id, lesson_id, version),
      FOREIGN KEY (run_id) REFERENCES cohort_track_runs(run_id),
      FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id)
    )`,
    `CREATE TABLE IF NOT EXISTS cohort_quiz_attempts (
      attempt_id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      lesson_id TEXT NOT NULL,
      quiz_version INTEGER NOT NULL,
      uid TEXT NOT NULL,
      selected_option_id TEXT NOT NULL,
      score INTEGER NOT NULL,
      passed INTEGER NOT NULL,
      submitted_at BIGINT NOT NULL,
      FOREIGN KEY (run_id) REFERENCES cohort_track_runs(run_id),
      FOREIGN KEY (lesson_id) REFERENCES lessons(lesson_id),
      FOREIGN KEY (uid) REFERENCES users_mirror(uid)
    )`,
    `CREATE TABLE IF NOT EXISTS track_pricing (
      track_id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL,
      currency TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      updated_by TEXT NOT NULL,
      updated_at BIGINT NOT NULL,
      FOREIGN KEY (track_id) REFERENCES tracks(track_id),
      FOREIGN KEY (school_id) REFERENCES schools(school_id)
    )`,
    `CREATE TABLE IF NOT EXISTS purchases (
      purchase_id TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      school_id TEXT NOT NULL,
      track_id TEXT NOT NULL,
      currency TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      status TEXT NOT NULL,
      provider TEXT NOT NULL,
      provider_reference TEXT,
      created_at BIGINT NOT NULL,
      paid_at BIGINT,
      FOREIGN KEY (uid) REFERENCES users_mirror(uid),
      FOREIGN KEY (school_id) REFERENCES schools(school_id),
      FOREIGN KEY (track_id) REFERENCES tracks(track_id)
    )`,
    `CREATE TABLE IF NOT EXISTS entitlements (
      uid TEXT NOT NULL,
      track_id TEXT NOT NULL,
      purchase_id TEXT NOT NULL,
      status TEXT NOT NULL,
      granted_at BIGINT NOT NULL,
      expires_at BIGINT,
      PRIMARY KEY (uid, track_id),
      FOREIGN KEY (uid) REFERENCES users_mirror(uid),
      FOREIGN KEY (track_id) REFERENCES tracks(track_id),
      FOREIGN KEY (purchase_id) REFERENCES purchases(purchase_id)
    )`,
    `CREATE TABLE IF NOT EXISTS payment_orders (
      purchase_id TEXT PRIMARY KEY,
      reference TEXT NOT NULL UNIQUE,
      uid TEXT NOT NULL,
      track_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      mode TEXT NOT NULL,
      platform TEXT NOT NULL,
      email TEXT NOT NULL,
      checkout_url TEXT,
      provider_transaction_id TEXT,
      channel TEXT,
      failure_reason TEXT,
      refund_reference TEXT,
      refunded_minor BIGINT NOT NULL DEFAULT 0,
      enrollment_done INTEGER NOT NULL DEFAULT 0,
      last_checked_at BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      FOREIGN KEY (purchase_id) REFERENCES purchases(purchase_id)
    )`,
    `CREATE TABLE IF NOT EXISTS payment_events (
      event_id TEXT PRIMARY KEY,
      provider TEXT NOT NULL,
      event_type TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS payment_audit (
      audit_id TEXT PRIMARY KEY,
      purchase_id TEXT NOT NULL,
      action TEXT NOT NULL,
      actor TEXT NOT NULL,
      details TEXT,
      created_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS payment_refunds (
      refund_key TEXT PRIMARY KEY,
      purchase_id TEXT NOT NULL,
      amount_minor BIGINT NOT NULL,
      created_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS event_reservations (
      reservation_id TEXT PRIMARY KEY,
      event_id TEXT NOT NULL,
      uid TEXT,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      program TEXT,
      created_at BIGINT NOT NULL,
      UNIQUE(event_id, email)
    )`,
    `CREATE TABLE IF NOT EXISTS hub_events (
      event_id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      date_ms BIGINT NOT NULL,
      start_time TEXT,
      end_time TEXT,
      event_type TEXT NOT NULL DEFAULT 'event',
      mentor_id TEXT,
      mentee_id TEXT,
      mentor_name TEXT,
      mentee_name TEXT,
      status INTEGER NOT NULL DEFAULT 0,
      description TEXT,
      mode TEXT NOT NULL DEFAULT 'physical',
      location TEXT,
      meeting_link TEXT,
      participants_json TEXT,
      program TEXT,
      seats INTEGER NOT NULL DEFAULT 0,
      price TEXT,
      is_public INTEGER NOT NULL DEFAULT 1,
      facilitators_json TEXT,
      audience_scope TEXT,
      school_id TEXT,
      track_id TEXT,
      live_notified_at BIGINT,
      created_by TEXT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS track_mentors (
      track_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      display_name TEXT,
      avatar_url TEXT,
      linked_at INTEGER NOT NULL,
      PRIMARY KEY (track_id, uid)
    )`,
    `CREATE TABLE IF NOT EXISTS story_view_receipts (
      story_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      viewed_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL,
      PRIMARY KEY (story_id, uid)
    )`,
    `CREATE TABLE IF NOT EXISTS youtube_channel_connections (
      scope_type TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      channel_title TEXT,
      refresh_token_enc TEXT NOT NULL,
      connected_by TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY (scope_type, scope_id)
    )`,
    `CREATE TABLE IF NOT EXISTS youtube_oauth_states (
      state TEXT PRIMARY KEY,
      uid TEXT NOT NULL,
      scope_type TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS youtube_live_sessions (
      event_id TEXT PRIMARY KEY,
      broadcast_id TEXT NOT NULL,
      stream_id TEXT NOT NULL,
      channel_id TEXT NOT NULL,
      scope_type TEXT NOT NULL,
      scope_id TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS school_classes (
      class_id TEXT PRIMARY KEY,
      school_id TEXT NOT NULL,
      name TEXT NOT NULL,
      grade TEXT NOT NULL,
      stream TEXT NOT NULL DEFAULT '',
      class_teacher_uid TEXT,
      academic_year TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS school_class_learners (
      class_id TEXT NOT NULL,
      school_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      admission_number TEXT,
      kemis_upi TEXT,
      gender TEXT,
      date_of_birth TEXT,
      special_needs INTEGER NOT NULL DEFAULT 0,
      parent_name TEXT,
      parent_phone TEXT,
      parent_email TEXT,
      parent_id_number TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (class_id, uid)
    )`,
    `CREATE TABLE IF NOT EXISTS school_class_register (
      class_id TEXT NOT NULL,
      uid TEXT NOT NULL,
      day TEXT NOT NULL,
      status TEXT NOT NULL,
      marked_by TEXT NOT NULL,
      marked_at INTEGER NOT NULL,
      PRIMARY KEY (class_id, uid, day)
    )`,
  ];
  for (const sql of additiveTables) {
    await dbRun(sql);
  }

  try {
    await dbRun(`
INSERT OR IGNORE INTO track_mentors (track_id, uid, display_name, avatar_url, linked_at)
SELECT track_id, tutor_id, tutor_name, tutor_avatar_url, COALESCE(updated_at, created_at, 0)
FROM tracks
WHERE tutor_id IS NOT NULL AND tutor_id != '' AND tutor_id != 'nelsen-org'
`);
  } catch (err) {
    console.warn(`[lms-db] track_mentors seed: ${err.message}`);
  }

  try {
    await dbRun(`
CREATE TABLE IF NOT EXISTS school_memberships (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  uid TEXT,
  email TEXT,
  role TEXT NOT NULL,
  status TEXT NOT NULL,
  display_name TEXT,
  invite_token TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
)`);
  } catch (err) {
    console.warn(`[lms-db] school_memberships: ${err.message}`);
  }

  // An existing database may have the older table without invite_token.
  // The initial migrations run before this CREATE TABLE on a fresh install;
  // ensure the column exists here too, before its UNIQUE index is built.
  try {
    await dbRun("ALTER TABLE school_memberships ADD COLUMN invite_token TEXT");
  } catch {
    /* already exists */
  }

  try {
    await dbRun(`
CREATE TABLE IF NOT EXISTS school_applications (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  email TEXT,
  display_name TEXT,
  answers_json TEXT,
  document_urls_json TEXT,
  video_url TEXT,
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  decided_by TEXT,
  decided_at INTEGER
)`);
  } catch (err) {
    console.warn(`[lms-db] school_applications: ${err.message}`);
  }

  try {
    await dbRun(`
CREATE TABLE IF NOT EXISTS certificate_exceptions (
  school_id TEXT NOT NULL,
  uid TEXT NOT NULL,
  track_id TEXT NOT NULL,
  email TEXT,
  enabled INTEGER NOT NULL DEFAULT 0,
  granted_by TEXT,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (school_id, uid, track_id)
)`);
  } catch (err) {
    console.warn(`[lms-db] certificate_exceptions: ${err.message}`);
  }

  const indexes = [
    "CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders(uid, track_id, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_payment_events_status ON payment_events(status, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_payment_audit_purchase ON payment_audit(purchase_id, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_media_assets_school ON media_assets(school_id)",
    "CREATE INDEX IF NOT EXISTS idx_media_assets_scope ON media_assets(scope, scope_id)",
    "CREATE INDEX IF NOT EXISTS idx_media_assets_status_created ON media_assets(status, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_media_assets_object_key ON media_assets(object_key)",
    "CREATE INDEX IF NOT EXISTS idx_lessons_media ON lessons(media_id)",
    "CREATE INDEX IF NOT EXISTS idx_school_memberships_uid ON school_memberships(uid)",
    "CREATE INDEX IF NOT EXISTS idx_school_memberships_email ON school_memberships(email)",
    "CREATE INDEX IF NOT EXISTS idx_school_memberships_school ON school_memberships(school_id)",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_school_memberships_token ON school_memberships(invite_token)",
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_school_memberships_uid_school ON school_memberships(school_id, uid) WHERE uid IS NOT NULL AND uid != ''",
    "CREATE INDEX IF NOT EXISTS idx_school_applications_school ON school_applications(school_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_school_applications_uid ON school_applications(uid)",
    "CREATE INDEX IF NOT EXISTS idx_cohorts_school ON cohorts(school_id)",
    "CREATE INDEX IF NOT EXISTS idx_cohort_members_uid ON cohort_members(uid)",
    "CREATE INDEX IF NOT EXISTS idx_cohort_runs_cohort_track ON cohort_track_runs(cohort_id, track_id)",
    "CREATE INDEX IF NOT EXISTS idx_milestones_run_order ON milestones(run_id, sort_order)",
    "CREATE INDEX IF NOT EXISTS idx_story_view_receipts_expiry ON story_view_receipts(expires_at)",
    "CREATE INDEX IF NOT EXISTS idx_youtube_oauth_states_expiry ON youtube_oauth_states(expires_at)",
    "CREATE INDEX IF NOT EXISTS idx_quiz_attempts_uid_lesson ON quiz_attempts(uid, lesson_id)",
    "CREATE INDEX IF NOT EXISTS idx_cohort_quiz_versions_run_lesson ON cohort_quiz_versions(run_id, lesson_id, version)",
    "CREATE INDEX IF NOT EXISTS idx_cohort_quiz_attempts_uid_lesson ON cohort_quiz_attempts(uid, lesson_id)",
    "CREATE INDEX IF NOT EXISTS idx_purchases_uid ON purchases(uid, created_at)",
    "CREATE INDEX IF NOT EXISTS idx_entitlements_track ON entitlements(track_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_event_reservations_event ON event_reservations(event_id)",
    "CREATE INDEX IF NOT EXISTS idx_event_reservations_email ON event_reservations(email)",
    "CREATE INDEX IF NOT EXISTS idx_event_reservations_uid ON event_reservations(uid)",
    "CREATE INDEX IF NOT EXISTS idx_hub_events_date ON hub_events(date_ms)",
    "CREATE INDEX IF NOT EXISTS idx_hub_events_public ON hub_events(is_public, date_ms)",
    "CREATE INDEX IF NOT EXISTS idx_school_classes_school ON school_classes(school_id, status)",
    "CREATE INDEX IF NOT EXISTS idx_school_classes_teacher ON school_classes(school_id, class_teacher_uid)",
    "CREATE INDEX IF NOT EXISTS idx_school_class_learners_school ON school_class_learners(school_id, uid, status)",
    "CREATE INDEX IF NOT EXISTS idx_school_class_register_day ON school_class_register(class_id, day)",
  ];
  for (const sql of indexes) {
    try {
      await dbRun(sql);
    } catch (err) {
      console.warn(`[lms-db] index skipped: ${err.message}`);
    }
  }

  try {
    await dbRun(
      `UPDATE media_assets SET storage_driver = 'local' WHERE storage_driver IS NULL OR storage_driver = ''`,
    );
    await dbRun(
      `UPDATE media_assets SET scope = 'misc' WHERE scope IS NULL OR scope = ''`,
    );
  } catch {
    /* fresh DB */
  }
  const now = Date.now();
  const existing = await dbGet(
    "SELECT school_id FROM schools WHERE school_id = ?",
    ["nelsen-digital"],
  );
  if (!existing) {
    await dbRun(
      "INSERT INTO schools (school_id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
      ["nelsen-digital", "Nelsen Digital School", now, now],
    );
  }
  try {
    await dbRun(
      `UPDATE tracks SET school_id = 'nelsen-digital' WHERE school_id IS NULL OR school_id = ''`,
    );
  } catch {
    /* ignore */
  }
}

async function initPostgres(databaseUrl) {
  pgPool = new pg.Pool({ connectionString: databaseUrl });
  await pgPool.query(PG_SCHEMA);
  engine = "postgres";
  await ensureMigrations();
}

async function initSqlite() {
  const configuredDataDir = process.env.LMS_DATA_DIR?.trim();
  // Resolve relative overrides from the API root, not process.cwd(). Admin
  // scripts are often launched from api/scripts; using cwd would silently
  // create/update a second scripts/data/lms.sqlite instead of the live DB.
  const dataDir = configuredDataDir
    ? path.resolve(ROOT, configuredDataDir)
    : path.join(ROOT, "data");
  ensureDir(dataDir);
  sqlitePath = path.join(dataDir, "lms.sqlite");

  const SQL = await initSqlJs({
    locateFile: (file) => path.join(sqlJsDist, file),
  });
  sqlEngine = SQL;

  const started = Date.now();
  while (!tryAcquireSqliteLock()) await waitForSqliteLock(started);
  try {
    if (fs.existsSync(sqlitePath)) {
      const { data, version } = readSqliteFile();
      sqlite = new SQL.Database(data);
      sqliteVersion = version;
    } else {
      // If a prior dataset was backed up, absence of its live file is an
      // incident, NOT permission to silently reinitialize the entire LMS.
      const backupDir = path.join(dataDir, "backups");
      const hasPriorBackup = fs.existsSync(backupDir) &&
        fs.readdirSync(backupDir).some((name) => /^lms-.*\.sqlite$/.test(name));
      if (hasPriorBackup || process.env.LMS_REQUIRE_EXISTING_DB === "1") {
        throw new Error(
          "LMS SQLite file is missing; refusing to create a new database while existing data is expected",
        );
      }
      sqlite = new SQL.Database();
    }
    sqlite.run("PRAGMA foreign_keys = ON;");
    sqlite.exec(SQLITE_SCHEMA);
    persistSqlite();
    engine = "sqlite";
  } finally {
    releaseSqliteLock();
  }
  await ensureMigrations();
}

/**
 * Initialize the configured primary store.
 * CRITICAL: never silently switch to an empty SQLite database when a
 * configured PostgreSQL server is down; that masks an outage as data loss.
 */
export async function initLmsDb() {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    try {
      await initPostgres(databaseUrl);
      console.log(`[lms-db] primary=postgres (DATABASE_URL)`);
      return engine;
    } catch (err) {
      console.error(`[lms-db] PostgreSQL startup failed: ${err.message}`);
      if (pgPool) {
        await pgPool.end().catch(() => {});
        pgPool = null;
      }
      throw new Error(
        "DATABASE_URL is configured but PostgreSQL is unavailable; refusing SQLite fallback",
        { cause: err },
      );
    }
  }
  await initSqlite();
  console.log(`[lms-db] primary=sqlite(sql.js) path=${sqlitePath}`);
  return engine;
}

export function getPrimaryEngine() {
  return engine;
}

export function isDbReady() {
  return engine === "sqlite" ? !!sqlite : !!pgPool;
}

function sqliteGet(sql, params = []) {
  const stmt = sqlite.prepare(sql);
  stmt.bind(params);
  let row = null;
  if (stmt.step()) {
    row = stmt.getAsObject();
  }
  stmt.free();
  return row;
}

function sqliteAll(sql, params = []) {
  const stmt = sqlite.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

const transactionContext = new AsyncLocalStorage();
let activeSqliteTx = null;

function sqliteBlocked() {
  return activeSqliteTx && transactionContext.getStore() !== activeSqliteTx;
}

function currentPgTransaction() {
  const ctx = transactionContext.getStore();
  return ctx?.active && ctx.client ? ctx.client : null;
}

/** Run a SELECT that returns one row or null */
export async function dbGet(sql, params = []) {
  if (engine === "sqlite") {
    while (sqliteBlocked()) await activeSqliteTx.done;
    if (!activeSqliteTx) refreshSqlite();
    return sqliteGet(sql, params);
  }
  const res = await (currentPgTransaction() || pgPool).query(toPg(sql), params);
  return res.rows[0] ?? null;
}

/** Run a SELECT that returns many rows */
export async function dbAll(sql, params = []) {
  if (engine === "sqlite") {
    while (sqliteBlocked()) await activeSqliteTx.done;
    if (!activeSqliteTx) refreshSqlite();
    return sqliteAll(sql, params);
  }
  const res = await (currentPgTransaction() || pgPool).query(toPg(sql), params);
  return res.rows;
}

/** Run INSERT/UPDATE/DELETE */
export async function dbRun(sql, params = []) {
  if (engine === "sqlite") {
    const started = Date.now();
    for (;;) {
      while (sqliteBlocked()) await activeSqliteTx.done;
      if (activeSqliteTx) {
        sqlite.run(sql, params);
        return { changes: sqlite.getRowsModified() };
      }
      if (tryAcquireSqliteLock()) break;
      await waitForSqliteLock(started);
    }
    try {
      refreshSqlite();
      sqlite.run(sql, params);
      const changes = sqlite.getRowsModified();
      persistSqlite();
      return { changes };
    } finally {
      releaseSqliteLock();
    }
  }
  return (currentPgTransaction() || pgPool).query(toPg(sql), params);
}

/**
 * Atomic, serialized transaction for financial state changes.
 * PostgreSQL uses a transaction-scoped advisory lock across API instances.
 * Do not perform external network requests inside the callback.
 */
export async function dbTransaction(fn) {
  const existing = transactionContext.getStore();
  if (existing?.active) return fn();

  if (engine === "sqlite") {
    const started = Date.now();
    for (;;) {
      while (activeSqliteTx) await activeSqliteTx.done;
      if (tryAcquireSqliteLock()) break;
      await waitForSqliteLock(started);
    }
    let release;
    const ctx = { active: true, done: new Promise((resolve) => { release = resolve; }) };
    activeSqliteTx = ctx;
    try {
      refreshSqlite();
      sqlite.run("BEGIN");
      const result = await transactionContext.run(ctx, fn);
      sqlite.run("COMMIT");
      persistSqlite();
      return result;
    } catch (err) {
      try { sqlite.run("ROLLBACK"); } catch { /* already committed or not started */ }
      throw err;
    } finally {
      ctx.active = false;
      activeSqliteTx = null;
      try {
        releaseSqliteLock();
      } finally {
        release();
      }
    }
  }

  const client = await pgPool.connect();
  const ctx = { active: true, client };
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(78451231)");
    const result = await transactionContext.run(ctx, fn);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    ctx.active = false;
    client.release();
  }
}

/** Convert ? placeholders to $1, $2 for Postgres */
function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

export async function checkPrimaryHealth() {
  try {
    await dbGet("SELECT 1 AS ok");
    return { ok: true, engine };
  } catch (err) {
    return { ok: false, engine, error: err.message };
  }
}
