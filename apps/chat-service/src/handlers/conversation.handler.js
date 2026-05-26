// apps/chat-service/src/handlers/conversation.handler.js
export function registerConversationHandlers(socket, db) {
  const { userId } = socket;

  // ── Auto-join all active conversation rooms ─────────────
  socket.on("conversations:join", async (_, callback) => {
    try {
      const { rows } = await db.query(
        `SELECT conversation_id
         FROM conversation_members
         WHERE user_id = $1 AND left_at IS NULL`,
        [userId]
      );

      const rooms = rows.map((r) => `conversation:${r.conversation_id}`);
      if (rooms.length) socket.join(rooms);

      callback?.({ success: true, joined: rooms.length });
    } catch (err) {
      console.error("[conversation.handler] conversations:join error", err);
      callback?.({ error: "Failed to join conversations" });
    }
  });

  // ── Join a single conversation room ────────────────────
  socket.on("conversation:join", async ({ conversationId }, callback) => {
    if (!conversationId) return callback?.({ error: "conversationId required" });

    try {
      const { rows: [member] } = await db.query(
        `SELECT user_id FROM conversation_members
         WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL`,
        [conversationId, userId]
      );

      if (!member) return callback?.({ error: "Not a member of this conversation" });

      socket.join(`conversation:${conversationId}`);
      callback?.({ success: true });
    } catch {
      callback?.({ error: "Failed to join conversation" });
    }
  });

  // ── Typing indicators ──────────────────────────────────
  socket.on("typing:start", ({ conversationId }) => {
    if (!conversationId) return;
    socket
      .to(`conversation:${conversationId}`)
      .emit("typing:start", { conversationId, userId });
  });

  socket.on("typing:stop", ({ conversationId }) => {
    if (!conversationId) return;
    socket
      .to(`conversation:${conversationId}`)
      .emit("typing:stop", { conversationId, userId });
  });
}