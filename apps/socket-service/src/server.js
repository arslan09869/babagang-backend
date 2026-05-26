import { createServer } from "http";
import { closeRabbitMQ } from "@packages/rabbitmq";
import { createSocketServer } from "./socket/socket.server.js";
import { startSocketConsumer } from "./consumers/socket.consumer.js";
import config from "./config/config.js";

const logger = {
  info: (msg, ...a) => console.log(`[INFO]  ${msg}`, ...a),
  warn: (msg, ...a) => console.warn(`[WARN]  ${msg}`, ...a),
  error: (msg, ...a) => console.error(`[ERROR] ${msg}`, ...a),
};

const start = async () => {

  // ── HTTP server ────────────────────────────
  const httpServer = createServer((req, res) => {
    if (req.url === "/health" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        success: true,
        statusCode: 200,
        message: "Socket service healthy",
        data: { uptime: process.uptime() },
        meta: null,
      }));
      return;
    }
  });

  // ── Socket.IO ──────────────────────────────
  const io = createSocketServer(httpServer, config);

  // ── RabbitMQ consumer ──────────────────────
  await startSocketConsumer(config.rabbitmq.url, logger);

  // ── Graceful shutdown ──────────────────────
  const shutdown = async (signal) => {
    logger.info(`${signal} received — shutting down`);
    io.close(() => logger.info("Socket.IO closed"));
    await closeRabbitMQ();
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  process.on("unhandledRejection", (err) => {
    logger.error("Unhandled rejection", err);
    process.exit(1);
  });

  // ── Start server ───────────────────────────
  httpServer.listen(config.port, "0.0.0.0", () => {
    logger.info(`Socket service running on port ${config.port} [${config.nodeEnv}]`);
  });
};

start();