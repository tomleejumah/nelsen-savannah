import crypto from "node:crypto";
import { dbAll, dbGet, dbRun, dbTransaction } from "../db/lmsDb.js";
import { DEFAULT_SCHOOL_ID, ROLES, isSuperAdmin, normalizeRole } from "../constants/lmsRoles.js";
import { redisBumpVersion } from "./lmsRedisCache.js";

/** Administrative transfer: the destination becomes the user's only school. */
export async function transferUserToSchool({ uid, email, displayName = "", schoolId, role }) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const schoolRole = normalizeRole(role);
  if (![ROLES.Mentee, ROLES.Mentor, ROLES.SchoolAdmin].includes(schoolRole)) {
    throw new Error("School role must be Mentee, Mentor, or SchoolAdmin");
  }
  role = schoolRole;
  const now = Date.now();

  return dbTransaction(async () => {
    const school = await dbGet("SELECT school_id, name FROM schools WHERE school_id = ?", [schoolId]);
    if (!school) throw new Error(`School not found: ${schoolId}`);

    const user = await dbGet("SELECT * FROM users_mirror WHERE uid = ?", [uid]);
    if (!user) {
      await dbRun(
        `INSERT INTO users_mirror
          (uid, email, display_name, first_name, last_name, photo_url, created_at, updated_at)
         VALUES (?, ?, ?, '', '', '', ?, ?)`,
        [uid, normalizedEmail, displayName || normalizedEmail || uid, now, now],
      );
    }

    const memberships = await dbAll(
      `SELECT * FROM school_memberships
       WHERE uid = ? OR ((uid IS NULL OR uid = '') AND ? <> '' AND lower(email) = ?)
       ORDER BY CASE WHEN uid = ? THEN 0 ELSE 1 END, updated_at DESC`,
      [uid, normalizedEmail, normalizedEmail, uid],
    );
    const previousSchools = new Set(
      memberships.map((m) => m.school_id).filter((id) => id && id !== schoolId),
    );
    for (const id of [user?.school_id, user?.active_school_id]) {
      if (id && id !== schoolId) previousSchools.add(id);
    }

    const target = memberships.find((m) => m.school_id === schoolId);
    const membershipId = target?.id || `sm-${crypto.randomBytes(6).toString("hex")}`;
    for (const membership of memberships) {
      if (membership.id !== membershipId) {
        await dbRun("DELETE FROM school_memberships WHERE id = ?", [membership.id]);
      }
    }
    if (target) {
      await dbRun(
        `UPDATE school_memberships SET uid = ?, email = ?, role = ?, status = 'active',
           display_name = COALESCE(NULLIF(?, ''), display_name), invite_token = NULL, updated_at = ?
         WHERE id = ?`,
        [uid, normalizedEmail, role, displayName, now, membershipId],
      );
    } else {
      await dbRun(
        `INSERT INTO school_memberships
          (id, school_id, uid, email, role, status, display_name, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        [membershipId, schoolId, uid, normalizedEmail, role, displayName, now, now],
      );
    }

    const courses = await dbAll(
      `SELECT t.track_id, COALESCE(NULLIF(t.school_id, ''), ?) AS school_id, t.tutor_id
       FROM tracks t
       WHERE t.tutor_id = ? OR EXISTS (
         SELECT 1 FROM track_mentors tm WHERE tm.track_id = t.track_id AND tm.uid = ?
       )`,
      [DEFAULT_SCHOOL_ID, uid, uid],
    );
    const removedCourses = [];
    for (const course of courses) {
      if (course.school_id === schoolId && role !== ROLES.Mentee) continue;
      if (course.school_id !== schoolId) previousSchools.add(course.school_id);
      await dbRun("DELETE FROM track_mentors WHERE track_id = ? AND uid = ?", [course.track_id, uid]);
      if (course.tutor_id === uid) {
        const replacement = await dbGet(
          `SELECT tm.uid, tm.display_name, tm.avatar_url
           FROM track_mentors tm
           JOIN school_memberships sm ON sm.uid = tm.uid AND sm.school_id = ?
           WHERE tm.track_id = ? AND sm.status = 'active'
           ORDER BY tm.linked_at ASC LIMIT 1`,
          [course.school_id, course.track_id],
        );
        await dbRun(
          `UPDATE tracks SET tutor_id = ?, tutor_name = ?, tutor_avatar_url = ?, updated_at = ?
           WHERE track_id = ?`,
          [
            replacement?.uid || null,
            replacement?.display_name || null,
            replacement?.avatar_url || null,
            now,
            course.track_id,
          ],
        );
      }
      removedCourses.push(course.track_id);
    }

    const cohorts = await dbAll(
      `SELECT c.school_id FROM cohort_members cm
       JOIN cohorts c ON c.cohort_id = cm.cohort_id
       WHERE cm.uid = ? AND c.school_id <> ?`,
      [uid, schoolId],
    );
    for (const cohort of cohorts) previousSchools.add(cohort.school_id);
    await dbRun(
      `DELETE FROM cohort_members WHERE uid = ?
       AND cohort_id IN (SELECT cohort_id FROM cohorts WHERE school_id <> ?)`,
      [uid, schoolId],
    );
    await dbRun(
      `UPDATE school_applications SET status = 'rejected', decided_at = ?, decided_by = 'school-transfer'
       WHERE uid = ? AND school_id <> ? AND status = 'pending'`,
      [now, uid, schoolId],
    );

    await dbRun(
      `UPDATE users_mirror SET school_id = ?, active_school_id = ?,
         email = COALESCE(NULLIF(?, ''), email),
         display_name = COALESCE(NULLIF(?, ''), display_name), updated_at = ?
       WHERE uid = ?`,
      [schoolId, schoolId, normalizedEmail, displayName, now, uid],
    );

    const currentRole = await dbGet("SELECT role FROM roles WHERE uid = ?", [uid]);
    const globalRole =
      currentRole?.role && isSuperAdmin(currentRole.role) ? ROLES.SuperAdmin : role;
    await dbRun(
      `INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (uid) DO UPDATE SET role = excluded.role, updated_at = excluded.updated_at`,
      [uid, globalRole, now],
    );

    // Enrollment, progress, and payment history remain stored. Learning access
    // requires an active membership in the school that owns the course.
    return {
      membershipId,
      globalRole,
      school,
      previousSchools: [...previousSchools],
      removedCourses,
    };
  });
}

export async function syncTransferredUser({ uid, email, displayName = "", schoolId, role }, result) {
  const { default: admin } = await import("../config/firebase.js");
  const errors = [];
  const attempt = async (label, fn) => {
    try {
      await fn();
    } catch (err) {
      errors.push(`${label}: ${err.message}`);
    }
  };

  await attempt("Firebase user", async () => {
    const patch = {
      email: email || "",
      displayName,
      userRole: result.globalRole,
      schoolId,
      activeSchoolId: schoolId,
      schoolName: result.school.name,
      updatedAt: admin.database.ServerValue.TIMESTAMP,
    };
    await admin.database().ref(`lms/users/${uid}`).update(patch);
  });
  await attempt("Firebase legacy user", async () => {
    const { setUserRole } = await import("./lmsMeService.js");
    await setUserRole(uid, result.globalRole);
    await admin.database().ref(`users/${uid}`).update({
      schoolId,
      activeSchoolId: schoolId,
      schoolName: result.school.name,
    });
    await admin.database().ref(`roles/${uid}`).set(result.globalRole);
  });
  await attempt("Firebase mentor", async () => {
    const ref = admin.database().ref(`mentors/${uid}`);
    const snap = await ref.once("value");
    if (snap.exists()) {
      await ref.update({
        schoolId,
        schoolName: result.school.name,
      });
    }
  });

  await attempt("Catalog cache", () => redisBumpVersion("nelsen:lms:public-catalog:version"));

  await attempt("Chat membership", async () => {
    const { syncCourseChatMembership } = await import("../controllers/courseGroupChatController.js");
    const { syncSchoolAnnouncementMembership } = await import("../controllers/schoolAnnouncementController.js");
    const courses = new Set(result.removedCourses);
    const schools = new Set([...result.previousSchools, schoolId]);

    // Include rooms still listing this user so a retry also repairs failed syncs.
    const rooms = await admin.firestore()
      .collection("chatRooms")
      .where("userIds", "array-contains", uid)
      .get();
    for (const room of rooms.docs) {
      const data = room.data();
      if (data.type === "group" && data.courseId && room.id === `course_${data.courseId}`) {
        courses.add(data.courseId);
      } else if (
        data.type === "system" &&
        data.schoolId &&
        room.id === `school_announcements_${data.schoolId}`
      ) {
        schools.add(data.schoolId);
      }
    }
    for (const id of schools) {
      const exists = await dbGet("SELECT school_id FROM schools WHERE school_id = ?", [id]);
      if (exists) await attempt(`School announcements ${id}`, () => syncSchoolAnnouncementMembership(id));
    }
    for (const id of courses) {
      await attempt(`Course chat ${id}`, () => syncCourseChatMembership(id));
    }
  });

  if (errors.length) {
    throw new Error(
      `User was moved to ${schoolId}, but synchronization failed: ${errors.join("; ")}. ` +
      `Run the change-school script again to retry.`,
    );
  }
}
