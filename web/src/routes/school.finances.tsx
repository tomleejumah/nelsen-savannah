import { useCallback, useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import type { User } from "firebase/auth";

import { RoleShellPage } from "@/components/lms/RoleShellPage";
import { SchoolAdminChrome } from "@/components/lms/schoolAdmin/SchoolAdminChrome";
import { useSchoolAdmin } from "@/components/lms/schoolAdmin/useSchoolAdmin";
import {
  fetchSchoolMoney,
  paymentStatusLabel,
  refundPayment,
  type MeDto,
} from "@/lib/lmsApi";

export const Route = createFileRoute("/school/finances")({
  head: () => ({
    meta: [{ title: "Finances — School admin" }],
  }),
  component: FinancesPage,
});

type Money = NonNullable<Awaited<ReturnType<typeof fetchSchoolMoney>>["data"]>;

function money(currency: string, amount: number) {
  return `${currency} ${(amount / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function FinancesPage() {
  return (
    <RoleShellPage
      shell="school"
      title="Finances"
      blurb="Course payments, refunds, and tutor payouts."
    >
      {({ user, me }) => <FinancesConsole user={user} me={me} />}
    </RoleShellPage>
  );
}

function FinancesConsole({ user, me }: { user: User; me: MeDto }) {
  const a = useSchoolAdmin(user, me);
  const schoolId = me.activeSchoolId || me.schoolId || "";
  const [data, setData] = useState<Money | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refunding, setRefunding] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const role = me.globalRole || me.userRole;
  const canRefund = role === "SuperAdmin" || role === "Admin";

  const load = useCallback(async () => {
    if (!schoolId) {
      setLoading(false);
      return;
    }
    try {
      const result = await fetchSchoolMoney(await user.getIdToken(), schoolId);
      if (!result.ok || !result.data) {
        setError(result.error || "Could not load finances");
        return;
      }
      setData(result.data);
      setError(null);
    } catch {
      setError("Could not load finances");
    } finally {
      setLoading(false);
    }
  }, [schoolId, user]);

  useEffect(() => {
    void load();
  }, [load]);

  async function submitRefund() {
    if (!refunding || !reason.trim() || busy) return;
    setBusy(true);
    try {
      const result = await refundPayment(await user.getIdToken(), refunding, reason.trim());
      if (!result.ok) {
        setError(result.error || "Could not request the refund");
        return;
      }
      setRefunding(null);
      setReason("");
      await load();
    } catch {
      setError("Could not request the refund. Refresh to check its status.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SchoolAdminChrome
      title="Finances"
      blurb="Course payments, refunds, and tutor payouts for this school."
      msg={a.msg}
    >
      <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-lg font-semibold">Revenue</h3>
          <button type="button" onClick={() => void load()} className="text-sm underline">
            Refresh
          </button>
        </div>
        {loading ? <p className="text-sm text-muted-foreground">Loading finances…</p> : null}
        {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
        {data ? (
          <>
            {data.totals?.length ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {data.totals.map((t) => (
                  <div key={t.currency} className="rounded-xl bg-muted/50 p-4">
                    <p className="text-xs text-muted-foreground">Net payments ({t.currency})</p>
                    <p className="mt-1 font-display text-2xl font-semibold">
                      {money(t.currency, t.netMinor)}
                    </p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {t.count} payment{t.count === 1 ? "" : "s"} · Gross {money(t.currency, t.grossMinor)} · Refunded {money(t.currency, t.refundedMinor)}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No course payments yet.</p>
            )}
            {data.note ? <p className="text-xs text-muted-foreground">{data.note}</p> : null}
          </>
        ) : null}
      </section>

      <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-semibold">Revenue split</h3>
          <span className="rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
            Coming soon
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {data?.revenueSplit?.message || "Revenue split coming soon."}
        </p>
      </section>

      <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-5">
        <h3 className="font-display text-lg font-semibold">Recent payments</h3>
        {data?.recent?.length ? (
          <ul className="divide-y divide-border">
            {data.recent.map((p) => (
              <li key={p.purchaseId} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{p.courseTitle}</p>
                    <p className="break-all text-xs text-muted-foreground">
                      {new Date(p.createdAt).toLocaleDateString()} · {p.reference}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">{money(p.currency, p.amountMinor)}</p>
                    <p className="text-xs text-muted-foreground">{paymentStatusLabel(p.status)}</p>
                  </div>
                </div>
                {canRefund && ["paid", "duplicate"].includes(p.status) && refunding !== p.purchaseId ? (
                  <button
                    type="button"
                    onClick={() => {
                      setRefunding(p.purchaseId);
                      setReason("");
                    }}
                    className="mt-2 text-xs underline"
                  >
                    Refund payment
                  </button>
                ) : null}
                {refunding === p.purchaseId ? (
                  <div className="mt-3 space-y-2 rounded-xl bg-muted/50 p-3">
                    <p className="text-sm">
                      Refund the full amount of {money(p.currency, p.amountMinor)}.
                      {p.status === "paid" ? " The learner will lose access granted by this payment." : ""}
                    </p>
                    <input
                      aria-label="Refund reason"
                      value={reason}
                      maxLength={500}
                      onChange={(e) => setReason(e.target.value)}
                      placeholder="Reason for refund"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy || !reason.trim()}
                        onClick={() => void submitRefund()}
                        className="rounded-full bg-destructive px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                      >
                        {busy ? "Requesting…" : "Confirm full refund"}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setRefunding(null)}
                        className="rounded-full border border-border px-4 py-2 text-xs"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No transactions to display.</p>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-border/70 bg-card p-5">
        <h3 className="font-display text-lg font-semibold">Tutor payouts</h3>
        <p className="text-sm text-muted-foreground">
          {a.payoutNote || "Tutor payouts coming soon."}
        </p>
      </section>

      <section className="space-y-2 rounded-2xl border border-dashed border-border/70 bg-card/30 p-5">
        <h3 className="font-display text-lg font-semibold">Bulk school seats</h3>
        <p className="text-sm text-muted-foreground">
          To purchase seats for multiple learners,{" "}
          <a href="/contact" className="underline">contact Nelsen Savannah</a>.
        </p>
      </section>
    </SchoolAdminChrome>
  );
}
