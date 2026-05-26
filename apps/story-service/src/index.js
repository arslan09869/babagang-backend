import Fastify   from "fastify";
import helmet    from "@fastify/helmet";
import cors      from "@fastify/cors";
import cookie    from "@fastify/cookie";
import multipart from "@fastify/multipart";
import { fastifyErrorPlugin } from "@packages/common";
import config           from "./config/config.js";
import dbPlugin         from "./plugins/db.plugin.js";
import redisPlugin      from "./plugins/redis.plugin.js";
import cloudinaryPlugin from "./plugins/cloudinary.plugin.js";
import storyRoutes      from "./routes/story.routes.js";

export async function buildApp() {
  const fastify = Fastify({
    logger:   { level: config.nodeEnv === "production" ? "info" : "debug" },
    genReqId: () => crypto.randomUUID(),
  });

  fastify.decorate("config", config);

  await fastify.register(helmet);
  await fastify.register(cors, {
    origin:      config.nodeEnv === "production" ? ["https://domain.com"] : true,
    credentials: true,
  });
  await fastify.register(cookie, { secret: config.cookieSecret });
  await fastify.register(multipart);

  await fastify.register(dbPlugin);
  const { rows } = await fastify.db.query(`
  SELECT current_database(), inet_server_addr(), inet_server_port();
`);
  console.log(rows);

  await fastify.register(redisPlugin);
  
  await fastify.register(cloudinaryPlugin);

  await fastify.register(fastifyErrorPlugin, { env: config.nodeEnv });

  await fastify.register(storyRoutes, { prefix: "/api/stories" });

  fastify.get("/health", async () => ({
    success:    true,
    statusCode: 200,
    message:    "Story service healthy",
    data:       { uptime: process.uptime() },
    meta:       null,
  }));

  return fastify;
}