import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { ApiResponse } from "../utils/apiResponse.js";
import pool from "../utils/postgres.js";
import redis from "../utils/redis.js";
import { z } from "zod";

// ─── List All Users (paginated) ───────────────────────────────────────────────

export const listUsers = asyncHandler(async (req, res) => {
  const { page = 1, limit = 50, role, is_banned } = req.query;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const offset = (pageNum - 1) * limitNum;

  const conditions = [];
  const values = [];
  let idx = 1;

  if (role) {
    if (!["user", "admin", "moderator"].includes(role)) {
      throw new ApiError(400, "Invalid role filter");
    }
    conditions.push(`u.role = $${idx++}`);
    values.push(role);
  }

  if (is_banned !== undefined) {
    conditions.push(`u.is_banned = $${idx++}`);
    values.push(is_banned === "true");
  }

  const where =
    conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  values.push(limitNum, offset);

  const result = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.role,
       u.is_banned,
       u.is_verified,
       u.created_at,
       p.full_name,
       p.avatar_url
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     ${where}
     ORDER BY u.created_at DESC
     LIMIT $${idx} OFFSET $${idx + 1}`,
    values,
  );

  const countValues = values.slice(0, -2);
  const countResult = await pool.query(
    `SELECT COUNT(*) FROM users u ${where}`,
    countValues,
  );

  const total = parseInt(countResult.rows[0].count, 10);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        users: result.rows,
        pagination: {
          total,
          page: pageNum,
          limit: limitNum,
          pages: Math.ceil(total / limitNum),
        },
      },
      "Users fetched successfully",
    ),
  );
});

// ─── Get Single User (admin) ──────────────────────────────────────────────────

export const getUserById = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  const result = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.role,
       u.is_banned,
       u.is_verified,
       u.created_at,
       u.updated_at,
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

// ─── Ban User ─────────────────────────────────────────────────────────────────

export const banUser = asyncHandler(async (req, res) => {
  const { userId: adminId } = req.user;
  const { userId } = req.params;

  if (adminId === userId) {
    throw new ApiError(400, "You cannot ban yourself");
  }

  const targetResult = await pool.query(
    "SELECT id, role FROM users WHERE id = $1",
    [userId],
  );

  if (targetResult.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  const target = targetResult.rows[0];

  // Prevent banning admins (only super-admins should do that — extend as needed)
  if (target.role === "admin") {
    throw new ApiError(403, "Cannot ban an admin user");
  }

  await pool.query("UPDATE users SET is_banned = true WHERE id = $1", [userId]);

  // Invalidate their refresh token immediately
  await redis.del(`refresh:${userId}`);

  res.status(200).json(new ApiResponse(200, null, "User banned successfully"));
});

// ─── Unban User ───────────────────────────────────────────────────────────────

export const unbanUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;

  const result = await pool.query(
    "UPDATE users SET is_banned = false WHERE id = $1 RETURNING id",
    [userId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  res
    .status(200)
    .json(new ApiResponse(200, null, "User unbanned successfully"));
});

// ─── Change Role ──────────────────────────────────────────────────────────────

const changeRoleSchema = z.object({
  role: z.enum(["user", "moderator", "admin"]),
});

export const changeRole = asyncHandler(async (req, res) => {
  const { userId: adminId } = req.user;
  const { userId } = req.params;

  if (adminId === userId) {
    throw new ApiError(400, "You cannot change your own role");
  }

  const parsed = changeRoleSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(
      400,
      "Invalid role. Must be one of: user, moderator, admin",
    );
  }

  const { role } = parsed.data;

  const result = await pool.query(
    "UPDATE users SET role = $1 WHERE id = $2 RETURNING id, username, role",
    [role, userId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  // Invalidate their session so next request re-fetches updated role
  await redis.del(`refresh:${userId}`);

  res
    .status(200)
    .json(new ApiResponse(200, result.rows[0], "Role updated successfully"));
});

// ─── Verify / Unverify User ───────────────────────────────────────────────────

export const setVerified = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { verified } = req.body;

  if (typeof verified !== "boolean") {
    throw new ApiError(400, "'verified' must be a boolean");
  }

  const result = await pool.query(
    "UPDATE users SET is_verified = $1 WHERE id = $2 RETURNING id, username, is_verified",
    [verified, userId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        result.rows[0],
        `User ${verified ? "verified" : "unverified"} successfully`,
      ),
    );
});

// ─── Delete User ──────────────────────────────────────────────────────────────

export const deleteUser = asyncHandler(async (req, res) => {
  const { userId: adminId } = req.user;
  const { userId } = req.params;

  if (adminId === userId) {
    throw new ApiError(
      400,
      "You cannot delete your own account via admin panel",
    );
  }

  const result = await pool.query(
    "DELETE FROM users WHERE id = $1 RETURNING id",
    [userId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  // Invalidate refresh token
  await redis.del(`refresh:${userId}`);

  res.status(200).json(new ApiResponse(200, null, "User deleted successfully"));
});

// ─── Admin Stats ──────────────────────────────────────────────────────────────

export const getStats = asyncHandler(async (_req, res) => {
  const result = await pool.query(`
    SELECT
      COUNT(*)                                              AS total_users,
      COUNT(*) FILTER (WHERE is_banned = true)             AS banned_users,
      COUNT(*) FILTER (WHERE is_verified = true)           AS verified_users,
      COUNT(*) FILTER (WHERE role = 'admin')               AS admin_count,
      COUNT(*) FILTER (WHERE role = 'moderator')           AS moderator_count,
      COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days') AS new_users_7d
    FROM users
  `);

  const friendshipStats = await pool.query(`
    SELECT
      COUNT(*)                                               AS total_friendships,
      COUNT(*) FILTER (WHERE status = 'pending')            AS pending_requests,
      COUNT(*) FILTER (WHERE status = 'accepted')           AS accepted_friendships
    FROM friendships
  `);

  res.status(200).json(
    new ApiResponse(
      200,
      {
        users: result.rows[0],
        friendships: friendshipStats.rows[0],
      },
      "Stats fetched successfully",
    ),
  );
});
