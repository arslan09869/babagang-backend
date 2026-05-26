// apps/notification-service/src/validation/env.schema_validation.js
import { z } from "zod";

export const envSchema = z.object({
  PORT: z.coerce.number(),
  NODE_ENV: z.enum(["development", "production"]),
  ACCESS_TOKEN_SECRET: z.string(),
  REFRESH_TOKEN_SECRET: z.string(),
  ACCESS_TOKEN_SECRET_EXPIRES_IN: z.string(),
  REFRESH_TOKEN_SECRET_EXPIRES_IN: z.string(),

  POSTGRES_HOST: z.string(),
  POSTGRES_PORT: z.coerce.number(),
  POSTGRES_USER: z.string(),
  POSTGRES_PASSWORD: z.string(),
  POSTGRES_DB: z.string(),

  REDIS_HOST: z.string(),
  REDIS_PORT: z.coerce.number(),

  RABBITMQ_URL: z.string(),

  INTERNAL_SECRET: z.string(),

  CLOUD_NAME: z.string(),
  CLOUD_API_KEY: z.string(),
  CLOUD_API_SECRET: z.string(),
  CLOUDINARY_URL: z.string(),

});

