import {
  capabilitiesFor,
  DEFAULT_SCHOOL_ID,
  DEFAULT_SCHOOL_NAME,
  isSuperAdmin,
  normalizeRole,
  ROLES,
  shellFor,
} from "../constants/lmsRoles.js";
import {
  checkPrimaryHealth,
  dbGet,
  dbRun,
  getPrimaryEngine,
} from "../db/lmsDb.js";
import {
  checkRtdbHealth,
  dualWrite,
  mirrorRole,
  mirrorUserMeta,
  readRoleFromRtdb,
  readUserFromRtdb,
} from "./lmsMirror.js";
import admin from "../config/firebase.js";
import { effectiveSchoolStaffRole } from "./lmsLiveScopePolicy.js";

/**
 * Mentors who only use the web never hit Android's saveOrUpdateMentor — so
 * /mentors/{uid} stays empty and app profiles look blank. Upsert a stub (and
 * fill null/empty name or photo) whenever GET /lms/me sees a mentor/admin.
 */
async function ensureMentorRtdbProfile(profile, role, dbUser = null) {
  const normalized = normalizeRole(role);
  if (
    normalized !== ROLES.Mentor &&
    normalized !== ROLES.SchoolAdmin &&
    normalized !== ROLES.Admin
  ) {
    return;
  }
  const uid = profile?.uid;
  if (!uid) return;
  try {
    const ref = admin.database().ref(`mentors/${uid}`);
    const snap = await ref.once("value");
    const existing = snap.exists() ? snap.val() || {} : null;
    const name =
      (dbUser && (dbUser.display_name || dbUser.displayName)) ||
      profile.displayName ||
      profile.name ||
      (profile.email ? String(profile.email).split("@")[0] : "") ||
      "Mentor";
    const photo =
      (dbUser && (dbUser.photo_url || dbUser.photoUrl)) ||
      profile.photoUrl ||
      profile.photoURL ||
      profile.picture ||
      "";

    if (!existing) {
      await ref.update({
        mentorId: uid,
        mentorName: name,
        mentorImageUrl: photo,
        mentorDescription: "",
        studentsCount: "0",
        studentImages: [],
        bookedDates: [],
      });
      return;
    }

    const patch = {};
    if (!existing.mentorId) patch.mentorId = uid;
    const nameEmpty =
      !existing.mentorName ||
      String(existing.mentorName).trim() === "" ||
      String(existing.mentorName).toLowerCase() === "null";
    if (nameEmpty && name) patch.mentorName = name;
    const photoEmpty =
      !existing.mentorImageUrl ||
      String(existing.mentorImageUrl).trim() === "" ||
      String(existing.mentorImageUrl).toLowerCase() === "null";
    if (photoEmpty && photo) patch.mentorImageUrl = photo;
    if (Object.keys(patch).length) await ref.update(patch);
  } catch (err) {
    console.warn("[lms-me] ensure mentor rtdb:", err.message);
  }
}

function splitName(displayName = "") {
  const parts = String(displayName).trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts[0] || "",
    lastName: parts.slice(1).join(" ") || "",
  };
}

