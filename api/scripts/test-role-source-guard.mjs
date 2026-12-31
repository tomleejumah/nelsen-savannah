// Source-level regression guard for the legacy role reconciliation boundary.
// Integration/RTDB rules acceptance is tracked separately in the roadmap.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const source = readFileSync(new URL("../src/services/lmsMeService.js", import.meta.url), "utf8");
const getMe = source.slice(source.indexOf("export async function getMe("), source.indexOf("export async function listUploadedMaterials("));
assert.ok(getMe.includes("const role = normalizeRole(user?.role);"), "primary roles must determine global role");
assert.ok(getMe.includes("reconcileActiveSchoolRole("), "GET /lms/me must project the active school membership");
assert.ok(!getMe.includes("setUserRole("), "GET /lms/me must not mutate global role based on RTDB");
assert.ok(!getMe.includes("readRoleFromRtdb("), "GET /lms/me must not use legacy RTDB as a role authority");
const payloadStart = source.indexOf("function mePayload(");
const payloadEnd = source.indexOf("export async function upsertUserFromToken(", payloadStart);
const payload = source.slice(payloadStart, payloadEnd);
assert.match(payload, /const effectiveRole = normalizeRole\(extras\.activeSchoolRole \|\| globalRole\)/, "visible role must follow active school membership");
assert.match(payload, /userRole: effectiveRole/, "web clients must receive the active school role as userRole");
assert.match(payload, /shell: shellFor\(effectiveRole\)/, "workspace routing must follow the active school role");
assert.match(payload, /globalRole,/, "platform role must remain separately available");
assert.match(getMe, /const role = ROLES\.Mentee;/, "RTDB-only fallback must be unprivileged");
const membership = readFileSync(new URL("../src/services/lmsMembershipService.js", import.meta.url), "utf8");
const access = membership.slice(membership.indexOf("export async function getLearningAccess("), membership.indexOf("export async function assertLearningAccess("));
assert.ok(access.includes("normalizeRole(membership.role || ROLES.Mentee)"), "missing school role must not inherit global staff title");
const schools = readFileSync(new URL("../src/services/lmsSchoolService.js", import.meta.url), "utf8");
const patchRole = schools.slice(schools.indexOf("export async function patchSchoolMemberRole("), schools.indexOf("export async function updateSchoolBranding("));
assert.match(patchRole, /applySchoolRoleChange\(targetUid, nextRole, schoolId\)/, "school role assignment must update that school and then the active-school mirror");
assert.match(patchRole, /schoolRole: changed\.schoolRole/, "role assignment response must return the school role");
const authority = readFileSync(new URL("../src/services/lmsRoleAuthority.js", import.meta.url), "utf8");
assert.match(authority, /UPDATE school_memberships SET role = \?/, "school role assignment must update membership role");
assert.match(authority, /if \(isSuperAdmin\(globalRole\)\) return ROLES\.SuperAdmin/, "school assignment must preserve platform SuperAdmin privilege");
assert.match(patchRole, /status = 'active' LIMIT 1/, "only active school memberships may be assigned");
const statusChange = schools.slice(schools.indexOf("export async function setSchoolMemberStatus("), schools.indexOf("export async function", schools.indexOf("export async function setSchoolMemberStatus(") + 20));
assert.match(statusChange, /SELECT school_id, role FROM school_memberships/, "role reconciliation must read other active school memberships");
assert.match(statusChange, /status = 'active'/, "suspended membership must not drive role projection");
assert.ok(!statusChange.includes("setUserRole(uid, ROLES.Mentee)"), "suspending a school must not blindly demote globally");
const invites = readFileSync(new URL("../src/services/lmsMembershipService.js", import.meta.url), "utf8");
for (const flow of ["claimInvitesForUser", "inviteMemberByEmail", "claimInviteByToken"]) {
  const start = invites.indexOf("export async function " + flow + "(");
  assert.ok(start >= 0, flow + " must exist");
  const end = invites.indexOf("\nexport async function ", start + 1);
  const body = invites.slice(start, end < 0 ? undefined : end);
  assert.ok(body.includes("syncInvitedSchoolRole("), flow + " must project the school role");
}
assert.ok(invites.includes("status = 'active' LIMIT 1"), "only active memberships drive role projection");
assert.ok(invites.includes("if (isSuperAdmin(current)) return"), "invites must preserve platform SuperAdmin");
console.log("Role source guard passed");
