#!/usr/bin/env node
/**
 * Create a school and optionally assign existing users as its SchoolAdmins.
 *
 * Interactive:
 *   node scripts/lms-create-school.mjs
 *
 * Non-interactive:
 *   node scripts/lms-create-school.mjs "Sunrise Academy"
 *   node scripts/lms-create-school.mjs "Sunrise Academy" school-sunrise
 *   node scripts/lms-create-school.mjs "Sunrise Academy" school-sunrise "a@x.com, b@y.com"
 *   node scripts/lms-create-school.mjs "Sunrise Academy" a@x.com
 *
 * Run on the API host from the api directory.
 */
import "../src/loadEnv.js";
import crypto from "node:crypto";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { ROLES, isSuperAdmin } from "../src/constants/lmsRoles.js";

const USAGE = `Usage:
  node scripts/lms-create-school.mjs
  node scripts/lms-create-school.mjs "<school name>" [schoolId] [admin emails]
  node scripts/lms-create-school.mjs "<school name>" <admin emails>

Omit schoolId to generate one from the school name.
Admin emails are optional and refer to existing Firebase users.
Assigning admins makes the new school their active school.`;

function parseEmails(raw) {
  const emails = [
    ...new Set(
      String(raw || "")
        .split(/[,;\s]+/)
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
  for (const email of emails) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error(`Invalid admin email: ${email}`);
    }
  }
  return emails;
}

async function readInputs() {
  const args = process.argv.slice(2);
  if (args.length) {
    if (args.length > 3) throw new Error(`Too many arguments. Quote names containing spaces.\n\n${USAGE}`);
    if (args[0].startsWith("-")) throw new Error(`Unknown option: ${args[0]}\n\n${USAGE}`);
    if (args.length === 2 && args[1].includes("@")) {
      return { name: args[0], schoolId: "", emails: parseEmails(args[1]) };
    }
    return {
      name: args[0],
      schoolId: args[1] || "",
      emails: parseEmails(args[2]),
    };
  }

  const rl = readline.createInterface({ input, output });
  const lines = rl[Symbol.asyncIterator]();
  try {
    const ask = async (question) => {
      output.write(question);
      const { value, done } = await lines.next();
      if (done) throw new Error("Input ended before the school was created.");
      return value;
    };
    const name = await ask("School name:\n> ");
    const schoolId = await ask("School ID (leave blank to generate from the name):\n> ");
    const emails = await ask(
      "SchoolAdmin emails, comma-separated (leave blank to assign later):\n> ",
    );
    return { name, schoolId, emails: parseEmails(emails) };
  } finally {
    rl.close();
  }
}

function generateSchoolId(name) {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48)
    .replace(/-+$/g, "");
  return slug ? `school-${slug}` : `school-${crypto.randomBytes(6).toString("hex")}`;
}

