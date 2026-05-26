import Fastify, { fastify } from "fastify";
import proxy from "@fastify/http-proxy";
import cookie from "@fastify/cookie";
import { verifyToken } from "@packages/auth";
import dotenv from "dotenv";

dotenv.config();

const app = Fastify({ logger: true });

app.register(cookie);

app.addHook("onRequest", async (req, reply) => {
  const path = req.url.split("?")[0];

  const publicRoutes = new Set([
    "/",
    "/api/auth/login",
    "/api/auth/register",
    "/api/auth/refresh",
    "/api/auth/logout",
  ]);

  if (publicRoutes.has(path)) return;

  // Socket.IO connections — service apni auth handle karta hai
  if (req.url.startsWith("/socket.io")) return;

  const token = req.cookies?.accessToken;
  console.log("Gateway Received Token:", token);
  if (!token) {
    return reply.code(401).send({
      success: false, statusCode: 401,
      message: "Unauthorized", code: "UNAUTHORIZED",
      errors: [], data: null, meta: null,
    });
  }

  try {
    console.log("Verifying token in API Gateway...", process.env.ACCESS_TOKEN_SECRET);
    const decoded = verifyToken(token, process.env.ACCESS_TOKEN_SECRET);

    console.log("Gateway Authenticated User:", decoded);

    req.headers["x-user-id"] = String(decoded.userId);
    req.headers["x-user-role"] = String(decoded.role);
    req.headers["x-internal-secret"] = process.env.INTERNAL_SECRET;
  } catch (err) {
    console.log("JWT ERROR:", err.name, err.message);
  }
});

app.addContentTypeParser("*", (req, payload, done) => {
  done(null, payload);
});

// ── Socket.IO proxy — single socket-service ──────────────────
// Sab kuch ek jagah — chat, notifications, post updates
app.register(proxy, {
  upstream: "http://socket-service:3007",
  prefix: "/socket.io",
  rewritePrefix: "/socket.io",
  http2: false,
  websocket: true,
});


// 🔥 proxy to user-service auth routes
app.register(proxy, {
  upstream: "http://localhost:9001",
  prefix: "/api/auth",
  rewritePrefix: "/api/auth",
});

// 🔥 proxy to user-service friendship routes
app.register(proxy, {
  upstream: "http://localhost:9001",
  prefix: "/api/friends",
  rewritePrefix: "/api/friends",
});

// 🔥 proxy to user-service user-profile routes
app.register(proxy, {
  upstream: "http://localhost:9001",
  prefix: "/api/users",
  rewritePrefix: "/api/users",
});

app.register(proxy, {
  upstream: "http://localhost:9002",
  prefix: "/api/posts",
  rewritePrefix: "/api/posts",
});

app.register(proxy, {
  upstream: "http://localhost:9005",
  prefix: "/api/stories",
  rewritePrefix: "/api/stories",
});


try {
  await app.listen({
    port: Number(process.env.PORT) || 9000,
    host: "0.0.0.0",
  });
  app.log.info(`API Gateway running on port ${process.env.PORT || 9000}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}