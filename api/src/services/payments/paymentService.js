import crypto from "node:crypto";
import { dbAll, dbGet, dbRun, dbTransaction } from "../../db/lmsDb.js";
import {
  activePaymentProviderName,
  directCheckoutEnabled,
  getPaymentProvider,
  paymentError,
  requireAvailableProvider,
} from "./providers.js";

const REUSE_MS = 30 * 60 * 1000;
const token = (prefix, bytes = 12) => `${prefix}_${crypto.randomBytes(bytes).toString("hex")}`;

const defaults = {
  async upsertUser(profile) {
    const { upsertUserFromToken } = await import("../lmsMeService.js");
    return upsertUserFromToken(profile);
  },
  async enroll(order) {
    const { enrollUser } = await import("../lmsEnrollmentService.js");
    return enrollUser(
      { uid: order.uid, email: order.email },
      { trackId: order.track_id, platform: order.platform },
    );
  },
};
let deps = { ...defaults };

export function setPaymentDependenciesForTests(overrides = {}) {
  if (process.env.NODE_ENV !== "test") throw new Error("Test environment required");
  deps = { ...defaults, ...overrides };
}

export function paymentDescription() {
  const name = activePaymentProviderName();
  if (directCheckoutEnabled()) {
    return { provider: "direct", displayName: "Nelsen Savannah", available: true, mode: "direct" };
  }
  try {
    const provider = getPaymentProvider(name);
    const config = provider.configuration();
    return {
      provider: name,
      displayName: provider.displayName,
      available: config.available,
      mode: config.mode,
    };
  } catch {
    return { provider: name, displayName: name, available: false, mode: null };
  }
}

function webOrigin() {
  const configured = process.env.WEB_PUBLIC_URL || process.env.PUBLIC_SITE_URL;
  const fallback = process.env.NODE_ENV === "development"
    ? "http://localhost:5173" : "https://nelsen-savannah.co.ke";
  const url = new URL(configured || fallback);
  const local = ["localhost", "127.0.0.1"].includes(url.hostname);
  if (url.protocol !== "https:" && !(local && process.env.NODE_ENV !== "production")) {
    throw paymentError("Payment return URL is not configured securely", 503);
  }
  return url.origin;
}

