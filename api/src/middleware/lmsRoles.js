/** Role gate for LMS admin/mentor routes */

import { expandAllowedRoles, normalizeRole, ROLES } from "../constants/lmsRoles.js";
import { lmsErr } from "../utils/lmsResponse.js";
import { getPrimaryEngine } from "../db/lmsDb.js";
import {
  loadEffectiveRole,
  loadPlatformRole,
} from "../services/lmsRoleAuthority.js";

export async function loadUserRole(uid) {
  return loadPlatformRole(uid);
}

function platformOnly(allowed) {
  return allowed.every((role) => {
    const normalized = normalizeRole(role);
    return normalized === ROLES.SuperAdmin;
  });
}

export function requireRoles(...allowed) {
  return async (req, res, next) => {
    try {
      const role = platformOnly(allowed)
        ? await loadPlatformRole(req.user.uid)
        : await loadEffectiveRole(req.user.uid);
      req.user.role = role;
      const allowedSet = expandAllowedRoles(allowed);
      if (!allowedSet.has(role)) {
        return lmsErr(
          res,
          `Requires role: ${allowed.join("|")}`,
          403,
          getPrimaryEngine(),
        );
      }
      next();
    } catch (err) {
      return lmsErr(res, err.message, 500, getPrimaryEngine());
    }
  };
}
