// apps/post-service/src/controllers/comment.controller.js
import { ApiError, ApiResponse } from "@packages/common";
import { publishEvent, EXCHANGES, ROUTING_KEYS } from "@packages/rabbitmq";

const MAX_DEPTH = 5;

export const createComment = async (req, reply) => {
  const db = req.server.db;
  const userId = req.user.userId;
  const { postId } = req.params;
  const { content, parentId } = req.body;

  const { rows: [post] } = await db.query(
    "SELECT id, user_id FROM posts WHERE id = $1 AND is_deleted = false",
    [postId]
  );
  if (!post) throw ApiError.notFound("Post not found");

  let depth = 0;
  if (parentId) {
    const { rows: [parent] } = await db.query(
      "SELECT id, depth FROM comments WHERE id = $1 AND is_deleted = false AND post_id = $2",
      [parentId, postId]
    );
    if (!parent) throw ApiError.notFound("Parent comment not found");
    depth = parent.depth + 1;
    if (depth > MAX_DEPTH) {
      throw ApiError.badRequest(`Max comment nesting depth (${MAX_DEPTH}) reached`);
    }
  }

  const { rows: [comment] } = await db.query(
    `INSERT INTO comments (post_id, user_id, parent_id, depth, content)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, post_id, user_id, parent_id, depth, content, is_deleted, created_at, updated_at`,
    [postId, userId, parentId ?? null, depth, content.trim()]
  );

  // ── Publish to notification service (for post owner) ────
  publishEvent(EXCHANGES.POSTS, ROUTING_KEYS.POST_COMMENTED, {
    postId,
    commentId: comment.id,
    userId,
    postOwnerId: post.user_id,
    content: comment.content.substring(0, 100),
  }).catch((err) => req.log.error(err, "Failed to publish post.commented"));

  // ── Publish to socket service (for all post viewers) ───
  // post:${postId} room me jo bhi log hain unhe real-time comment milega
  publishEvent(EXCHANGES.SOCKET, ROUTING_KEYS.SOCKET_EMIT_ROOM, {
    room: `post:${postId}`,
    event: "comment:new",
    data: {
      comment,
      postId,
    },
  }).catch((err) => req.log.error(err, "Failed to publish socket emit"));

  return reply.status(201).send(
    new ApiResponse({ statusCode: 201, message: "Comment added", data: comment })
  );
};

export const listComments = async (req, reply) => {
  const db = req.server.db;
  const { postId } = req.params;
  const { page = 1, limit = 10, parentId } = req.query;
  const offset = (page - 1) * limit;

  const conditions = ["post_id = $1", "is_deleted = false"];
  const params = [postId];

  if (parentId) {
    params.push(parentId);
    conditions.push(`parent_id = $${params.length}`);
  } else {
    conditions.push("parent_id IS NULL");
  }

  const where = conditions.join(" AND ");
  params.push(limit, offset);

  const { rows } = await db.query(
    `SELECT id, post_id, user_id, parent_id, depth, content, created_at, updated_at
     FROM comments
     WHERE ${where}
     ORDER BY created_at ASC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return reply.send(new ApiResponse({ data: rows }));
};

export const deleteComment = async (req, reply) => {
  const db = req.server.db;
  const userId = req.user.userId;
  const { commentId, postId } = req.params;

  const { rows: [comment] } = await db.query(
    "SELECT id, user_id FROM comments WHERE id = $1 AND post_id = $2 AND is_deleted = false",
    [commentId, postId]
  );
  if (!comment) throw ApiError.notFound("Comment not found");
  if (comment.user_id !== userId) {
    throw ApiError.forbidden("Cannot delete another user's comment");
  }

  await db.query(
    "UPDATE comments SET is_deleted = true WHERE id = $1 OR parent_id = $1",
    [commentId]
  );

  // Notify post viewers — comment deleted
  publishEvent(EXCHANGES.SOCKET, ROUTING_KEYS.SOCKET_EMIT_ROOM, {
    room: `post:${postId}`,
    event: "comment:deleted",
    data: { commentId, postId },
  }).catch((err) => req.log.error(err, "Failed to publish socket emit"));

  return reply.send(new ApiResponse({ message: "Comment deleted", data: null }));
};