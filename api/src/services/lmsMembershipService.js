/**
 * Multi-school tenancy (prototype map — each school is its own institution)
 *
 * DOORS
 *  A · Roster: admin adds email → membership status=invited → on signup/signin
 *    match email → status=active, uid bound → learning at that school
 *  B · Marketplace: unaffiliated user browses/enrolls → membership applied→active
 *    on the school that owns the track
 *
 * MONEY (course payments through the payment provider framework)
 *  - Tuition / seat fees land in the *school's* ledger, not a shared pot
 *  - Platform cut % TBD (config PLATFORM_CUT_BPS)
 *  - Tutor/mentor payouts: school pays tutors from *their* balance (coming soon)
 *
 * ROUTING
 *  - /s/:schoolId/login → school-scoped auth (Door A) — optional later
 *  - bare /learning → if memberships: active school courses; else marketplace
 *  - multi active memberships → switcher sets users_mirror.active_school_id
 */

import crypto from "crypto";
import {
  DEFAULT_SCHOOL_ID,
  DEFAULT_SCHOOL_NAME,
  isSuperAdmin,
  normalizeRole,
  ROLES,
} from "../constants/lmsRoles.js";
import { dbAll, dbGet, dbRun, getPrimaryEngine } from "../db/lmsDb.js";
import { loadUserRole } from "../middleware/lmsRoles.js";
import { effectiveSchoolStaffRole } from "./lmsLiveScopePolicy.js";

const STATUSES = {
  invited: "invited",
  applied: "applied",
  active: "active",
  rejected: "rejected",
  suspended: "suspended",
};

export function publicWebOrigin() {
  return String(
    process.env.WEB_PUBLIC_URL ||
      process.env.PUBLIC_SITE_URL ||
      "https://nelsen-savannah.co.ke",
  ).replace(/\/$/, "");
}

export function inviteUrlForToken(token) {
  if (!token) return null;
  return `${publicWebOrigin()}/join/${encodeURIComponent(token)}`;
}

async function ensureInviteToken(id) {
  const row = await dbGet(
    "SELECT invite_token FROM school_memberships WHERE id = ?",
    [id],
  );
  if (row?.invite_token) return row.invite_token;
  const token = crypto.randomBytes(18).toString("hex");
  await dbRun(
    "UPDATE school_memberships SET invite_token = ?, updated_at = ? WHERE id = ?",
    [token, Date.now(), id],
  );
  return token;
}

function mapMembership(row) {
  return {
    id: row.id,
    schoolId: row.school_id,
    schoolName: row.school_name || row.name || DEFAULT_SCHOOL_NAME,
    uid: row.uid || null,
    email: row.email || "",
    role: row.role || ROLES.Mentee,
    status: row.status,
    inviteUrl: inviteUrlForToken(row.invite_token),
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0),
  };
}

export async function listMembershipsForUid(uid, email = "") {
  const byUid = await dbAll(
    `SELECT m.*, s.name AS school_name
     FROM school_memberships m
     LEFT JOIN schools s ON s.school_id = m.school_id
     WHERE m.uid = ?
     ORDER BY m.updated_at DESC`,
    [uid],
  );
  const norm = String(email || "")
    .trim()
    .toLowerCase();
  let byEmail = [];
  if (norm) {
    byEmail = await dbAll(
      `SELECT m.*, s.name AS school_name
       FROM school_memberships m
       LEFT JOIN schools s ON s.school_id = m.school_id
       WHERE lower(m.email) = ? AND (m.uid IS NULL OR m.uid = '')
       ORDER BY m.updated_at DESC`,
      [norm],
    );
  }
  const seen = new Set();
  const out = [];
  for (const row of [...byUid, ...byEmail]) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(mapMembership(row));
  }
  return out;
}

/** Claim pending Door-A invites for this email onto uid. */
export async function claimInvitesForUser(uid, email) {
  const norm = String(email || "")
    .trim()
    .toLowerCase();
  if (!norm) return [];
  const pending = await dbAll(
    `SELECT * FROM school_memberships
     WHERE lower(email) = ? AND status = ? AND (uid IS NULL OR uid = '')`,
    [norm, STATUSES.invited],
  );
  const now = Date.now();
  const claimed = [];
  for (const row of pending) {
    await dbRun(
      `UPDATE school_memberships
       SET uid = ?, status = ?, updated_at = ?
       WHERE id = ?`,
      [uid, STATUSES.active, now, row.id],
    );
    claimed.push(row.school_id);
    await dbRun(
      `UPDATE users_mirror SET school_id = ?, updated_at = ? WHERE uid = ?`,
      [row.school_id, now, uid],
    );
    // Keep the legacy role aligned only when this is the selected school.
    await syncInvitedSchoolRole(uid, row.school_id, row.role);
  }
  return claimed;
}

