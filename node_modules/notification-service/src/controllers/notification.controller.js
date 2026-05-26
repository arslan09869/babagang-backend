// apps/notification-service/src/controllers/notification.controller.js

import { ApiError, ApiResponse } from "@packages/common";

// GET /notifications
export const listNotifications = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { page = 1, limit = 20, unreadOnly = false } = req.query;
  const offset = (page - 1) * limit;

  const params      = [userId, limit, offset];
  const unreadFilter = unreadOnly === "true" ? "AND is_read = false" : "";

  const { rows } = await db.query(
    `SELECT id, actor_id, type, entity_id, entity_type, is_read, created_at
     FROM notifications
     WHERE user_id = $1 ${unreadFilter}
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    params
  );

  const { rows: [{ count }] } = await db.query(
    "SELECT COUNT(*) AS count FROM notifications WHERE user_id = $1 AND is_read = false",
    [userId]
  );

  return reply.send(
    new ApiResponse({
      data: rows,
      meta: { unreadCount: Number(count) },
    })
  );
};

// PATCH /notifications/:id/read
export const markRead = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { id } = req.params;

  const { rowCount } = await db.query(
    "UPDATE notifications SET is_read = true WHERE id = $1 AND user_id = $2",
    [id, userId]
  );
  if (!rowCount) throw ApiError.notFound("Notification not found");

  return reply.send(new ApiResponse({ message: "Marked as read", data: null }));
};

// PATCH /notifications/read-all
export const markAllRead = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;

  await db.query(
    "UPDATE notifications SET is_read = true WHERE user_id = $1 AND is_read = false",
    [userId]
  );

  return reply.send(new ApiResponse({ message: "All notifications marked as read", data: null }));
};

// DELETE /notifications/:id
export const deleteNotification = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { id } = req.params;

  const { rowCount } = await db.query(
    "DELETE FROM notifications WHERE id = $1 AND user_id = $2",
    [id, userId]
  );
  if (!rowCount) throw ApiError.notFound("Notification not found");

  return reply.send(new ApiResponse({ message: "Notification deleted", data: null }));
};


// ── GET /notifications/unread-count ─────────────────────────
export const getUnreadCount = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;

  const { rows: [{ count }] } = await db.query(
    "SELECT COUNT(*)::int AS count FROM notifications WHERE user_id = $1 AND is_read = false",
    [userId]
  );

  return reply.send(new ApiResponse({ data: { unreadCount: count } }));
};

// ── DELETE /notifications/read ───────────────────────────────
export const deleteAllRead = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;

  const { rowCount } = await db.query(
    "DELETE FROM notifications WHERE user_id = $1 AND is_read = true",
    [userId]
  );

  return reply.send(
    new ApiResponse({
      message: `Deleted ${rowCount} read notifications`,
      data:    null,
    })
  );
};