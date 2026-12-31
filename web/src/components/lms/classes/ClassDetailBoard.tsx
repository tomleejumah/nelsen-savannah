import { Link } from "@tanstack/react-router";
import type { User } from "firebase/auth";
import { useCallback, useEffect, useState } from "react";

import { todayIso } from "@/components/lms/classes/ClassListBoard";
import {
  addSchoolClassLearner,
  fetchClassRosterOptions,
  fetchSchoolClass,
  fetchSchoolClassRegister,
  patchSchoolClassLearner,
  putSchoolClassRegister,
  type ClassRegisterMarkDto,
  type ClassRosterPersonDto,
  type MeDto,
  type SchoolClassDto,
  type SchoolClassLearnerDto,
} from "@/lib/lmsApi";

const STATUSES = ["present", "late", "absent", "excused"] as const;
/** Hidden until live sessions and the daily register are streamlined. Code stays. */
const SHOW_CLASS_REGISTER = false;

type Props = {
  user: User;
  me: MeDto;
  classId: string;
  backTo: "/school/classes" | "/teach/classes";
};

export function ClassDetailBoard({ user, me, classId, backTo }: Props) {
  const schoolId = me.activeSchoolId || me.schoolId || "";
  const [schoolClass, setSchoolClass] = useState<SchoolClassDto | null>(null);
  const [learners, setLearners] = useState<SchoolClassLearnerDto[]>([]);
  const [marks, setMarks] = useState<ClassRegisterMarkDto[]>([]);
  const [mentees, setMentees] = useState<ClassRosterPersonDto[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [canMark, setCanMark] = useState(false);
  const [day, setDay] = useState(todayIso);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [learnerUid, setLearnerUid] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [kemisUpi, setKemisUpi] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [parentEmail, setParentEmail] = useState("");

  const load = useCallback(async () => {
    if (!schoolId) {
      setError("Join a school to open this class.");
      setBusy(false);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const detail = await fetchSchoolClass(token, schoolId, classId);
      if (!detail.ok || !detail.data) {
        setError(detail.error || "Could not load this class");
        return;
      }
      setSchoolClass(detail.data.class);
      setLearners(detail.data.learners);
      setCanManage(detail.data.canManage);
      if (SHOW_CLASS_REGISTER) {
        const register = await fetchSchoolClassRegister(token, schoolId, classId, day);
        if (!register.ok || !register.data) {
          setError(register.error || "Could not load the register");
          return;
        }
        setMarks(register.data.marks);
        setCanMark(register.data.canMark);
      }
      if (detail.data.canManage) {
        const options = await fetchClassRosterOptions(token, schoolId);
        setMentees(options.data?.mentees || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    } finally {
      setBusy(false);
    }
  }, [classId, day, schoolId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  function setStatus(uid: string, status: ClassRegisterMarkDto["status"]) {
    setMarks((current) =>
      current.map((mark) => (mark.uid === uid ? { ...mark, status } : mark)),
    );
  }

  async function saveRegister() {
    setMsg(null);
    const payload = marks
      .filter((mark) => mark.status)
      .map((mark) => ({ uid: mark.uid, status: mark.status as string }));
    if (payload.length === 0) {
      setError("Mark at least one learner before saving.");
      return;
    }
    try {
      const token = await user.getIdToken();
      const saved = await putSchoolClassRegister(token, schoolId, classId, {
        day,
        marks: payload,
      });
      if (!saved.ok || !saved.data) {
        setError(saved.error || "Could not save the register");
        return;
      }
      setMarks(saved.data.marks);
      setMsg("Register saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    }
  }

  async function onAddLearner(event: React.FormEvent) {
    event.preventDefault();
    setMsg(null);
    try {
      const token = await user.getIdToken();
      const added = await addSchoolClassLearner(token, schoolId, classId, {
        uid: learnerUid,
        admissionNumber,
        kemisUpi,
        parentName,
        parentPhone,
        parentEmail,
      });
      if (!added.ok) {
        setError(added.error || "Could not add the learner");
        return;
      }
      setLearnerUid("");
      setAdmissionNumber("");
      setKemisUpi("");
      setParentName("");
      setParentPhone("");
      setParentEmail("");
      setMsg("Learner saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    }
  }

  async function transferLearner(uid: string) {
    try {
      const token = await user.getIdToken();
      const patched = await patchSchoolClassLearner(token, schoolId, classId, uid, {
        status: "transferred",
      });
      if (!patched.ok) {
        setError(patched.error || "Could not update the learner");
        return;
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error");
    }
  }

  if (busy) return <p className="text-sm text-muted-foreground">Loading class…</p>;

  const activeLearners = learners.filter((learner) => learner.status === "active");

  return (
    <div className="space-y-8">
      <Link to={backTo} className="text-xs font-medium text-ember underline-offset-2 hover:underline">
        ← Classes
      </Link>
      {error ? (
        <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>
      ) : null}
      {msg ? <p className="text-sm text-ember">{msg}</p> : null}
      {schoolClass ? (
        <div>
          <h2 className="font-display text-2xl font-semibold">{schoolClass.name}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {schoolClass.grade}
            {schoolClass.stream ? ` ${schoolClass.stream}` : ""} · {schoolClass.academicYear}
            {schoolClass.classTeacherName ? ` · ${schoolClass.classTeacherName}` : ""}
          </p>
        </div>
      ) : null}

      {SHOW_CLASS_REGISTER ? (
      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold">Daily register</h3>
            <p className="text-sm text-muted-foreground">
              Present, late, absent, and excused. This is separate from live-session attendance.
            </p>
          </div>
          <label className="text-sm">
            Day
            <input
              type="date"
              value={day}
              onChange={(event) => setDay(event.target.value)}
              className="mt-1 block rounded-xl border border-border bg-background px-3 py-2"
            />
          </label>
        </div>
        {marks.length === 0 ? (
          <p className="text-sm text-muted-foreground">Add learners before taking the register.</p>
        ) : (
          <ul className="space-y-3">
            {marks.map((mark) => (
              <li
                key={mark.uid}
                className="rounded-2xl border border-border/70 bg-card/40 px-4 py-3"
              >
                <p className="font-medium">{mark.displayName}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {STATUSES.map((status) => (
                    <button
                      key={status}
                      type="button"
                      disabled={!canMark}
                      onClick={() => setStatus(mark.uid, status)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold capitalize ${
                        mark.status === status
                          ? "bg-ember-gradient text-maroon-foreground"
                          : "border border-border"
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
        {canMark && marks.length > 0 ? (
          <button
            type="button"
            onClick={() => void saveRegister()}
            className="rounded-full bg-ember-gradient px-4 py-2 text-sm font-semibold text-maroon-foreground"
          >
            Save register
          </button>
        ) : null}
      </section>
      ) : null}

      <section className="space-y-3">
        <h3 className="font-display text-lg font-semibold">Learners</h3>
        {activeLearners.length === 0 ? (
          <p className="text-sm text-muted-foreground">No learners in this class yet.</p>
        ) : (
          <ul className="space-y-3">
            {activeLearners.map((learner) => (
              <li
                key={learner.uid}
                className="rounded-2xl border border-border/70 bg-card/40 px-4 py-3 text-sm"
              >
                <p className="font-medium">{learner.displayName}</p>
                <p className="mt-1 text-muted-foreground">
                  {learner.admissionNumber ? `Adm ${learner.admissionNumber}` : "No admission number"}
                  {learner.kemisUpi ? ` · UPI ${learner.kemisUpi}` : ""}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Parent: {learner.parentName || "—"}
                  {learner.parentPhone ? ` · ${learner.parentPhone}` : ""}
                  {learner.parentEmail ? ` · ${learner.parentEmail}` : ""}
                </p>
                {canManage ? (
                  <button
                    type="button"
                    onClick={() => void transferLearner(learner.uid)}
                    className="mt-2 text-xs font-medium text-ember"
                  >
                    Mark transferred
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {canManage ? (
        <form
          onSubmit={(event) => void onAddLearner(event)}
          className="space-y-3 rounded-2xl border border-border/70 bg-card/40 px-4 py-4"
        >
          <h3 className="font-display text-lg font-semibold">Add learner</h3>
          <label className="block text-sm">
            Student
            <select
              value={learnerUid}
              onChange={(event) => setLearnerUid(event.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              required
            >
              <option value="">Choose a student</option>
              {mentees.map((mentee) => (
                <option key={mentee.uid} value={mentee.uid}>
                  {mentee.displayName}
                </option>
              ))}
            </select>
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              Admission number
              <input
                value={admissionNumber}
                onChange={(event) => setAdmissionNumber(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="text-sm">
              KEMIS UPI
              <input
                value={kemisUpi}
                onChange={(event) => setKemisUpi(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="text-sm">
              Parent name
              <input
                value={parentName}
                onChange={(event) => setParentName(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="text-sm">
              Parent phone
              <input
                value={parentPhone}
                onChange={(event) => setParentPhone(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </label>
            <label className="text-sm sm:col-span-2">
              Parent email
              <input
                value={parentEmail}
                onChange={(event) => setParentEmail(event.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
              />
            </label>
          </div>
          <button
            type="submit"
            className="rounded-full bg-ember-gradient px-4 py-2 text-sm font-semibold text-maroon-foreground"
          >
            Save learner
          </button>
        </form>
      ) : null}
    </div>
  );
}
