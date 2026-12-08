import { describe, expect, test } from "bun:test";
import type { Request, Response, NextFunction } from "express";
import { createRateLimiter } from "../middleware/rate-limit";

function createMockReq(ip = "1.2.3.4", email = "user@example.com"): Request {
  return {
    ip,
    socket: { remoteAddress: ip },
    body: { email },
  } as unknown as Request;
}

function createMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;

  const res = {
    setHeader(name: string, value: string) {
      headers[name] = value;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: unknown) {
      body = payload;
      return this;
    },
  } as unknown as Response;

  return {
    res,
    getStatus: () => statusCode,
    getBody: () => body,
    getHeaders: () => headers,
  };
}

describe("createRateLimiter", () => {
  test("allows requests within limit and blocks with 429 once exceeded", () => {
    const limiter = createRateLimiter({
      windowMs: 60_000,
      maxRequests: 2,
      message: "Too many requests",
    });

    const req = createMockReq();

    let nextCalls = 0;
    const next: NextFunction = () => {
      nextCalls += 1;
    };

    const first = createMockRes();
    limiter(req, first.res, next);
    expect(nextCalls).toBe(1);

    const second = createMockRes();
    limiter(req, second.res, next);
    expect(nextCalls).toBe(2);

    const third = createMockRes();
    limiter(req, third.res, next);
    expect(nextCalls).toBe(2);
    expect(third.getStatus()).toBe(429);
    expect(third.getHeaders()["Retry-After"]).toBeDefined();
  });
});
