import assert from "node:assert/strict";
import test from "node:test";
import { allowedCorsOrigins, corsOrigin, securityHeaders } from "../src/middleware/security.js";

test("CORS allows the public site and rejects unknown browser origins", async () => {
  process.env.NODE_ENV = "production";
  delete process.env.CORS_ORIGINS;
  const origins = allowedCorsOrigins();
  assert.equal(origins.has("https://nelsen-savannah.co.ke"), true);
  assert.equal(origins.has("https://evil.example"), false);

  const decide = (origin) =>
    new Promise((resolve) => corsOrigin(origin, (_err, allow) => resolve(allow)));
  assert.equal(await decide(undefined), true);
  assert.equal(await decide("https://nelsen-savannah.co.ke"), true);
  assert.equal(await decide("https://evil.example"), false);
});

test("security headers follow browser defaults", () => {
  process.env.NODE_ENV = "production";
  const headers = {};
  const res = {
    setHeader(name, value) {
      headers[name] = value;
    },
  };
  securityHeaders({}, res, () => {});
  assert.equal(headers["X-Content-Type-Options"], "nosniff");
  assert.equal(headers["X-Frame-Options"], "DENY");
  assert.equal(headers["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.match(headers["Strict-Transport-Security"], /max-age=31536000/);
});
