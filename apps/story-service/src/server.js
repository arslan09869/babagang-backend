// apps/story-service/src/server.js
import { buildApp } from "./index.js";
import config from "./config/config.js";
import { closeRabbitMQ, connectRabbitMQ } from "@packages/rabbitmq";

const start = async () => {
  const app = await buildApp();

  await app.ready();

  await connectRabbitMQ(config.rabbitmq.url, app.log);

  const shutdown = async (signal) => {
    app.log.info(`${signal} received — shutting down`);
    await app.close();
    await closeRabbitMQ();
    process.exit(0);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("unhandledRejection", (err) => {
    app.log.error(err, "Unhandled rejection");
    process.exit(1);
  });

  try {
    await app.listen({ port: config.port, host: "0.0.0.0" });
    app.log.info(
      `Story service running on ${config.port} (http://127.0.0.1:${config.port}) in ${config.nodeEnv} mode`
    );
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();