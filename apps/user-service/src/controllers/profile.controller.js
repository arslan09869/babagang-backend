import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { ApiResponse } from "../utils/apiResponse.js";
import pool from "../utils/postgres.js";
import { updateProfileSchema } from "../validation/profile.schema_validation.js";

// ─── Get Any User's Profile ───────────────────────────────────────────────────

export const getProfile = asyncHandler(async (req, res) => {
  const { username } = req.params;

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
     WHERE u.username = $1
       AND u.is_banned = false`,
    [username],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  res
    .status(200)
    .json(new ApiResponse(200, result.rows[0], "Profile fetched successfully"));
});

// ─── Update Own Profile ───────────────────────────────────────────────────────

export const updateProfile = asyncHandler(async (req, res) => {
  const { userId } = req.user;

  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new ApiError(
      400,
      parsed.error.errors[0]?.message ?? "Invalid input data",
    );
  }

  const fields = parsed.data;

  if (Object.keys(fields).length === 0) {
    throw new ApiError(400, "No fields provided to update");
  }

  // Build dynamic SET clause
  const setClauses = [];
  const values = [];
  let idx = 1;

  for (const [key, value] of Object.entries(fields)) {
    setClauses.push(`${key} = $${idx}`);
    values.push(value ?? null);
    idx++;
  }

  values.push(userId);

  const query = `
    UPDATE profiles
    SET ${setClauses.join(", ")}
    WHERE user_id = $${idx}
    RETURNING *
  `;

  const result = await pool.query(query, values);

  res
    .status(200)
    .json(new ApiResponse(200, result.rows[0], "Profile updated successfully"));
});

// ─── Search Users ─────────────────────────────────────────────────────────────

export const searchUsers = asyncHandler(async (req, res) => {
  const { q, page = 1, limit = 20 } = req.query;

  if (!q || q.trim().length < 1) {
    throw new ApiError(400, "Search query is required");
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const offset = (pageNum - 1) * limitNum;

  const searchTerm = `%${q.trim()}%`;

  const result = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.is_verified,
       p.full_name,
       p.avatar_url,
       p.bio
     FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE u.is_banned = false
       AND (
         u.username ILIKE $1
         OR p.full_name ILIKE $1
       )
     ORDER BY u.username ASC
     LIMIT $2 OFFSET $3`,
    [searchTerm, limitNum, offset],
  );

  const countResult = await pool.query(
    `SELECT COUNT(*) FROM users u
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE u.is_banned = false
       AND (u.username ILIKE $1 OR p.full_name ILIKE $1)`,
    [searchTerm],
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
      "Search results fetched successfully",
    ),
  );
});
