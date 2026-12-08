import { Router } from "express";
import { sendSuccess, sendError } from "../utils/response";
import { DEFAULT_ACTIVITY_CATEGORIES } from "@lifesync/shared";
import { getDb, user, account, session, eq, and } from "@lifesync/db";
import { auth } from "../config/auth";
import { createRateLimiter } from "../middleware/rate-limit";
import {
  getVerificationAttempt,
  verifyOtpCode,
  sendVerificationEmail,
  sendPasswordResetOtpEmail,
  verifyPasswordResetOtp,
  consumePasswordResetToken,
} from "../services/email.service";
import { env } from "../config/env";
import { userRouter } from "./user.routes";
import { activityRouter } from "./activity.routes";
import { scheduleRouter } from "./schedule.routes";
import {
  healthRouter,
  checkinRouter,
  waterRouter,
  tipsRouter,
} from "./wellness.routes";
import { analyticsRouter } from "./analytics.routes";
import { adminRouter } from "./admin.routes";
import { nutritionRouter } from "./nutrition.routes";

export const apiRouter = Router();

const emailOrIpKey = (req: import("express").Request) => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const email =
    typeof req.body?.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
  return email ? `${ip}:${email}` : ip;
};

const otpSendLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  message:
    "Terlalu banyak permintaan kode OTP. Silakan tunggu 15 menit sebelum mencoba lagi.",
  keyGenerator: emailOrIpKey,
});

const otpVerifyLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message:
    "Terlalu banyak percobaan verifikasi OTP. Silakan tunggu 15 menit.",
  keyGenerator: emailOrIpKey,
});

apiRouter.get("/health-check", (_req, res) => {
  sendSuccess(res, {
    service: "LifeSync Wellness API",
    status: "healthy",
    timestamp: new Date().toISOString(),
    defaultCategoriesCount: DEFAULT_ACTIVITY_CATEGORIES.length,
    emailConfigured: Boolean(env.BREVO_API_KEY),
    requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
  });
});

apiRouter.get("/verification-status", (req, res) => {
  const email = typeof req.query.email === "string" ? req.query.email : "";
  if (!email) {
    sendError(res, 400, "BAD_REQUEST", "Email query parameter is required");
    return;
  }
  const attempt = getVerificationAttempt(email);
  sendSuccess(res, {
    attempt: attempt
      ? {
          email: attempt.email,
          sent: attempt.sent,
          error: attempt.error,
          updatedAt: attempt.updatedAt,
        }
      : null,
  });
});

// Verifikasi kode 5 digit dari form web/mobile
apiRouter.post("/verify-code", otpVerifyLimiter, async (req, res, next) => {
  try {
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const code =
      typeof req.body?.code === "string" ? req.body.code.trim() : "";

    if (!email || !code) {
      sendError(res, 400, "BAD_REQUEST", "Email dan kode 5 digit wajib diisi.");
      return;
    }

    const result = await verifyOtpCode({ email, code });

    if (!result.success) {
      sendError(res, 400, "INVALID_CODE", result.error || "Kode tidak valid.");
      return;
    }

    sendSuccess(res, {
      verified: true,
      message: "Email berhasil diverifikasi! Akun Anda aktif sepenuhnya.",
    });
  } catch (err) {
    next(err);
  }
});

// Kirim ulang kode 5 digit baru ke email
apiRouter.post("/resend-code", otpSendLimiter, async (req, res, next) => {
  try {
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    if (!email) {
      sendError(res, 400, "BAD_REQUEST", "Email wajib diisi.");
      return;
    }

    const callbackURL = `${env.FRONTEND_URL}/dashboard?verified=true`;
    const verifyUrl = `${env.BETTER_AUTH_URL}/api/auth/verify-email?callbackURL=${encodeURIComponent(callbackURL)}`;

    const sent = await sendVerificationEmail({
      email,
      url: verifyUrl,
    });

    if (!sent) {
      sendError(res, 500, "SEND_FAILED", "Gagal mengirimkan kode ke email.");
      return;
    }

    sendSuccess(res, {
      sent: true,
      message: "Kode verifikasi 5 digit baru telah dikirim ke Gmail Anda!",
    });
  } catch (err) {
    next(err);
  }
});

