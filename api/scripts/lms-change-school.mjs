#!/usr/bin/env node
/**
 * Completely transfer a user to one school (SchoolAdmin tooling until SuperAdmin UI exists).
 *
 * Mirrors `lms-promote-mentors.mjs`:
 *   Interactive:
 *     node scripts/lms-change-school.mjs
 *     → prompts for emails + schoolId (lists schools)
 *
 *   Non-interactive:
 *     node scripts/lms-change-school.mjs "a@x.com, b@y.com" school-qa-edenpulp
 *     node scripts/lms-change-school.mjs "a@x.com" school-id SchoolAdmin\n *     # Omitting the role defaults to Mentee (interactive and CLI).
 *
 * Removes previous school memberships, mentor assignments, and cohort memberships.
 * Historical enrollments, progress, and payments are retained.
 * Updates LMS DB (users_mirror + school_memberships) and RTDB role/user mirror.
 * Run on the API host (or with the same DATABASE_URL / LMS_DATA_DIR as production).
 */
import "dotenv/config";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import admin from "../src/config/firebase.js";
import { ROLES, normalizeRole } from "../src/constants/lmsRoles.js";
import { dbAll, dbGet, initLmsDb } from "../src/db/lmsDb.js";
import { transferUserToSchool, syncTransferredUser } from "../src/services/lmsSchoolTransfer.js";

const STAFF = [ROLES.SchoolAdmin, ROLES.Mentor, ROLES.Mentee];

function parseEmails(raw) {
  return String(raw || "")
    .split(/[,;\s]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes("@"));
}

async function listSchools() {
  return dbAll(
    `SELECT school_id, name FROM schools ORDER BY name ASC, school_id ASC`,
  );
}

async function promptInputs() {
  const argvEmails = process.argv[2];
  const argvSchool = process.argv[3];
  const argvRole = process.argv[4];

  if (argvEmails && argvSchool) {
    return {
      emails: parseEmails(argvEmails),
      schoolId: String(argvSchool).trim(),
      role: normalizeRole(argvRole || ROLES.Mentee),
    };
  }

  await initLmsDb();
  const schools = await listSchools();
  console.log("\nSchools:");
  if (!schools.length) {
    console.log("  (none — create one via node scripts/lms-create-school.mjs or SuperAdmin / POST /lms/schools first)");
  } else {
    for (const s of schools) {
      console.log(`  ${s.school_id}  —  ${s.name || "(unnamed)"}`);
    }
  }

  const rl = readline.createInterface({ input, output });
  try {
    const emailLine = await rl.question(
      "\nEmails to move (comma-separated):\n> ",
    );
    const schoolLine = await rl.question("Target schoolId:\n> ");
    const roleLine = await rl.question(
      `Role at that school [${STAFF.join(" | ")}] (default Mentee):\n> `,
    );
    const roleRaw = roleLine.trim() || ROLES.Mentee;
    if (!STAFF.map((r) => r.toLowerCase()).includes(roleRaw.toLowerCase())) {
      console.error(`Unknown role "${roleRaw}". Use one of: ${STAFF.join(", ")}`);
      process.exit(1);
    }
    return {
      emails: parseEmails(emailLine),
      schoolId: schoolLine.trim(),
      role: normalizeRole(roleRaw),
    };
  } finally {
    rl.close();
  }
}

const { emails, schoolId, role } = await promptInputs();

if (!emails.length) {
  console.error("No valid emails provided.");
  process.exit(1);
}
if (!schoolId) {
  console.error("schoolId required.");
  process.exit(1);
}
if (![ROLES.Mentee, ROLES.Mentor, ROLES.SchoolAdmin].includes(role)) {
  console.error("School role must be Mentee, Mentor, or SchoolAdmin.");
  process.exit(1);
}

await initLmsDb();

const school = await dbGet(
  "SELECT school_id, name FROM schools WHERE school_id = ?",
  [schoolId],
);
if (!school) {
  console.error(`School not found: ${schoolId}`);
  const schools = await listSchools();
  for (const s of schools) {
    console.error(`  ${s.school_id}  —  ${s.name || ""}`);
  }
  process.exit(1);
}

console.log(
  `\nMoving ${emails.length} user(s) → school ${school.school_id} (${school.name || ""}) as ${role}\n`,
);

let failed = 0;
for (const email of emails) {
  try {
    const user = await admin.auth().getUserByEmail(email);
    const providers = user.providerData.map((p) => p.providerId);
    const displayName = user.displayName || "";

    const transfer = {
      uid: user.uid,
      email: user.email || email,
      displayName,
      schoolId: school.school_id,
      role,
    };
    const result = await transferUserToSchool(transfer);
    await syncTransferredUser(transfer, result);

    const membership = await dbGet(
      "SELECT role, status FROM school_memberships WHERE id = ?",
      [result.membershipId],
    );
    const mirrored = await dbGet("SELECT role FROM roles WHERE uid = ?", [user.uid]);
    console.log(
      `OK  ${email} → ${school.school_id} / ${membership?.role || role} (${user.uid}) membership=${result.membershipId} status=${membership?.status || "missing"} mirror=${mirrored?.role || "missing"} providers=${providers.join(",") || "none"}`,
    );
    if (result.previousSchools.length) {
      console.log(`    Removed from previous schools: ${result.previousSchools.join(", ")}`);
    }
  } catch (e) {
    failed++;
    console.error(`FAIL ${email}: ${e.code || ""} ${e.message}`);
  }
}

console.log(failed ? `\nDone with ${failed} failure(s).` : "\nDone.");
process.exit(failed ? 1 : 0);
