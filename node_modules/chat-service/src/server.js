// apps/chat-service/src/server.js
import { createServer }       from "http";
import { buildApp }           from "./index.js";
import { createSocketServer } from "./socket/socket.server.js";
import config from "./config/config.js";

const start = async () => {
  // 1. Build Fastify app
  const app = await buildApp();

  // 2. Must call ready() before accessing app.server
  await app.ready();

  const httpServer = app.server;

  // 3. Attach Socket.IO to same HTTP server
  const io = createSocketServer(httpServer, {
    db:       app.db,
    redis:    app.redis,
    redisSub: app.redisSub,
    config,
  });

  // 4. Make io available in REST routes if needed
  app.decorate("io", io);

  // 5. Graceful shutdown
  const shutdown = async (signal) => {
    app.log.info(`${signal} received — shutting down chat service`);
    io.close(() => app.log.info("Socket.IO closed"));
    await app.close(); // triggers onClose hooks: db, redis, rabbitmq
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT",  () => shutdown("SIGINT"));
  process.on("unhandledRejection", (err) => {
    app.log.error(err, "Unhandled rejection");
    process.exit(1);
  });

  // 6. Listen — use httpServer directly (not app.listen)
  httpServer.listen(config.port, "0.0.0.0", () => {
    app.log.info(`Chat service running on port ${config.port} [${config.nodeEnv}]`);
    app.log.info(`Socket.IO attached on same port`);
  });
};

start();