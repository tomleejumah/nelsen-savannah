/**
 * School admins can let a named learner download a course certificate even
 * when the learner has not reached the normal pass mark.
 */

import { dbAll, dbGet, dbRun, getPrimaryEngine } from "../db/lmsDb.js";
import {
  DEFAULT_SCHOOL_ID,
  isSuperAdmin,
  normalizeRole,
  ROLES,
} from "../constants/lmsRoles.js";
import { loadUserRole } from "../middleware/lmsRoles.js";
import { PASS_THRESHOLD } from "./lmsProgressMath.js";
import {
  courseSchoolId,
  maybeIssueCertificate,
} from "./lmsCertificateService.js";

async function assertSchoolAdmin(actorUid, schoolId) {
  const role = await loadUserRole(actorUid);
  if (isSuperAdmin(role)) return;
  const membership = await dbGet(
    `SELECT role FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active' LIMIT 1`,
    [actorUid, schoolId],
  );
  if (
    !isSuperAdmin(role) &&
    (!membership || normalizeRole(membership.role) !== ROLES.SchoolAdmin)
  ) {
    const err = new Error("Active SchoolAdmin membership required for this school");
    err.status = 403;
    throw err;
  }
}

async function requireSchoolCourse(schoolId, trackId) {
  const track = await dbGet(
    "SELECT track_id, title, school_id FROM tracks WHERE track_id = ?",
    [trackId],
  );
  const courseSchool = track?.school_id || DEFAULT_SCHOOL_ID;
  if (!track || courseSchool !== schoolId) {
    const err = new Error("Course not found in this school");
    err.status = 404;
    throw err;
  }
  return track;
}

export async function listCertificateExceptions(actorUid, schoolId, trackId) {
  await assertSchoolAdmin(actorUid, schoolId);
  const courses = await dbAll(
    `SELECT track_id, title FROM tracks
     WHERE COALESCE(NULLIF(school_id, ''), ?) = ?
     ORDER BY title ASC`,
    [DEFAULT_SCHOOL_ID, schoolId],
  );
  if (!trackId) {
    return {
      source: getPrimaryEngine(),
      data: { courses, students: [] },
    };
  }
  await requireSchoolCourse(schoolId, trackId);
  const rows = await dbAll(
    `SELECT e.uid, u.email, u.display_name, x.enabled
     FROM enrollments e
     JOIN users_mirror u ON u.uid = e.uid
     LEFT JOIN certificate_exceptions x
       ON x.uid = e.uid AND x.track_id = e.track_id AND x.school_id = ?
     WHERE e.track_id = ?
     ORDER BY u.display_name ASC, u.email ASC`,
    [schoolId, trackId],
  );
  const { courseAssessmentResult } = await import("./lmsCertificateService.js");
  const students = [];
  for (const row of rows) {
    const result = await courseAssessmentResult(row.uid, trackId);
    const passed = result.score != null && result.score >= PASS_THRESHOLD;
    const enabled = Number(row.enabled) === 1;
    if (passed && !enabled) continue;
    students.push({
      uid: row.uid,
      email: row.email || "",
      displayName: row.display_name || "",
      score: result.score,
      completedAssessments: result.completed,
      passed,
      enabled,
    });
  }
  return {
    source: getPrimaryEngine(),
    data: { courses, trackId, students },
  };
}

export async function setCertificateException(actorUid, schoolId, body = {}) {
  await assertSchoolAdmin(actorUid, schoolId);
  const trackId = String(body.trackId || "").trim();
  const email = String(body.email || "").trim().toLowerCase();
  const enabled = Boolean(body.enabled);
  if (!trackId || !email.includes("@")) {
    const err = new Error("Course and student email are required");
    err.status = 400;
    throw err;
  }
  await requireSchoolCourse(schoolId, trackId);
  const user = await dbGet(
    "SELECT uid, email, display_name FROM users_mirror WHERE lower(email) = ?",
    [email],
  );
  if (!user?.uid) {
    const err = new Error("No student account uses that email");
    err.status = 404;
    throw err;
  }
  const membership = await dbGet(
    `SELECT role, status FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active' LIMIT 1`,
    [user.uid, schoolId],
  );
  if (!membership) {
    const err = new Error("That student is not an active member of this school");
    err.status = 403;
    throw err;
  }
  const enrollment = await dbGet(
    "SELECT uid FROM enrollments WHERE uid = ? AND track_id = ?",
    [user.uid, trackId],
  );
  if (!enrollment) {
    const err = new Error("That student is not enrolled in this course");
    err.status = 400;
    throw err;
  }
  const now = Date.now();
  await dbRun(
    `INSERT INTO certificate_exceptions
      (school_id, uid, track_id, email, enabled, granted_by, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(school_id, uid, track_id) DO UPDATE SET
       email = excluded.email,
       enabled = excluded.enabled,
       granted_by = excluded.granted_by,
       updated_at = excluded.updated_at`,
    [schoolId, user.uid, trackId, email, enabled ? 1 : 0, actorUid, now],
  );
  let certificateIssued = false;
  if (enabled) {
    certificateIssued = Boolean(await maybeIssueCertificate(user.uid, trackId));
  }
  return {
    source: getPrimaryEngine(),
    data: {
      schoolId,
      trackId,
      uid: user.uid,
      email,
      displayName: user.display_name || "",
      enabled,
      certificateIssued,
      schoolIdForCourse: await courseSchoolId(trackId),
    },
  };
}
