// apps/media-service/src/index.js
import Fastify from "fastify";
import helmet from "@fastify/helmet";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import { ApiResponse, fastifyErrorPlugin } from "@packages/common";
import dbPlugin from "./plugins/db.plugin.js";
import redisPlugin from "./plugins/redis.plugin.js";
import mediaRoutes from "./routes/media.routes.js";
import multipart from "@fastify/multipart";
import config from "./config/config.js";

export async function buildApp() {
    const fastify = Fastify({
        logger: {
            level: config.nodeEnv === "production" ? "info" : "debug",
        },
        genReqId: () => crypto.randomUUID(),
    });

    fastify.decorate("config", config);

    await fastify.register(helmet);
    await fastify.register(cors, {
        origin: config.nodeEnv === "production"
            ? ["https://domain.com"]
            : true,
        credentials: true,
    });
    await fastify.register(cookie, {
        secret: config.cookieSecret,
    });

    await fastify.register(multipart);

    await fastify.register(dbPlugin);
    await fastify.register(redisPlugin);
    await fastify.register(fastifyErrorPlugin, { env: config.nodeEnv });

    // routes
    await fastify.register(mediaRoutes, { prefix: "/api/media" });

    fastify.get("/health", async () => ({
        success: true,
        statusCode: 200,
        message: "Media service healthy",
        data: { uptime: process.uptime() },
        meta: null,
    }));

    fastify.get("/pg-test", async (_, reply) => {
        const { rows } = await fastify.db.query("SELECT NOW()");

        return reply.code(200).send(
            new ApiResponse({
                statusCode: 200,
                message: "PostgreSQL connection successful",
                data: rows[0],
                meta: null,
            })
        );

    });

    return fastify;
}