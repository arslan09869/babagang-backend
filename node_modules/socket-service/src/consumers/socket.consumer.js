// apps/socket-service/src/consumers/socket.consumer.js
import {
  connectRabbitMQ,
  consumeQueue,
  EXCHANGES,
  QUEUES,
  ROUTING_KEYS,
} from "@packages/rabbitmq";
import { handleUserEmit }      from "../handlers/notification.handler.js";
import { handleRoomEmit }      from "../handlers/post.handler.js";
import { handleBroadcastEmit } from "../handlers/chat.handler.js";

const HANDLER_MAP = {
  [ROUTING_KEYS.SOCKET_EMIT_USER]:      handleUserEmit,
  [ROUTING_KEYS.SOCKET_EMIT_ROOM]:      handleRoomEmit,
  [ROUTING_KEYS.SOCKET_EMIT_BROADCAST]: handleBroadcastEmit,
};

export async function startSocketConsumer(rabbitmqUrl, logger) {
  await connectRabbitMQ(rabbitmqUrl, logger);

  await consumeQueue(
    QUEUES.SOCKET_EMIT,
    EXCHANGES.SOCKET,
    [
      ROUTING_KEYS.SOCKET_EMIT_USER,
      ROUTING_KEYS.SOCKET_EMIT_ROOM,
      ROUTING_KEYS.SOCKET_EMIT_BROADCAST,
    ],
    async (routingKey, payload) => {
      const handler = HANDLER_MAP[routingKey];

      if (!handler) {
        logger.warn(`[socket-consumer] No handler for routingKey: ${routingKey}`);
        return;
      }

      try {
        handler(payload);
        logger.info(`[socket-consumer] Processed: ${routingKey}`);
      } catch (err) {
        logger.error(err, `[socket-consumer] Failed: ${routingKey}`);
        throw err; // nack → dead letter
      }
    }
  );

  logger.info(`[socket-consumer] Listening on queue: ${QUEUES.SOCKET_EMIT}`);
}