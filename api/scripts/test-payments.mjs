import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nelsen-payments-"));
process.env.LMS_DATA_DIR = folder;
delete process.env.DATABASE_URL;
process.env.NODE_ENV = "test";
process.env.PAYMENT_PROVIDER = "paystack";
process.env.PAYSTACK_SECRET_KEY = "sk_test_unit";
process.env.WEB_PUBLIC_URL = "https://example.test";
delete process.env.PAYSTACK_WEBHOOK_SECRET;

const { initLmsDb, dbGet, dbRun, dbTransaction } = await import("../src/db/lmsDb.js");
const payments = await import("../src/services/payments/paymentService.js");
const { verifyPaystackWebhook } = await import("../src/services/payments/providers.js");

const transactions = new Map();
let initializeCount = 0;
let refundCount = 0;
let failInitialize = false;
const enrolled = [];

globalThis.fetch = async (url, options = {}) => {
  const u = new URL(url);
  const body = options.body ? JSON.parse(options.body) : null;
  const reply = (data, status = 200) => new Response(JSON.stringify({ status: status < 400, data }), {
    status, headers: { "Content-Type": "application/json" },
  });
  if (u.pathname === "/transaction/initialize") {
    initializeCount++;
    if (failInitialize) return reply(null, 400);
    transactions.set(body.reference, {
      id: initializeCount,
      reference: body.reference,
      status: "abandoned",
      amount: Number(body.amount),
      currency: body.currency,
      domain: "test",
      channel: "mobile_money",
      callback_url: body.callback_url,
    });
    return reply({
      authorization_url: `https://checkout.paystack.com/${body.reference}`,
      reference: body.reference,
    });
  }
  if (u.pathname.startsWith("/transaction/verify/")) {
    const ref = decodeURIComponent(u.pathname.split("/").pop());
    return transactions.has(ref) ? reply(transactions.get(ref)) : reply(null, 404);
  }
  if (u.pathname === "/refund") {
    refundCount++;
    return reply({ id: refundCount, status: "pending" });
  }
  throw new Error(`Unexpected request ${url}`);
};

const user = (n) => ({ uid: `user${n}`, email: `user${n}@example.test` });

async function webhook(event, data) {
  const raw = Buffer.from(JSON.stringify({ event, data }));
  const signature = crypto.createHmac("sha512", process.env.PAYSTACK_SECRET_KEY).update(raw).digest("hex");
  const result = await payments.receiveWebhook("paystack", raw, { "x-paystack-signature": signature });
  if (result.eventId) await payments.processWebhookEvent(result.eventId);
  return result;
}

test.before(async () => {
  await initLmsDb();
  payments.setPaymentDependenciesForTests({
    upsertUser: async () => {},
    enroll: async (order) => { enrolled.push(order.purchase_id); },
  });
  const now = Date.now();
  for (let i = 1; i <= 5; i++) {
    await dbRun(
      "INSERT INTO users_mirror (uid, email, created_at, updated_at) VALUES (?, ?, ?, ?)",
      [user(i).uid, user(i).email, now, now],
    );
  }
  for (const track of ["course", "mismatch", "failure"]) {
    await dbRun(
      "INSERT INTO tracks (track_id, title, school_id, published, created_at, updated_at) VALUES (?, ?, 'nelsen-digital', 1, ?, ?)",
      [track, track, now, now],
    );
    await dbRun(
      "INSERT INTO track_pricing (track_id, school_id, currency, amount_minor, active, updated_by, updated_at) VALUES (?, 'nelsen-digital', 'KES', 150000, 1, 'admin', ?)",
      [track, now],
    );
  }
});

test.after(() => {
  fs.rmSync(folder, { recursive: true, force: true });
});

