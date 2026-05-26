// apps/notification-service/src/consumers/notification.consumer.js
import {
  connectRabbitMQ,
  consumeQueue,
  publishEvent,
  EXCHANGES,
  QUEUES,
  ROUTING_KEYS,
} from "@packages/rabbitmq";
import { handlePostEvent } from "../handlers/post.handler.js";
import { handleChatEvent } from "../handlers/chat.handler.js";
import { handleStoryEvent } from "../handlers/story.handler.js";
import { handleUserEvent } from "../handlers/user.handler.js";

const HANDLER_MAP = {
  [ROUTING_KEYS.POST_CREATED]: handlePostEvent,
  [ROUTING_KEYS.POST_REACTED]: handlePostEvent,
  [ROUTING_KEYS.POST_COMMENTED]: handlePostEvent,
  [ROUTING_KEYS.POST_SHARED]: handlePostEvent,
  [ROUTING_KEYS.MESSAGE_SENT]: handleChatEvent,
  [ROUTING_KEYS.STORY_CREATED]: handleStoryEvent,
  [ROUTING_KEYS.STORY_VIEWED]: handleStoryEvent,
  [ROUTING_KEYS.FRIEND_REQUEST]: handleUserEvent,
  [ROUTING_KEYS.FRIEND_ACCEPTED]: handleUserEvent,
};

// ── Bulk insert notifications ─────────────────────────────────
async function insertNotifications(db, notifications) {
  if (!notifications.length) return [];

  const values = notifications
    .map((_, i) => {
      const b = i * 5;
      return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5})`;
    })
    .join(", ");

  const params = notifications.flatMap((n) => [
    n.userId,
    n.actorId,
    n.type,
    n.entityId ?? null,
    n.entityType ?? null,
  ]);

  const { rows } = await db.query(
    `INSERT INTO notifications (user_id, actor_id, type, entity_id, entity_type)
     VALUES ${values}
     RETURNING id, user_id, actor_id, type, entity_id, entity_type, is_read, created_at`,
    params
  );

  return rows;
}

// ── After DB insert → publish to socket service ──────────────
async function emitViaSocketService(insertedRows) {
  for (const notification of insertedRows) {
    await publishEvent(
      EXCHANGES.SOCKET,
      ROUTING_KEYS.SOCKET_EMIT_USER,
      {
        userId: notification.user_id,   // specific user ko emit
        event: "notification:new",
        data: {
          id: notification.id,
          actorId: notification.actor_id,
          type: notification.type,
          entityId: notification.entity_id,
          entityType: notification.entity_type,
          isRead: notification.is_read,
          createdAt: notification.created_at,
        },
      }
    );
  }
}

// ── Start all consumers ───────────────────────────────────────
export async function startConsumers(rabbitmqUrl, db, logger) {
  await connectRabbitMQ(rabbitmqUrl, logger);

  const queues = [
    {
      queue: QUEUES.NOTIFICATION_POSTS,
      exchange: EXCHANGES.POSTS,
      routingKeys: [
        ROUTING_KEYS.POST_CREATED,
        ROUTING_KEYS.POST_REACTED,
        ROUTING_KEYS.POST_COMMENTED,
        ROUTING_KEYS.POST_SHARED,
      ],
    },
    {
      queue: QUEUES.NOTIFICATION_CHAT,
      exchange: EXCHANGES.CHAT,
      routingKeys: [ROUTING_KEYS.MESSAGE_SENT],
    },
    {
      queue: QUEUES.NOTIFICATION_STORIES,
      exchange: EXCHANGES.STORIES,
      routingKeys: [ROUTING_KEYS.STORY_CREATED, ROUTING_KEYS.STORY_VIEWED],
    },
    {
      queue: QUEUES.NOTIFICATION_USERS,
      exchange: EXCHANGES.USERS,
      routingKeys: [ROUTING_KEYS.FRIEND_REQUEST, ROUTING_KEYS.FRIEND_ACCEPTED],
    },
  ];

  for (const { queue, exchange, routingKeys } of queues) {
    await consumeQueue(queue, exchange, routingKeys, async (routingKey, payload) => {
      const handler = HANDLER_MAP[routingKey];

      if (!handler) {
        logger.warn(`[notification-consumer] No handler for ${routingKey}`);
        return;
      }

      try {
        // 1. Business logic → build notification rows
        const notifications = await handler(routingKey, payload, db);
        if (!notifications.length) return;

        // 2. DB insert
        const inserted = await insertNotifications(db, notifications);

        // 3. Forward to socket-service via RabbitMQ
        await emitViaSocketService(inserted);

        logger.info(
          `[notification-consumer] ${routingKey} → ${inserted.length} notifications`
        );
      } catch (err) {
        logger.error(err, `[notification-consumer] Handler failed for ${routingKey}`);
        throw err;
      }
    });

    logger.info(`[notification-consumer] Listening on queue: ${queue}`);
  }
}