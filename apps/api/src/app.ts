import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { apiReference } from "@scalar/express-api-reference";
import { env } from "./config/env";
import { auth } from "./config/auth";
import { apiRouter } from "./routes";
import { openApiDocument } from "./docs/openapi";
import { errorHandler } from "./middleware/validate";
import { createRateLimiter } from "./middleware/rate-limit";
import { sendError } from "./utils/response";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);

  const authHandler = toNodeHandler(auth);

  // Baseline security headers
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });

  app.use(
    cors({
      origin: [env.FRONTEND_URL, "http://localhost:3000", "http://127.0.0.1:3000"],
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "Cookie"],
    })
  );

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 30,
    message: "Terlalu banyak percobaan autentikasi. Silakan coba lagi dalam 15 menit.",
  });

  // Mount Better Auth handler before express.json() middleware
  app.all("/api/auth/sign-in/*", authRateLimiter);
  app.all("/api/auth/sign-up/*", authRateLimiter);
  app.all("/api/auth/*", (req, res) => {
    void authHandler(
      req as unknown as Parameters<typeof authHandler>[0],
      res as unknown as Parameters<typeof authHandler>[1]
    );
  });

  app.use(express.json({ limit: "4mb" }));
  app.use(express.urlencoded({ extended: true }));

  const rootHandler = (_req: express.Request, res: express.Response) => {
    res.json({
      service: "LifeSync Wellness API",
      status: "online",
      version: "0.2.0",
      ...(env.NODE_ENV !== "production"
        ? {
            documentation: "/api/docs",
            openApiSpec: "/api/openapi.json",
          }
        : {}),
      healthCheck: "/api/health-check",
    });
  };

  app.get("/", rootHandler);
  app.get("/api", rootHandler);

  // OpenAPI JSON Spec & Scalar Interactive API Reference (non-production only)
  if (env.NODE_ENV !== "production") {
    app.get(["/openapi.json", "/api/openapi.json"], (_req, res) => {
      res.json(openApiDocument);
    });

    const scalarHandler = apiReference({
      content: openApiDocument,
      theme: "kepler",
      pageTitle: "LifeSync Wellness API Reference",
      metaData: {
        title: "LifeSync Wellness API — Scalar Reference",
      },
    });

    app.use(["/docs", "/api/docs"], scalarHandler);
  }

  app.use("/api", apiRouter);

  app.use((_req, res) => {
    sendError(res, 404, "NOT_FOUND", "The requested endpoint does not exist");
  });

  app.use(errorHandler);

  return app;
}
