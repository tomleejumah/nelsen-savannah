import { signOut, type Auth } from "firebase/auth";

import { getFirebaseAuth } from "@/lib/firebase";
import { clearCachedMe } from "@/lib/lmsMeCache";

/**
 * Sign out and ignore stale /lms/me responses that resolve after logout.
 * Call sites should clear local `me`/`user` in onAuthStateChanged; this
 * bumps a generation so in-flight profile loads can no-op.
 */
let authGeneration = 0;
let authIdentity: string | null | undefined;

export function getAuthGeneration() {
  return authGeneration;
}

export function syncAuthGeneration(uid: string | null) {
  if (authIdentity !== uid) {
    authIdentity = uid;
    authGeneration += 1;
  }
  return authGeneration;
}

export function bumpAuthGeneration() {
  authIdentity = undefined;
  authGeneration += 1;
  return authGeneration;
}

export async function signOutFully(auth?: Auth) {
  bumpAuthGeneration();
  clearCachedMe();
  const a = auth ?? getFirebaseAuth();
  await signOut(a);
}