export async function ensureActiveSchool(uid, memberships) {
  const activeRows = memberships.filter((m) => m.status === STATUSES.active);
  const user = await dbGet(
    "SELECT active_school_id, school_id FROM users_mirror WHERE uid = ?",
    [uid],
  );

  // No membership → keep an explicit browse pick if that school still exists;
  // otherwise clear school context (picker / deep link / enroll attaches later).
  const preferred =
    user?.active_school_id || user?.school_id || null;

  if (!activeRows.length) {
    if (preferred) {
      const exists = await dbGet(
        "SELECT school_id FROM schools WHERE school_id = ?",
        [preferred],
      );
      if (exists) {
        try {
          await dbRun(
            `UPDATE users_mirror SET active_school_id = ?, school_id = ?, updated_at = ?
             WHERE uid = ?`,
            [preferred, preferred, Date.now(), uid],
          );
        } catch {
          /* column missing until migrate */
        }
        return preferred;
      }
    }
    try {
      await dbRun(
        `UPDATE users_mirror SET active_school_id = NULL, updated_at = ? WHERE uid = ?`,
        [Date.now(), uid],
      );
    } catch {
      /* column missing until migrate */
    }
    return null;
  }

  // Honor the user's last switch (active_school_id) whenever that school exists.
  // Do NOT snap back to memberships[0] (often the QA lab) just because they browsed
  // another school — SchoolAdmin / SuperAdmin need to maneuver between schools.
  let active = preferred || activeRows[0].schoolId;

  const preferredExists = active
    ? await dbGet("SELECT school_id FROM schools WHERE school_id = ?", [active])
    : null;
  if (!preferredExists) {
    active = activeRows[0].schoolId;
  }

  try {
    await dbRun(
      `UPDATE users_mirror SET active_school_id = ?, school_id = ?, updated_at = ?
       WHERE uid = ?`,
      [active, active, Date.now(), uid],
    );
  } catch {
    /* column missing until migrate */
  }
  return active;
}

export async function setActiveSchool(uid, schoolId) {
  const sid = String(schoolId || "").trim();
  if (!sid) {
    const err = new Error("schoolId required");
    err.status = 400;
    throw err;
  }
  const school = await dbGet("SELECT school_id, name FROM schools WHERE school_id = ?", [
    sid,
  ]);
  if (!school) {
    const err = new Error("School not found");
    err.status = 404;
    throw err;
  }
  // Browse pick is allowed for any existing school; membership still required for
  // staff school admin actions. Enroll attaches membership via attachOnEnroll.
  const now = Date.now();
  await dbRun(
    `UPDATE users_mirror SET active_school_id = ?, school_id = ?, updated_at = ? WHERE uid = ?`,
    [sid, sid, now, uid],
  );
  const membership = await dbGet(
    `SELECT role, status FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active'
     ORDER BY updated_at DESC LIMIT 1`,
    [uid, sid],
  );
  const activeSchoolRole = effectiveSchoolStaffRole(
    await loadUserRole(uid), membership,
  );
  return {
    source: getPrimaryEngine(),
    data: {
      activeSchoolId: sid,
      schoolName: school.name || sid,
      activeSchoolRole,
    },
  };
}

/** Door A — school admin invites by email (uid optional until they sign in). */
/**
 * Project the selected school's assigned role to the legacy identity mirror.
 * Membership records, not this compatibility value, authorize school actions.
 */
async function syncInvitedSchoolRole(uid, schoolId, role) {
  if (!uid) return;
  const selected = await dbGet(
    "SELECT active_school_id FROM users_mirror WHERE uid = ?",
    [uid],
  );
  if (selected?.active_school_id !== schoolId) return;
  const current = await loadUserRole(uid);
  if (isSuperAdmin(current)) return;
  const membership = await dbGet(
    `SELECT role FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active' LIMIT 1`,
    [uid, schoolId],
  );
  const { setUserRole } = await import("./lmsMeService.js");
  await setUserRole(uid, normalizeRole(membership?.role || ROLES.Mentee));
}