test("checkout uses server price, reuses pending orders, and grants access once", async () => {
  const [a, b] = await Promise.allSettled([
    payments.createCheckout(user(1), { trackId: "course", amountMinor: 1 }),
    payments.createCheckout(user(1), { trackId: "course" }),
  ]);
  assert.equal(a.status, "fulfilled");
  const first = a.value;
  assert.equal(first.amountMinor, 150000);
  assert.equal(first.status, "pending");
  assert.equal(initializeCount, 1);
  if (b.status === "fulfilled") assert.equal(b.value.purchaseId, first.purchaseId);

  const reused = await payments.createCheckout(user(1), { trackId: "course" });
  assert.equal(reused.purchaseId, first.purchaseId);
  assert.equal(await dbGet("SELECT * FROM entitlements WHERE uid = ?", [user(1).uid]), null);

  await assert.rejects(payments.verifyPayment(first.purchaseId, { uid: user(2).uid }), { status: 404 });

  transactions.get(first.reference).status = "success";
  const event = await webhook("charge.success", { reference: first.reference, domain: "test" });
  await payments.processWebhookEvent(event.eventId);
  await webhook("charge.success", { reference: first.reference, domain: "test" });

  const paid = await payments.getPayment(user(1).uid, first.purchaseId);
  assert.equal(paid.status, "paid");
  assert.equal(enrolled.filter((id) => id === first.purchaseId).length, 1);
  assert.equal((await dbGet("SELECT status FROM entitlements WHERE uid = ?", [user(1).uid])).status, "active");

  const again = await payments.createCheckout(user(1), { trackId: "course" });
  assert.equal(again.alreadyOwned, true);

  const refund = await payments.requestRefund("admin", first.purchaseId, "Learner request");
  assert.equal(refund.status, "refund_pending");
  await assert.rejects(payments.requestRefund("admin", first.purchaseId, "Again"), { status: 409 });
  assert.equal(refundCount, 1);
  await webhook("refund.processed", {
    transaction_reference: first.reference,
    amount: "150000",
    currency: "KES",
    domain: "test",
  });
  assert.equal((await payments.getPayment(user(1).uid, first.purchaseId)).status, "refunded");
  assert.equal((await dbGet("SELECT status FROM entitlements WHERE uid = ?", [user(1).uid])).status, "revoked");

  // A delayed success notification must not restore refunded access.
  await webhook("charge.success", { reference: first.reference, domain: "test", delayed: true });
  assert.equal((await dbGet("SELECT status FROM entitlements WHERE uid = ?", [user(1).uid])).status, "revoked");
});

test("rejects changed prices and withholds access on verification mismatch", async () => {
  await assert.rejects(
    payments.createCheckout(user(2), { trackId: "mismatch", expectedAmountMinor: 100 }),
    { status: 409 },
  );
  const p = await payments.createCheckout(user(2), { trackId: "mismatch", platform: "android" });
  const tx = transactions.get(p.reference);
  assert.match(tx.callback_url, /platform=android/);
  tx.status = "success";
  tx.currency = "NGN";
  const result = await payments.verifyPayment(p.purchaseId, { uid: user(2).uid });
  assert.equal(result.status, "review");
  assert.equal(await dbGet("SELECT * FROM entitlements WHERE uid = ?", [user(2).uid]), null);
});

test("records failed initialization and allows a retry", async () => {
  failInitialize = true;
  await assert.rejects(payments.createCheckout(user(3), { trackId: "failure" }), { status: 502 });
  failInitialize = false;
  const retry = await payments.createCheckout(user(3), { trackId: "failure" });
  assert.equal(retry.status, "pending");
});

test("verifies legacy and timestamped webhook signatures", async () => {
  const raw = Buffer.from('{"event":"ping"}');
  await assert.rejects(
    payments.receiveWebhook("paystack", raw, { "x-paystack-signature": "00" }),
    { status: 401 },
  );
  const now = 1760270400;
  const secret = "whsec_unit";
  const sig = crypto.createHmac("sha512", secret).update(`${now}.`).update(raw).digest("hex");
  const headers = { "paystack-signature": `t=${now},v1=whk_1:${sig}` };
  assert.equal(verifyPaystackWebhook(raw, headers, { webhookSecret: secret, now }), true);
  assert.equal(verifyPaystackWebhook(raw, headers, { webhookSecret: secret, now: now + 301 }), false);
});

