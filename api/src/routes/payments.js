import express from "express";
import { authenticateUser } from "../middleware/auth.js";
import { requireRoles } from "../middleware/lmsRoles.js";
import { getPrimaryEngine } from "../db/lmsDb.js";
import { lmsErr, lmsOk } from "../utils/lmsResponse.js";
import {
  getPayment,
  getPaymentAudit,
  paymentDescription,
  processWebhookEvent,
  receiveWebhook,
  requestRefund,
  verifyPayment,
} from "../services/payments/paymentService.js";

const router = express.Router();

function handle(fn) {
  return async (req, res) => {
    try {
      res.set("Cache-Control", "no-store");
      return lmsOk(res, await fn(req), getPrimaryEngine());
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error("[payments]", err.message);
      return lmsErr(
        res,
        status >= 500 && !err.details ? "Could not process the payment request" : err.message,
        status,
        getPrimaryEngine(),
        err.details || null,
      );
    }
  };
}

// Simple per-user limit for provider verification requests.
const checks = new Map();
function limitVerification(req, res, next) {
  const now = Date.now();
  const key = req.user.uid;
  let entry = checks.get(key);
  if (!entry || entry.reset <= now) {
    entry = { count: 0, reset: now + 60_000 };
    checks.set(key, entry);
  }
  entry.count += 1;
  if (checks.size > 10000) {
    for (const [k, v] of checks) if (v.reset <= now) checks.delete(k);
  }
  if (entry.count > 30) {
    res.set("Retry-After", String(Math.ceil((entry.reset - now) / 1000)));
    return lmsErr(res, "Too many status checks. Please wait a moment.", 429, getPrimaryEngine());
  }
  next();
}

router.get("/config", authenticateUser, handle(async () => paymentDescription()));
router.get("/:purchaseId", authenticateUser, handle((req) =>
  getPayment(req.user.uid, req.params.purchaseId)));
router.post("/:purchaseId/verify", authenticateUser, limitVerification, handle((req) =>
  verifyPayment(req.params.purchaseId, { uid: req.user.uid })));
router.post("/:purchaseId/refund", authenticateUser, requireRoles("SuperAdmin"), handle((req) =>
  requestRefund(req.user.uid, req.params.purchaseId, req.body?.reason)));
router.get("/:purchaseId/audit", authenticateUser, requireRoles("SuperAdmin"), handle((req) =>
  getPaymentAudit(req.params.purchaseId)));

export async function paymentWebhook(req, res) {
  try {
    const result = await receiveWebhook(req.params.provider, req.body, req.headers);
    // The event is persisted before acknowledging; failed processing is retried.
    res.status(200).json({ received: true });
    if (result.eventId) {
      processWebhookEvent(result.eventId).catch((err) => {
        console.error("[payments] webhook processing failed:", err.message);
      });
    }
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error("[payments] webhook failed:", err.message);
    res.status(status).json({ error: status >= 500 ? "Webhook could not be stored" : err.message });
  }
}

export default router;
