// packages/rabbitmq/fastify-rabbitmq.plugin.js
import fp from "fastify-plugin";
import { connectRabbitMQ, closeRabbitMQ, publishEvent } from "./index.js";

async function rabbitmqPlugin(fastify, opts = {}) {
 const url = fastify.config.rabbitmq?.url || "amqp://admin:admin@localhost:5672";

  const { channel } = await connectRabbitMQ(url, fastify.log);

  fastify.decorate("rabbitmq", {
    channel,
    publish: publishEvent,
  });

  fastify.addHook("onClose", async () => {
    fastify.log.info("Closing RabbitMQ...");
    await closeRabbitMQ();
  });
}

export default fp(rabbitmqPlugin, { name: "rabbitmq-plugin" });