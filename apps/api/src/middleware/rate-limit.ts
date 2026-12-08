import type { Request, Response, NextFunction } from "express";
import { sendError } from "../utils/response";

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  message: string;
  keyGenerator?: (req: Request) => string;
}

/**
 * Lightweight in-memory fixed-window rate limiter for Express routes.
 */
export function createRateLimiter({
  windowMs,
  maxRequests,
  message,
  keyGenerator,
}: RateLimiterOptions) {
  const store = new Map<string, RateLimitEntry>();
  let lastCleanup = Date.now();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();

    // Periodically purge expired entries to prevent unbounded memory growth
    if (now - lastCleanup > windowMs) {
      for (const [k, entry] of store.entries()) {
        if (entry.resetAt <= now) {
          store.delete(k);
        }
      }
      lastCleanup = now;
    }

    const clientIp = req.ip || req.socket.remoteAddress || "unknown";
    const key = keyGenerator ? keyGenerator(req) : clientIp;

    const existing = store.get(key);
    if (!existing || existing.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      sendError(res, 429, "RATE_LIMITED", message);
      return;
    }

    existing.count += 1;
    next();
  };
}