test("completes checkout without provider keys and switches to Paystack when configured", async () => {
  const { schoolMoneyStub } = await import("../src/services/lmsMembershipService.js");
  process.env.NODE_ENV = "production";
  const before = initializeCount;
  try {
    // A configured but disallowed key must not grant access.
    await assert.rejects(payments.createCheckout(user(4), { trackId: "course" }), { status: 503 });
    process.env.PAYSTACK_SECRET_KEY = "invalid";
    await assert.rejects(payments.createCheckout(user(4), { trackId: "course" }), { status: 503 });

    delete process.env.PAYSTACK_SECRET_KEY;
    process.env.PAYMENTS_REQUIRE_PROVIDER = "1";
    await assert.rejects(payments.createCheckout(user(4), { trackId: "course" }), { status: 503 });
    delete process.env.PAYMENTS_REQUIRE_PROVIDER;
    assert.equal(await dbGet("SELECT * FROM entitlements WHERE uid = ?", [user(4).uid]), null);

    assert.equal(payments.paymentDescription().available, true);
    await assert.rejects(
      payments.createCheckout(user(4), { trackId: "course", expectedAmountMinor: 1 }),
      { status: 409 },
    );
    const [a, b] = await Promise.all([
      payments.createCheckout(user(4), { trackId: "course", platform: "android" }),
      payments.createCheckout(user(4), { trackId: "course", platform: "android" }),
    ]);
    assert.equal(a.purchaseId, b.purchaseId);
    assert.equal(a.status, "paid");
    assert.equal(a.provider, "direct");
    assert.equal(initializeCount, before);
    assert.equal(enrolled.filter((id) => id === a.purchaseId).length, 1);
    const receipt = await payments.verifyPayment(a.purchaseId, { uid: user(4).uid });
    assert.equal(receipt.enrolled, true);
    await assert.rejects(payments.getPayment(user(5).uid, a.purchaseId), { status: 404 });

    const finances = await schoolMoneyStub("nelsen-digital");
    assert.ok(finances.recent.some((p) => p.purchaseId === a.purchaseId));
    assert.equal(finances.revenueSplit.status, "coming_soon");

    process.env.PAYSTACK_SECRET_KEY = "sk_live_unit";
    const liveFinances = await schoolMoneyStub("nelsen-digital");
    assert.equal(liveFinances.recent.some((p) => p.purchaseId === a.purchaseId), false);
    const live = await payments.createCheckout(user(5), { trackId: "course" });
    assert.equal(live.status, "pending");
    assert.equal(live.provider, "paystack");
    assert.equal(await dbGet("SELECT * FROM entitlements WHERE uid = ?", [user(5).uid]), null);

    const refundsBefore = refundCount;
    const refunded = await payments.requestRefund("admin", a.purchaseId, "Learner request");
    assert.equal(refunded.status, "refunded");
    assert.equal(refundCount, refundsBefore);
    assert.equal((await dbGet("SELECT status FROM entitlements WHERE uid = ?", [user(4).uid])).status, "revoked");
  } finally {
    process.env.NODE_ENV = "test";
    process.env.PAYMENT_PROVIDER = "paystack";
    process.env.PAYSTACK_SECRET_KEY = "sk_test_unit";
    delete process.env.PAYMENTS_REQUIRE_PROVIDER;
  }
});

test("rolls back failed transactions", async () => {
  await assert.rejects(dbTransaction(async () => {
    await dbRun("UPDATE tracks SET title = 'changed' WHERE track_id = 'course'");
    throw new Error("rollback");
  }));
  assert.equal((await dbGet("SELECT title FROM tracks WHERE track_id = 'course'")).title, "course");
});