function mePayload(profile, user, role, source, extras = {}) {
  const activeSchoolId =
    extras.activeSchoolId !== undefined
      ? extras.activeSchoolId
      : user?.activeSchoolId ||
        user?.active_school_id ||
        user?.schoolId ||
        user?.school_id ||
        null;
  const schoolId =
    user?.schoolId || user?.school_id || activeSchoolId || null;
  const unaffiliated = Boolean(extras.unaffiliated);
  // Platform role remains authoritative for platform-level privileges, but
  // the visible product shell and school capabilities must follow the active
  // school's membership. Otherwise a stale/global SchoolAdmin role keeps a
  // learner in the School workspace after their membership is changed to Mentee.
  const globalRole = normalizeRole(role);
  const effectiveRole = normalizeRole(extras.activeSchoolRole || globalRole);
  return {
    source,
    data: {
      uid: profile.uid,
      email: user?.email || profile.email || "",
      displayName:
        user?.displayName || user?.display_name || profile.displayName || "",
      firstName: user?.firstName || user?.first_name || "",
      lastName: user?.lastName || user?.last_name || "",
      photoUrl: user?.photoUrl || user?.photo_url || profile.photoUrl || "",
      bio: user?.bio || user?.Bio || "",
      userRole: effectiveRole,
      /** @deprecated use userRole — kept for older clients */
      role: effectiveRole,
      /** Platform-level role; school UI must use userRole/activeSchoolRole. */
      globalRole,
      schoolId,
      schoolName: user?.schoolName || "",
      activeSchoolId,
      // Global identity role is retained separately for legacy clients.
      // School-scoped controls must use this local active membership role.
      activeSchoolRole: extras.activeSchoolRole ||
        (normalizeRole(role) === ROLES.SuperAdmin ? ROLES.SuperAdmin : ROLES.Mentee),
      memberships: extras.memberships || [],
      unaffiliated,
      /** True until the mentee has an active school membership (picker / deep link). */
      needsSchoolPick: unaffiliated,
      shell: shellFor(effectiveRole),
      capabilities: capabilitiesFor(effectiveRole),
    },
  };
}

/**
 * Upsert user + default role in primary, mirror to RTDB.
 * @param {{ uid: string, email?: string, displayName?: string, photoUrl?: string }} profile
 */