// 1. Request OTP 5-digit lupa kata sandi via Brevo
apiRouter.post("/forgot-password/request", otpSendLimiter, async (req, res, next) => {
  try {
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendError(res, 400, "BAD_REQUEST", "Format email tidak valid.");
      return;
    }

    const db = getDb();
    const foundUsers = await db
      .select()
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    const foundUser = foundUsers[0];
    if (!foundUser) {
      // Prevent email enumeration while keeping UX consistent
      sendSuccess(res, {
        sent: true,
        message:
          "Jika email terdaftar dengan login kata sandi, kode OTP 5 digit telah dikirim ke email Anda.",
      });
      return;
    }

    const credentialAccounts = await db
      .select()
      .from(account)
      .where(
        and(eq(account.userId, foundUser.id), eq(account.providerId, "credential"))
      )
      .limit(1);

    if (!credentialAccounts.length) {
      sendSuccess(res, {
        sent: true,
        message:
          "Jika email terdaftar dengan login kata sandi, kode OTP 5 digit telah dikirim ke email Anda.",
      });
      return;
    }

    const result = await sendPasswordResetOtpEmail({
      email,
      name: foundUser.name,
    });

    if (!result.ok) {
      sendError(
        res,
        500,
        "SEND_FAILED",
        result.error || "Gagal mengirim kode OTP ke email."
      );
      return;
    }

    sendSuccess(res, {
      sent: true,
      message:
        "Jika email terdaftar dengan login kata sandi, kode OTP 5 digit telah dikirim ke email Anda.",
    });
  } catch (err) {
    next(err);
  }
});

// 2. Verifikasi OTP 5-digit lupa kata sandi dan terbitkan resetToken sementara
apiRouter.post("/forgot-password/verify-otp", otpVerifyLimiter, async (req, res, next) => {
  try {
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const code =
      typeof req.body?.code === "string" ? req.body.code.trim() : "";

    if (!email || !code) {
      sendError(
        res,
        400,
        "BAD_REQUEST",
        "Email dan kode OTP 5 digit wajib diisi."
      );
      return;
    }

    const result = await verifyPasswordResetOtp({ email, code });
    if (!result.success || !result.resetToken) {
      sendError(
        res,
        400,
        "INVALID_CODE",
        result.error || "Kode OTP tidak valid."
      );
      return;
    }

    sendSuccess(res, {
      verified: true,
      resetToken: result.resetToken,
      message: "Kode OTP valid. Silakan buat kata sandi baru.",
    });
  } catch (err) {
    next(err);
  }
});

// 3. Simpan kata sandi baru memakai hasher Better Auth & hapus sesi lama
apiRouter.post("/forgot-password/reset", otpVerifyLimiter, async (req, res, next) => {
  try {
    const email =
      typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const resetToken =
      typeof req.body?.resetToken === "string" ? req.body.resetToken.trim() : "";
    const newPassword =
      typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

    if (!email || !resetToken || !newPassword) {
      sendError(
        res,
        400,
        "BAD_REQUEST",
        "Email, token reset, dan kata sandi baru wajib diisi."
      );
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      sendError(
        res,
        400,
        "INVALID_PASSWORD",
        "Kata sandi baru harus antara 8 hingga 128 karakter."
      );
      return;
    }

    const db = getDb();
    const foundUsers = await db
      .select()
      .from(user)
      .where(eq(user.email, email))
      .limit(1);

    const foundUser = foundUsers[0];
    if (!foundUser) {
      sendError(res, 404, "USER_NOT_FOUND", "Akun tidak ditemukan.");
      return;
    }

    const tokenCheck = await consumePasswordResetToken({ email, resetToken });
    if (!tokenCheck.valid) {
      sendError(
        res,
        400,
        "INVALID_RESET_TOKEN",
        tokenCheck.error || "Token reset tidak valid."
      );
      return;
    }

    const authCtx = await auth.$context;
    const hashedPassword = await authCtx.password.hash(newPassword);

    await db
      .update(account)
      .set({
        password: hashedPassword,
        updatedAt: new Date(),
      } as any)
      .where(
        and(eq(account.userId, foundUser.id), eq(account.providerId, "credential"))
      );

    await db.delete(session).where(eq(session.userId, foundUser.id));

    sendSuccess(res, {
      reset: true,
      message:
        "Kata sandi berhasil diperbarui! Silakan masuk dengan kata sandi baru Anda.",
    });
  } catch (err) {
    next(err);
  }
});

apiRouter.use("/users", userRouter);
apiRouter.use("/activities", activityRouter);
apiRouter.use("/schedules", scheduleRouter);
apiRouter.use("/health", healthRouter);
apiRouter.use("/checkins", checkinRouter);
apiRouter.use("/water", waterRouter);
apiRouter.use("/tips", tipsRouter);
apiRouter.use("/nutrition", nutritionRouter);
apiRouter.use("/analytics", analyticsRouter);
apiRouter.use("/admin", adminRouter);
