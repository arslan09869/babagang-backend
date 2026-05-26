// apps/notification-service/src/config/config.js
import { env } from "../../../post-service/src/utils/env.js";

export const config = {
  port: env.PORT,
  nodeEnv: env.NODE_ENV,

  postgres: {
    host: env.POSTGRES_HOST,
    port: env.POSTGRES_PORT,
    user: env.POSTGRES_USER,
    password: env.POSTGRES_PASSWORD,
    database: env.POSTGRES_DB,
  },

  redis: {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
  },

  rabbitmq: {
    url: env.RABBITMQ_URL,
  },

  cloudinary: {
    cloudName: env.CLOUD_NAME,
    apiKey: env.CLOUD_API_KEY,
    apiSecret: env.CLOUD_API_SECRET,
    url: env.CLOUDINARY_URL,
  },

  accessToken: {
    secret: env.ACCESS_TOKEN_SECRET,
    expiresIn: env.ACCESS_TOKEN_SECRET_EXPIRES_IN,
  },
  refreshToken: {
    secret: env.REFRESH_TOKEN_SECRET,
    expiresIn: env.REFRESH_TOKEN_SECRET_EXPIRES_IN,
  },
};

export default config;
