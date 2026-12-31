/**
 * School assistant. The model name lives on the server so a model switch
 * does not require an Android or web release.
 */

import crypto from "node:crypto";
import { dbAll, dbGet, dbRun, getPrimaryEngine } from "../db/lmsDb.js";
import { getMe } from "./lmsMeService.js";
import { isSuperAdmin, normalizeRole } from "../constants/lmsRoles.js";

const DEFAULT_MODEL = "gemini-3.5-flash-lite";
const ALLOWED_MODELS = new Set([
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
  "gemini-3.8-flash",
  "gemini-2.5-flash-lite",
]);
const DAILY_CAP = Number(process.env.ASSISTANT_DAILY_CAP || 40);
const HISTORY_LIMIT = 12;

let schemaReady = null;

export function allowedAssistantModels() {
  return [...ALLOWED_MODELS];
}

export function resolveAssistantModel(requested) {
  const candidate = String(requested || process.env.ASSISTANT_MODEL || DEFAULT_MODEL).trim();
  return ALLOWED_MODELS.has(candidate) ? candidate : DEFAULT_MODEL;
}

export function scrubAssistantText(text) {
  return String(text || "")
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[email]")
    .replace(/\+?\d[\d\s().-]{7,}\d/g, "[phone]")
    .trim();
}

export function assistantRolePrompt(role) {
  const normalized = normalizeRole(role);
  if (normalized === "Mentor") {
    return "You help a teacher or mentor. Explain lessons, suggest quiz questions, and draft lesson notes. A draft is never the official school record until the teacher saves it. Point teachers to Classes for the daily register. Lesson-plan records are not in the product yet, so say that when asked to file one.";
  }
  if (normalized === "SchoolAdmin") {
    return "You help a school admin use Nelsen: courses, prices, mentors, students, classes, the daily register, and the school dashboard. Do not reveal another school's data. CBC report cards and parent portals are not built yet; say so and point to what exists.";
  }
  if (normalized === "SuperAdmin") {
    return "You help a platform admin. Explain Nelsen setup, schools, and payments. Do not invent learner records.";
  }
  return "You help a learner. Explain the current course in English or Kiswahili, quiz them, and point them to their courses or a mentor. Do not complete graded work for them. If they ask for exam answers, help them learn the idea instead.";
}

function assistantError(message, status = 400) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function ensureSchema() {
  if (!schemaReady) {
    schemaReady = (async () => {
      await dbRun(`CREATE TABLE IF NOT EXISTS assistant_settings (
        id TEXT PRIMARY KEY,
        model TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        updated_at INTEGER NOT NULL,
        updated_by TEXT
      )`);
      await dbRun(`CREATE TABLE IF NOT EXISTS assistant_messages (
        message_id TEXT PRIMARY KEY,
        uid TEXT NOT NULL,
        role TEXT NOT NULL,
        body TEXT NOT NULL,
        created_at INTEGER NOT NULL
      )`);
      await dbRun(`CREATE TABLE IF NOT EXISTS assistant_usage (
        uid TEXT NOT NULL,
        day TEXT NOT NULL,
        requests INTEGER NOT NULL DEFAULT 0,
        blocked INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (uid, day)
      )`);
    })().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

async function readSettings() {
  await ensureSchema();
  const row = await dbGet("SELECT model, enabled FROM assistant_settings WHERE id = ?", ["default"]);
  return {
    model: resolveAssistantModel(row?.model),
    enabled: row ? Number(row.enabled) !== 0 : true,
  };
}

export async function getAssistantConfig() {
  const settings = await readSettings();
  const keySet = Boolean(process.env.GEMINI_API_KEY?.trim() || process.env.ASSISTANT_TEST_REPLY);
  return {
    source: getPrimaryEngine(),
    data: {
      name: "Nelsen assistant",
      enabled: settings.enabled,
      available: keySet,
      dailyCap: DAILY_CAP,
    },
  };
}

export async function updateAssistantSettings(actorUid, body = {}) {
  const me = await getMe({ uid: actorUid });
  const role = me?.data?.globalRole || me?.data?.userRole;
  if (!isSuperAdmin(role)) throw assistantError("Only a platform admin can change the assistant model", 403);
  await ensureSchema();
  const current = await readSettings();
  const model = body.model == null ? current.model : resolveAssistantModel(body.model);
  if (body.model != null && !ALLOWED_MODELS.has(String(body.model).trim())) {
    throw assistantError("That model is not allowed");
  }
  const enabled = body.enabled == null ? current.enabled : Boolean(body.enabled);
  await dbRun(
    `INSERT INTO assistant_settings (id, model, enabled, updated_at, updated_by)
     VALUES ('default', ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET model = excluded.model, enabled = excluded.enabled,
       updated_at = excluded.updated_at, updated_by = excluded.updated_by`,
    [model, enabled ? 1 : 0, Date.now(), actorUid],
  );
  return getAssistantConfig();
}

export async function listAssistantHistory(uid) {
  await ensureSchema();
  const rows = await dbAll(
    `SELECT message_id, role, body, created_at
     FROM assistant_messages WHERE uid = ?
     ORDER BY created_at DESC LIMIT 40`,
    [uid],
  );
  return {
    source: getPrimaryEngine(),
    data: {
      messages: rows.reverse().map((row) => ({
        messageId: row.message_id,
        role: row.role,
        text: row.body,
        createdAt: Number(row.created_at),
      })),
    },
  };
}

async function bumpUsage(uid, blocked) {
  const day = todayKey();
  const row = await dbGet(
    "SELECT requests, blocked FROM assistant_usage WHERE uid = ? AND day = ?",
    [uid, day],
  );
  if (!row) {
    await dbRun(
      "INSERT INTO assistant_usage (uid, day, requests, blocked) VALUES (?, ?, ?, ?)",
      [uid, day, blocked ? 0 : 1, blocked ? 1 : 0],
    );
    return blocked ? 0 : 1;
  }
  const requests = Number(row.requests) + (blocked ? 0 : 1);
  const blockedCount = Number(row.blocked) + (blocked ? 1 : 0);
  await dbRun(
    "UPDATE assistant_usage SET requests = ?, blocked = ? WHERE uid = ? AND day = ?",
    [requests, blockedCount, uid, day],
  );
  return requests;
}

async function courseContext(uid, schoolId, trackId) {
  const enrollments = await dbAll(
    `SELECT e.track_id, COALESCE(t.title, e.track_id) AS title, e.track_percent
     FROM enrollments e
     LEFT JOIN tracks t ON t.track_id = e.track_id
     WHERE e.uid = ?
     ORDER BY e.last_active_at DESC LIMIT 8`,
    [uid],
  );
  const lines = enrollments.map(
    (row) => `${row.title} (${Math.round(Number(row.track_percent) || 0)}% complete)`,
  );
  let openCourse = "";
  if (trackId) {
    const track = await dbGet(
      "SELECT track_id, title, school_id FROM tracks WHERE track_id = ?",
      [trackId],
    );
    if (track && (!schoolId || !track.school_id || track.school_id === schoolId)) {
      openCourse = track.title || track.track_id;
      const lesson = await dbGet(
        `SELECT title FROM lessons WHERE track_id = ? ORDER BY sort_order ASC LIMIT 1`,
        [trackId],
      ).catch(() => null);
      if (lesson?.title) openCourse += `. First lesson on file: ${lesson.title}`;
    }
  }
  return { courses: lines, openCourse };
}

async function generateReply({ model, system, history, message }) {
  if (process.env.ASSISTANT_TEST_REPLY) {
    return String(process.env.ASSISTANT_TEST_REPLY);
  }
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) throw assistantError("The assistant is not configured yet", 503);

  const contents = [
    ...history.map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.text }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 700 },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const detail = payload?.error?.message || `Assistant provider error ${response.status}`;
    throw assistantError(detail, response.status === 429 ? 429 : 502);
  }
  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!text) throw assistantError("The assistant returned an empty reply", 502);
  return text;
}

