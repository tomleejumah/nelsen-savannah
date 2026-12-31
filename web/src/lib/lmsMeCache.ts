import type { MeDto } from "@/lib/lmsApi";

const KEY = "nelsen-lms-me";

type CachedMe = {
  uid: string;
  schoolId: string | null;
  me: MeDto;
};

export function readCachedMe(uid: string): MeDto | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedMe;
    if (parsed?.uid !== uid || !parsed.me) return null;
    return parsed.me;
  } catch {
    return null;
  }
}

export function writeCachedMe(me: MeDto) {
  if (!me?.uid) return;
  const payload: CachedMe = {
    uid: me.uid,
    schoolId: me.activeSchoolId || me.schoolId || null,
    me,
  };
  localStorage.setItem(KEY, JSON.stringify(payload));
}

export function clearCachedMe() {
  localStorage.removeItem(KEY);
}
