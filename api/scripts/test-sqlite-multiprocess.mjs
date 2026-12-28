import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const api = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dbUrl = pathToFileURL(path.join(api, "src/db/lmsDb.js")).href;

test("API and separate processes preserve and immediately read each other's SQLite writes", async () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-multiprocess-"));
  process.env.LMS_DATA_DIR = folder;
  process.env.DATABASE_URL = "";
  process.env.REDIS_URL = "";
  const env = { ...process.env };
  const db = await import(dbUrl);

  const child = (code) =>
    new Promise((resolve, reject) => {
      const p = spawn(process.execPath, ["--input-type=module", "-e", `
        const db = await import(${JSON.stringify(dbUrl)});
        await db.initLmsDb();
        ${code}
        process.exit(0);
      `], { env, stdio: ["ignore", "pipe", "pipe"] });
      let out = "";
      p.stdout.on("data", (d) => (out += d));
      p.stderr.on("data", (d) => (out += d));
      p.on("error", reject);
      p.on("close", (status) => status === 0 ? resolve(out) : reject(new Error(out)));
    });

  try {
    await db.initLmsDb();
    const created = spawnSync(
      process.execPath,
      [path.join(api, "scripts/lms-create-school.mjs"), "Live School", "live-school"],
      { env, encoding: "utf8" },
    );
    assert.equal(created.status, 0, created.stdout + created.stderr);
    assert.equal(
      (await db.dbGet("SELECT name FROM schools WHERE school_id = ?", ["live-school"]))?.name,
      "Live School",
    );

    await db.dbRun("UPDATE schools SET name = ? WHERE school_id = ?", ["Renamed", "live-school"]);
    await child(`
      const row = await db.dbGet("SELECT name FROM schools WHERE school_id = 'live-school'");
      if (row?.name !== "Renamed") throw new Error("Child did not see API write");
    `);

    await Promise.all([
      child(`
        for (let i = 0; i < 8; i++) {
          await db.dbRun("INSERT INTO schools (school_id,name,created_at,updated_at) VALUES (?,?,1,1)", ["child-"+i,"Child "+i]);
        }
      `),
      (async () => {
        for (let i = 0; i < 8; i++) {
          await db.dbTransaction(async () => {
            await db.dbRun(
              "INSERT INTO schools (school_id,name,created_at,updated_at) VALUES (?,?,1,1)",
              [`parent-${i}`, `Parent ${i}`],
            );
            await new Promise((r) => setTimeout(r, 5));
          });
        }
      })(),
    ]);
    const rows = await db.dbAll("SELECT school_id FROM schools");
    assert.equal(rows.length, 18);

    await assert.rejects(db.dbTransaction(async () => {
      await db.dbRun("DELETE FROM schools WHERE school_id = 'live-school'");
      throw new Error("rollback");
    }), /rollback/);
    assert.ok(await db.dbGet("SELECT 1 AS ok FROM schools WHERE school_id = 'live-school'"));
    assert.equal(fs.existsSync(path.join(folder, "lms.sqlite.lock")), false);

    // A lock left behind by a terminated process must not block later writes.
    const dead = spawnSync(process.execPath, ["-e", ""]);
    fs.writeFileSync(path.join(folder, "lms.sqlite.lock"), `${dead.pid}:stale`);
    await db.dbRun("UPDATE schools SET name = 'Recovered' WHERE school_id = 'live-school'");
    assert.equal(
      (await db.dbGet("SELECT name FROM schools WHERE school_id = 'live-school'")).name,
      "Recovered",
    );
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});
