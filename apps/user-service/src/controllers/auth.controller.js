import bcrypt from "bcryptjs";
import { v4 as uuid } from "uuid";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { ApiResponse } from "../utils/apiResponse.js";

import pool from "../utils/postgres.js";
import redis from "../utils/redis.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.js";

import {
  registerSchema,
  loginSchema,
} from "../validation/auth.schema_validation.js";

// ─── Cookie Options ───────────────────────────────────────────────────────────

const IS_PROD = process.env.NODE_ENV === "production";

const accessCookieOptions = {
  httpOnly: true,
  sameSite: IS_PROD ? "strict" : "lax",
  secure: IS_PROD,
  maxAge: 15 * 60 * 1000, // 15 minutes
};

const refreshCookieOptions = {
  httpOnly: true,
  sameSite: IS_PROD ? "strict" : "lax",
  secure: IS_PROD,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

// ─── Register ─────────────────────────────────────────────────────────────────

export const register = asyncHandler(async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);

  if (!parsed.success) {
    const errorMessage = parsed.error.issues[0]?.message ?? "Invalid input data";

    throw new ApiError(400, errorMessage);
  }

  const { username, password } = parsed.data;

  const existing = await pool.query(
    "SELECT id FROM users WHERE username = $1",
    [username],
  );
  if (existing.rows.length > 0) {
    throw new ApiError(409, "Username is already taken");
  }

  const hashedPassword = await bcrypt.hash(password, 12);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const result = await client.query(
      "INSERT INTO users (username, password) VALUES ($1, $2) RETURNING id",
      [username, hashedPassword],
    );

    const userId = result.rows[0].id;
    // Create an empty profile row for the new user
    await client.query("INSERT INTO profiles (user_id) VALUES ($1)", [userId]);

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  res
    .status(201)
    .json(new ApiResponse(201, null, "User registered successfully"));
});

// ─── Login ────────────────────────────────────────────────────────────────────

export const login = asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(400, "Invalid username or password");
  }

  const { username, password } = parsed.data;

  const result = await pool.query(
    "SELECT id, password, role, is_banned FROM users WHERE username = $1",
    [username],
  );

  const user = result.rows[0];

  // Constant-time: still compare even if user doesn't exist to prevent timing attacks
  const fakeHash =
    "$2b$12$invalidsaltinvalidsaltinvalidsaltinvalidsaltinvalidsal";
  const isMatch = user
    ? await bcrypt.compare(password, user.password)
    : await bcrypt.compare(password, fakeHash).then(() => false);

  if (!user || !isMatch) {
    throw new ApiError(401, "Invalid credentials");
  }

  if (user.is_banned) {
    throw new ApiError(403, "Your account has been suspended");
  }

  const payload = { userId: user.id, username, role: user.role };

  const accessToken = signAccessToken(payload);
  const refreshToken = signRefreshToken(payload);

  await redis.set(`refresh:${user.id}`, refreshToken, "EX", 7 * 24 * 60 * 60);

  res.cookie("accessToken", accessToken, accessCookieOptions);
  res.cookie("refreshToken", refreshToken, refreshCookieOptions);

  res
    .status(200)
    .json(new ApiResponse(200, { accessToken, userId: user.id }, "Login successful"));
});

// ─── Refresh ──────────────────────────────────────────────────────────────────

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies.refreshToken;
  if (!token) {
    throw new ApiError(401, "Refresh token missing");
  }

  let payload;
  try {
    payload = verifyRefreshToken(token);
  } catch {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const storedToken = await redis.get(`refresh:${payload.userId}`);
  if (!storedToken || storedToken !== token) {
    // Possible token reuse — invalidate the session
    await redis.del(`refresh:${payload.userId}`);
    throw new ApiError(
      403,
      "Refresh token reuse detected. Please log in again",
    );
  }

  const dbResult = await pool.query(
    "SELECT username, role, is_banned FROM users WHERE id = $1",
    [payload.userId],
  );

  if (dbResult.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  const dbUser = dbResult.rows[0];

  if (dbUser.is_banned) {
    await redis.del(`refresh:${payload.userId}`);
    throw new ApiError(403, "Your account has been suspended");
  }

  const updatedPayload = {
    userId: payload.userId,
    username: dbUser.username,
    role: dbUser.role,
  };

  const newAccessToken = signAccessToken(updatedPayload);
  const newRefreshToken = signRefreshToken(updatedPayload);

  // Rotate: store new refresh token atomically
  await redis.set(
    `refresh:${payload.userId}`,
    newRefreshToken,
    "EX",
    7 * 24 * 60 * 60,
  );

  res.cookie("accessToken", newAccessToken, accessCookieOptions);
  res.cookie("refreshToken", newRefreshToken, refreshCookieOptions);

  res.status(200).json(new ApiResponse(200, null, "Token refreshed"));
});

// ─── Logout ───────────────────────────────────────────────────────────────────

export const logout = asyncHandler(async (req, res) => {
  const token = req.cookies.refreshToken;

  if (token) {
    try {
      const payload = verifyRefreshToken(token);
      await redis.del(`refresh:${payload.userId}`);
    } catch {
      // Token invalid or expired — still clear cookies
    }
  }

  const clearOptions = {
    httpOnly: true,
    sameSite: IS_PROD ? "strict" : "lax",
    secure: IS_PROD,
  };

  res.clearCookie("refreshToken", clearOptions);
  res.clearCookie("accessToken", clearOptions);

  res.status(200).json(new ApiResponse(200, null, "Logged out successfully"));
});

// ─── Get Current User ─────────────────────────────────────────────────────────

export const getMe = asyncHandler(async (req, res) => {
  const { userId } = req.user;

  const result = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.role,
       u.is_verified,
       u.created_at,
       p.full_name,
       p.bio,
       p.avatar_url,
       p.cover_url,
       p.gender,
       p.dob,
       p.location,
       p.website
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE u.id = $1`,
    [userId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  res
    .status(200)
    .json(new ApiResponse(200, result.rows[0], "User fetched successfully"));
});