export async function inviteMemberByEmail(actorSchoolId, body = {}) {
  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  if (!email || !email.includes("@")) {
    const err = new Error("Valid email required");
    err.status = 400;
    throw err;
  }
  const displayName = String(body.displayName || "").trim();
  let uid = String(body.uid || "").trim() || null;
  const role = normalizeRole(body.role || body.userRole || ROLES.Mentee);
  if (role === ROLES.SuperAdmin || role === ROLES.Admin) {
    const err = new Error("Cannot invite SuperAdmin by email roster");
    err.status = 400;
    throw err;
  }
  const now = Date.now();

  const existing = await dbGet(
    `SELECT * FROM school_memberships
     WHERE school_id = ? AND lower(email) = ?`,
    [actorSchoolId, email],
  );
  if (existing) {
    const nextUid = uid || existing.uid || null;
    await dbRun(
      `UPDATE school_memberships SET
        uid = COALESCE(?, uid),
        role = ?,
        display_name = COALESCE(NULLIF(?, ''), display_name),
        status = CASE WHEN COALESCE(?, uid) IS NOT NULL AND COALESCE(?, uid) != ''
          THEN ? ELSE status END,
        updated_at = ?
       WHERE id = ?`,
      [
        nextUid,
        role,
        displayName,
        nextUid,
        nextUid,
        STATUSES.active,
        now,
        existing.id,
      ],
    );
    if (nextUid) {
      await dbRun(
        `UPDATE users_mirror SET school_id = ?, active_school_id = ?, updated_at = ? WHERE uid = ?`,
        [actorSchoolId, actorSchoolId, now, nextUid],
      );
      await syncInvitedSchoolRole(nextUid, actorSchoolId, role);
    }
    await ensureInviteToken(existing.id);
    const row = await dbGet("SELECT * FROM school_memberships WHERE id = ?", [
      existing.id,
    ]);
    const membership = mapMembership(row);
    try {
      const school = await dbGet(
        "SELECT name FROM schools WHERE school_id = ?",
        [actorSchoolId],
      );
      const { notifySchoolInviteEmail } = await import("./inquiryEmail.js");
      await notifySchoolInviteEmail({
        to: email,
        displayName: displayName || row.display_name || email,
        schoolName: school?.name || DEFAULT_SCHOOL_NAME,
        role,
        inviteUrl: membership.inviteUrl,
      });
    } catch (err) {
      console.warn("[invite] email:", err.message || err);
    }
    return {
      source: getPrimaryEngine(),
      data: { membership },
    };
  }

  // Resolve uid: explicit → users_mirror → Firebase Auth by email
  let bindUid = uid;
  if (!bindUid) {
    const user = await dbGet(
      `SELECT uid FROM users_mirror WHERE lower(email) = ? LIMIT 1`,
      [email],
    );
    bindUid = user?.uid || null;
  }
  if (!bindUid) {
    try {
      const { default: admin } = await import("../config/firebase.js");
      const fb = await admin.auth().getUserByEmail(email);
      bindUid = fb.uid || null;
    } catch {
      /* not signed up yet — leave invited */
    }
  }

  const id = `sm-${crypto.randomBytes(6).toString("hex")}`;
  const status = bindUid ? STATUSES.active : STATUSES.invited;
  await dbRun(
    `INSERT INTO school_memberships
      (id, school_id, uid, email, role, status, display_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      actorSchoolId,
      bindUid,
      email,
      role,
      status,
      displayName || null,
      now,
      now,
    ],
  );
  if (bindUid) {
    const exists = await dbGet("SELECT uid FROM users_mirror WHERE uid = ?", [
      bindUid,
    ]);
    if (!exists) {
      await dbRun(
        `INSERT INTO users_mirror
          (uid, email, display_name, first_name, last_name, photo_url, created_at, updated_at)
         VALUES (?, ?, ?, '', '', '', ?, ?)`,
        [bindUid, email, displayName || email, now, now],
      );
    }
    await dbRun(
      `UPDATE users_mirror SET school_id = ?, active_school_id = ?, updated_at = ? WHERE uid = ?`,
      [actorSchoolId, actorSchoolId, now, bindUid],
    );
    await syncInvitedSchoolRole(bindUid, actorSchoolId, role);
  }
  await ensureInviteToken(id);
  const row = await dbGet("SELECT * FROM school_memberships WHERE id = ?", [id]);
  const membership = mapMembership(row);
  try {
    const school = await dbGet(
      "SELECT name FROM schools WHERE school_id = ?",
      [actorSchoolId],
    );
    const { notifySchoolInviteEmail } = await import("./inquiryEmail.js");
    await notifySchoolInviteEmail({
      to: email,
      displayName: displayName || email,
      schoolName: school?.name || DEFAULT_SCHOOL_NAME,
      role,
      inviteUrl: membership.inviteUrl,
    });
  } catch (err) {
    console.warn("[invite] email:", err.message || err);
  }
  return {
    source: getPrimaryEngine(),
    data: { membership },
  };
}

export async function peekInviteByToken(token) {
  const tok = String(token || "").trim();
  if (!tok) {
    const err = new Error("Invite token required");
    err.status = 400;
    throw err;
  }
  const row = await dbGet(
    `SELECT m.*, s.name AS school_name
     FROM school_memberships m
     LEFT JOIN schools s ON s.school_id = m.school_id
     WHERE m.invite_token = ?`,
    [tok],
  );
  if (!row) {
    const err = new Error("Invite not found");
    err.status = 404;
    throw err;
  }
  if (row.status === STATUSES.suspended) {
    const err = new Error("This invite is no longer valid");
    err.status = 410;
    throw err;
  }
  return {
    source: getPrimaryEngine(),
    data: {
      schoolId: row.school_id,
      schoolName: row.school_name || DEFAULT_SCHOOL_NAME,
      email: row.email || "",
      displayName: row.display_name || "",
      role: normalizeRole(row.role || ROLES.Mentee),
      status: row.status,
    },
  };
}

export async function claimInviteByToken(uid, email, token) {
  const peek = await peekInviteByToken(token);
  const invitedEmail = String(peek.data.email || "")
    .trim()
    .toLowerCase();
  const actorEmail = String(email || "")
    .trim()
    .toLowerCase();
  if (!uid || !actorEmail || !invitedEmail || invitedEmail !== actorEmail) {
    const err = new Error(
      `Sign in with ${invitedEmail} to accept this school invite`,
    );
    err.status = 403;
    throw err;
  }
  const row = await dbGet(
    "SELECT * FROM school_memberships WHERE invite_token = ?",
    [String(token || "").trim()],
  );
  if (row.status !== STATUSES.invited || (row.uid && row.uid !== uid)) {
    const err = new Error("Invitation is no longer available");
    err.status = 409;
    throw err;
  }
  const now = Date.now();
  const claimed = await dbRun(
    `UPDATE school_memberships
     SET uid = ?, status = ?, updated_at = ?
     WHERE id = ? AND status = ? AND (uid IS NULL OR uid = '' OR uid = ?)`,
    [uid, STATUSES.active, now, row.id, STATUSES.invited, uid],
  );
  if (!claimed?.changes && !claimed?.rowCount) {
    // A concurrent request already consumed this invitation.
    // Do not treat an already-active membership as a new successful claim.
    const err = new Error("Invitation has already been claimed");
    err.status = 409;
    throw err;
  }
  await dbRun(
    `UPDATE users_mirror SET school_id = ?, active_school_id = ?, updated_at = ?
     WHERE uid = ?`,
    [row.school_id, row.school_id, now, uid],
  );
  await syncInvitedSchoolRole(uid, row.school_id, row.role);
  const fresh = await dbGet("SELECT * FROM school_memberships WHERE id = ?", [
    row.id,
  ]);
  return {
    source: getPrimaryEngine(),
    data: { membership: mapMembership(fresh) },
  };
}

/** @deprecated alias — use inviteMemberByEmail */
export async function inviteMenteeByEmail(actorSchoolId, body = {}) {
  return inviteMemberByEmail(actorSchoolId, {
    ...body,
    role: ROLES.Mentee,
  });
}

/** Door B — student applies to join a school (pending until admin activates). */
export async function applyToJoinSchool(uid, email, displayName, schoolId) {
  const sid = String(schoolId || "").trim();
  if (!sid) {
    const err = new Error("schoolId required");
    err.status = 400;
    throw err;
  }
  const school = await dbGet(
    "SELECT school_id, name FROM schools WHERE school_id = ?",
    [sid],
  );
  if (!school) {
    const err = new Error("School not found");
    err.status = 404;
    throw err;
  }
  const now = Date.now();
  const existing = await dbGet(
    `SELECT * FROM school_memberships WHERE uid = ? AND school_id = ?`,
    [uid, sid],
  );
  if (existing) {
    if (existing.status === STATUSES.active) {
      return {
        source: getPrimaryEngine(),
        data: { membership: mapMembership(existing), alreadyMember: true },
      };
    }
    if (existing.status === STATUSES.applied || existing.status === STATUSES.invited) {
      return {
        source: getPrimaryEngine(),
        data: { membership: mapMembership(existing), pending: true },
      };
    }
    await dbRun(
      `UPDATE school_memberships SET status = ?, updated_at = ?,
        email = COALESCE(NULLIF(?, ''), email),
        display_name = COALESCE(NULLIF(?, ''), display_name)
       WHERE id = ?`,
      [
        STATUSES.applied,
        now,
        String(email || "").toLowerCase(),
        String(displayName || "").trim(),
        existing.id,
      ],
    );
  } else {
    const id = `sm-${crypto.randomBytes(6).toString("hex")}`;
    await dbRun(
      `INSERT INTO school_memberships
        (id, school_id, uid, email, role, status, display_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        sid,
        uid,
        String(email || "").toLowerCase(),
        ROLES.Mentee,
        STATUSES.applied,
        String(displayName || "").trim(),
        now,
        now,
      ],
    );
  }
  const row = await dbGet(
    `SELECT * FROM school_memberships WHERE uid = ? AND school_id = ?`,
    [uid, sid],
  );
  return {
    source: getPrimaryEngine(),
    data: { membership: mapMembership(row), pending: true },
  };
}

