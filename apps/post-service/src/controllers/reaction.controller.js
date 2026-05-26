// apps/post-service/src/controllers/reaction.controller.js
import { ApiError, ApiResponse } from "@packages/common";
import { publishEvent, EXCHANGES, ROUTING_KEYS } from "@packages/rabbitmq";

export const toggleReaction = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { targetId }                 = req.params;
  const { targetType, reactionType } = req.body;

  const table = targetType === "post" ? "posts" : "comments";
  const { rows: [target] } = await db.query(
    `SELECT id, user_id FROM ${table} WHERE id = $1 AND is_deleted = false`,
    [targetId]
  );
  if (!target) throw ApiError.notFound(`${targetType} not found`);

  const { rows: [existing] } = await db.query(
    `SELECT reaction_type FROM reactions
     WHERE user_id = $1 AND target_id = $2 AND target_type = $3`,
    [userId, targetId, targetType]
  );

  let action, finalReactionType;

  if (!existing) {
    await db.query(
      `INSERT INTO reactions (user_id, target_id, target_type, reaction_type)
       VALUES ($1, $2, $3, $4)`,
      [userId, targetId, targetType, reactionType]
    );
    action = "added";
    finalReactionType = reactionType;
  } else if (existing.reaction_type === reactionType) {
    await db.query(
      `DELETE FROM reactions
       WHERE user_id = $1 AND target_id = $2 AND target_type = $3`,
      [userId, targetId, targetType]
    );
    action = "removed";
    finalReactionType = null;
  } else {
    await db.query(
      `UPDATE reactions SET reaction_type = $1
       WHERE user_id = $2 AND target_id = $3 AND target_type = $4`,
      [reactionType, userId, targetId, targetType]
    );
    action = "updated";
    finalReactionType = reactionType;
  }

  // Publish to notification service (only if reacting to someone else's post)
  if (action !== "removed" && target.user_id !== userId) {
    publishEvent(EXCHANGES.POSTS, ROUTING_KEYS.POST_REACTED, {
      targetId,
      targetType,
      userId,
      reactionType,
      targetOwnerId: target.user_id,
    }).catch((err) => req.log.error(err, "Failed to publish post.reacted"));
  }

  // Publish to socket service (real-time reaction count update for post viewers)
  if (targetType === "post") {
    publishEvent(EXCHANGES.SOCKET, ROUTING_KEYS.SOCKET_EMIT_ROOM, {
      room:  `post:${targetId}`,
      event: "reaction:update",
      data:  {
        targetId,
        targetType,
        userId,
        reactionType: finalReactionType,
        action,
      },
    }).catch((err) => req.log.error(err, "Failed to publish socket emit"));
  }

  return reply.send(
    new ApiResponse({
      message: `Reaction ${action}`,
      data:    { action, reactionType: finalReactionType },
    })
  );
};

export const getReactions = async (req, reply) => {
  const db = req.server.db;
  const { targetId }   = req.params;
  const { targetType } = req.query;

  const { rows } = await db.query(
    `SELECT reaction_type, COUNT(*)::int AS count
     FROM reactions
     WHERE target_id = $1 AND target_type = $2
     GROUP BY reaction_type`,
    [targetId, targetType]
  );

  return reply.send(new ApiResponse({ data: rows }));
};