// apps/notification-service/src/handlers/chat.handler.js
import { ROUTING_KEYS } from "@packages/rabbitmq";

export async function handleChatEvent(routingKey, payload, db) {
  const notifications = [];

  if (routingKey === ROUTING_KEYS.MESSAGE_SENT) {
    const { messageId, conversationId, senderId, recipientIds } = payload;

    for (const recipientId of recipientIds) {
      notifications.push({
        userId:     recipientId,
        actorId:    senderId,
        type:       "message",
        entityId:   messageId,
        entityType: "message",
      });
    }
  }

  return notifications;
}