import crypto from "node:crypto";

export function paymentError(message, status = 400, code = "PAYMENT_ERROR") {
  const err = new Error(message);
  err.status = status;
  err.details = { code };
  return err;
}

const providers = new Map();

/**
 * Provider adapter contract:
 * - name, displayName
 * - configuration() -> { available, mode, reason? }
 * - currencies() -> string[]
 * - initialize({ reference, email, amountMinor, currency, callbackUrl, metadata })
 * - verify(reference) -> normalized transaction
 * - refund({ reference, amountMinor, currency, reason, refundReference })
 * - parseWebhook(rawBody, headers) -> normalized event
 */
export function registerPaymentProvider(provider) {
  for (const method of ["configuration", "currencies", "initialize", "verify", "refund", "parseWebhook"]) {
    if (typeof provider?.[method] !== "function") {
      throw new Error(`Payment provider must implement ${method}`);
    }
  }
  providers.set(provider.name, provider);
}

export function getPaymentProvider(name) {
  const provider = providers.get(name);
  if (!provider) throw paymentError("Payment provider is not supported", 503, "PAYMENT_UNAVAILABLE");
  return provider;
}

export function activePaymentProviderName() {
  return String(process.env.PAYMENT_PROVIDER || "paystack").trim().toLowerCase();
}

// Until Paystack keys are added, checkout completes without charging.
// A configured key, including an invalid one, never falls back to this flow.
export function directCheckoutEnabled() {
  const name = activePaymentProviderName();
  if (process.env.PAYMENTS_REQUIRE_PROVIDER === "1") return false;
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();
  return (name === "paystack" || name === "demo") && !key;
}

export function requireAvailableProvider(name = activePaymentProviderName()) {
  if (name === "demo" || name === "direct") {
    throw paymentError("Online payments are unavailable. Please try again later.", 503, "PAYMENT_UNAVAILABLE");
  }
  const provider = getPaymentProvider(name);
  const config = provider.configuration();
  if (!config.available) {
    throw paymentError(
      "Online payments are temporarily unavailable. Please try again later.",
      503,
      "PAYMENT_UNAVAILABLE",
    );
  }
  return { provider, config };
}

function safeEqualHex(expected, actual) {
  if (typeof actual !== "string" || !/^[0-9a-f]{128}$/.test(actual)) return false;
  return crypto.timingSafeEqual(expected, Buffer.from(actual, "hex"));
}

export function verifyPaystackWebhook(raw, headers, {
  secretKey = process.env.PAYSTACK_SECRET_KEY?.trim(),
  webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET?.trim(),
  now = Math.floor(Date.now() / 1000),
} = {}) {
  if (!Buffer.isBuffer(raw)) return false;
  if (webhookSecret) {
    const header = headers["paystack-signature"];
    if (typeof header !== "string") return false;
    let timestamp = null;
    const signatures = [];
    for (const part of header.split(",")) {
      const i = part.indexOf("=");
      if (i < 0) continue;
      const key = part.slice(0, i).trim();
      const value = part.slice(i + 1).trim();
      if (key === "t") {
        if (timestamp !== null || !/^\d+$/.test(value)) return false;
        timestamp = value;
      } else if (key === "v1") {
        const j = value.indexOf(":");
        if (j >= 0) signatures.push(value.slice(j + 1));
      }
    }
    if (timestamp === null || Math.abs(now - Number(timestamp)) > 300) return false;
    const expected = crypto.createHmac("sha512", webhookSecret)
      .update(`${timestamp}.`).update(raw).digest();
    return signatures.some((signature) => safeEqualHex(expected, signature));
  }
  if (!secretKey) return false;
  const expected = crypto.createHmac("sha512", secretKey).update(raw).digest();
  return safeEqualHex(expected, headers["x-paystack-signature"]);
}