/** Door B — attach only when already an active (or invited→activate) school member. */
export async function attachOnEnroll(uid, email, schoolId) {
  const sid = String(schoolId || "").trim();
  if (!sid) {
    const err = new Error("schoolId required to enroll");
    err.status = 400;
    throw err;
  }
  const now = Date.now();
  const existing = await dbGet(
    `SELECT * FROM school_memberships WHERE uid = ? AND school_id = ?`,
    [uid, sid],
  );
  if (existing) {
    if (existing.status === STATUSES.active) {
      await dbRun(
        `UPDATE users_mirror SET school_id = ?, active_school_id = ?, updated_at = ? WHERE uid = ?`,
        [sid, sid, now, uid],
      );
      return sid;
    }
    if (existing.status === STATUSES.invited) {
      await dbRun(
        `UPDATE school_memberships SET status = ?, updated_at = ? WHERE id = ?`,
        [STATUSES.active, now, existing.id],
      );
      await dbRun(
        `UPDATE users_mirror SET school_id = ?, active_school_id = ?, updated_at = ? WHERE uid = ?`,
        [sid, sid, now, uid],
      );
      return sid;
    }
    if (existing.status === STATUSES.applied) {
      const err = new Error(
        "Your join request is pending school approval",
      );
      err.status = 403;
      throw err;
    }
    const err = new Error("Apply to this school before enrolling");
    err.status = 403;
    throw err;
  }
  const err = new Error("Apply to this school before enrolling");
  err.status = 403;
  throw err;
}

