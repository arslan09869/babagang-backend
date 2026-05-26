// apps/chat-service/src/plugins/redis.js
import fp    from "fastify-plugin";
import Redis from "ioredis";

async function redisPlugin(fastify) {
  // Two separate clients — ioredis subscribe mode blocks other commands
  const pub = new Redis(fastify.config.redis.url, {
    maxRetriesPerRequest: 3,
    enableReadyCheck:     true,
    lazyConnect:          true,
  });

  const sub = new Redis(fastify.config.redis.url, {
    maxRetriesPerRequest: 3,
    enableReadyCheck:     true,
    lazyConnect:          true,
  });

  await pub.connect();
  await sub.connect();

  fastify.log.info("[chat-service] Redis connected (pub + sub)");

  pub.on("error", (err) => fastify.log.error("[chat-service] Redis pub error", err));
  sub.on("error", (err) => fastify.log.error("[chat-service] Redis sub error", err));

  fastify.addHook("onClose", async () => {
    fastify.log.info("[chat-service] Closing Redis...");
    await pub.quit();
    await sub.quit();
  });

  fastify.decorate("redis",    pub);  // general use
  fastify.decorate("redisSub", sub);  // socket.io adapter
}

export default fp(redisPlugin, { name: "redis-plugin" });
