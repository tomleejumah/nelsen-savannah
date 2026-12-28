import { useRef, useState } from "react";
import type { User } from "firebase/auth";

import { checkoutTrack, enrollInTrack, type PaymentConfig } from "@/lib/lmsApi";

export function formatTrackPrice(price?: {
  isPaid?: boolean;
  amountMinor?: number;
  currency?: string;
} | null) {
  if (!price?.isPaid || !price.amountMinor) return "Free";
  const n = price.amountMinor / 100;
  return `${price.currency || "USD"} ${n.toFixed(2)}`;
}

type PaywallState = {
  trackId: string;
  title?: string;
  price: { isPaid: boolean; amountMinor: number; currency: string };
  payment?: Partial<PaymentConfig>;
  needsEmail?: boolean;
};

export function useEnrollPaywall(
  user: User | null,
  onEnrolled: () => Promise<void> | void,
) {
  const [paywall, setPaywall] = useState<PaywallState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paying = useRef(false);

  async function enroll(trackId: string, title?: string) {
    if (!user) return;
    setBusy(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const result = await enrollInTrack(token, trackId);
      if (result.ok) {
        setPaywall(null);
        await onEnrolled();
        return;
      }
      const price = result.data?.price;
      if (result.data?.code === "TRACK_PAYMENT_REQUIRED" && price) {
        setPaywall({ trackId, title, price, payment: result.data?.payment });
        return;
      }
      setError(result.error || "Enroll failed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enroll failed");
    } finally {
      setBusy(false);
    }
  }

  async function payAndEnroll() {
    if (!user || !paywall || paying.current) return;
    paying.current = true;
    setBusy(true);
    setError(null);
    let redirecting = false;
    try {
      const emailInput = document.getElementById("payment-receipt-email") as HTMLInputElement | null;
      const token = await user.getIdToken();
      const paid = await checkoutTrack(token, paywall.trackId, {
        expectedAmountMinor: paywall.price.amountMinor,
        expectedCurrency: paywall.price.currency,
        ...(emailInput?.value.trim() ? { email: emailInput.value.trim() } : {}),
      });
      if (!paid.ok || !paid.data) {
        if (paid.data?.code === "EMAIL_REQUIRED") {
          setPaywall({ ...paywall, needsEmail: true });
        }
        setError(paid.error || "Checkout failed");
        return;
      }
      if (paid.data.status === "pending" && paid.data.checkoutUrl) {
        const url = new URL(paid.data.checkoutUrl);
        if (url.protocol !== "https:") throw new Error("The payment provider returned an invalid link.");
        redirecting = true;
        window.location.assign(url.toString());
        return;
      }
      if (paid.data.status !== "paid") {
        throw new Error("Your payment has not been confirmed. Check your purchases in your profile.");
      }
      const enrolled = await enrollInTrack(token, paywall.trackId);
      if (!enrolled.ok) {
        setError(enrolled.error || "Enroll failed after payment");
        return;
      }
      setPaywall(null);
      await onEnrolled();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      if (!redirecting) {
        paying.current = false;
        setBusy(false);
      }
    }
  }

  return { enroll, payAndEnroll, paywall, setPaywall, busy, error, setError };
}

export function EnrollPaywallModal({
  paywall,
  busy,
  error,
  onClose,
  onPay,
}: {
  paywall: PaywallState;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onPay: () => void;
}) {
  const payment = paywall.payment;
  const unavailable = payment?.available === false;
  const demo = payment?.provider === "demo";
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="course-checkout-title"
        className="w-full max-w-md rounded-3xl border border-border bg-card p-6 shadow-elevated"
      >
        <p className="eyebrow text-ember">Checkout</p>
        <h2 id="course-checkout-title" className="mt-2 font-display text-xl font-semibold">
          Unlock {paywall.title || "this track"}
        </h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {unavailable
            ? "Online payments are temporarily unavailable. Please try again later."
            : demo
              ? "Development checkout. No money will be charged."
              : `Complete your payment securely with ${payment?.displayName || "our payment provider"}. You'll be enrolled automatically after your payment is confirmed.`}
        </p>
        {payment?.mode === "test" ? (
          <p className="mt-3 rounded-xl bg-amber-100 px-3 py-2 text-sm text-amber-900">
            Test mode — use test payment details only.
          </p>
        ) : null}
        <div className="mt-5 flex items-center justify-between rounded-2xl bg-muted/50 p-4">
          <span className="text-sm text-muted-foreground">One-time course payment</span>
          <p className="font-display text-2xl font-semibold">
            {formatTrackPrice(paywall.price)}
          </p>
        </div>
        {paywall.needsEmail ? (
          <label className="mt-4 block text-sm">
            Email for your receipt
            <input
              id="payment-receipt-email"
              type="email"
              autoComplete="email"
              required
              className="mt-1 w-full rounded-xl border border-border bg-background px-3 py-2"
            />
          </label>
        ) : null}
        {error ? (
          <p role="alert" className="mt-3 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy || unavailable}
            onClick={onPay}
            className="rounded-full bg-ember-gradient px-5 py-2 text-sm font-semibold text-maroon-foreground disabled:opacity-60"
          >
            {busy ? "Processing…" : demo ? "Complete test enrollment" : "Continue to payment"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-full border border-border px-4 py-2 text-sm disabled:opacity-60"
          >
            Cancel
          </button>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          By continuing, you agree to our{" "}
          <a href="/refund-policy" className="underline">refund policy</a>.
        </p>
      </div>
    </div>
  );
}
