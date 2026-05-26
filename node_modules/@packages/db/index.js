// This module provides a function to create a PostgreSQL database connection pool using the `pg` library. It also sets up event listeners to log successful connections and handle errors appropriately.
// packages/db/index.js
import pkg from "pg";
const { Pool } = pkg;

export const createDB = ({ config, serviceName, logger }) => {
  const pool = new Pool(config);

  pool.on("connect", () => {
    logger.info(`[${serviceName}] Postgres connected`);
  });

  pool.on("error", (err) => {
    logger.error(`[${serviceName}] Postgres error`, err);
    process.exit(1);
  });

  return pool;
};
