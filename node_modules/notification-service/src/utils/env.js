// apps/notification-service/src/utils/env.js
import dotenv from "dotenv";
import { envSchema } from "../validation/env.schema_validation.js";
dotenv.config();

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("❌ Invalid environment variables");
  console.error(result.error.format());
  process.exit(1);
}

export const env = result.data;
