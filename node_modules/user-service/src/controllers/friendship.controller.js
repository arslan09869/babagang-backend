import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { ApiResponse } from "../utils/apiResponse.js";
import pool from "../utils/postgres.js";

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Returns [smaller_uuid, larger_uuid] to enforce canonical ordering.
 * The DB CHECK constraint requires user_a < user_b.
 */
const canonicalPair = (a, b) => (a < b ? [a, b] : [b, a]);

// ─── Send Friend Request ──────────────────────────────────────────────────────

export const sendFriendRequest = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { targetUserId } = req.params;

  if (userId === targetUserId) {
    throw new ApiError(400, "You cannot send a friend request to yourself");
  }

  // Verify target exists and is not banned
  const targetResult = await pool.query(
    "SELECT id FROM users WHERE id = $1 AND is_banned = false",
    [targetUserId],
  );
  if (targetResult.rows.length === 0) {
    throw new ApiError(404, "User not found");
  }

  // Check if requester is blocked by target
  const blockResult = await pool.query(
    `SELECT 1 FROM blocks
     WHERE (blocker_id = $1 AND blocked_id = $2)
        OR (blocker_id = $2 AND blocked_id = $1)`,
    [userId, targetUserId],
  );
  if (blockResult.rows.length > 0) {
    throw new ApiError(403, "You cannot send a friend request to this user");
  }

  const [user_a, user_b] = canonicalPair(userId, targetUserId);

  // Upsert: if rejected previously, allow re-request
  const existing = await pool.query(
    "SELECT id, status FROM friendships WHERE user_a = $1 AND user_b = $2",
    [user_a, user_b],
  );

  if (existing.rows.length > 0) {
    const { status } = existing.rows[0];
    if (status === "pending") {
      throw new ApiError(409, "Friend request already sent");
    }
    if (status === "accepted") {
      throw new ApiError(409, "You are already friends");
    }
    // status === 'rejected' — allow re-request
    const result = await pool.query(
      `UPDATE friendships
       SET status = 'pending', action_user_id = $1
       WHERE user_a = $2 AND user_b = $3
       RETURNING *`,
      [userId, user_a, user_b],
    );
    return res
      .status(200)
      .json(new ApiResponse(200, result.rows[0], "Friend request sent"));
  }

  const result = await pool.query(
    `INSERT INTO friendships (id, user_a, user_b, status, action_user_id)
     VALUES (gen_random_uuid(), $1, $2, 'pending', $3)
     RETURNING *`,
    [user_a, user_b, userId],
  );

  res
    .status(201)
    .json(new ApiResponse(201, result.rows[0], "Friend request sent"));
});

// ─── Accept Friend Request ────────────────────────────────────────────────────

export const acceptFriendRequest = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { friendshipId } = req.params;

  const result = await pool.query(
    `UPDATE friendships
     SET status = 'accepted', action_user_id = $1
     WHERE id = $2
       AND status = 'pending'
       AND (user_a = $1 OR user_b = $1)
       AND action_user_id <> $1
     RETURNING *`,
    [userId, friendshipId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "Friend request not found or cannot be accepted");
  }

  res
    .status(200)
    .json(new ApiResponse(200, result.rows[0], "Friend request accepted"));
});

// ─── Reject Friend Request ────────────────────────────────────────────────────

export const rejectFriendRequest = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { friendshipId } = req.params;

  const result = await pool.query(
    `UPDATE friendships
     SET status = 'rejected', action_user_id = $1
     WHERE id = $2
       AND status = 'pending'
       AND (user_a = $1 OR user_b = $1)
       AND action_user_id <> $1
     RETURNING *`,
    [userId, friendshipId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "Friend request not found or cannot be rejected");
  }

  res
    .status(200)
    .json(new ApiResponse(200, result.rows[0], "Friend request rejected"));
});

// ─── Cancel Friend Request (withdraw own pending request) ─────────────────────

export const cancelFriendRequest = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { friendshipId } = req.params;

  const result = await pool.query(
    `DELETE FROM friendships
     WHERE id = $1
       AND status = 'pending'
       AND action_user_id = $2
     RETURNING id`,
    [friendshipId, userId],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "Pending friend request not found");
  }

  res.status(200).json(new ApiResponse(200, null, "Friend request cancelled"));
});

// ─── Unfriend ─────────────────────────────────────────────────────────────────

export const unfriend = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { targetUserId } = req.params;

  const [user_a, user_b] = canonicalPair(userId, targetUserId);

  const result = await pool.query(
    `DELETE FROM friendships
     WHERE user_a = $1 AND user_b = $2 AND status = 'accepted'
     RETURNING id`,
    [user_a, user_b],
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, "Friendship not found");
  }

  res.status(200).json(new ApiResponse(200, null, "Unfriended successfully"));
});

