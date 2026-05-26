// apps/socket-service/src/config/config.js
import { z } from "zod";
import dotenv from "dotenv";
dotenv.config();

// ── Schema define ─────────────────────────────
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  PORT: z
    .string()
    .default("3007")
    .transform((val) => Number(val)),

  RABBITMQ_URL: z.string().url(),

  ACCESS_TOKEN_SECRET: z.string().min(10),

  INTERNAL_SECRET: z.string().min(10),

});

// ── Parse + validate ─────────────────────────
const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables:");
  console.error(parsed.error.format());
  process.exit(1);
}

const env = parsed.data;

// ── Export clean config ──────────────────────
export default {
  nodeEnv: env.NODE_ENV,
  port: env.PORT,
  internalSecret: env.INTERNAL_SECRET,
  accessTokenSecret: env.ACCESS_TOKEN_SECRET,

  rabbitmq: {
    url: env.RABBITMQ_URL,
  },

};