import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import type { User } from "firebase/auth";

import { RoleShellPage } from "@/components/lms/RoleShellPage";
import { SchoolAdminChrome } from "@/components/lms/schoolAdmin/SchoolAdminChrome";
import { getFirebaseAuth } from "@/lib/firebase";
import {
  fetchCertificateExceptions,
  setCertificateException,
  type CertificateExceptionStudentDto,
  type MeDto,
} from "@/lib/lmsApi";

export const Route = createFileRoute("/school/certificates")({
  head: () => ({
    meta: [{ title: "Certificate access — School admin" }],
  }),
  component: CertificatesAdminPage,
});

function CertificatesAdminPage() {
  return (
    <RoleShellPage
      shell="school"
      title="Certificate access"
      blurb="Students who reach the pass mark can already download their certificates. Use this page for a special case."
    >
      {({ user, me }) => <CertificateAccessConsole user={user} me={me} />}
    </RoleShellPage>
  );
}

function CertificateAccessConsole({ me }: { user: User; me: MeDto }) {
  const schoolId = me.activeSchoolId || me.schoolId || "";
  const [courses, setCourses] = useState<{ track_id: string; title: string }[]>([]);
  const [trackId, setTrackId] = useState("");
  const [students, setStudents] = useState<CertificateExceptionStudentDto[]>([]);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(
    async (nextTrackId: string) => {
      const token = await getFirebaseAuth().currentUser?.getIdToken();
      if (!token || !schoolId) return;
      setBusy(true);
      setError(null);
      try {
        const envelope = await fetchCertificateExceptions(token, schoolId, nextTrackId || undefined);
        if (!envelope.ok || !envelope.data) {
          setError(envelope.error || "Could not load certificate access");
          return;
        }
        setCourses(envelope.data.courses || []);
        setStudents(envelope.data.students || []);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load certificate access");
      } finally {
        setBusy(false);
      }
    },
    [schoolId],
  );

  useEffect(() => {
    void load(trackId);
  }, [load, trackId]);

  async function save(nextEmail: string, enabled: boolean) {
    if (!trackId) {
      setError("Choose a course first");
      return;
    }
    const token = await getFirebaseAuth().currentUser?.getIdToken();
    if (!token) return;
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const envelope = await setCertificateException(token, schoolId, {
        email: nextEmail,
        trackId,
        enabled,
      });
      if (!envelope.ok) {
        setError(envelope.error || "Could not update certificate access");
        return;
      }
      setMsg(
        enabled
          ? `${nextEmail} can download this certificate.`
          : `${nextEmail} can no longer download this certificate unless they reach the pass mark.`,
      );
      setEmail("");
      await load(trackId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update certificate access");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SchoolAdminChrome
      title="Certificate access"
      blurb="Turn the switch on for a student who did not reach the pass mark. They can then download that course certificate."
      msg={msg}
    >
      {error ? (
        <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>
      ) : null}

      <label className="block text-sm">
        Course
        <select
          className="mt-2 w-full rounded-xl border border-border bg-card px-3 py-2"
          value={trackId}
          onChange={(event) => setTrackId(event.target.value)}
        >
          <option value="">Choose a course</option>
          {courses.map((course) => (
            <option key={course.track_id} value={course.track_id}>
              {course.title}
            </option>
          ))}
        </select>
      </label>

      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void save(email.trim().toLowerCase(), true);
        }}
      >
        <input
          className="flex-1 rounded-xl border border-border bg-card px-3 py-2 text-sm"
          type="email"
          placeholder="Student email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <button
          type="submit"
          disabled={busy || !trackId}
          className="rounded-full bg-ember-gradient px-5 py-2 text-sm font-semibold text-maroon-foreground disabled:opacity-50"
        >
          Allow certificate
        </button>
      </form>

      {busy && !students.length ? <p className="text-sm text-muted-foreground">Loading…</p> : null}

      <ul className="space-y-3">
        {students.map((student) => (
          <li
            key={student.uid}
            className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-card/40 px-4 py-3"
          >
            <div>
              <p className="font-medium">{student.displayName || student.email}</p>
              <p className="text-xs text-muted-foreground">{student.email}</p>
              <p className="text-xs text-muted-foreground">
                {student.score == null
                  ? "Assessments incomplete"
                  : `Score ${student.score}%`}
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <span>{student.enabled ? "Allowed" : "Locked"}</span>
              <input
                type="checkbox"
                role="switch"
                checked={student.enabled}
                disabled={busy}
                onChange={(event) => void save(student.email, event.target.checked)}
              />
            </label>
          </li>
        ))}
      </ul>
      {trackId && !busy && students.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No students on this course are below the pass mark.
        </p>
      ) : null}
    </SchoolAdminChrome>
  );
}
