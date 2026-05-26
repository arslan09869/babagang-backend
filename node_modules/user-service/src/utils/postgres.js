import { createDB } from "@packages/db";
import config from "../config/config.js"
import logger from "./logger.js";

const pool = createDB({
  config: {
    host: config.postgres.host,
    port: config.postgres.port,
    user: config.postgres.user,
    password: config.postgres.password,
    database: config.postgres.database,
  },
  serviceName: "user-service",
  logger,
});

export default pool;