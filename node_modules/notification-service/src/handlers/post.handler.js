// apps/notification-service/src/handlers/post.handler.js
import { ROUTING_KEYS } from "@packages/rabbitmq";

// Each handler receives (routingKey, payload, db)
// and returns notification rows to insert

export async function handlePostEvent(routingKey, payload, db) {
  const notifications = [];

  switch (routingKey) {

    case ROUTING_KEYS.POST_CREATED:
      // Notify followers (simplified — in prod: fetch followers from user-service or cache)
      // For now: no-op or fan-out via separate job
      break;

    case ROUTING_KEYS.POST_REACTED: {
      const { targetId, targetType, userId, reactionType, targetOwnerId } = payload;
      if (userId === targetOwnerId) break;  // don't notify yourself
      notifications.push({
        userId:     targetOwnerId,
        actorId:    userId,
        type:       targetType === "post" ? "post_reaction" : "comment_reaction",
        entityId:   targetId,
        entityType: targetType,
      });
      break;
    }

    case ROUTING_KEYS.POST_COMMENTED: {
      const { postId, commentId, userId, postOwnerId } = payload;
      if (userId === postOwnerId) break;
      notifications.push({
        userId:     postOwnerId,
        actorId:    userId,
        type:       "post_comment",
        entityId:   commentId,
        entityType: "comment",
      });
      break;
    }

    case ROUTING_KEYS.POST_SHARED: {
      const { postId, shareId, userId, originalOwnerId } = payload;
      if (userId === originalOwnerId) break;
      notifications.push({
        userId:     originalOwnerId,
        actorId:    userId,
        type:       "share",
        entityId:   shareId,
        entityType: "share",
      });
      break;
    }
  }

  return notifications;
}