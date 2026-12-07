/**
 * Minimal in-memory rate limiter, scoped to /api/ai/*.
 * Good enough for a single-instance deployment; swap for a
 * Redis-backed limiter if the app ever runs multi-instance.
 */

const WINDOW_MS = 60 * 1000; // 1 minute
const MAX_REQUESTS = 20; // per IP, per window

const hits = new Map();

function cleanup(now) {
  for (const [key, entry] of hits) {
    if (now - entry.windowStart > WINDOW_MS) hits.delete(key);
  }
}

export function aiRateLimit(req, res, next) {
  const key = req.ip || req.headers["x-forwarded-for"] || "unknown";
  const now = Date.now();

  let entry = hits.get(key);
  if (!entry || now - entry.windowStart > WINDOW_MS) {
    entry = { windowStart: now, count: 0 };
    hits.set(key, entry);
  }

  entry.count += 1;

  if (entry.count > MAX_REQUESTS) {
    res.set("Retry-After", Math.ceil((entry.windowStart + WINDOW_MS - now) / 1000));
    return res.status(429).json({
      error: "RATE_LIMIT",
      message: "طلبات كتير في وقت قصير، استنى شوية وجرب تاني."
    });
  }

  if (hits.size > 5000) cleanup(now);
  next();
}