// ─── List Friends ─────────────────────────────────────────────────────────────

export const listFriends = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { page = 1, limit = 20 } = req.query;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const offset = (pageNum - 1) * limitNum;

  const result = await pool.query(
    `SELECT
       u.id,
       u.username,
       u.is_verified,
       p.full_name,
       p.avatar_url,
       f.created_at AS friends_since
     FROM friendships f
     JOIN users u ON u.id = CASE
       WHEN f.user_a = $1 THEN f.user_b
       ELSE f.user_a
     END
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE (f.user_a = $1 OR f.user_b = $1)
       AND f.status = 'accepted'
       AND u.is_banned = false
     ORDER BY f.created_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limitNum, offset],
  );

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { friends: result.rows },
        "Friends fetched successfully",
      ),
    );
});

// ─── List Pending Requests (incoming) ────────────────────────────────────────

export const listPendingRequests = asyncHandler(async (req, res) => {
  const { userId } = req.user;

  const result = await pool.query(
    `SELECT
       f.id AS friendship_id,
       u.id,
       u.username,
       u.is_verified,
       p.full_name,
       p.avatar_url,
       f.created_at AS requested_at
     FROM friendships f
     JOIN users u ON u.id = f.action_user_id
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE (f.user_a = $1 OR f.user_b = $1)
       AND f.status = 'pending'
       AND f.action_user_id <> $1
     ORDER BY f.created_at DESC`,
    [userId],
  );

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { requests: result.rows },
        "Pending requests fetched",
      ),
    );
});

// ─── List Sent Requests ───────────────────────────────────────────────────────

export const listSentRequests = asyncHandler(async (req, res) => {
  const { userId } = req.user;

  const result = await pool.query(
    `SELECT
       f.id AS friendship_id,
       u.id,
       u.username,
       u.is_verified,
       p.full_name,
       p.avatar_url,
       f.created_at AS sent_at
     FROM friendships f
     JOIN users u ON u.id = CASE
       WHEN f.user_a = $1 THEN f.user_b
       ELSE f.user_a
     END
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE (f.user_a = $1 OR f.user_b = $1)
       AND f.status = 'pending'
       AND f.action_user_id = $1
     ORDER BY f.created_at DESC`,
    [userId],
  );

  res
    .status(200)
    .json(
      new ApiResponse(200, { requests: result.rows }, "Sent requests fetched"),
    );
});

// ─── Friendship Status ────────────────────────────────────────────────────────

export const getFriendshipStatus = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { targetUserId } = req.params;

  const [user_a, user_b] = canonicalPair(userId, targetUserId);

  const result = await pool.query(
    `SELECT id, status, action_user_id, created_at, updated_at
     FROM friendships
     WHERE user_a = $1 AND user_b = $2`,
    [user_a, user_b],
  );

  if (result.rows.length === 0) {
    return res
      .status(200)
      .json(new ApiResponse(200, { status: "none" }, "No relationship found"));
  }

  const row = result.rows[0];
  const enriched = {
    ...row,
    is_action_user: row.action_user_id === userId,
  };

  res
    .status(200)
    .json(new ApiResponse(200, enriched, "Friendship status fetched"));
});

// ─── Mutual Friends ───────────────────────────────────────────────────────────

export const getMutualFriends = asyncHandler(async (req, res) => {
  const { userId } = req.user;
  const { targetUserId } = req.params;

  const result = await pool.query(
    `WITH my_friends AS (
       SELECT CASE WHEN user_a = $1 THEN user_b ELSE user_a END AS friend_id
       FROM friendships
       WHERE (user_a = $1 OR user_b = $1) AND status = 'accepted'
     ),
     their_friends AS (
       SELECT CASE WHEN user_a = $2 THEN user_b ELSE user_a END AS friend_id
       FROM friendships
       WHERE (user_a = $2 OR user_b = $2) AND status = 'accepted'
     )
     SELECT u.id, u.username, u.is_verified, p.full_name, p.avatar_url
     FROM my_friends m
     JOIN their_friends t ON m.friend_id = t.friend_id
     JOIN users u ON u.id = m.friend_id
     LEFT JOIN profiles p ON p.user_id = u.id
     WHERE u.is_banned = false`,
    [userId, targetUserId],
  );

  res
    .status(200)
    .json(
      new ApiResponse(
        200,
        { mutual_friends: result.rows, count: result.rows.length },
        "Mutual friends fetched",
      ),
    );
});
