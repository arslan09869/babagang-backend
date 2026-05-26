import { createRedis } from "@packages/redis";
import config from "../config/config.js";
import logger from "./logger.js";

const redisClient = createRedis({
  config: {
    host: config.redis.host,
    port: config.redis.port,
  },
  serviceName: "user-service",
  logger,
});

await redisClient.connect();

export default redisClient;