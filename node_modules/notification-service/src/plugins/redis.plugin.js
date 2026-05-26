// apps/notification-service/src/plugins/redis.js
import fp from "fastify-plugin";
import config from "../config/config.js";
import { createRedis } from "@packages/redis";

export default fp(async function (fastify) {
    if (!config.redis.port || !config.redis.host) {
        fastify.log.warn("Redis URL not configured");
        return;
    }

    const redisClient = createRedis({
        config: config.redis,
        serviceName: "notification-service",
        logger: fastify.log,
    });

    await redisClient.connect();

    fastify.decorate("redis", redisClient);

    fastify.addHook("onClose", async (instance, done) => {
        await redisClient.quit();
        done();
    });
    
});