/**
 * Server-side authorization boundary for protected school learning.
 * Catalog discovery stays public; modules/lessons/media require an active
 * membership in the owning school. Learners also need a course enrollment.
 * School staff may inspect their own school's learning content.
 */
export async function getLearningAccess(uid, trackId) {
  const tid = String(trackId || "").trim();
  if (!uid || !tid) return { allowed: false, reason: "Sign in required" };

  const track = await dbGet(
    "SELECT track_id, COALESCE(school_id, ?) AS school_id FROM tracks WHERE track_id = ?",
    [DEFAULT_SCHOOL_ID, tid],
  );
  if (!track) return { allowed: false, reason: "Course not found", status: 404 };

  const role = normalizeRole(await loadUserRole(uid));
  if (isSuperAdmin(role)) {
    return { allowed: true, schoolId: track.school_id, role, staff: true };
  }

  const membership = await dbGet(
    `SELECT id, role, status FROM school_memberships
     WHERE uid = ? AND school_id = ? AND status = 'active'
     LIMIT 1`,
    [uid, track.school_id],
  );
  if (!membership) {
    return {
      allowed: false,
      schoolId: track.school_id,
      role,
      reason: "Join this school and wait for approval to access its lessons",
      status: 403,
    };
  }

  // A missing membership role is a learner, not the user's global staff title.
  const memberRole = normalizeRole(membership.role || ROLES.Mentee);
  if (memberRole === ROLES.Mentor || memberRole === ROLES.SchoolAdmin) {
    return { allowed: true, schoolId: track.school_id, role: memberRole, staff: true };
  }

  const enrollment = await dbGet(
    `SELECT uid FROM enrollments
     WHERE uid = ? AND track_id = ? AND COALESCE(status, 'active') NOT IN ('cancelled', 'suspended')
     LIMIT 1`,
    [uid, tid],
  );
  if (!enrollment) {
    return {
      allowed: false,
      schoolId: track.school_id,
      role: memberRole,
      reason: "Enroll in this course to access its lessons",
      status: 403,
    };
  }

  // Revoked or expired purchases must also block learners who are already enrolled.
  const paidAccess = await dbGet(
    `SELECT e.status, e.expires_at, tp.active, tp.amount_minor
     FROM entitlements e
     LEFT JOIN track_pricing tp ON tp.track_id = e.track_id
     WHERE e.uid = ? AND e.track_id = ?`,
    [uid, tid],
  );
  if (paidAccess && Number(paidAccess.active) && Number(paidAccess.amount_minor) > 0 &&
      (paidAccess.status !== "active" ||
       (paidAccess.expires_at != null && Number(paidAccess.expires_at) <= Date.now()))) {
    return {
      allowed: false,
      schoolId: track.school_id,
      role: memberRole,
      reason: "Your access to this course has ended. Purchase the course to continue.",
      status: 402,
    };
  }

  return { allowed: true, schoolId: track.school_id, role: memberRole, staff: false };
}

