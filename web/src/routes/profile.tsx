import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  onAuthStateChanged,
  updateProfile,
  type User,
} from "firebase/auth";

import {
  BookOpen,
  Building2,
  CreditCard,
  LogIn,
  LogOut,
  Mail,
  UserRound,
} from "lucide-react";

import { getFirebaseAuth } from "@/lib/firebase";
import { getAuthGeneration, syncAuthGeneration, signOutFully } from "@/lib/lmsAuth";
import {
  fetchLmsMe,
  fetchMyEnrollments,
  fetchMyPurchases,
  patchMyProfile,
  paymentStatusLabel,
  uploadProfilePhoto,
  type EnrollmentDto,
  type MeDto,
  type PurchaseDto,
} from "@/lib/lmsApi";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Profile — Nelsen Savannah" },
      {
        name: "description",
        content: "Your name, email, enrollments, schools, and payment stub.",
      },
    ],
  }),
  component: ProfilePage,
});

function ProfilePage() {
  const [user, setUser] = useState<User | null>(null);
  const [me, setMe] = useState<MeDto | null>(null);
  const [enrollments, setEnrollments] = useState<EnrollmentDto[]>([]);
  const [purchases, setPurchases] = useState<PurchaseDto[]>([]);
  const [authReady, setAuthReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameDraft, setNameDraft] = useState("");
  const [bioDraft, setBioDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [photoDraft, setPhotoDraft] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [savedNote, setSavedNote] = useState<string | null>(null);

  const load = useCallback(async (u: User, gen: number) => {
    setLoading(true);
    setError(null);
    try {
      const token = await u.getIdToken();
      if (gen !== getAuthGeneration()) return;
      const [meEnv, enrollEnv, payEnv] = await Promise.all([
        fetchLmsMe(token),
        fetchMyEnrollments(token),
        fetchMyPurchases(token),
      ]);
      if (gen !== getAuthGeneration()) return;
      if (!meEnv.ok || !meEnv.data) {
        setMe(null);
        setError(meEnv.error || "Could not load profile");
      } else {
        setMe(meEnv.data);
        setNameDraft(meEnv.data.displayName || u.displayName || "");
        setBioDraft(meEnv.data.bio || "");
        setPhotoDraft(meEnv.data.photoUrl || u.photoURL || null);
      }
      setEnrollments(enrollEnv.data?.enrollments || []);
      setPurchases(payEnv.data?.purchases || []);
    } catch (err) {
      if (gen !== getAuthGeneration()) return;
      setError(err instanceof Error ? err.message : "Network error");
      setMe(null);
      setEnrollments([]);
      setPurchases([]);
    } finally {
      if (gen === getAuthGeneration()) setLoading(false);
    }
  }, []);

  useEffect(() => {
    return onAuthStateChanged(getFirebaseAuth(), (next) => {
      const gen = syncAuthGeneration(next?.uid ?? null);
      setUser(next);
      setAuthReady(true);
      if (next) void load(next, gen);
      else {
        setMe(null);
        setEnrollments([]);
        setPurchases([]);
        setNameDraft("");
        setBioDraft("");
        setPhotoDraft(null);
      }
    });
  }, [load]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let inFlight = false;
    const gen = getAuthGeneration();
    const refresh = async () => {
      if (inFlight || document.visibilityState === "hidden") return;
      inFlight = true;
      try {
        const token = await user.getIdToken();
        const envelope = await fetchLmsMe(token);
        if (!cancelled && gen === getAuthGeneration() && envelope.ok && envelope.data) {
          setMe(envelope.data);
        }
      } catch {
        // Preserve the displayed profile if a background refresh fails.
      } finally {
        inFlight = false;
      }
    };
    const onVisible = () => void refresh();
    const timer = window.setInterval(onVisible, 30000);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user]);

  async function onSaveName(e: FormEvent) {
    e.preventDefault();
    if (!user) return;
    const nextName = nameDraft.trim();
    if (!nextName) {
      setError("Name cannot be empty");
      return;
    }
    setSaving(true);
    setError(null);
    setSavedNote(null);
    try {
      await updateProfile(user, { displayName: nextName });
      const token = await user.getIdToken(true);
      const saved = await patchMyProfile(token, {
        displayName: nextName,
        bio: bioDraft.trim(),
        photoUrl: photoDraft || user.photoURL || me?.photoUrl || "",
      });
      if (!saved.ok || !saved.data) {
        throw new Error(saved.error || "Could not save profile");
      }
      const gen = getAuthGeneration();
      await load(user, gen);
      setSavedNote("Profile updated");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save name");
    } finally {
      setSaving(false);
    }
  }

  async function onPhotoPicked(file: File | null) {
    if (!user || !file) return;
    if (!file.type.startsWith("image/")) {
      setError("Choose an image file");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("Profile photo must be 8 MB or smaller");
      return;
    }
    setPhotoUploading(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const url = await uploadProfilePhoto(token, file);
      const saved = await patchMyProfile(token, { photoUrl: url });
      if (!saved.ok) throw new Error(saved.error || "Could not save profile photo");
      await updateProfile(user, { photoURL: url });
      setPhotoDraft(url);
      setSavedNote("Profile photo updated");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not upload profile photo");
    } finally {
      setPhotoUploading(false);
    }
  }

  function onLogout() {
    setMe(null);
    setUser(null);
    setEnrollments([]);
    void signOutFully();
  }

  if (!authReady) {
    return (
      <div className="pb-24 pt-40">
        <p className="text-center text-sm text-muted-foreground">Checking your session…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="pb-24 pt-36 sm:pt-44">
        <div className="mx-auto max-w-lg px-5 text-center sm:px-8">
          <p className="eyebrow text-ember">Profile</p>
          <h1 className="mt-4 text-4xl font-bold">Sign in to view your profile</h1>
          <p className="mt-4 text-muted-foreground">
            Name, email, enrollments, schools, and payments live on your account.
          </p>
          <Link
            to="/login"
            className="mt-8 inline-flex items-center gap-2 rounded-full bg-ember-gradient px-6 py-3 font-display text-sm font-semibold text-maroon-foreground shadow-ember-glow"
          >
            <LogIn className="h-4 w-4" /> Sign in
          </Link>
        </div>
      </div>
    );
  }

  const schools = (me?.memberships || []).filter((m) => m.status === "active");

  return (
    <div className="pb-24 pt-36 sm:pt-44">
      <div className="mx-auto max-w-3xl px-5 sm:px-8">
        <p className="eyebrow text-ember">Profile</p>
        <h1 className="mt-3 text-3xl font-bold sm:text-5xl">Your account</h1>
        <p className="mt-3 text-muted-foreground">
          Manage how you show up in school wings and learning.
        </p>

        {error ? (
          <p className="mt-6 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        {savedNote ? (
          <p className="mt-6 rounded-xl bg-brand/10 px-4 py-3 text-sm text-brand-soft">
            {savedNote}
          </p>
        ) : null}

        <section className="mt-10 rounded-3xl border border-border/70 bg-card p-6 sm:p-8">
          <div className="flex items-start gap-4">
            <label className="group relative cursor-pointer" title="Change profile photo">
              {photoDraft || user.photoURL || me?.photoUrl ? (
                <img
                  src={photoDraft || user.photoURL || me?.photoUrl || ""}
                  alt=""
                  className="h-14 w-14 rounded-full object-cover"
                />
              ) : (
                <span className="icon-chip-lg">
                  <UserRound className="h-5 w-5" />
                </span>
              )}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={photoUploading}
                onChange={(e) => void onPhotoPicked(e.target.files?.[0] || null)}
              />
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-background px-2 py-0.5 text-[10px] shadow">
                {photoUploading ? "Uploading…" : "Change"}
              </span>
            </label>
            <div className="min-w-0 flex-1">
              <p className="font-display text-lg font-semibold">
                {me?.displayName || user.displayName || "Learner"}
              </p>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {me?.userRole || "Mentee"}
                {loading ? " · Refreshing…" : ""}
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void onSaveName(e)} className="mt-8 space-y-4">
            <label className="block text-sm">
              <span className="font-medium text-foreground">Display name</span>
              <input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="mt-1.5 h-11 w-full rounded-xl border border-input bg-background px-3 text-sm"
                autoComplete="name"
              />
            </label>
            <label className="block text-sm">
              <span className="font-medium text-foreground">Bio</span>
              <textarea
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                rows={4}
                maxLength={1000}
                className="mt-1.5 w-full resize-y rounded-xl border border-input bg-background px-3 py-2.5 text-sm"
                placeholder="Tell learners a little about yourself"
              />
            </label>
            <label className="block text-sm">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <Mail className="h-3.5 w-3.5 text-ember" /> Email
              </span>
              <input
                value={me?.email || user.email || ""}
                readOnly
                className="mt-1.5 h-11 w-full rounded-xl border border-input bg-muted/40 px-3 text-sm text-muted-foreground"
              />
              <span className="mt-1 block text-xs text-muted-foreground">
                Email comes from your sign-in provider and can’t be changed here.
              </span>
            </label>
            <button
              type="submit"
              disabled={saving}
              className="rounded-full bg-ember-gradient px-5 py-2.5 font-display text-sm font-semibold text-maroon-foreground shadow-ember-glow disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save profile"}
            </button>
          </form>
        </section>

        <section className="mt-8 rounded-3xl border border-border/70 bg-card p-6 sm:p-8">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <BookOpen className="h-5 w-5 text-ember" /> Enrolled courses
          </h2>
          {enrollments.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              No enrollments yet.{" "}
              <Link to="/learning" className="font-medium text-maroon hover:underline">
                Browse tracks
              </Link>
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
              {enrollments.map((e) => (
                <li key={e.trackId}>
                  <Link
                    to="/learning/$trackId"
                    params={{ trackId: e.trackId }}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 px-4 py-3 transition-colors hover:bg-accent/50"
                  >
                    <span>
                      <span className="block font-medium">
                        {e.courseTitle || e.trackId}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {e.status} · {e.trackPercent}% complete
                      </span>
                    </span>
                    <span className="text-xs font-semibold text-ember">Open</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-8 rounded-3xl border border-border/70 bg-card p-6 sm:p-8">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Building2 className="h-5 w-5 text-ember" /> Schools
          </h2>
          {schools.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              {me?.unaffiliated || me?.needsSchoolPick
                ? "You’re not in a school yet — pick one on Learning, or enroll in a track to join that wing."
                : `Active school: ${me?.schoolName || me?.activeSchoolId || "none"}`}
            </p>
          ) : (
            <ul className="mt-5 space-y-3">
              {schools.map((s) => (
                <li
                  key={s.id || s.schoolId}
                  className="rounded-2xl border border-border/60 px-4 py-3"
                >
                  <p className="font-medium">{s.schoolName || s.schoolId}</p>
                  <p className="text-xs text-muted-foreground">
                    {s.role}
                    {s.schoolId === (me?.activeSchoolId || me?.schoolId)
                      ? " · active"
                      : ""}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-8 rounded-3xl border border-border/70 bg-secondary/40 p-6 sm:p-8">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <CreditCard className="h-5 w-5 text-ember" /> Purchases
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Your course payments, receipts, and refunds.
          </p>
          {purchases.length === 0 ? (
            <p className="mt-4 text-sm text-muted-foreground">No purchases yet.</p>
          ) : (
            <ul className="mt-4 space-y-2">
              {purchases.map((p) => (
                <li
                  key={p.purchaseId}
                  className="rounded-2xl border border-border/60 bg-card/60 px-4 py-3 text-sm"
                >
                  <p className="font-medium">{p.courseTitle || p.trackId}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.currency} {(p.amountMinor / 100).toFixed(2)} · {paymentStatusLabel(p.status)}
                    {` · ${new Date(p.paidAt || p.createdAt).toLocaleDateString()}`}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {p.entitlement?.status === "active"
                      ? "Course access active"
                      : p.entitlement?.status === "revoked"
                        ? "Course access removed"
                        : "No course access granted by this payment"}
                    {p.provider === "demo" ? " · Demo purchase" : ""}
                  </p>
                  {p.provider !== "demo" ? (
                    <Link
                      to="/payment-result"
                      search={{ payment: p.purchaseId, platform: "web" }}
                      className="mt-2 inline-block text-xs font-semibold underline"
                    >
                      {p.status === "paid" ? "View receipt" : "View payment"}
                    </Link>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            to="/learning"
            className="rounded-full bg-ember-gradient px-5 py-2.5 font-display text-sm font-semibold text-maroon-foreground shadow-ember-glow"
          >
            Go to learning
          </Link>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-5 py-2.5 font-display text-sm font-semibold text-foreground hover:bg-accent"
          >
            <LogOut className="h-4 w-4" /> Log out
          </button>
        </div>
      </div>
    </div>
  );
}