let createdSchoolId = null;

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && ["--help", "-h"].includes(args[0])) {
    console.log(USAGE);
    return 0;
  }

  const values = await readInputs();
  const name = values.name.trim();
  if (!name) throw new Error("School name required.");
  const schoolId = values.schoolId.trim() || generateSchoolId(name);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/.test(schoolId)) {
    throw new Error(
      "School ID must be 1–100 characters: letters, numbers, hyphens or underscores, starting with a letter or number.",
    );
  }
  if (schoolId.toLowerCase() === "catalog") {
    throw new Error('School ID "catalog" is reserved.');
  }

  const { dbAll, dbGet, dbRun, initLmsDb } = await import("../src/db/lmsDb.js");

  // Resolve every admin before touching the database so a typo creates nothing.
  let admin = null;
  let setUserRole = null;
  const admins = [];
  if (values.emails.length) {
    ({ default: admin } = await import("../src/config/firebase.js"));
    ({ setUserRole } = await import("../src/services/lmsMeService.js"));
    for (const email of values.emails) {
      try {
        const user = await admin.auth().getUserByEmail(email);
        if (user.disabled) throw new Error("Firebase account is disabled");
        admins.push({
          uid: user.uid,
          email: user.email || email,
          displayName: user.displayName || "",
        });
      } catch (err) {
        throw new Error(`Cannot use admin ${email}: ${err.message}`);
      }
    }
  }

  await initLmsDb();

  const schools = await dbAll("SELECT school_id, name FROM schools");
  const existing = schools.find(
    (s) =>
      s.school_id.toLowerCase() === schoolId.toLowerCase() ||
      String(s.name || "").trim().toLowerCase() === name.toLowerCase(),
  );
  if (existing) {
    throw new Error(
      `School already exists: ${existing.school_id} — ${existing.name}. No changes made.`,
    );
  }
  const orphan = await dbGet(
    "SELECT id FROM school_memberships WHERE school_id = ? LIMIT 1",
    [schoolId],
  );
  if (orphan) {
    throw new Error(`School ID ${schoolId} already has memberships. Choose a different school ID.`);
  }

  for (const user of admins) {
    const role = await dbGet("SELECT role FROM roles WHERE uid = ?", [user.uid]);
    user.isSuperAdmin = Boolean(role?.role && isSuperAdmin(role.role));
  }

  const now = Date.now();
  await dbRun(
    "INSERT INTO schools (school_id, name, created_at, updated_at) VALUES (?, ?, ?, ?)",
    [schoolId, name, now, now],
  );
  createdSchoolId = schoolId;
  console.log(`OK  Created school ${schoolId} — ${name}`);

  try {
    const { redisDelete, SCHOOL_CACHE_KEY } = await import("../src/services/lmsRedisCache.js");
    await redisDelete(SCHOOL_CACHE_KEY);
  } catch (err) {
    console.warn(`School directory cache will refresh automatically: ${err.message}`);
  }

  let failed = 0;
  for (const user of admins) {
    try {
      const { uid, email, displayName } = user;
      const time = Date.now();
      const existingUser = await dbGet("SELECT uid FROM users_mirror WHERE uid = ?", [uid]);
      if (!existingUser) {
        await dbRun(
          `INSERT INTO users_mirror
            (uid, email, display_name, first_name, last_name, photo_url, created_at, updated_at)
           VALUES (?, ?, ?, '', '', '', ?, ?)`,
          [uid, email, displayName || email, time, time],
        );
      }
      await dbRun(
        `INSERT INTO school_memberships
          (id, school_id, uid, email, role, status, display_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        [
          `sm-${crypto.randomBytes(6).toString("hex")}`,
          schoolId,
          uid,
          email,
          ROLES.SchoolAdmin,
          displayName,
          time,
          time,
        ],
      );
      await dbRun(
        `UPDATE users_mirror
         SET school_id = ?, active_school_id = ?, updated_at = ?
         WHERE uid = ?`,
        [schoolId, schoolId, time, uid],
      );

      if (!user.isSuperAdmin) {
        await setUserRole(uid, ROLES.SchoolAdmin);
      }
      await admin.database().ref(`lms/users/${uid}`).update({
        email,
        displayName,
        userRole: user.isSuperAdmin ? ROLES.SuperAdmin : ROLES.SchoolAdmin,
        schoolId,
        activeSchoolId: schoolId,
        updatedAt: admin.database.ServerValue.TIMESTAMP,
      });
      if (!user.isSuperAdmin) {
        await admin.database().ref(`roles/${uid}`).set(ROLES.SchoolAdmin);
      }
      console.log(`OK  ${email} → ${schoolId} / ${ROLES.SchoolAdmin} (${uid})`);
    } catch (err) {
      failed++;
      console.error(`FAIL ${user.email}: ${err.message}`);
      console.error(
        `Retry the admin assignment with: node scripts/lms-change-school.mjs "${user.email}" ${schoolId} SchoolAdmin`,
      );
    }
  }

  if (!admins.length) {
    console.log(
      `Assign an admin with: node scripts/lms-change-school.mjs "admin@example.com" ${schoolId} SchoolAdmin`,
    );
  }
  return failed ? 1 : 0;
}

try {
  process.exit(await main());
} catch (err) {
  console.error(`FAIL ${err.message}`);
  if (createdSchoolId) {
    console.error(`School ${createdSchoolId} was already created.`);
  }
  process.exit(1);
}
