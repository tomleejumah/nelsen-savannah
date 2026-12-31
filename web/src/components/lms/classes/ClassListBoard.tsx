import { Link } from "@tanstack/react-router";
import type { User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";

import {
  createSchoolClass,
  fetchClassRosterOptions,
  fetchSchoolClasses,
  type ClassRosterPersonDto,
  type MeDto,
  type SchoolClassDto,
} from "@/lib/lmsApi";

type Props = {
  user: User;
  me: MeDto;
  detailTo: "/school/classes/$classId" | "/teach/classes/$classId";
};

export function todayIso() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function ClassListBoard({ user, me, detailTo }: Props) {
  const schoolId = me.activeSchoolId || me.schoolId || "";
  const [classes, setClasses] = useState<SchoolClassDto[]>([]);
  const [teachers, setTeachers] = useState<ClassRosterPersonDto[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [grade, setGrade] = useState("Grade 1");
  const [stream, setStream] = useState("");
  const [academicYear, setAcademicYear] = useState(String(new Date().getFullYear()));
  const [classTeacherUid, setClassTeacherUid] = useState("");

  const load = useCallback(async () => {
    if (!schoolId) {
      setError("Join a school to open classes.");
      setBusy(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const listed = await fetchSchoolClasses(token, schoolId);
      if (!listed.ok || !listed.data) {
        setError(listed.error || "Could not load classes");
        return;
      }
      setClasses(listed.data.classes);
      setCanManage(listed.data.canManage);
      if (listed.data.canManage) {
        const options = await fetchClassRosterOptions(token, schoolId);
        setTeachers(options.data?.teachers || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setBusy(false);
    }
  }, [schoolId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onCreate(event: React.FormEvent) {
    event.preventDefault();
    setMsg(null);
    try {
      const token = await user.getIdToken();
      const created = await createSchoolClass(token, schoolId, {
        grade,
        stream,
        academicYear,
        classTeacherUid,
      });
      if (!created.ok) {
        setError(created.error || "Could not create the class");
        return;
      }
      setStream("");
      setMsg("Class saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    }
  }

  if (busy) return <p className="text-sm text-muted-foreground">Loading classes…</p>;

  return (
    <div className="space-y-8">
      {error ? (
        <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>
      ) : null}
      {msg ? <p className="text-sm text-ember">{msg}</p> : null}

      {canManage ? (
        <form
          onSubmit={(event) => void onCreate(event)}
          className="space-y-3 rounded-2xl border border-border/70 bg-card/40 px-4 py-4"
        >
          <h3 className="font-display text-lg font-semibold">New class</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Grade
              <input
                value={grade}
                onChange={(event) => setGrade(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                required
              />
            </label>
            <label className="text-sm">
              Stream
              <input
                value={stream}
                onChange={(event) => setStream(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
                placeholder="East"
              />
            </label>
            <label className="text-sm">
              Academic year
              <input
                value={academicYear}
                onChange={(event) => setAcademicYear(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="text-sm">
              Class teacher
              <select
                value={classTeacherUid}
                onChange={(event) => setClassTeacherUid(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              >
                <option value="">Unassigned</option>
                {teachers.map((teacher) => (
                  <option key={teacher.uid} value={teacher.uid}>
                    {teacher.displayName}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="submit"
            className="rounded-full bg-ember-gradient px-4 py-2 text-sm font-semibold text-maroon-foreground"
          >
            Save class
          </button>
        </form>
      ) : null}

      {classes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {canManage
            ? "Create a class, then add learners and take today’s register."
            : "No class is assigned to you yet."}
        </p>
      ) : (
        <ul className="space-y-3">
          {classes.map((schoolClass) => (
            <li key={schoolClass.classId}>
              <Link
                to={detailTo}
                params={{ classId: schoolClass.classId }}
                className="block rounded-2xl border border-border/70 bg-card/40 px-5 py-4 transition hover:border-ember/40"
              >
                <p className="font-display text-lg font-semibold">{schoolClass.name}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {schoolClass.academicYear} · {schoolClass.learnerCount} learners
                  {schoolClass.classTeacherName ? ` · ${schoolClass.classTeacherName}` : ""}
                  {schoolClass.status !== "active" ? ` · ${schoolClass.status}` : ""}
                </p>
                <p className="mt-3 text-xs font-medium text-ember">Open register →</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
