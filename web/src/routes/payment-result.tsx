import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { onAuthStateChanged, type User } from "firebase/auth";
import { CheckCircle2, Clock3, AlertCircle } from "lucide-react";

import { getFirebaseAuth } from "@/lib/firebase";
import { paymentStatusLabel, verifyPayment, type PaymentDto } from "@/lib/lmsApi";

export const Route = createFileRoute("/payment-result")({
  validateSearch: (s: Record<string, unknown>) => ({
    payment: typeof s.payment === "string" ? s.payment : "",
    platform: s.platform === "android" ? "android" : "web",
  }),
  head: () => ({
    meta: [
      { title: "Payment status — Nelsen Savannah" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PaymentResult,
});

const pendingStatuses = ["initializing", "initialization_unknown", "pending"];

function PaymentResult() {
  const { payment: id, platform } = Route.useSearch();
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [payment, setPayment] = useState<PaymentDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    return onAuthStateChanged(getFirebaseAuth(), (u) => {
      setUser(u);
      setAuthReady(true);
    });
  }, []);

  const check = useCallback(async () => {
    if (!user || !id || inFlight.current) return null;
    inFlight.current = true;
    setChecking(true);
    try {
      const result = await verifyPayment(await user.getIdToken(), id);
      if (!result.ok || !result.data) {
        setError(result.error || "Could not check your payment.");
        return null;
      }
      setPayment(result.data);
      setError(null);
      return result.data;
    } catch {
      setError("Could not check your payment. Please try again.");
      return null;
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  }, [user, id]);

  useEffect(() => {
    if (platform === "android" || !user || !id) return;
    let cancelled = false;
    let timer: number | undefined;
    let attempts = 0;
    const poll = async () => {
      const result = await check();
      attempts += 1;
      if (cancelled) return;
      const waiting =
        !result ||
        pendingStatuses.includes(result.status) ||
        (result.status === "paid" && !result.enrolled);
      if (waiting && attempts < 8) {
        timer = window.setTimeout(() => void poll(), 3000);
      }
    };
    void poll();
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [check, platform, user, id]);

  const paid = payment?.status === "paid" || payment?.status === "partially_refunded";
  const pending = !payment || pendingStatuses.includes(payment.status);
  const Icon = paid ? CheckCircle2 : pending ? Clock3 : AlertCircle;

  return (
    <section className="mx-auto min-h-[70vh] max-w-lg px-5 pb-24 pt-32 sm:pt-40">
      <div className="rounded-3xl border border-border bg-card p-6 text-center shadow-sm sm:p-8">
        {platform === "android" && id ? (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-ember" />
            <h1 className="mt-4 font-display text-2xl font-bold">Return to the app</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Open Nelsen Savannah to confirm your payment and continue learning.
            </p>
            <a
              href={`nelsensavannah://payment-result?payment=${encodeURIComponent(id)}`}
              className="mt-6 inline-flex w-full justify-center rounded-full bg-[#171717] px-5 py-3 text-sm font-semibold text-white"
            >
              Return to Nelsen Savannah
            </a>
          </>
        ) : !id ? (
          <>
            <h1 className="font-display text-2xl font-bold">Payment not found</h1>
            <Link to="/profile" className="mt-5 inline-block underline">View your purchases</Link>
          </>
        ) : !authReady ? (
          <p>Loading…</p>
        ) : !user ? (
          <>
            <h1 className="font-display text-2xl font-bold">Sign in to view your payment</h1>
            <p className="mt-3 text-sm text-muted-foreground">
              Use the account you used to purchase this course.
            </p>
            <Link
              to="/login"
              search={{ next: `/payment-result?payment=${encodeURIComponent(id)}` }}
              className="mt-6 inline-flex rounded-full bg-[#171717] px-5 py-3 text-sm font-semibold text-white"
            >
              Sign in
            </Link>
          </>
        ) : (
          <div aria-live="polite">
            <Icon className={`mx-auto h-12 w-12 ${paid ? "text-green-600" : "text-ember"}`} />
            <h1 className="mt-4 font-display text-2xl font-bold">
              {paid
                ? "Payment confirmed"
                : pending
                  ? "Waiting for payment confirmation"
                  : paymentStatusLabel(payment!.status)}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              {payment?.message ||
                (paid
                  ? payment?.enrolled
                    ? "You're enrolled. You can start learning now."
                    : "Your payment was received. Your enrollment is being completed."
                  : pending
                    ? "If you completed the payment, we'll update this page once the provider confirms it. You can also leave this page; your purchase will still be processed."
                    : payment?.status === "refunded"
                      ? "Your refund has been processed."
                      : payment?.status === "refund_pending"
                        ? "Your refund is being processed."
                        : "We haven't received a successful payment. You can return to the course and try again.")}
            </p>
            {payment ? (
              <dl className="mt-6 space-y-3 rounded-2xl bg-muted/50 p-4 text-left text-sm print:bg-white">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Course</dt>
                  <dd className="text-right font-medium">{payment.courseTitle}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Amount</dt>
                  <dd className="font-medium">
                    {payment.currency} {((payment.amountMinor || 0) / 100).toFixed(2)}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Status</dt>
                  <dd>{paymentStatusLabel(payment.status)}</dd>
                </div>
                {payment.paidAt ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Paid on</dt>
                    <dd>{new Date(payment.paidAt).toLocaleString()}</dd>
                  </div>
                ) : null}
                {payment.channel ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Method</dt>
                    <dd>{payment.channel.replaceAll("_", " ")}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Reference</dt>
                  <dd className="break-all text-right font-mono text-xs">{payment.reference}</dd>
                </div>
                {payment.refundedMinor ? (
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted-foreground">Refunded</dt>
                    <dd>{payment.currency} {(payment.refundedMinor / 100).toFixed(2)}</dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
            {payment?.mode === "test" ? (
              <p className="mt-3 text-xs text-amber-700">Test payment</p>
            ) : null}
            {error ? <p role="alert" className="mt-4 text-sm text-destructive">{error}</p> : null}
            <div className="mt-6 flex flex-col gap-3 print:hidden">
              {paid && payment ? (
                <Link
                  to="/learning/$trackId"
                  params={{ trackId: payment.trackId }}
                  className="rounded-full bg-[#171717] px-5 py-3 text-sm font-semibold text-white"
                >
                  Start learning
                </Link>
              ) : null}
              {!paid && payment?.checkoutUrl ? (
                <a
                  href={payment.checkoutUrl}
                  className="rounded-full bg-[#171717] px-5 py-3 text-sm font-semibold text-white"
                >
                  Continue to payment
                </a>
              ) : null}
              {!paid && payment && !pending ? (
                <Link
                  to="/learning/$trackId"
                  params={{ trackId: payment.trackId }}
                  className="rounded-full border border-border px-5 py-3 text-sm font-semibold"
                >
                  Return to course
                </Link>
              ) : null}
              {paid ? (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded-full border border-border px-5 py-3 text-sm font-semibold"
                >
                  Print receipt
                </button>
              ) : (
                <button
                  type="button"
                  disabled={checking}
                  onClick={() => void check()}
                  className="rounded-full border border-border px-5 py-3 text-sm font-semibold disabled:opacity-60"
                >
                  {checking ? "Checking…" : "Check payment status"}
                </button>
              )}
              <Link to="/profile" className="text-sm underline">View all purchases</Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
