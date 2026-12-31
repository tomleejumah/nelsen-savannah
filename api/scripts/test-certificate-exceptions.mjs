import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-cert-exception-"));
process.env.LMS_DATA_DIR = folder;
delete process.env.DATABASE_URL;
process.env.NODE_ENV = "test";

const mock = path.join(folder, "firebase.mjs");
fs.writeFileSync(
  mock,
  `const database = () => ({
    ref: () => ({ set: async () => {}, update: async () => {} }),
  });
  database.ServerValue = { TIMESTAMP: 1 };
  export default { auth: () => ({}), database };`,
);
register(
  "data:text/javascript," +
    encodeURIComponent(`
const mockUrl = ${JSON.stringify(pathToFileURL(mock).href)};
export async function resolve(specifier, context, next) {
  if (specifier.endsWith("/config/firebase.js")) return { url: mockUrl, shortCircuit: true };
  return next(specifier, context);
}
`),
);

const { initLmsDb, dbRun } = await import("../src/db/lmsDb.js");
const { listMyCertificates, getMyCertificatePdf } = await import(
  "../src/services/lmsCertificateService.js"
);
const { setCertificateException } = await import(
  "../src/services/lmsCertificateExceptionService.js"
);

await initLmsDb();
const now = Date.now();
await dbRun(
  `INSERT OR IGNORE INTO schools (school_id, name, created_at, updated_at) VALUES ('nelsen-digital', 'Nelsen', ?, ?)`,
  [now, now],
);
await dbRun(
  `INSERT INTO users_mirror (uid, email, display_name, school_id, active_school_id, created_at, updated_at)
   VALUES ('admin', 'admin@example.com', 'Admin', 'nelsen-digital', 'nelsen-digital', ?, ?),
          ('learner', 'learner@example.com', 'Learner', 'nelsen-digital', 'nelsen-digital', ?, ?)`,
  [now, now, now, now],
);
await dbRun(`INSERT INTO roles (uid, role, updated_at) VALUES ('admin', 'SchoolAdmin', ?), ('learner', 'Mentee', ?)`, [now, now]);
await dbRun(
  `INSERT INTO school_memberships (id, school_id, uid, email, role, status, created_at, updated_at)
   VALUES ('m-admin', 'nelsen-digital', 'admin', 'admin@example.com', 'SchoolAdmin', 'active', ?, ?),
          ('m-learner', 'nelsen-digital', 'learner', 'learner@example.com', 'Mentee', 'active', ?, ?)`,
  [now, now, now, now],
);
await dbRun(
  `INSERT INTO tracks (track_id, title, school_id, created_at, updated_at)
   VALUES ('course-1', 'Course One', 'nelsen-digital', ?, ?)`,
  [now, now],
);
await dbRun(
  `INSERT INTO modules (module_id, track_id, title, created_at, updated_at)
   VALUES ('module-1', 'course-1', 'Module', ?, ?)`,
  [now, now],
);
await dbRun(
  `INSERT INTO lessons (lesson_id, module_id, track_id, title, type, has_quiz, created_at, updated_at)
   VALUES ('lesson-1', 'module-1', 'course-1', 'Lesson', 'quiz', 1, ?, ?)`,
  [now, now],
);
await dbRun(
  `INSERT INTO enrollments (uid, track_id, status, enrolled_at, last_active_at, school_id)
   VALUES ('learner', 'course-1', 'active', ?, ?, 'nelsen-digital')`,
  [now, now],
);
await dbRun(
  `INSERT OR IGNORE INTO quizzes (quiz_id, lesson_id, current_version, created_at, updated_at)
   VALUES ('quiz-1', 'lesson-1', 1, ?, ?)`,
  [now, now],
);
await dbRun(
  `INSERT INTO quiz_attempts
    (attempt_id, quiz_id, quiz_version, lesson_id, uid, selected_option_id, score, passed, submitted_at)
   VALUES ('attempt-1', 'quiz-1', 1, 'lesson-1', 'learner', 'a', 62, 0, ?)`,
  [now],
);

test("a below-pass student cannot download a certificate until the school admin enables it", async () => {
  await assert.rejects(() => getMyCertificatePdf("learner", "course-1"), /locked|not found/i);
  const listed = await listMyCertificates("learner");
  assert.equal(listed.data.certificates.length, 0);

  const enabled = await setCertificateException("admin", "nelsen-digital", {
    email: "learner@example.com",
    trackId: "course-1",
    enabled: true,
  });
  assert.equal(enabled.data.enabled, true);
  assert.equal(enabled.data.certificateIssued, true);

  const after = await listMyCertificates("learner");
  assert.equal(after.data.certificates.length, 1);
  assert.equal(after.data.certificates[0].overallScore, 62);
  const pdf = await getMyCertificatePdf("learner", "course-1");
  assert.ok(pdf.pdf.length > 100);

  await setCertificateException("admin", "nelsen-digital", {
    email: "learner@example.com",
    trackId: "course-1",
    enabled: false,
  });
  const locked = await listMyCertificates("learner");
  assert.equal(locked.data.certificates.length, 0);
});
