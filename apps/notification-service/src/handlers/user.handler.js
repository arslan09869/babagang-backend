// apps/notification-service/src/handlers/user.handler.js
import { ROUTING_KEYS } from "@packages/rabbitmq";

export async function handleUserEvent(routingKey, payload, db) {
  const notifications = [];

  switch (routingKey) {
    case ROUTING_KEYS.FRIEND_REQUEST: {
      const { senderId, receiverId } = payload;
      notifications.push({
        userId:     receiverId,
        actorId:    senderId,
        type:       "friend_request",
        entityId:   senderId,
        entityType: "user",
      });
      break;
    }
    case ROUTING_KEYS.FRIEND_ACCEPTED: {
      const { senderId, acceptedBy } = payload;
      notifications.push({
        userId:     senderId,
        actorId:    acceptedBy,
        type:       "friend_accepted",
        entityId:   acceptedBy,
        entityType: "user",
      });
      break;
    }
  }

  return notifications;
}