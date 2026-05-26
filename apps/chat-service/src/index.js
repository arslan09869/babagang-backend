// apps/chat-service/src/index.js
import Fastify   from "fastify";
import helmet    from "@fastify/helmet";
import cors      from "@fastify/cors";
import cookie    from "@fastify/cookie";
import { fastifyErrorPlugin } from "@packages/common";
import config         from "./config/config.js";
import dbPlugin       from "./plugins/db.plugin.js";
import redisPlugin    from "./plugins/redis.plugin.js";
import rabbitmqPlugin from "./plugins/rabbitmq.plugin.js";
import chatRoutes     from "./routes/chat.routes.js";

export async function buildApp() {
  const fastify = Fastify({
    logger: {
      level: config.nodeEnv === "production" ? "info" : "debug",
    },
    genReqId: () => crypto.randomUUID(),
  });

  // Config accessible everywhere
  fastify.decorate("config", config);

  // Security
  await fastify.register(helmet, { contentSecurityPolicy: false }); // false for WS
  await fastify.register(cors, {
    origin:      config.nodeEnv === "production" ? ["https://domain.com"] : true,
    credentials: true,
  });
  await fastify.register(cookie, { secret: config.cookieSecret });

  // Infra plugins
  await fastify.register(dbPlugin);
  await fastify.register(redisPlugin);
  await fastify.register(rabbitmqPlugin);

  // Error handler
  await fastify.register(fastifyErrorPlugin, { env: config.nodeEnv });

  // REST routes
  await fastify.register(chatRoutes, { prefix: "/conversations" });

  // Health
  fastify.get("/health", async () => ({
    success:    true,
    statusCode: 200,
    message:    "Chat service healthy",
    data:       { uptime: process.uptime() },
    meta:       null,
  }));

  return fastify;
}