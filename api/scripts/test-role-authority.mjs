import assert from "node:assert/strict";
import test from "node:test";
import { schoolRoleFromMembership } from "../src/services/lmsRoleAuthority.js";
import { expandAllowedRoles } from "../src/constants/lmsRoles.js";

test("the same person can be staff in one school and a mentee in another", () => {
  assert.equal(
    schoolRoleFromMembership("Mentor", { role: "Mentor", status: "active" }),
    "Mentor",
  );
  assert.equal(
    schoolRoleFromMembership("Mentor", { role: "Mentee", status: "active" }),
    "Mentee",
  );
  assert.equal(
    schoolRoleFromMembership("SchoolAdmin", { role: "Mentee", status: "active" }),
    "Mentee",
  );
  assert.equal(schoolRoleFromMembership("SchoolAdmin", null), "Mentee");
});

test("platform admin stays global and is not a school membership", () => {
  assert.equal(
    schoolRoleFromMembership("SuperAdmin", { role: "Mentee", status: "active" }),
    "SuperAdmin",
  );
  assert.equal(expandAllowedRoles(["Admin"]).has("SuperAdmin"), true);
});
