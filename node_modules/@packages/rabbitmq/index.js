import amqplib from "amqplib";

export const EXCHANGES = {
  POSTS:         "posts.exchange",
  CHAT:          "chat.exchange",
  STORIES:       "stories.exchange",
  USERS:         "users.exchange",
  NOTIFICATIONS: "notifications.exchange",
  SOCKET:        "socket.exchange",       
};

export const ROUTING_KEYS = {
  // Post service
  POST_CREATED:    "post.created",
  POST_REACTED:    "post.reacted",
  POST_COMMENTED:  "post.commented",
  POST_SHARED:     "post.shared",

  // Chat service
  MESSAGE_SENT:    "message.sent",

  // Story service
  STORY_CREATED:   "story.created",
  STORY_VIEWED:    "story.viewed",

  // User service
  FRIEND_REQUEST:  "friend.request",
  FRIEND_ACCEPTED: "friend.accepted",

  // Socket service routing keys ← NEW
  SOCKET_EMIT_USER:      "socket.emit.user",       // specific user ko emit
  SOCKET_EMIT_ROOM:      "socket.emit.room",       // room ko emit
  SOCKET_EMIT_BROADCAST: "socket.emit.broadcast",  // sab ko emit
};

export const QUEUES = {
  // Notification service queues
  NOTIFICATION_POSTS:   "notification.posts.queue",
  NOTIFICATION_CHAT:    "notification.chat.queue",
  NOTIFICATION_STORIES: "notification.stories.queue",
  NOTIFICATION_USERS:   "notification.users.queue",

  // Socket service queues ← NEW
  SOCKET_EMIT: "socket.emit.queue",
};

let _connection = null;
let _channel    = null;

export async function connectRabbitMQ(url, logger) {
  _connection = await amqplib.connect(url);
  _channel    = await _connection.createChannel();

  logger?.info("[rabbitmq] Connected");

  _connection.on("error", (err) => {
    logger?.error("[rabbitmq] Connection error", err);
  });

  _connection.on("close", () => {
    logger?.warn("[rabbitmq] Connection closed — reconnecting in 5s");
    setTimeout(() => connectRabbitMQ(url, logger), 5000);
  });

  for (const exchange of Object.values(EXCHANGES)) {
    await _channel.assertExchange(exchange, "topic", { durable: true });
  }

  return { connection: _connection, channel: _channel };
}

export function getChannel() {
  if (!_channel) throw new Error("RabbitMQ channel not initialized");
  return _channel;
}

export async function publishEvent(exchange, routingKey, payload) {
  const channel = getChannel();
  const content = Buffer.from(JSON.stringify(payload));

  console.log("Publishing event", { exchange, routingKey, payload });

  channel.publish(exchange, routingKey, content, {
    persistent:  true,
    contentType: "application/json",
    timestamp:   Date.now(),
  });
}

export async function consumeQueue(queue, exchange, routingKeys, handler) {
  const channel = getChannel();

  await channel.assertQueue(queue, {
    durable:   true,
    arguments: { "x-dead-letter-exchange": `${exchange}.dlx` },
  });

  for (const key of routingKeys) {
    await channel.bindQueue(queue, exchange, key);
  }

  channel.prefetch(10);

  channel.consume(queue, async (msg) => {
    if (!msg) return;
    try {
      const payload = JSON.parse(msg.content.toString());
      console.log("Received message", { queue, routingKey: msg.fields.routingKey, payload });
      await handler(msg.fields.routingKey, payload);
      channel.ack(msg);
    } catch {
      channel.nack(msg, false, !msg.fields.redelivered);
    }
  });
}

export async function closeRabbitMQ() {
  await _channel?.close();
  await _connection?.close();
}