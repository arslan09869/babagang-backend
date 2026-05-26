// apps/chat-service/src/socket/socket.server.js
import { Server }         from "socket.io";
import { createAdapter }  from "@socket.io/redis-adapter";
import { socketAuth }     from "./socket.auth.js";
import { registerPresenceHandlers }     from "../handlers/presence.handler.js";
import { registerConversationHandlers } from "../handlers/conversation.handler.js";
import { registerMessageHandlers }      from "../handlers/message.handler.js";

export function createSocketServer(httpServer, { db, redis, redisSub, config }) {
  const io = new Server(httpServer, {
    cors: {
      origin:      config.nodeEnv === "production" ? ["https://yourdomain.com"] : "*",
      credentials: true,
      methods:     ["GET", "POST"],
    },
    pingTimeout:  20000,
    pingInterval: 25000,
    transports:   ["websocket", "polling"],
    // Max payload size
    maxHttpBufferSize: 1e6, // 1MB
  });

  // Redis adapter — horizontal scaling support
  io.adapter(createAdapter(redis, redisSub));

  // Auth middleware — every connection
  io.use(socketAuth(config.accessTokenSecret));

  // ── Connection handler ───────────────────────────────────
  io.on("connection", (socket) => {
    console.log(`[socket] Connected: userId=${socket.userId} socketId=${socket.id}`);

    // Register handler groups
    registerPresenceHandlers(socket, redis);
    registerConversationHandlers(socket, db);
    registerMessageHandlers(socket, db, io);

    // Auto-join user's conversations after connect
    socket.emit("conversations:join");

    socket.on("disconnect", (reason) => {
      console.log(`[socket] Disconnected: userId=${socket.userId} reason=${reason}`);
    });

    socket.on("error", (err) => {
      console.error(`[socket] Error: userId=${socket.userId}`, err.message);
    });
  });

  return io;
}