// apps/chat-service/src/handlers/presence.handler.js
const PRESENCE_TTL = 35; // seconds — client heartbeat every 20s

export function registerPresenceHandlers(socket, redis) {
  const { userId } = socket;

  // ── Mark online on connect ──────────────────────────────
  const setOnline = () =>
    redis.setex(`presence:${userId}`, PRESENCE_TTL, "online").catch(console.error);

  setOnline();

  // Broadcast to everyone that this user is online
  socket.broadcast.emit("user:online", { userId });

  // ── Heartbeat — client pings every 20s ──────────────────
  socket.on("heartbeat", () => {
    setOnline();
    socket.emit("heartbeat:ack");
  });

  // ── Check presence of multiple users ───────────────────
  socket.on("presence:check", async ({ userIds }, callback) => {
    if (!Array.isArray(userIds) || userIds.length === 0 || userIds.length > 100) {
      return callback?.({ error: "Invalid userIds — max 100" });
    }

    try {
      const pipeline  = redis.pipeline();
      for (const uid of userIds) pipeline.exists(`presence:${uid}`);
      const results   = await pipeline.exec();

      const statusMap = {};
      userIds.forEach((uid, i) => {
        statusMap[uid] = results[i][1] === 1 ? "online" : "offline";
      });

      callback?.({ statusMap });
    } catch {
      callback?.({ error: "Failed to check presence" });
    }
  });

  // ── Mark offline on disconnect ──────────────────────────
  socket.on("disconnect", async () => {
    await redis.del(`presence:${userId}`).catch(console.error);
    socket.broadcast.emit("user:offline", { userId });
  });
}