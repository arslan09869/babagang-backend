// apps/post-service/src/controllers/reaction.controller.js
import { ApiError, ApiResponse } from "@packages/common";
import { publishEvent, EXCHANGES, ROUTING_KEYS } from "@packages/rabbitmq";

export const createShare = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { postId }                          = req.params;
  const { content, visibility = "friends" } = req.body ?? {};

  const { rows: [original] } = await db.query(
    "SELECT id, user_id, visibility FROM posts WHERE id = $1 AND is_deleted = false",
    [postId]
  );
  if (!original) throw ApiError.notFound("Post not found");
  if (original.visibility === "only_me") {
    throw ApiError.forbidden("This post cannot be shared");
  }

  const { rows: [alreadyShared] } = await db.query(
    "SELECT id FROM shares WHERE original_post_id = $1 AND user_id = $2",
    [postId, userId]
  );
  if (alreadyShared) throw ApiError.conflict("You have already shared this post");

  const { rows: [share] } = await db.query(
    `INSERT INTO shares (original_post_id, user_id, content, visibility)
     VALUES ($1, $2, $3, $4)
     RETURNING id, original_post_id, user_id, content, visibility, created_at`,
    [postId, userId, content?.trim() || null, visibility]
  );

  // Notification service — post owner ko batao
  publishEvent(EXCHANGES.POSTS, ROUTING_KEYS.POST_SHARED, {
    postId,
    shareId:        share.id,
    userId,
    originalOwnerId: original.user_id,
  }).catch((err) => req.log.error(err, "Failed to publish post.shared"));

  return reply.status(201).send(
    new ApiResponse({ statusCode: 201, message: "Post shared", data: share })
  );
};