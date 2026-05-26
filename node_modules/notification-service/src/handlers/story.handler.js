// apps/notification-service/src/handlers/story.handler.js
import { ROUTING_KEYS } from "@packages/rabbitmq";

export async function handleStoryEvent(routingKey, payload, db) {
  const notifications = [];

  if (routingKey === ROUTING_KEYS.STORY_VIEWED) {
    const { storyId, viewerId, ownerId } = payload;
    if (viewerId === ownerId) return [];
    notifications.push({
      userId:     ownerId,
      actorId:    viewerId,
      type:       "story_view",
      entityId:   storyId,
      entityType: "story",
    });
  }

  return notifications;
}