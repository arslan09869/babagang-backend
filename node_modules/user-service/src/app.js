import "dotenv/config";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";

import {
  authRouter,
  profileRouter,
  friendshipRouter,
  blockRouter,
  adminRouter,
} from "./routes/index.js";
import { ApiError } from "./utils/apiError.js";

const app = express();

// ─── Security ─────────────────────────────────────────────────────────────────

app.use(helmet());
app.set("trust proxy", 1); // Required when behind a reverse proxy (Nginx, etc.)

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

// ─── Rate Limiting ────────────────────────────────────────────────────────────

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 429,
    message: "Too many requests, please try again later",
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20, // Stricter for auth routes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    status: 429,
    message: "Too many auth attempts, please try again later",
  },
});

app.use(globalLimiter);

// ─── Parsing ──────────────────────────────────────────────────────────────────

app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));
app.use(cookieParser());

// ─── Health Check ─────────────────────────────────────────────────────────────

app.get("/health", (_req, res) => {
  res.status(200).json({ status: "ok", timestamp: new Date().toISOString() });
});

// ─── Routes ───────────────────────────────────────────────────────────────────

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/users", profileRouter);
app.use("/api/friends", friendshipRouter);
app.use("/api/blocks", blockRouter);
app.use("/api/admin", adminRouter);

// ─── 404 Handler ──────────────────────────────────────────────────────────────

app.use((_req, _res, next) => {
  next(new ApiError(404, "Route not found"));
});

// ─── Global Error Handler ─────────────────────────────────────────────────────

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      success: false,
      statusCode: err.statusCode,
      message: err.message,
    });
  }

  // CORS errors
  if (err.message?.startsWith("CORS:")) {
    return res.status(403).json({
      success: false,
      statusCode: 403,
      message: err.message,
    });
  }

  // Unexpected errors — don't leak internals
  console.error("[Unhandled Error]", err);
  return res.status(500).json({
    success: false,
    statusCode: 500,
    message: "Internal server error",
  });
});

// ─── Start ────────────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.PORT ?? "8000", 10);
app.listen(PORT, () => {
  console.log(
    `🚀 Server running on port ${PORT} [${process.env.NODE_ENV ?? "development"}]`,
  );
});

export default app;