export async function upsertUserFromToken(profile) {
  const now = Date.now();
  const { firstName, lastName } = splitName(profile.displayName);
  const email = profile.email || "";
  const displayName = profile.displayName || "";
  const photoUrl = profile.photoUrl || "";

  await dualWrite({
    label: "users_mirror",
    writeFn: async () => {
      const existing = await dbGet(
        "SELECT uid FROM users_mirror WHERE uid = ?",
        [profile.uid],
      );
      if (existing) {
        await dbRun(
          `UPDATE users_mirror
           SET email = COALESCE(NULLIF(?, ''), email),
               display_name = COALESCE(NULLIF(display_name, ''), NULLIF(?, ''), display_name),
               first_name = COALESCE(NULLIF(first_name, ''), NULLIF(?, ''), first_name),
               last_name = COALESCE(NULLIF(last_name, ''), NULLIF(?, ''), last_name),
               photo_url = COALESCE(NULLIF(photo_url, ''), NULLIF(?, ''), photo_url),
               updated_at = ?
           WHERE uid = ?`,
          [
            email,
            displayName,
            firstName,
            lastName,
            photoUrl,
            now,
            profile.uid,
          ],
        );
      } else {
        const fallbackName =
          displayName || (email ? email.split("@")[0] : "") || "Learner";
        const names = splitName(fallbackName);
        await dbRun(
          `INSERT INTO users_mirror
            (uid, email, display_name, first_name, last_name, photo_url, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            profile.uid,
            email,
            fallbackName,
            firstName || names.firstName,
            lastName || names.lastName,
            photoUrl,
            now,
            now,
          ],
        );
      }

      const roleRow = await dbGet("SELECT role FROM roles WHERE uid = ?", [
        profile.uid,
      ]);
      if (!roleRow) {
        await dbRun(
          "INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)",
          [profile.uid, ROLES.Mentee, now],
        );
      }
      const stored = await dbGet(
        "SELECT email, display_name, first_name, last_name, photo_url, bio FROM users_mirror WHERE uid = ?",
        [profile.uid],
      );
      return {
        uid: profile.uid,
        email: stored?.email || email,
        displayName: stored?.display_name || displayName,
        firstName: stored?.first_name || firstName,
        lastName: stored?.last_name || lastName,
        photoUrl: stored?.photo_url || photoUrl,
        bio: stored?.bio || "",
        role: roleRow?.role || ROLES.Mentee,
      };
    },
    mirrorFn: async (row) => {
      await mirrorUserMeta(row.uid, {
        email: row.email,
        displayName: row.displayName,
        firstName: row.firstName,
        lastName: row.lastName,
        photoUrl: row.photoUrl,
        bio: row.bio || "",
      });
      if (!row.role || row.role === ROLES.Mentee) {
        const rtdbRole = await readRoleFromRtdb(row.uid);
        if (!rtdbRole) {
          await mirrorRole(row.uid, ROLES.Mentee);
        }
      }
    },
  });
}

/**
 * GET /lms/me — prefer primary; on failure fall back to RTDB.
 */
export async function getMe(profile) {
  const health = await checkPrimaryHealth();

  if (health.ok) {
    try {
      await upsertUserFromToken(profile);
      const user = await dbGet(
        `SELECT u.uid, u.email, u.display_name, u.first_name, u.last_name, u.photo_url, u.bio,
                u.school_id, u.active_school_id, r.role
         FROM users_mirror u
         LEFT JOIN roles r ON r.uid = u.uid
         WHERE u.uid = ?`,
        [profile.uid],
      );

      // The primary roles table is authoritative for platform privileges.
      // Never promote a Firebase-authenticated user based on legacy RTDB
      // roles/{uid}: client-readable legacy data is not an admin approval.
      const role = normalizeRole(user?.role);

      let memberships = [];
      let activeSchoolId = user?.active_school_id || user?.school_id || null;
      try {
        const membership = await import("./lmsMembershipService.js");
        await membership.claimInvitesForUser(profile.uid, user?.email || profile.email);
        memberships = await membership.listMembershipsForUid(
          profile.uid,
          user?.email || profile.email,
        );
        activeSchoolId = await membership.ensureActiveSchool(profile.uid, memberships);
      } catch (err) {
        console.warn("[lms-me] memberships:", err.message);
      }

      const schoolId = activeSchoolId || null;
      let schoolName = "";
      if (schoolId) {
        try {
          const school = await dbGet(
            "SELECT name FROM schools WHERE school_id = ?",
            [schoolId],
          );
          if (school?.name) schoolName = school.name;
        } catch {
          /* schools table optional during migrate */
        }
      }

      const activeMemberships = memberships.filter((m) => m.status === "active");
      const activeSchoolRole = effectiveSchoolStaffRole(
        role,
        activeMemberships.find((m) => String(m.schoolId) === String(activeSchoolId)) || null,
      );
      let reconciledRole = activeSchoolRole;
      try {
        const { reconcileActiveSchoolRole } = await import("./lmsRoleAuthority.js");
        reconciledRole = await reconcileActiveSchoolRole(profile.uid);
      } catch (err) {
        console.warn("[lms-me] role reconcile:", err.message);
      }
      const platformRole = isSuperAdmin(role) ? role : reconciledRole;

      await ensureMentorRtdbProfile(profile, platformRole, user);

      return mePayload(
        profile,
        {
          email: user?.email,
          display_name: user?.display_name,
          first_name: user?.first_name,
          last_name: user?.last_name,
          photo_url: user?.photo_url,
          bio: user?.bio,
          school_id: schoolId,
          schoolName,
          active_school_id: activeSchoolId,
        },
        platformRole,
        getPrimaryEngine(),
        {
          activeSchoolId,
          activeSchoolRole,
          memberships,
          unaffiliated: activeMemberships.length === 0,
        },
      );
    } catch (err) {
      console.error("[lms-me] primary read failed, trying RTDB:", err.message);
    }
  }

  const rtdbUser = await readUserFromRtdb(profile.uid);
  // Without the authoritative primary DB, expose profile fallback only.
  // A stale/altered RTDB role must not unlock platform administration.
  const role = ROLES.Mentee;
  const { firstName, lastName } = splitName(
    rtdbUser?.displayName || profile.displayName,
  );

  return mePayload(
    profile,
    {
      email: rtdbUser?.email,
      displayName: rtdbUser?.displayName,
      firstName: rtdbUser?.firstName || firstName,
      lastName: rtdbUser?.lastName || lastName,
      photoUrl: rtdbUser?.photoUrl,
      bio: rtdbUser?.bio || rtdbUser?.Bio || "",
      schoolId: null,
      schoolName: "",
      active_school_id: null,
    },
    role,
    "rtdb",
    { activeSchoolId: null, memberships: [], unaffiliated: true },
  );
}

export async function listUploadedMaterials(viewerUid, targetUid = viewerUid) {
  const rows = await (await import("../db/lmsDb.js")).dbAll(
    `SELECT m.media_id, m.filename, m.mime_type, m.size_bytes, m.status,
            m.track_id, m.scope, m.scope_id, m.created_at,
            l.lesson_id, l.title AS lesson_title,
            t.title AS track_title
     FROM media_assets m
     LEFT JOIN lessons l ON l.media_id = m.media_id
     LEFT JOIN tracks t ON t.track_id = COALESCE(m.track_id, l.track_id)
     WHERE m.uid = ?
       AND m.status = 'ready'
     ORDER BY m.created_at DESC`,
    [targetUid],
  );

  const visible = [];
  for (const row of rows) {
    try {
      const { resolvePlaybackUrl } = await import("./lmsMediaService.js");
      const playback = await resolvePlaybackUrl(row.media_id, viewerUid);
      visible.push({
        mediaId: row.media_id,
        filename: row.filename || "",
        mimeType: row.mime_type || "",
        sizeBytes: Number(row.size_bytes || 0),
        trackId: row.track_id || "",
        trackTitle: row.track_title || "",
        lessonId: row.lesson_id || row.scope_id || "",
        lessonTitle: row.lesson_title || "",
        scope: row.scope || "",
        createdAt: Number(row.created_at || 0),
        playbackUrl: playback.url || playback.playbackUrl || "",
        playbackExpiresAt: Number(playback.expiresAt || playback.playbackExpiresAt || 0),
      });
    } catch {
      // Do not reveal protected material metadata to viewers without access.
    }
  }
  return visible;
}

export async function listMyUploadedMaterials(uid) {
  return listUploadedMaterials(uid, uid);
}

export async function getStoreHealth() {
  const [primary, rtdb] = await Promise.all([
    checkPrimaryHealth(),
    checkRtdbHealth(),
  ]);
  return {
    primary,
    rtdb,
    engine: getPrimaryEngine(),
  };
}

/**
 * Keep legacy Android identity and role-specific RTDB profiles in sync with the
 * canonical LMS user. Safe to call repeatedly during promotion or sign-in.
 */
export async function reconcileUserIdentity(uid, role, profile = {}) {
  if (!uid) return;
  const normalized = normalizeRole(role);
  let authUser = null;
  try {
    authUser = await admin.auth().getUser(uid);
  } catch {
    /* users imported without Firebase Auth metadata are still reconciled */
  }
  const dbUser = await dbGet(
    "SELECT email, display_name, first_name, last_name, photo_url, bio FROM users_mirror WHERE uid = ?",
    [uid],
  );
  const displayName =
    dbUser?.display_name ||
    profile.displayName ||
    authUser?.displayName ||
    dbUser?.email?.split("@")[0] ||
    authUser?.email?.split("@")[0] ||
    "User";
  const legacy = {
    id: uid,
    email: dbUser?.email || profile.email || authUser?.email || "",
    userRole: normalized,
    displayName,
    firstName: dbUser?.first_name || profile.firstName || splitName(displayName).firstName,
    lastName: dbUser?.last_name || profile.lastName || splitName(displayName).lastName,
    photoUrl: dbUser?.photo_url || profile.photoUrl || authUser?.photoURL || "",
    bio: dbUser?.bio || profile.bio || "",
    updatedAt: admin.database.ServerValue.TIMESTAMP,
  };
  try {
    await admin.database().ref(`users/${uid}`).update(legacy);
  } catch (err) {
    console.warn("[lms-me] legacy user reconciliation:", err.message);
  }
  await ensureMentorRtdbProfile(
    { uid, email: legacy.email, displayName, photoUrl: legacy.photoUrl },
    normalized,
    dbUser,
  );
}

export async function setUserRole(uid, role) {
  const now = Date.now();
  const normalized = normalizeRole(role);
  const engine = getPrimaryEngine();

  if (engine === "sqlite") {
    await dbRun(
      `INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET role = excluded.role, updated_at = excluded.updated_at`,
      [uid, normalized, now],
    );
  } else {
    await dbRun(
      `INSERT INTO roles (uid, role, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (uid) DO UPDATE SET role = EXCLUDED.role, updated_at = EXCLUDED.updated_at`,
      [uid, normalized, now],
    );
  }

  await mirrorRole(uid, normalized);
  await reconcileUserIdentity(uid, normalized);
  return normalized;
}

/**
 * PATCH /lms/me/profile — canonical editable profile shared by web + Android.
 * The primary DB owns the normalized fields; RTDB mirrors keep legacy Android
 * readers and mentor cards in sync during the migration.
 */
export async function updateMyProfile(profile, input = {}) {
  await upsertUserFromToken(profile);

  const current = await dbGet(
    `SELECT uid, email, display_name, first_name, last_name, photo_url, bio
     FROM users_mirror WHERE uid = ?`,
    [profile.uid],
  );
  if (!current) {
    const err = new Error("Profile not found");
    err.status = 404;
    throw err;
  }

  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const clean = (value) => (value == null ? "" : String(value).trim());
  const nextFirst = has("firstName") ? clean(input.firstName) : current.first_name || "";
  const nextLast = has("lastName") ? clean(input.lastName) : current.last_name || "";
  let nextDisplay = has("displayName") ? clean(input.displayName) : current.display_name || "";
  if (!nextDisplay && (nextFirst || nextLast)) {
    nextDisplay = [nextFirst, nextLast].filter(Boolean).join(" ");
  }
  if (!nextDisplay) {
    const err = new Error("Display name cannot be empty");
    err.status = 400;
    throw err;
  }

  const nextPhoto = has("photoUrl") ? clean(input.photoUrl) : current.photo_url || "";
  const nextBio = has("bio") ? clean(input.bio) : current.bio || "";
  const now = Date.now();

  await dbRun(
    `UPDATE users_mirror
     SET display_name = ?, first_name = ?, last_name = ?, photo_url = ?, bio = ?, updated_at = ?
     WHERE uid = ?`,
    [nextDisplay, nextFirst, nextLast, nextPhoto, nextBio, now, profile.uid],
  );

  await mirrorUserMeta(profile.uid, {
    email: current.email || profile.email || "",
    displayName: nextDisplay,
    firstName: nextFirst,
    lastName: nextLast,
    photoUrl: nextPhoto,
    bio: nextBio,
  });

  try {
    await admin.database().ref(`users/${profile.uid}`).update({
      displayName: nextDisplay,
      firstName: nextFirst,
      lastName: nextLast,
      photoUrl: nextPhoto,
      Bio: nextBio,
      updatedAt: admin.database.ServerValue.TIMESTAMP,
    });

    const roleRow = await dbGet("SELECT role FROM roles WHERE uid = ?", [profile.uid]);
    const role = normalizeRole(roleRow?.role);
    if (
      role === ROLES.Mentor ||
      role === ROLES.SchoolAdmin ||
      role === ROLES.Admin
    ) {
      await admin.database().ref(`mentors/${profile.uid}`).update({
        mentorId: profile.uid,
        mentorName: nextDisplay,
        mentorImageUrl: nextPhoto,
        mentorDescription: nextBio,
      });
    }
  } catch (err) {
    console.warn("[lms-me] legacy profile mirror:", err.message);
  }

  return getMe({ ...profile, displayName: nextDisplay, photoUrl: nextPhoto });
}
