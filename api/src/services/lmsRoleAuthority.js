/**
 * School membership is the role for that school. The same person can be a
 * Mentor in one school and a Mentee in another. The global roles table is
 * only the platform SuperAdmin flag plus a mirror of the active school's role.
 */

import { dbGet, dbRun, getPrimaryEngine } from "../db/lmsDb.js";
import { isSuperAdmin, normalizeRole, ROLES } from "../constants/lmsRoles.js";
import { effectiveSchoolStaffRole } from "./lmsLiveScopePolicy.js";

export function schoolRoleFromMembership(globalRole, membership) {
  return effectiveSchoolStaffRole(normalizeRole(globalRole), membership);
}

export async function loadPlatformRole(uid) {
  const row = await dbGet("SELECT role FROM roles WHERE uid = ?", [uid]);
  return normalizeRole(row?.role);
}

export async function loadActiveMembership(uid) {
  const user = await dbGet(
    "SELECT active_school_id, school_id FROM users_mirror WHERE uid = ?",
    [uid],
  );
  const schoolId = user?.active_school_id || user?.school_id || null;
  if (!schoolId) return { schoolId: null, membership: null };
  const membership = await dbGet(
    `SELECT role, status, school_id FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active'
     ORDER BY updated_at DESC LIMIT 1`,
    [uid, schoolId],
  );
  return { schoolId, membership: membership || null };
}

/** Role the API and both clients must use for the currently selected school. */
export async function loadEffectiveRole(uid) {
  const globalRole = await loadPlatformRole(uid);
  if (isSuperAdmin(globalRole)) return ROLES.SuperAdmin;
  const { membership } = await loadActiveMembership(uid);
  return schoolRoleFromMembership(globalRole, membership);
}

/**
 * Keep the compatibility mirrors equal to the active school's membership.
 * Never copy a Firebase role into the database, and never copy one school's
 * role onto another school's membership.
 */
export async function reconcileActiveSchoolRole(uid) {
  const globalRole = await loadPlatformRole(uid);
  if (isSuperAdmin(globalRole)) return ROLES.SuperAdmin;
  const effective = await loadEffectiveRole(uid);
  if (normalizeRole(globalRole) === effective) {
    const { mirrorRole } = await import("./lmsMirror.js");
    try {
      await mirrorRole(uid, effective);
    } catch (err) {
      console.warn("[lms-role] mirror:", err.message);
    }
    return effective;
  }
  const now = Date.now();
  if (getPrimaryEngine() === "postgres") {
    await dbRun(
      `INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (uid) DO UPDATE SET role = EXCLUDED.role, updated_at = EXCLUDED.updated_at`,
      [uid, effective, now],
    );
  } else {
    await dbRun(
      `INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET role = excluded.role, updated_at = excluded.updated_at`,
      [uid, effective, now],
    );
  }
  try {
    const { mirrorRole } = await import("./lmsMirror.js");
    await mirrorRole(uid, effective);
    const { reconcileUserIdentity } = await import("./lmsMeService.js");
    await reconcileUserIdentity(uid, effective);
  } catch (err) {
    console.warn("[lms-role] reconcile mirror:", err.message);
  }
  return effective;
}

const SCHOOL_ROLES = new Set([ROLES.Mentee, ROLES.Mentor, ROLES.SchoolAdmin]);

/**
 * Change one person's role in one school. Other schools stay unchanged.
 * SuperAdmin is a platform role and does not rewrite school memberships.
 * The global mirror is then set from the active school's membership.
 */
export async function applySchoolRoleChange(uid, role, schoolId = null) {
  const normalized = normalizeRole(role);
  if (isSuperAdmin(normalized)) {
    const { setUserRole } = await import("./lmsMeService.js");
    await setUserRole(uid, ROLES.SuperAdmin);
    return {
      uid,
      platformRole: ROLES.SuperAdmin,
      schoolId: null,
      schoolRole: null,
      activeSchoolRole: ROLES.SuperAdmin,
    };
  }
  if (!SCHOOL_ROLES.has(normalized)) {
    const err = new Error("School role must be Mentee, Mentor, or SchoolAdmin");
    err.status = 400;
    throw err;
  }
  const user = await dbGet(
    "SELECT active_school_id, school_id FROM users_mirror WHERE uid = ?",
    [uid],
  );
  const targetSchool = String(schoolId || user?.active_school_id || user?.school_id || "").trim();
  if (!targetSchool) {
    const err = new Error("School is required to change a school role");
    err.status = 400;
    throw err;
  }
  const membership = await dbGet(
    `SELECT id FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active' LIMIT 1`,
    [uid, targetSchool],
  );
  if (!membership) {
    const err = new Error(`No active membership at ${targetSchool}`);
    err.status = 404;
    throw err;
  }
  await dbRun(
    "UPDATE school_memberships SET role = ?, updated_at = ? WHERE id = ?",
    [normalized, Date.now(), membership.id],
  );
  const activeSchoolRole = await reconcileActiveSchoolRole(uid);
  return {
    uid,
    platformRole: await loadPlatformRole(uid),
    schoolId: targetSchool,
    schoolRole: normalized,
    activeSchoolRole,
  };
}