export async function assertLearningAccess(uid, trackId) {
  const access = await getLearningAccess(uid, trackId);
  if (!access.allowed) {
    const err = new Error(access.reason || "Learning access denied");
    err.status = access.status || 403;
    throw err;
  }
  return access;
}

/** Recorded course payments for a school. Payouts are handled separately. */
export async function schoolMoneyStub(schoolId) {
  const { directCheckoutEnabled } = await import("./payments/providers.js");
  const modes = directCheckoutEnabled()
    ? "(o.mode IN ('live', 'direct', 'demo') OR (o.purchase_id IS NULL AND p.provider = 'demo'))"
    : "o.mode = 'live'";
  const rows = await dbAll(
    `SELECT p.purchase_id, p.track_id, p.currency, p.amount_minor, p.status,
            p.provider, p.provider_reference, p.paid_at, p.created_at,
            o.refunded_minor, t.title
     FROM purchases p
     LEFT JOIN payment_orders o ON o.purchase_id = p.purchase_id
     LEFT JOIN tracks t ON t.track_id = p.track_id
     WHERE p.school_id = ? AND ${modes}
       AND p.status IN ('paid', 'duplicate', 'refund_pending', 'refunded', 'partially_refunded')
     ORDER BY p.created_at DESC`,
    [schoolId],
  );
  const totals = new Map();
  for (const row of rows) {
    const entry = totals.get(row.currency) || {
      currency: row.currency, grossMinor: 0, refundedMinor: 0, netMinor: 0, count: 0,
    };
    entry.grossMinor += Number(row.amount_minor);
    entry.refundedMinor += Number(row.refunded_minor || 0);
    entry.netMinor = entry.grossMinor - entry.refundedMinor;
    entry.count += 1;
    totals.set(row.currency, entry);
  }
  const byCurrency = [...totals.values()];
  const primary = byCurrency.find((t) => t.currency === "KES") || byCurrency[0];
  return {
    schoolId,
    currency: primary?.currency || "KES",
    balance: primary ? primary.netMinor / 100 : 0,
    platformCutBps: Number(process.env.PLATFORM_CUT_BPS || 1000),
    note: "",
    revenueSplit: { status: "coming_soon", message: "Revenue split coming soon." },
    totals: byCurrency,
    recent: rows.slice(0, 50).map((row) => ({
      purchaseId: row.purchase_id,
      trackId: row.track_id,
      courseTitle: row.title || row.track_id,
      currency: row.currency,
      amountMinor: Number(row.amount_minor),
      refundedMinor: Number(row.refunded_minor || 0),
      status: row.status,
      provider: row.provider,
      reference: row.provider_reference,
      createdAt: Number(row.paid_at || row.created_at),
    })),
  };
}

export async function tutorPayoutsStub(schoolId) {
  return {
    schoolId,
    tutors: [],
    note: "Tutor payouts coming soon.",
  };
}

export { STATUSES, mapMembership };
