import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-role-reconcile-"));
process.env.LMS_DATA_DIR = folder;
delete process.env.DATABASE_URL;
process.env.NODE_ENV = "test";

const mock = path.join(folder, "firebase.mjs");
fs.writeFileSync(
  mock,
  `export default {
    auth: () => ({ getUser: async () => ({ uid: "chris", email: "chris@example.com" }) }),
    database: () => ({
      ref: () => ({
        set: async () => {},
        update: async () => {},
        once: async () => ({ exists: () => false, val: () => null }),
      }),
      ServerValue: { TIMESTAMP: 0 },
    }),
  };
  export const credential = { cert: () => ({}) };
  `,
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

const { initLmsDb, dbRun, dbGet } = await import("../src/db/lmsDb.js");
const { reconcileActiveSchoolRole, loadEffectiveRole } = await import(
  "../src/services/lmsRoleAuthority.js"
);

await initLmsDb();
const now = Date.now();
await dbRun(
  `INSERT INTO users_mirror (uid, email, display_name, school_id, active_school_id, created_at, updated_at)
   VALUES ('chris', 'chris@example.com', 'Chris', 'nelsen-digital', 'nelsen-digital', ?, ?)`,
  [now, now],
);
await dbRun(`INSERT INTO roles (uid, role, updated_at) VALUES ('chris', 'Mentor', ?)`, [now]);
await dbRun(
  `INSERT INTO school_memberships (id, school_id, uid, email, role, status, created_at, updated_at)
   VALUES ('m1', 'nelsen-digital', 'chris', 'chris@example.com', 'Mentee', 'active', ?, ?)`,
  [now, now],
);
await dbRun(
  `INSERT INTO schools (school_id, name, created_at, updated_at) VALUES ('school-b', 'School B', ?, ?)`,
  [now, now],
);
await dbRun(
  `INSERT INTO school_memberships (id, school_id, uid, email, role, status, created_at, updated_at)
   VALUES ('m2', 'school-b', 'chris', 'chris@example.com', 'SchoolAdmin', 'active', ?, ?)`,
  [now, now],
);

test("active school membership wins over a drifted global role", async () => {
  assert.equal(await loadEffectiveRole("chris"), "Mentee");
  assert.equal(await reconcileActiveSchoolRole("chris"), "Mentee");
  const row = await dbGet("SELECT role FROM roles WHERE uid = 'chris'");
  assert.equal(row.role, "Mentee");
  const other = await dbGet(
    "SELECT role FROM school_memberships WHERE uid = 'chris' AND school_id = 'school-b'",
  );
  assert.equal(other.role, "SchoolAdmin");
});

test("switching school changes the effective role and leaves the other school alone", async () => {
  await dbRun(
    "UPDATE users_mirror SET active_school_id = 'school-b', school_id = 'school-b' WHERE uid = 'chris'",
  );
  assert.equal(await reconcileActiveSchoolRole("chris"), "SchoolAdmin");
  const home = await dbGet(
    "SELECT role FROM school_memberships WHERE uid = 'chris' AND school_id = 'nelsen-digital'",
  );
  assert.equal(home.role, "Mentee");
});
