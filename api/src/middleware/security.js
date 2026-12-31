const LOCAL_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://localhost:5189",
  "http://127.0.0.1:5189",
];

const PRODUCTION_ORIGINS = [
  "https://nelsen-savannah.co.ke",
  "https://www.nelsen-savannah.co.ke",
];

export function allowedCorsOrigins() {
  const origins = new Set(PRODUCTION_ORIGINS);
  const configured = String(process.env.WEB_PUBLIC_URL || process.env.SITE_PUBLIC_URL || "").trim();
  if (configured) origins.add(configured.replace(/\/$/, ""));
  if (process.env.NODE_ENV !== "production") {
    for (const origin of LOCAL_ORIGINS) origins.add(origin);
  }
  for (const extra of String(process.env.CORS_ORIGINS || "").split(",")) {
    const origin = extra.trim().replace(/\/$/, "");
    if (origin) origins.add(origin);
  }
  return origins;
}

export function corsOrigin(origin, callback) {
  if (!origin) return callback(null, true);
  if (allowedCorsOrigins().has(origin)) return callback(null, true);
  return callback(null, false);
}

export function securityHeaders(_req, res, next) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}
