import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

import logger from "./utils/logger.js";
import redisClient from "./utils/redis.js";
import pool from "./utils/postgres.js";
import config from "./config/config.js";

import { ApiError } from "./utils/apiError.js";
import {
  authRouter,
  profileRouter,
  friendshipRouter,
  blockRouter,
  adminRouter,
} from "./routes/index.js";

const app = express();

app.use(helmet());

app.set("trust proxy", 1);

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

// ───────────────────────────────────────────
// 🚦 RATE LIMITING
// ───────────────────────────────────────────
const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(globalLimiter);

// ───────────────────────────────────────────
// 📦 BODY PARSING
// ───────────────────────────────────────────
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));
app.use(cookieParser());

// ───────────────────────────────────────────
// ❤️ HEALTH CHECK
// ───────────────────────────────────────────
app.get("/", (_req, res) => {
  logger.info("Health check hit");
  res.send("User Service is running");
});

// ───────────────────────────────────────────
// 🧪 TEST ROUTES
// ───────────────────────────────────────────
app.get("/redis-test", async (_req, res, next) => {
  try {
    await redisClient.set("ping", "pong");
    const value = await redisClient.get("ping");
    res.json({ value });
  } catch (err) {
    next(err);
  }
});

app.get("/pg-test", async (_req, res, next) => {
  try {
    const result = await pool.query("SELECT NOW()");
    res.json({ time: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// ───────────────────────────────────────────
// 🚀 ROUTES
// ───────────────────────────────────────────
app.use("/api/auth", authLimiter, authRouter);
app.use("/api/users", profileRouter);
app.use("/api/friends", friendshipRouter);
app.use("/api/blocks", blockRouter);
app.use("/api/admin", adminRouter);

// ───────────────────────────────────────────
// ❌ 404 HANDLER
// ───────────────────────────────────────────
app.use((_req, _res, next) => {
  next(new ApiError(404, "Route not found"));
});

// ───────────────────────────────────────────
// ⚠️ GLOBAL ERROR HANDLER
// ───────────────────────────────────────────
app.use((err, _req, res, _next) => {
  const statusCode = err.statusCode || 500;

  // Custom ApiError
  if (err instanceof ApiError) {
    return res.status(statusCode).json({
      success: false,
      message: err.message,
      errors: err.errors || [],
    });
  }

  // CORS error
  if (err.message?.startsWith("CORS")) {
    return res.status(403).json({
      success: false,
      message: err.message,
    });
  }

  // Unknown error
  console.error("[Unhandled Error]", err);

  return res.status(500).json({
    success: false,
    message: "Internal Server Error",
  });
});

// ───────────────────────────────────────────
// 🟢 START SERVER
// ───────────────────────────────────────────
app.listen(config.port, () => {
  console.log(`🚀 User Service running on port ${config.port} [${config.nodeEnv}]`);
});