import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import initSqlJs from "sql.js";

const apiRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const script = path.join(apiRoot, "scripts", "lms-create-school.mjs");

test("create-school CLI creates schools and assigns admins without duplicates", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-create-school-"));
  try {
    const preload = path.join(folder, "mock-firebase.mjs");
    fs.writeFileSync(
      preload,
      `
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(\`
export async function resolve(specifier, context, next) {
  const result = await next(specifier, context);
  if (result.url.endsWith("/src/config/firebase.js")) {
    return { url: process.env.MOCK_FIREBASE_URL, shortCircuit: true };
  }
  return result;
}
\`), { parentURL: import.meta.url });
`,
    );
    const mock = path.join(folder, "firebase.mjs");
    fs.writeFileSync(
      mock,
      `
const users = {
  "admin@example.com": { uid: "admin-user", email: "admin@example.com", displayName: "Admin User" },
  "super@example.com": { uid: "super-user", email: "super@example.com", displayName: "Super User" },
  "disabled@example.com": { uid: "disabled-user", email: "disabled@example.com", disabled: true },
};
const database = () => ({
  ref: () => ({
    update: async () => {},
    set: async () => {},
    once: async () => ({ exists: () => false, val: () => null }),
    get: async () => ({ exists: false, val: () => null }),
  }),
});
database.ServerValue = { TIMESTAMP: 0 };
export default {
  auth: () => ({
    getUserByEmail: async (email) => {
      if (!users[email]) throw new Error("User not found");
      return users[email];
    },
    getUser: async (uid) => Object.values(users).find((u) => u.uid === uid),
  }),
  database,
  firestore: () => ({
    collection: () => ({
      where: () => ({ get: async () => ({ docs: [] }) }),
      doc: () => ({ exists: false }),
    }),
    runTransaction: async (fn) => fn({ get: async () => ({ exists: false }) }),
  }),
};
`,
    );

    const env = {
      PATH: process.env.PATH,
      HOME: folder,
      LMS_DATA_DIR: folder,
      DATABASE_URL: "",
      REDIS_URL: "",
      FIREBASE_SERVICE_ACCOUNT_PATH: path.join(folder, "missing.json"),
      MOCK_FIREBASE_URL: pathToFileURL(mock).href,
    };
    const run = (args, options = {}) =>
      spawnSync(
        process.execPath,
        [...(options.mock ? ["--import", pathToFileURL(preload).href] : []), script, ...args],
        { cwd: os.tmpdir(), env, input: options.input || "", encoding: "utf8", timeout: 15000 },
      );
    const ok = (result) => assert.equal(result.status, 0, result.stdout + result.stderr);
    const fails = (result, pattern) => {
      assert.equal(result.status, 1, result.stdout + result.stderr);
      assert.match(result.stderr, pattern);
    };

    const SQL = await initSqlJs();
    const read = (sql) => {
      const db = new SQL.Database(fs.readFileSync(path.join(folder, "lms.sqlite")));
      try {
        return db.exec(sql)[0]?.values || [];
      } finally {
        db.close();
      }
    };

    ok(run(["--help"]));
    assert.equal(fs.existsSync(path.join(folder, "lms.sqlite")), false);

    ok(run(["Sunrise Academy"]));
    ok(run([], { input: "École Interactive\n\n\n" }));
    ok(run(["Custom School", "custom-school"]));
    fails(run(["sunrise academy"]), /already exists/);
    fails(run(["Another School", "custom-school"]), /already exists/);
    fails(run(["Invalid", "bad/id"]), /School ID must/);
    fails(run(["Invalid", "catalog"]), /reserved/);
    fails(run(["   "]), /School name required/);
    fails(run(["Bad Email", "bad-email", "not-an-email"]), /Invalid admin email/);
    fails(run([], { input: "Cancelled School\n" }), /Input ended/);
    fails(run(["Missing Admin", "missing@example.com"], { mock: true }), /Cannot use admin/);
    fails(run(["Disabled Admin", "disabled@example.com"], { mock: true }), /disabled/);

    {
      const file = path.join(folder, "lms.sqlite");
      const db = new SQL.Database(fs.readFileSync(file));
      db.run(
        `INSERT INTO users_mirror (uid, email, display_name, created_at, updated_at)
         VALUES ('super-user', 'super@example.com', 'Super User', 1, 1)`,
      );
      db.run("INSERT INTO roles (uid, role, updated_at) VALUES ('super-user', 'SuperAdmin', 1)");
      fs.writeFileSync(file, db.export());
      db.close();
    }

    ok(run(["Admin School", "school-admin", "admin@example.com, super@example.com"], { mock: true }));

    assert.deepEqual(
      read("SELECT school_id, name FROM schools WHERE school_id != 'nelsen-digital' ORDER BY school_id"),
      [
        ["custom-school", "Custom School"],
        ["school-admin", "Admin School"],
        ["school-ecole-interactive", "École Interactive"],
        ["school-sunrise-academy", "Sunrise Academy"],
      ],
    );
    assert.deepEqual(
      read("SELECT uid, school_id, role, status FROM school_memberships ORDER BY uid"),
      [
        ["admin-user", "school-admin", "SchoolAdmin", "active"],
        ["super-user", "school-admin", "SchoolAdmin", "active"],
      ],
    );
    assert.deepEqual(read("SELECT uid, role FROM roles ORDER BY uid"), [
      ["admin-user", "SchoolAdmin"],
      ["super-user", "SuperAdmin"],
    ]);
    assert.deepEqual(
      read("SELECT uid, active_school_id FROM users_mirror ORDER BY uid"),
      [
        ["admin-user", "school-admin"],
        ["super-user", "school-admin"],
      ],
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
