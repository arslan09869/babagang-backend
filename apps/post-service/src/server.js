// apps/post-service/src/server.js
import { buildApp } from "./index.js";
import config from "./config/config.js";
import { connectRabbitMQ, closeRabbitMQ } from "@packages/rabbitmq";

const start = async () => {
  // ── RabbitMQ connect FIRST (important) ──
  // await connectRabbitMQ(config.rabbitmq.url, console);

  const app = await buildApp();

  await app.ready();

  await connectRabbitMQ(config.rabbitmq.url, app.log);

  const shutdown = async (signal) => {
    app.log.info(`Received ${signal}, shutting down...`);
    await app.close(); // onClose hooks chalenge — DB pool band hoga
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
      `Post service running on ${config.port} (http://127.0.0.1:${config.port}) in ${config.nodeEnv} mode`
    );
  } catch (err) {
    app.log.error(err);
    process.exit(1);
  }
};

start();