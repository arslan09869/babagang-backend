import { createDB } from "@packages/db";
import { buildApp } from "./index.js";
import { startConsumers } from "./consumers/notification.consumer.js";
import { closeRabbitMQ, connectRabbitMQ } from "@packages/rabbitmq";
import config from "./config/config.js";

// const logger = {
//   info: (msg, ...a) => console.log(`[INFO]  ${msg}`, ...a),
//   warn: (msg, ...a) => console.warn(`[WARN]  ${msg}`, ...a),
//   error: (msg, ...a) => console.error(`[ERROR] ${msg}`, ...a),
// };

const start = async () => {

  const app = await buildApp();

  await app.ready();

  // Start RabbitMQ consumers (independent of HTTP server)
  await startConsumers(config.rabbitmq.url, app.db, app.log);

  const shutdown = async (signal) => {
    app.log.info(`${signal} received — shutting down`);
    await app.close();
    await closeRabbitMQ();
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (err) => { app.log.error("Unhandled rejection", err); process.exit(1); });

  try {
    await app.listen({ port: config.port, host: "0.0.0.0" });
    app.log.info(`Notification service running on port ${config.port} [${config.nodeEnv}]`);
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();