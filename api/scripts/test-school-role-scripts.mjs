import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-role-scripts-"));
process.env.LMS_DATA_DIR = folder;
delete process.env.DATABASE_URL;
process.env.NODE_ENV = "test";

const mock = path.join(folder, "firebase.mjs");
fs.writeFileSync(
  mock,
  `const database = () => ({
    ref: () => ({
      set: async () => {},
      update: async () => {},
      once: async () => ({ exists: () => false, val: () => null }),
    }),
  });
  database.ServerValue = { TIMESTAMP: 1 };
  export default {
    auth: () => ({ getUser: async () => ({ uid: "chris", email: "chris@example.com" }) }),
    database,
  };`,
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

const { initLmsDb, dbRun, dbGet, dbAll } = await import("../src/db/lmsDb.js");
const { applySchoolRoleChange } = await import("../src/services/lmsRoleAuthority.js");
const { transferUserToSchool } = await import("../src/services/lmsSchoolTransfer.js");

await initLmsDb();
const now = Date.now();
await dbRun(
  `INSERT INTO schools (school_id, name, created_at, updated_at) VALUES
   ('school-a', 'School A', ?, ?), ('school-b', 'School B', ?, ?)`,
  [now, now, now, now],
);
await dbRun(
  `INSERT INTO users_mirror (uid, email, display_name, school_id, active_school_id, created_at, updated_at)
   VALUES ('chris', 'chris@example.com', 'Chris', 'school-a', 'school-a', ?, ?)`,
  [now, now],
);
await dbRun(`INSERT INTO roles (uid, role, updated_at) VALUES ('chris', 'Mentee', ?)`, [now]);
for (const [id, school] of [["m-a", "school-a"], ["m-b", "school-b"]]) {
  await dbRun(
    `INSERT INTO school_memberships (id, school_id, uid, email, role, status, created_at, updated_at)
     VALUES (?, ?, 'chris', 'chris@example.com', 'Mentee', 'active', ?, ?)`,
    [id, school, now, now],
  );
}

test("role script updates one school and leaves the other school unchanged", async () => {
  const changed = await applySchoolRoleChange("chris", "Mentor", "school-b");
  assert.equal(changed.schoolRole, "Mentor");
  assert.equal(changed.activeSchoolRole, "Mentee");
  const rows = await dbAll(
    "SELECT school_id, role FROM school_memberships WHERE uid = 'chris' ORDER BY school_id",
  );
  assert.deepEqual(rows, [
    { school_id: "school-a", role: "Mentee" },
    { school_id: "school-b", role: "Mentor" },
  ]);
  assert.equal((await dbGet("SELECT role FROM roles WHERE uid = 'chris'")).role, "Mentee");
});

test("role script refuses a school where the person has no active membership", async () => {
  await assert.rejects(
    () => applySchoolRoleChange("chris", "SchoolAdmin", "missing-school"),
    /No active membership/,
  );
});

test("changing school sets the destination role and its mirror", async () => {
  const result = await transferUserToSchool({
    uid: "chris",
    email: "chris@example.com",
    displayName: "Chris",
    schoolId: "school-b",
    role: "SchoolAdmin",
  });
  assert.equal(result.globalRole, "SchoolAdmin");
  assert.deepEqual(
    await dbAll("SELECT school_id, role, status FROM school_memberships WHERE uid = 'chris'"),
    [{ school_id: "school-b", role: "SchoolAdmin", status: "active" }],
  );
  assert.equal((await dbGet("SELECT role FROM roles WHERE uid = 'chris'")).role, "SchoolAdmin");
});

test("changing school rejects a platform role", async () => {
  await assert.rejects(
    () => transferUserToSchool({
      uid: "chris",
      email: "chris@example.com",
      schoolId: "school-b",
      role: "SuperAdmin",
    }),
    /School role must be/,
  );
});