export async function chatWithAssistant(profile, body = {}) {
  const message = scrubAssistantText(body.message);
  if (!message) throw assistantError("Write a message first");
  if (message.length > 2000) throw assistantError("That message is too long");

  const settings = await readSettings();
  if (!settings.enabled) throw assistantError("The assistant is turned off", 503);

  const used = await dbGet(
    "SELECT requests FROM assistant_usage WHERE uid = ? AND day = ?",
    [profile.uid, todayKey()],
  );
  if (Number(used?.requests || 0) >= DAILY_CAP) {
    await bumpUsage(profile.uid, true);
    throw assistantError("You have reached today's assistant limit. Try again tomorrow.", 429);
  }

  const me = await getMe(profile);
  const data = me?.data || {};
  const role = data.userRole || data.activeSchoolRole || "Mentee";
  const context = await courseContext(profile.uid, data.activeSchoolId || data.schoolId, body.trackId);
  const system = [
    "You are the Nelsen assistant for a Kenyan school using the Nelsen Savannah app.",
    assistantRolePrompt(role),
    "Answer in the language the person used. Keep replies short and practical.",
    "Never ask for or repeat phone numbers, ID numbers, learner UPIs, fee balances, or health notes.",
    "Daily class registers exist under Classes. Lesson-plan filing and report cards are not available yet. Do not invent those records.",
    data.schoolName ? `Active school: ${data.schoolName}.` : "This person has no active school.",
    `Role: ${role}.`,
    context.openCourse ? `Open course: ${context.openCourse}.` : "",
    context.courses.length ? `Their courses: ${context.courses.join("; ")}.` : "They have no enrolled courses yet.",
    body.screen ? `They opened the assistant from: ${String(body.screen).slice(0, 80)}.` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const historyRows = await dbAll(
    `SELECT role, body FROM assistant_messages WHERE uid = ? ORDER BY created_at DESC LIMIT ?`,
    [profile.uid, HISTORY_LIMIT],
  );
  const history = historyRows.reverse().map((row) => ({
    role: row.role,
    text: row.body,
  }));

  const reply = scrubAssistantText(
    await generateReply({
      model: settings.model,
      system,
      history,
      message,
    }),
  );

  const now = Date.now();
  const userId = `asm_${crypto.randomBytes(8).toString("hex")}`;
  const assistantId = `asm_${crypto.randomBytes(8).toString("hex")}`;
  await dbRun(
    "INSERT INTO assistant_messages (message_id, uid, role, body, created_at) VALUES (?, ?, 'user', ?, ?)",
    [userId, profile.uid, message, now],
  );
  await dbRun(
    "INSERT INTO assistant_messages (message_id, uid, role, body, created_at) VALUES (?, ?, 'assistant', ?, ?)",
    [assistantId, profile.uid, reply, now + 1],
  );
  await bumpUsage(profile.uid, false);

  return {
    source: getPrimaryEngine(),
    data: {
      reply,
      messageId: assistantId,
      createdAt: now + 1,
    },
  };
}
