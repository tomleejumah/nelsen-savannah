/**
 * CBC school structure: classes, learner records, and the daily register.
 * Authorization is school-membership scoped. Parent contacts stay on staff screens.
 */

import crypto from "crypto";
import { dbAll, dbGet, dbRun, getPrimaryEngine } from "../db/lmsDb.js";
import {
  isSuperAdmin,
  normalizeRole,
  ROLES,
} from "../constants/lmsRoles.js";
import { loadUserRole } from "../middleware/lmsRoles.js";

const REGISTER_STATUSES = new Set(["present", "late", "absent", "excused"]);
const CLASS_STATUSES = new Set(["active", "archived"]);
const LEARNER_STATUSES = new Set(["active", "transferred"]);
const MAX_REGISTER_MARKS = 200;

function classError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function clip(value, max) {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

function ok(data) {
  return { source: getPrimaryEngine(), data };
}

function assertId(value, label) {
  const id = clip(value, 80);
  if (!id) throw classError(`${label} required`, 400);
  return id;
}

function assertDay(day) {
  const value = clip(day, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw classError("Register day must be YYYY-MM-DD", 400);
  }
  const [year, month, date] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  if (
    utc.getUTCFullYear() !== year ||
    utc.getUTCMonth() !== month - 1 ||
    utc.getUTCDate() !== date
  ) {
    throw classError("Register day is not a real date", 400);
  }
  return value;
}

function assertDob(value) {
  const dob = clip(value, 10);
  if (!dob) return "";
  return assertDay(dob);
}

function mapClass(row, learnerCount = 0) {
  return {
    classId: row.class_id,
    schoolId: row.school_id,
    name: row.name,
    grade: row.grade,
    stream: row.stream || "",
    classTeacherUid: row.class_teacher_uid || "",
    classTeacherName: row.class_teacher_name || "",
    academicYear: row.academic_year,
    status: row.status,
    learnerCount: Number(learnerCount || row.learner_count || 0),
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function mapLearner(row, { includeContacts }) {
  const learner = {
    uid: row.uid,
    classId: row.class_id,
    displayName: row.display_name || row.uid,
    admissionNumber: row.admission_number || "",
    kemisUpi: row.kemis_upi || "",
    gender: row.gender || "",
    dateOfBirth: row.date_of_birth || "",
    specialNeeds: Number(row.special_needs) === 1,
    status: row.status,
  };
  if (includeContacts) {
    learner.parentName = row.parent_name || "";
    learner.parentPhone = row.parent_phone || "";
    learner.parentEmail = row.parent_email || "";
    learner.parentIdNumber = row.parent_id_number || "";
  }
  return learner;
}

async function loadSchoolActor(actorUid, schoolId) {
  const globalRole = await loadUserRole(actorUid);
  if (isSuperAdmin(globalRole)) {
    return { uid: actorUid, role: ROLES.SuperAdmin, manage: true, staff: true };
  }
  const membership = await dbGet(
    `SELECT role, status FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active'
     LIMIT 1`,
    [actorUid, schoolId],
  );
  if (!membership) {
    throw classError("Active school membership required", 403);
  }
  const role = normalizeRole(membership.role);
  const manage = role === ROLES.SchoolAdmin;
  const staff = manage || role === ROLES.Mentor;
  if (!staff) {
    throw classError("Teachers and school admins can open class records", 403);
  }
  return { uid: actorUid, role, manage, staff };
}

async function loadClass(schoolId, classId) {
  const row = await dbGet(
    `SELECT c.*, u.display_name AS class_teacher_name
     FROM school_classes c
     LEFT JOIN users_mirror u ON u.uid = c.class_teacher_uid
     WHERE c.class_id = ? AND c.school_id = ?`,
    [classId, schoolId],
  );
  if (!row) throw classError("Class not found", 404);
  return row;
}

async function assertCanViewClass(actor, schoolClass) {
  if (actor.manage) return;
  if (schoolClass.class_teacher_uid === actor.uid) return;
  throw classError("This class is assigned to another teacher", 403);
}

async function assertCanMarkClass(actor, schoolClass) {
  if (schoolClass.status !== "active") {
    throw classError("This class is archived", 409);
  }
  await assertCanViewClass(actor, schoolClass);
}

async function assertClassTeacher(schoolId, uid) {
  if (!uid) return "";
  const membership = await dbGet(
    `SELECT role, status FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active' LIMIT 1`,
    [uid, schoolId],
  );
  const role = normalizeRole(membership?.role);
  if (
    !membership ||
    (role !== ROLES.Mentor && role !== ROLES.SchoolAdmin)
  ) {
    throw classError("Class teacher must be an active mentor or school admin", 400);
  }
  return uid;
}

async function assertSchoolMentee(schoolId, uid) {
  const membership = await dbGet(
    `SELECT role, status FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active' LIMIT 1`,
    [uid, schoolId],
  );
  if (!membership || normalizeRole(membership.role) !== ROLES.Mentee) {
    throw classError("Learner must be an active student of this school", 400);
  }
}

async function learnerCount(classId) {
  const row = await dbGet(
    `SELECT COUNT(*) AS n FROM school_class_learners
     WHERE class_id = ? AND status = 'active'`,
    [classId],
  );
  return Number(row?.n || 0);
}

export async function listSchoolClasses(actorUid, schoolId) {
  const school = assertId(schoolId, "schoolId");
  const actor = await loadSchoolActor(actorUid, school);
  const rows = actor.manage
    ? await dbAll(
        `SELECT c.*, u.display_name AS class_teacher_name,
                (SELECT COUNT(*) FROM school_class_learners l
                  WHERE l.class_id = c.class_id AND l.status = 'active') AS learner_count
         FROM school_classes c
         LEFT JOIN users_mirror u ON u.uid = c.class_teacher_uid
         WHERE c.school_id = ?
         ORDER BY c.academic_year DESC, c.grade, c.stream, c.name`,
        [school],
      )
    : await dbAll(
        `SELECT c.*, u.display_name AS class_teacher_name,
                (SELECT COUNT(*) FROM school_class_learners l
                  WHERE l.class_id = c.class_id AND l.status = 'active') AS learner_count
         FROM school_classes c
         LEFT JOIN users_mirror u ON u.uid = c.class_teacher_uid
         WHERE c.school_id = ? AND c.class_teacher_uid = ? AND c.status = 'active'
         ORDER BY c.academic_year DESC, c.grade, c.stream, c.name`,
        [school, actorUid],
      );
  return ok({
    schoolId: school,
    canManage: actor.manage,
    classes: rows.map((row) => mapClass(row)),
  });
}

export async function createSchoolClass(actorUid, schoolId, body = {}) {
  const school = assertId(schoolId, "schoolId");
  const actor = await loadSchoolActor(actorUid, school);
  if (!actor.manage) throw classError("School admin required", 403);

  const grade = clip(body.grade, 32);
  if (!grade) throw classError("Grade required", 400);
  const stream = clip(body.stream, 32);
  const academicYear = clip(body.academicYear, 16) || String(new Date().getFullYear());
  const name = clip(body.name, 80) || [grade, stream].filter(Boolean).join(" ");
  const classTeacherUid = await assertClassTeacher(
    school,
    clip(body.classTeacherUid, 80),
  );
  const now = Date.now();
  const classId = crypto.randomUUID();
  await dbRun(
    `INSERT INTO school_classes
      (class_id, school_id, name, grade, stream, class_teacher_uid, academic_year, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
    [classId, school, name, grade, stream, classTeacherUid || null, academicYear, now, now],
  );
  const row = await loadClass(school, classId);
  return ok({ class: mapClass(row, 0) });
}

export async function getSchoolClass(actorUid, schoolId, classId) {
  const school = assertId(schoolId, "schoolId");
  const id = assertId(classId, "classId");
  const actor = await loadSchoolActor(actorUid, school);
  const schoolClass = await loadClass(school, id);
  await assertCanViewClass(actor, schoolClass);
  const learners = await dbAll(
    `SELECT l.*, u.display_name
     FROM school_class_learners l
     LEFT JOIN users_mirror u ON u.uid = l.uid
     WHERE l.class_id = ? AND l.school_id = ?
     ORDER BY u.display_name, l.uid`,
    [id, school],
  );
  return ok({
    class: mapClass(schoolClass, learners.filter((row) => row.status === "active").length),
    canManage: actor.manage,
    learners: learners.map((row) => mapLearner(row, { includeContacts: true })),
  });
}

export async function patchSchoolClass(actorUid, schoolId, classId, body = {}) {
  const school = assertId(schoolId, "schoolId");
  const id = assertId(classId, "classId");
  const actor = await loadSchoolActor(actorUid, school);
  if (!actor.manage) throw classError("School admin required", 403);
  const current = await loadClass(school, id);
  const grade = body.grade != null ? clip(body.grade, 32) : current.grade;
  if (!grade) throw classError("Grade required", 400);
  const stream = body.stream != null ? clip(body.stream, 32) : current.stream;
  const academicYear =
    body.academicYear != null ? clip(body.academicYear, 16) : current.academic_year;
  const name = body.name != null ? clip(body.name, 80) : current.name;
  if (!name) throw classError("Class name required", 400);
  const classTeacherUid =
    body.classTeacherUid != null
      ? await assertClassTeacher(school, clip(body.classTeacherUid, 80))
      : current.class_teacher_uid;
  const status =
    body.status != null ? clip(body.status, 16) : current.status;
  if (!CLASS_STATUSES.has(status)) throw classError("Class status must be active or archived", 400);
  await dbRun(
    `UPDATE school_classes
     SET name = ?, grade = ?, stream = ?, class_teacher_uid = ?, academic_year = ?, status = ?, updated_at = ?
     WHERE class_id = ? AND school_id = ?`,
    [name, grade, stream || "", classTeacherUid || null, academicYear, status, Date.now(), id, school],
  );
  const row = await loadClass(school, id);
  return ok({ class: mapClass(row, await learnerCount(id)) });
}

export async function addSchoolClassLearner(actorUid, schoolId, classId, body = {}) {
  const school = assertId(schoolId, "schoolId");
  const id = assertId(classId, "classId");
  const actor = await loadSchoolActor(actorUid, school);
  if (!actor.manage) throw classError("School admin required", 403);
  const schoolClass = await loadClass(school, id);
  if (schoolClass.status !== "active") throw classError("This class is archived", 409);
  const uid = assertId(body.uid, "uid");
  await assertSchoolMentee(school, uid);

  const now = Date.now();
  const previous = await dbAll(
    `SELECT class_id FROM school_class_learners
     WHERE school_id = ? AND uid = ? AND status = 'active' AND class_id != ?`,
    [school, uid, id],
  );
  for (const row of previous) {
    await dbRun(
      `UPDATE school_class_learners SET status = 'transferred', updated_at = ?
       WHERE class_id = ? AND uid = ?`,
      [now, row.class_id, uid],
    );
  }

  const existing = await dbGet(
    `SELECT uid FROM school_class_learners WHERE class_id = ? AND uid = ?`,
    [id, uid],
  );
  const fields = [
    clip(body.admissionNumber, 40),
    clip(body.kemisUpi, 40),
    clip(body.gender, 32),
    assertDob(body.dateOfBirth),
    body.specialNeeds ? 1 : 0,
    clip(body.parentName, 80),
    clip(body.parentPhone, 32),
    clip(body.parentEmail, 120),
    clip(body.parentIdNumber, 40),
  ];
  if (existing) {
    await dbRun(
      `UPDATE school_class_learners SET
        admission_number = ?, kemis_upi = ?, gender = ?, date_of_birth = ?, special_needs = ?,
        parent_name = ?, parent_phone = ?, parent_email = ?, parent_id_number = ?,
        status = 'active', updated_at = ?
       WHERE class_id = ? AND uid = ? AND school_id = ?`,
      [...fields, now, id, uid, school],
    );
  } else {
    await dbRun(
      `INSERT INTO school_class_learners
        (class_id, school_id, uid, admission_number, kemis_upi, gender, date_of_birth, special_needs,
         parent_name, parent_phone, parent_email, parent_id_number, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
      [id, school, uid, ...fields, now, now],
    );
  }
  return getSchoolClass(actorUid, school, id);
}

export async function patchSchoolClassLearner(actorUid, schoolId, classId, learnerUid, body = {}) {
  const school = assertId(schoolId, "schoolId");
  const id = assertId(classId, "classId");
  const uid = assertId(learnerUid, "uid");
  const actor = await loadSchoolActor(actorUid, school);
  if (!actor.manage) throw classError("School admin required", 403);
  await loadClass(school, id);
  const current = await dbGet(
    `SELECT * FROM school_class_learners WHERE class_id = ? AND uid = ? AND school_id = ?`,
    [id, uid, school],
  );
  if (!current) throw classError("Learner is not in this class", 404);
  const status = body.status != null ? clip(body.status, 16) : current.status;
  if (!LEARNER_STATUSES.has(status)) {
    throw classError("Learner status must be active or transferred", 400);
  }
  await dbRun(
    `UPDATE school_class_learners SET
      admission_number = ?, kemis_upi = ?, gender = ?, date_of_birth = ?, special_needs = ?,
      parent_name = ?, parent_phone = ?, parent_email = ?, parent_id_number = ?,
      status = ?, updated_at = ?
     WHERE class_id = ? AND uid = ? AND school_id = ?`,
    [
      body.admissionNumber != null ? clip(body.admissionNumber, 40) : current.admission_number,
      body.kemisUpi != null ? clip(body.kemisUpi, 40) : current.kemis_upi,
      body.gender != null ? clip(body.gender, 32) : current.gender,
      body.dateOfBirth != null ? assertDob(body.dateOfBirth) : current.date_of_birth,
      body.specialNeeds != null ? (body.specialNeeds ? 1 : 0) : current.special_needs,
      body.parentName != null ? clip(body.parentName, 80) : current.parent_name,
      body.parentPhone != null ? clip(body.parentPhone, 32) : current.parent_phone,
      body.parentEmail != null ? clip(body.parentEmail, 120) : current.parent_email,
      body.parentIdNumber != null ? clip(body.parentIdNumber, 40) : current.parent_id_number,
      status,
      Date.now(),
      id,
      uid,
      school,
    ],
  );
  return getSchoolClass(actorUid, school, id);
}

export async function getSchoolClassRegister(actorUid, schoolId, classId, day) {
  const school = assertId(schoolId, "schoolId");
  const id = assertId(classId, "classId");
  const registerDay = assertDay(day);
  const actor = await loadSchoolActor(actorUid, school);
  const schoolClass = await loadClass(school, id);
  await assertCanViewClass(actor, schoolClass);
  const learners = await dbAll(
    `SELECT l.uid, u.display_name, r.status, r.marked_by, r.marked_at
     FROM school_class_learners l
     LEFT JOIN users_mirror u ON u.uid = l.uid
     LEFT JOIN school_class_register r
       ON r.class_id = l.class_id AND r.uid = l.uid AND r.day = ?
     WHERE l.class_id = ? AND l.school_id = ? AND l.status = 'active'
     ORDER BY u.display_name, l.uid`,
    [registerDay, id, school],
  );
  const marks = learners.map((row) => ({
    uid: row.uid,
    displayName: row.display_name || row.uid,
    status: row.status || null,
    markedBy: row.marked_by || "",
    markedAt: row.marked_at ? Number(row.marked_at) : null,
  }));
  return ok({
    class: mapClass(schoolClass, marks.length),
    day: registerDay,
    canMark: schoolClass.status === "active",
    marks,
    totals: {
      present: marks.filter((m) => m.status === "present").length,
      late: marks.filter((m) => m.status === "late").length,
      absent: marks.filter((m) => m.status === "absent").length,
      excused: marks.filter((m) => m.status === "excused").length,
      unmarked: marks.filter((m) => !m.status).length,
    },
  });
}

export async function putSchoolClassRegister(actorUid, schoolId, classId, body = {}) {
  const school = assertId(schoolId, "schoolId");
  const id = assertId(classId, "classId");
  const registerDay = assertDay(body.day);
  const actor = await loadSchoolActor(actorUid, school);
  const schoolClass = await loadClass(school, id);
  await assertCanMarkClass(actor, schoolClass);
  const marks = Array.isArray(body.marks) ? body.marks : [];
  if (marks.length === 0) throw classError("Register marks required", 400);
  if (marks.length > MAX_REGISTER_MARKS) {
    throw classError("Too many register marks", 400);
  }
  const active = await dbAll(
    `SELECT uid FROM school_class_learners
     WHERE class_id = ? AND school_id = ? AND status = 'active'`,
    [id, school],
  );
  const allowed = new Set(active.map((row) => row.uid));
  const now = Date.now();
  const seen = new Set();
  for (const mark of marks) {
    const uid = assertId(mark?.uid, "uid");
    const status = clip(mark?.status, 16);
    if (!allowed.has(uid)) throw classError("Register includes a learner who is not in this class", 400);
    if (!REGISTER_STATUSES.has(status)) {
      throw classError("Status must be present, late, absent, or excused", 400);
    }
    if (seen.has(uid)) throw classError("Duplicate learner in register", 400);
    seen.add(uid);
    const existing = await dbGet(
      `SELECT uid FROM school_class_register WHERE class_id = ? AND uid = ? AND day = ?`,
      [id, uid, registerDay],
    );
    if (existing) {
      await dbRun(
        `UPDATE school_class_register SET status = ?, marked_by = ?, marked_at = ?
         WHERE class_id = ? AND uid = ? AND day = ?`,
        [status, actorUid, now, id, uid, registerDay],
      );
    } else {
      await dbRun(
        `INSERT INTO school_class_register (class_id, uid, day, status, marked_by, marked_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [id, uid, registerDay, status, actorUid, now],
      );
    }
  }
  return getSchoolClassRegister(actorUid, school, id, registerDay);
}

export async function listClassRosterOptions(actorUid, schoolId) {
  const school = assertId(schoolId, "schoolId");
  const actor = await loadSchoolActor(actorUid, school);
  if (!actor.manage) throw classError("School admin required", 403);
  const rows = await dbAll(
    `SELECT m.uid, m.role, COALESCE(u.display_name, m.display_name, m.uid) AS display_name
     FROM school_memberships m
     LEFT JOIN users_mirror u ON u.uid = m.uid
     WHERE m.school_id = ? AND m.status = 'active' AND m.uid IS NOT NULL
     ORDER BY display_name`,
    [school],
  );
  const mentees = [];
  const teachers = [];
  for (const row of rows) {
    const role = normalizeRole(row.role);
    const item = { uid: row.uid, displayName: row.display_name || row.uid, role };
    if (role === ROLES.Mentee) mentees.push(item);
    if (role === ROLES.Mentor || role === ROLES.SchoolAdmin) teachers.push(item);
  }
  return ok({ schoolId: school, mentees, teachers });
}
