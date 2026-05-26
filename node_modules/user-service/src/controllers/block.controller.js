import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { ApiResponse } from "../utils/apiResponse.js";
import pool from "../utils/postgres.js";

// ─── Block a User ─────────────────────────────────────────────────────────────

export const blockUser = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { targetUserId } = req.params;

  if (userId === targetUserId) {
    throw new ApiError(400, "You cannot block yourself");
  }

  // Verify target exists
  const targetResult = await pool.query("SELECT id FROM users WHERE id = $1", [
    targetUserId,
  ]);
  if (targetResult.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Insert block (ignore if already blocked)
    await client.query(
      `INSERT INTO blocks (blocker_id, blocked_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [userId, targetUserId],
    );

    // Remove any existing friendship between the two users
    const [user_a, user_b] =
      userId < targetUserId ? [userId, targetUserId] : [targetUserId, userId];

    await client.query(
      "DELETE FROM friendships WHERE user_a = $1 AND user_b = $2",
      [user_a, user_b],
    );

    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }

  res.status(200).json(new ApiResponse(200, null, "User blocked successfully"));
});

// ─── Unblock a User ───────────────────────────────────────────────────────────

export const unblockUser = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { targetUserId } = req.params;

  const result = await pool.query(
    `DELETE FROM blocks
     WHERE blocker_id = $1 AND blocked_id = $2
     RETURNING blocker_id`,
    [userId, targetUserId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "Block not found");
  }

  res
    .status(200)
    .json(new ApiResponse(200, null, "User unblocked successfully"));
});

// ─── List Blocked Users ───────────────────────────────────────────────────────

export const listBlocked = asyncHandler(async (req, res) => {
  const { userId } = req.user;

  const result = await pool.query(
    `SELECT
       u.id,
       u.username,
       p.full_name,
       p.avatar_url,
       b.created_at AS blocked_at
     FROM blocks b
     JOIN users u ON u.id = b.blocked_id
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE b.blocker_id = $1
     ORDER BY b.created_at DESC`,
    [userId],
  );

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { blocked: result.rows, count: result.rows.length },
        "Blocked users fetched",
      ),
    );
});

// ─── Check if User is Blocked ─────────────────────────────────────────────────

export const checkBlock = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { targetUserId } = req.params;

  const result = await pool.query(
    `SELECT
       EXISTS(SELECT 1 FROM blocks WHERE blocker_id = $1 AND blocked_id = $2) AS you_blocked_them,
       EXISTS(SELECT 1 FROM blocks WHERE blocker_id = $2 AND blocked_id = $1) AS they_blocked_you`,
    [userId, targetUserId],
  );

  res
    .status(200)
    .json(new ApiResponse(200, result.rows[0], "Block status fetched"));
});
