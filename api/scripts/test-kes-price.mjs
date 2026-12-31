import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-kes-price-"));
process.env.LMS_DATA_DIR = folder;
delete process.env.DATABASE_URL;
process.env.NODE_ENV = "test";

const mock = path.join(folder, "firebase.mjs");
fs.writeFileSync(
  mock,
  `const database = () => ({
  ref: () => ({
    update: async () => {},
    set: async () => {},
    once: async () => ({ exists: () => false, val: () => null }),
    get: async () => ({ exists: () => false, val: () => null }),
  }),
});
database.ServerValue = { TIMESTAMP: 0 };
export default {
  auth: () => ({ getUser: async () => ({ uid: "admin" }) }),
  firestore: () => ({ collection: () => ({ doc: () => ({ get: async () => ({ exists: false, data: () => null }) }) }) }),
  database,
  messaging: () => ({ send: async () => "ok" }),
};
`,
);
const mockUrl = pathToFileURL(mock).href;

register(
  "data:text/javascript," +
    encodeURIComponent(`
const mockUrl = ${JSON.stringify(mockUrl)};
export async function resolve(specifier, context, next) {
  const result = await next(specifier, context);
  if (result.url && result.url.endsWith("/src/config/firebase.js")) {
    return { url: mockUrl, shortCircuit: true };
  }
  return result;
}
`),
  import.meta.url,
);

const { initLmsDb, dbGet, dbRun } = await import("../src/db/lmsDb.js");
const { setTrackPricing } = await import("../src/services/lmsLearningCommerceService.js");

await initLmsDb();
const now = Date.now();
await dbRun(
  `INSERT INTO users_mirror (uid, email, display_name, created_at, updated_at, active_school_id)
   VALUES ('admin', 'admin@example.com', 'Admin', ?, ?, 'nelsen-digital')`,
  [now, now],
);
await dbRun(
  `INSERT INTO roles (uid, role, updated_at) VALUES ('admin', 'SchoolAdmin', ?)`,
  [now],
);
await dbRun(
  `INSERT INTO tracks (track_id, school_id, title, created_at, updated_at)
   VALUES ('course', 'nelsen-digital', 'Course', ?, ?)`,
  [now, now],
);
await dbRun(
  `INSERT INTO school_memberships (id, school_id, uid, email, role, status, created_at, updated_at)
   VALUES ('m1', 'nelsen-digital', 'admin', 'admin@example.com', 'SchoolAdmin', 'active', ?, ?)`,
  [now, now],
);

test("KES prices must be whole shillings", async () => {
  await assert.rejects(
    () => setTrackPricing("admin", "nelsen-digital", "course", { amountMinor: 15050, currency: "KES" }),
    /whole shillings/,
  );
  const saved = await setTrackPricing("admin", "nelsen-digital", "course", {
    amountMinor: 150000,
    currency: "KES",
  });
  assert.equal(saved.data.price.amountMinor, 150000);
  const usd = await setTrackPricing("admin", "nelsen-digital", "course", {
    amountMinor: 1999,
    currency: "USD",
  });
  assert.equal(usd.data.price.amountMinor, 1999);
  const defaulted = await setTrackPricing("admin", "nelsen-digital", "course", {
    amountMinor: 200000,
  });
  assert.equal(defaulted.data.price.currency, "KES");
  assert.equal(defaulted.data.price.amountMinor, 200000);
  const row = await dbGet("SELECT amount_minor, currency FROM track_pricing WHERE track_id = ?", ["course"]);
  assert.equal(Number(row.amount_minor), 200000);
  assert.equal(row.currency, "KES");
});