async function paystackRequest(path, { method = "GET", body } = {}) {
  const key = process.env.PAYSTACK_SECRET_KEY?.trim();
  if (!key) throw paymentError("Paystack is not configured", 503, "PAYMENT_UNAVAILABLE");
  let response;
  let json;
  try {
    response = await fetch(`https://api.paystack.co${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
      redirect: "error",
    });
    json = await response.json();
  } catch {
    const err = paymentError(
      "Could not reach the payment provider. Check your purchase status before trying again.",
      502,
      "PAYMENT_PROVIDER_UNREACHABLE",
    );
    err.uncertain = true;
    throw err;
  }
  if (!response.ok || !json?.status) {
    console.error(`[paystack] ${method} ${path.split("?")[0]} failed with HTTP ${response.status}`);
    const err = paymentError(
      "The payment provider could not process this request.",
      502,
      "PAYMENT_PROVIDER_ERROR",
    );
    err.providerStatus = response.status;
    err.uncertain = response.status >= 500 || response.status === 429;
    throw err;
  }
  return json.data;
}

function integer(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
}

registerPaymentProvider({
  name: "paystack",
  displayName: "Paystack",

  configuration() {
    const key = process.env.PAYSTACK_SECRET_KEY?.trim() || "";
    const mode = key.startsWith("sk_live_") ? "live" : key.startsWith("sk_test_") ? "test" : null;
    if (!mode) return { available: false, mode: null, reason: "PAYSTACK_SECRET_KEY is missing or invalid" };
    if (process.env.NODE_ENV === "production" && mode === "test" &&
        process.env.PAYMENTS_ALLOW_TEST_MODE !== "1") {
      return { available: false, mode, reason: "Test payments are disabled in production" };
    }
    return { available: true, mode };
  },

  currencies() {
    return String(process.env.PAYSTACK_CURRENCIES || "KES,NGN,GHS,ZAR,USD,XOF,EGP")
      .split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
  },

  async initialize({ reference, email, amountMinor, currency, callbackUrl, metadata }) {
    const data = await paystackRequest("/transaction/initialize", {
      method: "POST",
      body: {
        email,
        amount: String(amountMinor),
        currency,
        reference,
        callback_url: callbackUrl,
        metadata: JSON.stringify({ ...metadata, cancel_action: callbackUrl }),
      },
    });
    let url;
    try { url = new URL(data?.authorization_url); } catch { /* invalid */ }
    if (!url || url.protocol !== "https:" || data.reference !== reference) {
      const err = paymentError("The payment provider returned an invalid checkout", 502);
      err.uncertain = true;
      throw err;
    }
    return { checkoutUrl: url.toString() };
  },

  async verify(reference) {
    const data = await paystackRequest(`/transaction/verify/${encodeURIComponent(reference)}`);
    let status = "pending";
    if (data?.status === "success") status = "paid";
    else if (data?.status === "failed") status = "failed";
    else if (data?.status === "reversed") status = "reversed";
    // "abandoned" can mean the customer has not completed checkout yet.
    return {
      reference: data?.reference,
      status,
      amountMinor: integer(data?.amount),
      requestedAmountMinor: integer(data?.requested_amount),
      currency: String(data?.currency || "").toUpperCase(),
      mode: data?.domain || null,
      transactionId: data?.id != null ? String(data.id) : null,
      channel: data?.channel || null,
      paidAt: data?.paid_at ? Date.parse(data.paid_at) || null : null,
    };
  },

  async refund({ reference, amountMinor, currency, reason, refundReference }) {
    const data = await paystackRequest("/refund", {
      method: "POST",
      body: {
        transaction: reference,
        amount: amountMinor,
        currency,
        merchant_note: reason,
        customer_note: reason,
        reference: refundReference,
      },
    });
    return { status: data?.status || "pending", id: data?.id != null ? String(data.id) : null };
  },

  parseWebhook(raw, headers) {
    if (!verifyPaystackWebhook(raw, headers)) {
      throw paymentError("Invalid webhook signature", 401, "INVALID_SIGNATURE");
    }
    let event;
    try { event = JSON.parse(raw.toString("utf8")); }
    catch { throw paymentError("Invalid webhook payload", 400); }
    if (!event || typeof event.event !== "string") throw paymentError("Invalid webhook payload", 400);

    const data = event.data || {};
    const type = event.event;
    let kind = "ignored";
    if (type === "charge.success") kind = "charge";
    else if (type === "refund.processed") kind = "refund";
    else if (type === "refund.failed") kind = "refund_failed";
    else if (type.startsWith("charge.dispute.")) kind = "dispute";

    const transaction = data.transaction && typeof data.transaction === "object"
      ? data.transaction : null;
    let reference = null;
    if (kind === "charge") reference = data.reference;
    else if (kind !== "ignored") {
      reference = data.transaction_reference || transaction?.reference ||
        (typeof data.transaction === "string" ? data.transaction : null);
    }
    return {
      id: `paystack_${crypto.createHash("sha256").update(raw).digest("hex")}`,
      type,
      kind,
      reference: typeof reference === "string" ? reference : null,
      amountMinor: integer(data.amount),
      currency: data.currency ? String(data.currency).toUpperCase() : null,
      mode: data.domain || transaction?.domain || null,
      refundReference: data.refund_reference || data.refund_id?.toString() ||
        (kind.startsWith("refund") && data.id != null ? String(data.id) : null),
    };
  },
});

// Read-only adapter for purchases completed before payment keys were configured,
// including legacy demo purchases. Refunds are handled locally by the service.
for (const name of ["direct", "demo"]) {
  const unavailable = async () => {
    throw paymentError("This payment cannot be processed by an external provider", 409);
  };
  registerPaymentProvider({
    name,
    displayName: "Nelsen Savannah",
    configuration: () => ({ available: false, mode: null }),
    currencies: () => [],
    initialize: unavailable,
    verify: unavailable,
    refund: unavailable,
    parseWebhook() {
      throw paymentError("Invalid webhook signature", 401, "INVALID_SIGNATURE");
    },
  });
}