async function audit(purchaseId, action, actor = "system", details = null) {
  await dbRun(
    `INSERT INTO payment_audit (audit_id, purchase_id, action, actor, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [token("aud"), purchaseId, action, actor, details ? JSON.stringify(details) : null, Date.now()],
  );
}

async function loadOrder(purchaseId) {
  const order = await dbGet(
    `SELECT o.*, p.school_id, p.currency, p.amount_minor, p.status, p.paid_at,
            t.title AS course_title
     FROM payment_orders o
     JOIN purchases p ON p.purchase_id = o.purchase_id
     LEFT JOIN tracks t ON t.track_id = o.track_id
     WHERE o.purchase_id = ?`,
    [purchaseId],
  );
  if (order) return order;

  // Older purchases completed before payment orders were introduced.
  const legacy = await dbGet(
    `SELECT p.*, t.title AS course_title
     FROM purchases p LEFT JOIN tracks t ON t.track_id = p.track_id
     WHERE p.purchase_id = ? AND p.provider = 'demo'`,
    [purchaseId],
  );
  if (!legacy) return null;
  await dbRun(
    `INSERT INTO payment_orders (
       purchase_id, reference, uid, track_id, provider, mode, platform, email,
       enrollment_done, created_at, updated_at
     ) VALUES (?, ?, ?, ?, 'demo', 'demo', 'web', '', 1, ?, ?)
     ON CONFLICT(purchase_id) DO NOTHING`,
    [legacy.purchase_id, legacy.purchase_id, legacy.uid, legacy.track_id,
      legacy.created_at, legacy.created_at],
  );
  return loadOrder(purchaseId);
}

export function publicPayment(o) {
  const provider = getPaymentProvider(o.provider);
  return {
    purchaseId: o.purchase_id,
    trackId: o.track_id,
    courseTitle: o.course_title || o.track_id,
    status: o.status,
    amountMinor: Number(o.amount_minor),
    currency: o.currency,
    provider: o.provider,
    providerName: provider.displayName,
    reference: o.reference,
    mode: o.mode,
    platform: o.platform,
    channel: o.channel || null,
    checkoutUrl: o.status === "pending" ? o.checkout_url || null : null,
    createdAt: Number(o.created_at),
    paidAt: o.paid_at ? Number(o.paid_at) : null,
    refundedMinor: Number(o.refunded_minor || 0),
    enrolled: Boolean(Number(o.enrollment_done)),
    message: o.status === "review"
      ? "We are reviewing this payment. Please contact support with your payment reference."
      : o.status === "duplicate"
        ? "You already have access to this course. This additional payment needs a refund; please contact support."
        : null,
  };
}

async function activeEntitlement(uid, trackId) {
  return dbGet(
    `SELECT purchase_id FROM entitlements
     WHERE uid = ? AND track_id = ? AND status = 'active'
       AND (expires_at IS NULL OR expires_at > ?)`,
    [uid, trackId, Date.now()],
  );
}

function validEmail(email) {
  return typeof email === "string" && email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function createCheckout(profile, body = {}) {
  const trackId = body.trackId;
  if (typeof trackId !== "string" || !trackId.trim() || trackId.length > 200) {
    throw paymentError("trackId required", 400);
  }
  if (profile.anonymous) {
    throw paymentError("Sign in with an account to purchase a course", 403, "ACCOUNT_REQUIRED");
  }
  await deps.upsertUser(profile);

  const track = await dbGet(
    "SELECT track_id, school_id FROM tracks WHERE track_id = ? AND published = 1",
    [trackId],
  );
  if (!track) throw paymentError("Track not found", 404);
  const pricing = await dbGet(
    "SELECT currency, amount_minor, active FROM track_pricing WHERE track_id = ?",
    [trackId],
  );
  const amountMinor = pricing && Number(pricing.active) ? Number(pricing.amount_minor) : 0;
  const currency = String(pricing?.currency || "KES").toUpperCase();
  if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0) {
    throw paymentError("Track is free; enroll directly", 400);
  }

  const owned = await activeEntitlement(profile.uid, trackId);
  if (owned) {
    return {
      purchaseId: owned.purchase_id,
      trackId,
      status: "paid",
      entitlement: { status: "active" },
      alreadyOwned: true,
    };
  }

  if (directCheckoutEnabled()) {
    if (
      (body.expectedAmountMinor != null && Number(body.expectedAmountMinor) !== amountMinor) ||
      (body.expectedCurrency != null && String(body.expectedCurrency).toUpperCase() !== currency)
    ) {
      throw paymentError(
        "The course price has changed. Close this window and review the new price.",
        409,
        "PRICE_CHANGED",
      );
    }
    return createDirectPurchase(profile, track, amountMinor, currency, body);
  }

  const { provider, config } = requireAvailableProvider();
  if (!provider.currencies().includes(currency)) {
    throw paymentError(
      `This course's currency (${currency}) is not supported for online payments. Please contact support.`,
      400,
      "UNSUPPORTED_CURRENCY",
    );
  }
  if (
    (body.expectedAmountMinor != null && Number(body.expectedAmountMinor) !== amountMinor) ||
    (body.expectedCurrency != null && String(body.expectedCurrency).toUpperCase() !== currency)
  ) {
    throw paymentError(
      "The course price has changed. Close this window and review the new price.",
      409,
      "PRICE_CHANGED",
    );
  }

  const stored = await dbGet("SELECT email FROM users_mirror WHERE uid = ?", [profile.uid]);
  const email = [profile.email, stored?.email, body.email]
    .map((v) => typeof v === "string" ? v.trim() : "")
    .find(validEmail);
  if (!email) {
    throw paymentError("Enter an email address for your payment receipt", 400, "EMAIL_REQUIRED");
  }
  const platform = body.platform === "android" ? "android" : "web";
  const origin = webOrigin();

  // Check an existing attempt before reusing it, in case payment already completed.
  const previous = await dbGet(
    `SELECT o.purchase_id FROM payment_orders o
     JOIN purchases p ON p.purchase_id = o.purchase_id
     WHERE o.uid = ? AND o.track_id = ?
       AND p.status IN ('initializing', 'pending', 'initialization_unknown')
     ORDER BY o.created_at DESC LIMIT 1`,
    [profile.uid, trackId],
  );
  if (previous) {
    const prev = await loadOrder(previous.purchase_id);
    if (prev.provider === provider.name && prev.mode === config.mode &&
        prev.status !== "initializing") {
      try {
        await verifyPayment(prev.purchase_id, { uid: profile.uid });
      } catch (err) {
        // An abandoned or unknown transaction may not be verifiable yet.
        // Never create a second checkout while the provider is unreachable.
        if (err.providerStatus !== 400 && err.providerStatus !== 404) throw err;
      }
    }
  }

  const reservation = await dbTransaction(async () => {
    const now = Date.now();
    const entitlement = await activeEntitlement(profile.uid, trackId);
    if (entitlement) return { owned: entitlement.purchase_id };

    const existing = await dbGet(
      `SELECT o.purchase_id, o.provider, o.mode, o.platform, o.created_at,
              p.status, p.amount_minor, p.currency
       FROM payment_orders o JOIN purchases p ON p.purchase_id = o.purchase_id
       WHERE o.uid = ? AND o.track_id = ?
         AND p.status IN ('initializing', 'pending', 'initialization_unknown', 'review')
       ORDER BY o.created_at DESC LIMIT 1`,
      [profile.uid, trackId],
    );
    if (existing) {
      if (existing.status === "review") {
        throw paymentError("An earlier payment for this course is under review. Please contact support.", 409);
      }
      const age = now - Number(existing.created_at);
      if (existing.status === "initializing" && age < 2 * 60 * 1000) {
        throw paymentError("Your checkout is being prepared. Please try again in a moment.", 409);
      }
      if (existing.status === "pending" && age < REUSE_MS &&
          existing.provider === provider.name && existing.mode === config.mode &&
          existing.platform === platform &&
          Number(existing.amount_minor) === amountMinor && existing.currency === currency) {
        return { purchaseId: existing.purchase_id, reused: true };
      }
      await dbRun(
        "UPDATE purchases SET status = 'expired' WHERE purchase_id = ?",
        [existing.purchase_id],
      );
      await audit(existing.purchase_id, "checkout_superseded", profile.uid);
    }

    const recent = await dbGet(
      "SELECT COUNT(*) AS c FROM payment_orders WHERE uid = ? AND created_at > ?",
      [profile.uid, now - 10 * 60 * 1000],
    );
    if (Number(recent?.c || 0) >= 10) {
      throw paymentError("Too many payment attempts. Please wait a few minutes and try again.", 429);
    }

    const purchaseId = token("pur");
    const reference = token("ns", 16);
    await dbRun(
      `INSERT INTO purchases (
        purchase_id, uid, school_id, track_id, currency, amount_minor,
        status, provider, provider_reference, created_at, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'initializing', ?, ?, ?, NULL)`,
      [purchaseId, profile.uid, track.school_id || "nelsen-digital", trackId,
        currency, amountMinor, provider.name, reference, now],
    );
    await dbRun(
      `INSERT INTO payment_orders (
        purchase_id, reference, uid, track_id, provider, mode, platform, email,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [purchaseId, reference, profile.uid, trackId, provider.name, config.mode,
        platform, email, now, now],
    );
    await audit(purchaseId, "checkout_created", profile.uid, { amountMinor, currency, provider: provider.name });
    return { purchaseId, reference };
  });

  if (reservation.owned) {
    return {
      purchaseId: reservation.owned, trackId, status: "paid",
      entitlement: { status: "active" }, alreadyOwned: true,
    };
  }
  if (reservation.reused) return publicPayment(await loadOrder(reservation.purchaseId));

  const { purchaseId, reference } = reservation;
  const callback = new URL("/payment-result", origin);
  callback.searchParams.set("payment", purchaseId);
  if (platform === "android") callback.searchParams.set("platform", "android");
  try {
    const result = await provider.initialize({
      reference,
      email,
      amountMinor,
      currency,
      callbackUrl: callback.toString(),
      metadata: { purchaseId, trackId },
    });
    await dbTransaction(async () => {
      await dbRun(
        "UPDATE payment_orders SET checkout_url = ?, updated_at = ? WHERE purchase_id = ?",
        [result.checkoutUrl, Date.now(), purchaseId],
      );
      await dbRun(
        "UPDATE purchases SET status = 'pending' WHERE purchase_id = ? AND status = 'initializing'",
        [purchaseId],
      );
    });
  } catch (err) {
    await dbTransaction(async () => {
      const status = err.uncertain ? "initialization_unknown" : "initialization_failed";
      await dbRun(
        "UPDATE purchases SET status = ? WHERE purchase_id = ? AND status = 'initializing'",
        [status, purchaseId],
      );
      await audit(purchaseId, status);
    });
    throw err;
  }
  return publicPayment(await loadOrder(purchaseId));
}

async function createDirectPurchase(profile, track, amountMinor, currency, body) {
  const result = await dbTransaction(async () => {
    const owned = await activeEntitlement(profile.uid, track.track_id);
    if (owned) return { owned: owned.purchase_id };
    const purchaseId = token("pur");
    const reference = token("ns", 16);
    const now = Date.now();
    await dbRun(
      `INSERT INTO purchases (
        purchase_id, uid, school_id, track_id, currency, amount_minor,
        status, provider, provider_reference, created_at, paid_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'paid', 'direct', ?, ?, ?)`,
      [purchaseId, profile.uid, track.school_id || "nelsen-digital", track.track_id,
        currency, amountMinor, reference, now, now],
    );
    await dbRun(
      `INSERT INTO payment_orders (
        purchase_id, reference, uid, track_id, provider, mode, platform, email,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'direct', 'direct', ?, ?, ?, ?)`,
      [purchaseId, reference, profile.uid, track.track_id,
        body.platform === "android" ? "android" : "web",
        typeof profile.email === "string" ? profile.email : "", now, now],
    );
    await grant(profile.uid, track.track_id, purchaseId, now);
    await audit(purchaseId, "checkout_completed_without_provider", profile.uid, {
      amountMinor, currency, charged: false,
    });
    return { purchaseId };
  });
  if (result.owned) {
    return {
      purchaseId: result.owned, trackId: track.track_id, status: "paid",
      entitlement: { status: "active" }, alreadyOwned: true,
    };
  }
  const order = await completeEnrollment(result.purchaseId);
  return {
    ...publicPayment(order),
    entitlement: { status: "active", grantedAt: Number(order.paid_at) },
  };
}

async function grant(uid, trackId, purchaseId, now) {
  await dbRun(
    `INSERT INTO entitlements (uid, track_id, purchase_id, status, granted_at, expires_at)
     VALUES (?, ?, ?, 'active', ?, NULL)
     ON CONFLICT(uid, track_id) DO UPDATE SET
       purchase_id = excluded.purchase_id, status = 'active',
       granted_at = excluded.granted_at, expires_at = NULL`,
    [uid, trackId, purchaseId, now],
  );
}

async function completeEnrollment(purchaseId) {
  const order = await loadOrder(purchaseId);
  if (!order || !["paid", "partially_refunded"].includes(order.status) ||
      Number(order.enrollment_done)) return order;
  try {
    await deps.enroll(order);
    await dbRun(
      "UPDATE payment_orders SET enrollment_done = 1, updated_at = ? WHERE purchase_id = ?",
      [Date.now(), purchaseId],
    );
  } catch (err) {
    console.error(`[payments] enrollment pending for ${purchaseId}: ${err.message}`);
  }
  return loadOrder(purchaseId);
}

function amountsMatch(order, result) {
  const expected = Number(order.amount_minor);
  if (result.amountMinor === expected) return true;
  // Paystack may add transaction fees to the amount charged to the customer.
  return result.requestedAmountMinor === expected &&
    Number.isSafeInteger(result.amountMinor) && result.amountMinor > expected;
}

export async function verifyPayment(purchaseId, { uid = null } = {}) {
  let order = await loadOrder(purchaseId);
  if (!order || (uid && order.uid !== uid)) throw paymentError("Payment not found", 404);

  if (["paid", "refund_pending", "refunded", "partially_refunded", "duplicate"].includes(order.status)) {
    order = await completeEnrollment(purchaseId);
    return publicPayment(order);
  }

  const { provider, config } = requireAvailableProvider(order.provider);
  if (config.mode !== order.mode) {
    throw paymentError("This payment was created in a different payment environment. Contact support.", 409);
  }
  await dbRun(
    "UPDATE payment_orders SET last_checked_at = ? WHERE purchase_id = ?",
    [Date.now(), purchaseId],
  );
  const result = await provider.verify(order.reference);

  await dbTransaction(async () => {
    const current = await loadOrder(purchaseId);
    const now = Date.now();
    if (["paid", "refund_pending", "refunded", "partially_refunded", "duplicate"].includes(current.status)) {
      return;
    }
    if (result.status === "paid") {
      const mismatch = result.reference !== current.reference ||
        !amountsMatch(current, result) ||
        result.currency !== current.currency ||
        result.mode !== current.mode;
      if (mismatch) {
        await dbRun("UPDATE purchases SET status = 'review' WHERE purchase_id = ?", [purchaseId]);
        await audit(purchaseId, "verification_mismatch", "system", {
          reference: result.reference,
          amountMinor: result.amountMinor,
          currency: result.currency,
          mode: result.mode,
        });
        return;
      }
      const entitlement = await activeEntitlement(current.uid, current.track_id);
      const duplicate = entitlement && entitlement.purchase_id !== purchaseId;
      const paidAt = result.paidAt || now;
      await dbRun(
        "UPDATE purchases SET status = ?, paid_at = ? WHERE purchase_id = ?",
        [duplicate ? "duplicate" : "paid", paidAt, purchaseId],
      );
      await dbRun(
        `UPDATE payment_orders SET provider_transaction_id = ?, channel = ?, updated_at = ?
         WHERE purchase_id = ?`,
        [result.transactionId, result.channel, now, purchaseId],
      );
      if (!duplicate) await grant(current.uid, current.track_id, purchaseId, now);
      await audit(purchaseId, duplicate ? "duplicate_payment" : "payment_verified", "system", {
        transactionId: result.transactionId,
        channel: result.channel,
      });
    } else if (result.status === "failed" || result.status === "reversed") {
      const status = result.status === "reversed" ? "review" : "failed";
      if (current.status !== status) {
        await dbRun("UPDATE purchases SET status = ? WHERE purchase_id = ?", [status, purchaseId]);
        await audit(purchaseId, `payment_${result.status}`);
      }
    }
  });

  order = await completeEnrollment(purchaseId);
  return publicPayment(order);
}

export async function getPayment(uid, purchaseId) {
  const order = await loadOrder(purchaseId);
  if (!order || order.uid !== uid) throw paymentError("Payment not found", 404);
  return publicPayment(order);
}

async function revoke(order) {
  await dbRun(
    `UPDATE entitlements SET status = 'revoked'
     WHERE uid = ? AND track_id = ? AND purchase_id = ?`,
    [order.uid, order.track_id, order.purchase_id],
  );
}

export async function requestRefund(actorUid, purchaseId, reason) {
  const note = typeof reason === "string" ? reason.trim() : "";
  if (!note || note.length > 500) throw paymentError("A refund reason of up to 500 characters is required", 400);

  const initial = await loadOrder(purchaseId);
  if (!initial) throw paymentError("Payment not found", 404);
  if (initial.provider === "direct" || initial.provider === "demo") {
    await dbTransaction(async () => {
      const current = await loadOrder(purchaseId);
      if (!["paid", "duplicate"].includes(current.status)) {
        throw paymentError(`Cannot refund a payment with status ${current.status}`, 409);
      }
      await audit(purchaseId, "refund_requested", actorUid, { reason: note, charged: false });
      await applyRefund(purchaseId, {
        key: token("ref"),
        amountMinor: Number(current.amount_minor),
        apiRefund: true,
      });
    });
    return publicPayment(await loadOrder(purchaseId));
  }
  const { provider, config } = requireAvailableProvider(initial.provider);
  if (config.mode !== initial.mode) throw paymentError("Payment environment does not match", 409);

  const refundReference = token("ref");
  const order = await dbTransaction(async () => {
    const current = await loadOrder(purchaseId);
    if (!["paid", "duplicate"].includes(current.status)) {
      throw paymentError(`Cannot refund a payment with status ${current.status}`, 409);
    }
    await dbRun("UPDATE purchases SET status = 'refund_pending' WHERE purchase_id = ?", [purchaseId]);
    await dbRun(
      "UPDATE payment_orders SET refund_reference = ?, updated_at = ? WHERE purchase_id = ?",
      [refundReference, Date.now(), purchaseId],
    );
    await audit(purchaseId, "refund_requested", actorUid, {
      reason: note, refundReference, previousStatus: current.status,
    });
    return current;
  });

  try {
    const result = await provider.refund({
      reference: order.reference,
      amountMinor: Number(order.amount_minor),
      currency: order.currency,
      reason: note,
      refundReference,
    });
    await audit(purchaseId, "refund_submitted", actorUid, result);
    if (result.status === "processed") {
      await applyRefund(purchaseId, {
        key: refundReference,
        amountMinor: Number(order.amount_minor),
        apiRefund: true,
      });
    }
  } catch (err) {
    if (!err.uncertain) {
      await dbTransaction(async () => {
        const current = await loadOrder(purchaseId);
        if (current.status === "refund_pending") {
          await dbRun("UPDATE purchases SET status = ? WHERE purchase_id = ?", [order.status, purchaseId]);
          await audit(purchaseId, "refund_rejected", actorUid);
        }
      });
    } else {
      // Keep the refund pending: retrying an uncertain request could refund twice.
      await audit(purchaseId, "refund_outcome_unknown", actorUid);
    }
    throw err;
  }
  return publicPayment(await loadOrder(purchaseId));
}

async function applyRefund(purchaseId, { key, amountMinor, apiRefund = false }) {
  return dbTransaction(async () => {
    const order = await loadOrder(purchaseId);
    if (order.status === "refunded") return;
    if (!["paid", "duplicate", "refund_pending", "partially_refunded", "review"].includes(order.status)) {
      throw paymentError("Refund received before the payment was verified", 409);
    }
    const total = Number(order.amount_minor);
    if (!Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > total) {
      await audit(purchaseId, "refund_amount_mismatch", "system", { amountMinor });
      throw paymentError("Refund amount does not match the payment", 409);
    }

    // A full refund is terminal regardless of which notification arrives first.
    const existing = await dbGet("SELECT refund_key FROM payment_refunds WHERE refund_key = ?", [key]);
    if (existing) return;
    await dbRun(
      "INSERT INTO payment_refunds (refund_key, purchase_id, amount_minor, created_at) VALUES (?, ?, ?, ?)",
      [key, purchaseId, amountMinor, Date.now()],
    );
    const refunded = Math.min(total, Number(order.refunded_minor || 0) + amountMinor);
    const full = refunded >= total;
    await dbRun(
      "UPDATE payment_orders SET refunded_minor = ?, updated_at = ? WHERE purchase_id = ?",
      [refunded, Date.now(), purchaseId],
    );
    await dbRun(
      "UPDATE purchases SET status = ? WHERE purchase_id = ?",
      [full ? "refunded" : "partially_refunded", purchaseId],
    );
    if (full) await revoke(order);
    await audit(purchaseId, full ? "refunded" : "partially_refunded", "system", { amountMinor, apiRefund });
  });
}

export async function receiveWebhook(providerName, raw, headers) {
  const provider = getPaymentProvider(providerName);
  const event = provider.parseWebhook(raw, headers);
  if (event.kind === "ignored") return { received: true };
  const now = Date.now();
  await dbRun(
    `INSERT INTO payment_events
      (event_id, provider, event_type, payload, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'pending', ?, ?)
     ON CONFLICT(event_id) DO NOTHING`,
    [event.id, providerName, event.type, JSON.stringify(event), now, now],
  );
  return { received: true, eventId: event.id };
}

const processingEvents = new Map();

export function processWebhookEvent(eventId) {
  if (processingEvents.has(eventId)) return processingEvents.get(eventId);
  const promise = (async () => {
    const row = await dbGet("SELECT * FROM payment_events WHERE event_id = ?", [eventId]);
    if (!row || row.status === "processed") return;
    try {
      const event = JSON.parse(row.payload);
      const found = event.reference
        ? await dbGet(
          "SELECT purchase_id FROM payment_orders WHERE reference = ? AND provider = ?",
          [event.reference, row.provider],
        )
        : null;
      if (found) {
        const order = await loadOrder(found.purchase_id);
        if (event.mode && event.mode !== order.mode) {
          throw paymentError("Webhook payment environment mismatch", 409);
        }
        if (event.kind === "charge") {
          await verifyPayment(order.purchase_id);
        } else if (event.kind === "refund") {
          if (event.currency && event.currency !== order.currency) {
            throw paymentError("Refund currency mismatch", 409);
          }
          let current = order;
          if (!["paid", "duplicate", "refund_pending", "partially_refunded", "refunded", "review"].includes(current.status)) {
            await verifyPayment(current.purchase_id);
            current = await loadOrder(current.purchase_id);
          }
          await applyRefund(current.purchase_id, {
            key: `${row.provider}:${current.purchase_id}:${event.refundReference || event.id}`,
            amountMinor: event.amountMinor,
          });
        } else if (event.kind === "refund_failed") {
          await dbTransaction(async () => {
            const current = await loadOrder(order.purchase_id);
            if (current.status === "refund_pending") {
              const entitlement = await activeEntitlement(current.uid, current.track_id);
              const restored = entitlement?.purchase_id === current.purchase_id ? "paid"
                : entitlement ? "duplicate" : "review";
              await dbRun("UPDATE purchases SET status = ? WHERE purchase_id = ?", [restored, current.purchase_id]);
            }
            await audit(current.purchase_id, "refund_failed");
          });
        } else if (event.kind === "dispute") {
          await audit(order.purchase_id, "dispute", "system", { type: event.type });
        }
      } else if (event.kind !== "ignored") {
        // Other transactions on the same merchant account are not course purchases.
        console.warn(`[payments] webhook ${event.type} has no matching course payment`);
      }
      await dbRun(
        "UPDATE payment_events SET status = 'processed', attempts = attempts + 1, last_error = NULL, updated_at = ? WHERE event_id = ?",
        [Date.now(), eventId],
      );
    } catch (err) {
      await dbRun(
        "UPDATE payment_events SET status = 'pending', attempts = attempts + 1, last_error = ?, updated_at = ? WHERE event_id = ?",
        [String(err.message || err).slice(0, 500), Date.now(), eventId],
      );
      throw err;
    }
  })().finally(() => processingEvents.delete(eventId));
  processingEvents.set(eventId, promise);
  return promise;
}

let reconciling = false;

export async function reconcilePayments() {
  if (reconciling) return;
  reconciling = true;
  try {
    const now = Date.now();
    const events = await dbAll(
      `SELECT event_id FROM payment_events
       WHERE status = 'pending' AND attempts < 20 AND updated_at < ?
       ORDER BY created_at ASC LIMIT 50`,
      [now - 30_000],
    );
    for (const event of events) {
      await processWebhookEvent(event.event_id).catch((err) => {
        console.error(`[payments] webhook retry failed: ${err.message}`);
      });
    }

    const orders = await dbAll(
      `SELECT o.purchase_id FROM payment_orders o
       JOIN purchases p ON p.purchase_id = o.purchase_id
       WHERE p.status IN ('initializing', 'pending', 'initialization_unknown', 'expired', 'failed')
         AND o.created_at > ? AND o.created_at < ?
         AND (o.last_checked_at IS NULL OR o.last_checked_at < ?)
       ORDER BY COALESCE(o.last_checked_at, 0) ASC LIMIT 50`,
      [now - 7 * 24 * 60 * 60 * 1000, now - 2 * 60 * 1000, now - 10 * 60 * 1000],
    );
    for (const { purchase_id } of orders) {
      try {
        await verifyPayment(purchase_id);
      } catch (err) {
        if (![400, 404].includes(err.providerStatus)) {
          console.warn(`[payments] reconciliation ${purchase_id}: ${err.message}`);
        }
      }
    }

    const unenrolled = await dbAll(
      `SELECT o.purchase_id FROM payment_orders o
       JOIN purchases p ON p.purchase_id = o.purchase_id
       WHERE p.status IN ('paid', 'partially_refunded') AND o.enrollment_done = 0
       LIMIT 50`,
    );
    for (const { purchase_id } of unenrolled) await completeEnrollment(purchase_id);
  } finally {
    reconciling = false;
  }
}

export function startPaymentReconciliation() {
  if (process.env.PAYMENTS_RECONCILE === "0") return;
  setInterval(() => {
    reconcilePayments().catch((err) => console.error("[payments] reconciliation failed:", err.message));
  }, 5 * 60 * 1000).unref();
}

export async function getPaymentAudit(purchaseId) {
  const order = await loadOrder(purchaseId);
  if (!order) throw paymentError("Payment not found", 404);
  const events = await dbAll(
    "SELECT action, actor, details, created_at FROM payment_audit WHERE purchase_id = ? ORDER BY created_at ASC",
    [purchaseId],
  );
  return {
    payment: publicPayment(order),
    events: events.map((e) => ({
      action: e.action,
      actor: e.actor,
      details: e.details ? JSON.parse(e.details) : null,
      createdAt: Number(e.created_at),
    })),
  };
}
