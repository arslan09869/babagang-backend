// apps/socket-service/src/socket/socket.server.js
import { Server } from "socket.io";
import { socketAuth } from "./socket.auth.js";

let _io = null;

export function getIO() {
  if (!_io) throw new Error("Socket.IO not initialized — createSocketServer() pehle call karo");
  return _io;
}

export function createSocketServer(httpServer, config) {
  const io = new Server(httpServer, {
    cors: {
      origin:      config.nodeEnv === "production" ? ["https://yourdomain.com"] : "*",
      credentials: true,
      methods:     ["GET", "POST"],
    },
    pingTimeout:       20000,
    pingInterval:      25000,
    transports:        ["websocket", "polling"],
    maxHttpBufferSize: 1e6,
  });

  // JWT auth — har connection pe check hota hai
  io.use(socketAuth(config.accessTokenSecret));

  io.on("connection", (socket) => {
    const { userId } = socket;
    console.log(`[socket-service] Connected: userId=${userId} socketId=${socket.id}`);

    // ── User apne room me auto-join karta hai ────────────
    // Notification emit ke liye use hota hai
    socket.join(`user:${userId}`);

    // ── Post room — jo post dekh raha hai ────────────────
    socket.on("post:join", ({ postId }) => {
      if (!postId) return;
      socket.join(`post:${postId}`);
      console.log(`[socket-service] userId=${userId} joined post:${postId}`);
    });

    socket.on("post:leave", ({ postId }) => {
      if (!postId) return;
      socket.leave(`post:${postId}`);
    });

    // ── Conversation room — chat ke liye ─────────────────
    socket.on("conversation:join", ({ conversationId }) => {
      if (!conversationId) return;
      socket.join(`conversation:${conversationId}`);
      console.log(`[socket-service] userId=${userId} joined conversation:${conversationId}`);
    });

    socket.on("conversation:leave", ({ conversationId }) => {
      if (!conversationId) return;
      socket.leave(`conversation:${conversationId}`);
    });

    // ── Heartbeat ─────────────────────────────────────────
    socket.on("heartbeat", () => {
      socket.emit("heartbeat:ack");
    });

    socket.on("disconnect", (reason) => {
      console.log(`[socket-service] Disconnected: userId=${userId} reason=${reason}`);
    });

    socket.on("error", (err) => {
      console.error(`[socket-service] Socket error: userId=${userId}`, err.message);
    });
  });

  _io = io;
  return io;
}