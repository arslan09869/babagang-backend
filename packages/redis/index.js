import { createClient } from "redis";

export const createRedis = ({ config, serviceName, logger }) => {
  const client = createClient({ socket: config });

  client.on("error", (err) => {
    logger.error(`[${serviceName}] Redis error`, err);
  });

  return client;
};