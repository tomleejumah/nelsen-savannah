import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { register } from "node:module";
import { pathToFileURL } from "node:url";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-assistant-"));
process.env.LMS_DATA_DIR = folder;
delete process.env.DATABASE_URL;
process.env.NODE_ENV = "test";
process.env.ASSISTANT_TEST_REPLY = "Practice the idea, then try the question again.";
process.env.ASSISTANT_MODEL = "gemini-3.5-flash-lite";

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
  auth: () => ({ getUser: async () => ({ uid: "learner" }) }),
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
  if (specifier.endsWith("/config/firebase.js") || specifier.endsWith("/config/firebase.js".replaceAll("/", "\\\\"))) {
    return { url: mockUrl, shortCircuit: true };
  }
  return next(specifier, context);
}
`),
);

const { initLmsDb, dbRun } = await import("../src/db/lmsDb.js");
const {
  chatWithAssistant,
  getAssistantConfig,
  resolveAssistantModel,
  scrubAssistantText,
  updateAssistantSettings,
} = await import("../src/services/lmsAssistantService.js");

await initLmsDb();
const now = Date.now();
await dbRun(
  `INSERT INTO users_mirror (uid, email, display_name, school_id, active_school_id, created_at, updated_at)
   VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ["learner", "learner@example.com", "Learner", "nelsen-digital", "nelsen-digital", now, now],
);
await dbRun(`INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)`, [
  "learner",
  "Mentee",
  Date.now(),
]);
await dbRun(`INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)`, [
  "admin",
  "SuperAdmin",
  Date.now(),
]);
await dbRun(
  `INSERT INTO users_mirror (uid, email, display_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
  ["admin", "admin@example.com", "Admin", now, now],
);

test("assistant model falls back when the requested model is unknown", () => {
  assert.equal(resolveAssistantModel("not-a-model"), "gemini-3.5-flash-lite");
  assert.equal(resolveAssistantModel("gemini-3.1-flash-lite"), "gemini-3.1-flash-lite");
});

test("assistant scrub removes email and phone before the model sees them", () => {
  const cleaned = scrubAssistantText("Call me on +254 712 345 678 or learner@example.com");
  assert.equal(cleaned.includes("learner@example.com"), false);
  assert.equal(cleaned.includes("712"), false);
  assert.match(cleaned, /\[email\]/);
  assert.match(cleaned, /\[phone\]/);
});

test("assistant chat stores a reply and hides the model from the client config", async () => {
  const config = await getAssistantConfig();
  assert.equal(config.data.name, "Nelsen assistant");
  assert.equal(config.data.enabled, true);
  assert.equal("model" in config.data, false);

  const result = await chatWithAssistant(
    { uid: "learner", email: "learner@example.com", displayName: "Learner" },
    { message: "Help me revise fractions", screen: "learning" },
  );
  assert.equal(result.data.reply, "Practice the idea, then try the question again.");
});

test("only a platform admin can switch the assistant model", async () => {
  await assert.rejects(
    () => updateAssistantSettings("learner", { model: "gemini-3.1-flash-lite" }),
    /platform admin/,
  );
  await updateAssistantSettings("admin", { model: "gemini-3.1-flash-lite" });
  const config = await getAssistantConfig();
  assert.equal(config.data.enabled, true);
});
