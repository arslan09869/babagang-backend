// apps/notification-service/src/plugins/db.plugin.js
import fp from "fastify-plugin";
import { createDB } from "@packages/db";
import config from "../config/config.js";

async function dbPlugin(fastify) {
  const pool = createDB({
    config: config.postgres,
    serviceName: "notification-service",
    logger: fastify.log,      
  });

  // Graceful shutdown ke liye
  fastify.addHook("onClose", async () => {
    fastify.log.info("Closing DB pool...");
    await pool.end();
  });

  fastify.decorate("db", pool);
}

export default fp(dbPlugin, { name: "db-plugin" });