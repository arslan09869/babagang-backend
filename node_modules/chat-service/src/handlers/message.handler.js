// apps/chat-service/src/handlers/message.handler.js
import { publishEvent, EXCHANGES, ROUTING_KEYS } from "@packages/rabbitmq";

const VALID_REACTIONS = new Set(["like", "love", "haha", "sad", "angry", "wow"]);

export function registerMessageHandlers(socket, db, io) {
  const { userId } = socket;

  // ────────────────────────────────────────────────────────
  // message:send
  // ────────────────────────────────────────────────────────
  socket.on("message:send", async (payload, callback) => {
    const { conversationId, content, mediaId, replyToId } = payload ?? {};

    if (!conversationId) return callback?.({ error: "conversationId required" });
    if (!content?.trim() && !mediaId) return callback?.({ error: "content or mediaId required" });

    try {
      // 1. Membership check
      const { rows: [member] } = await db.query(
        `SELECT user_id FROM conversation_members
         WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL`,
        [conversationId, userId]
      );
      if (!member) return callback?.({ error: "Not a member of this conversation" });

      // 2. Validate replyToId belongs to same conversation
      if (replyToId) {
        const { rows: [orig] } = await db.query(
          "SELECT id FROM messages WHERE id = $1 AND conversation_id = $2",
          [replyToId, conversationId]
        );
        if (!orig) return callback?.({ error: "Reply target not found in this conversation" });
      }

      // 3. Insert message + bump conversation — transaction
      const client = await db.connect();
      let message;
      try {
        await client.query("BEGIN");

        const { rows: [msg] } = await client.query(
          `INSERT INTO messages
             (conversation_id, sender_id, content, media_id, reply_to_id)
           VALUES ($1, $2, $3, $4, $5)
           RETURNING
             id, conversation_id, sender_id, content, media_id,
             reply_to_id, is_deleted, deleted_for_all, created_at, updated_at`,
          [
            conversationId,
            userId,
            content?.trim() || null,
            mediaId || null,
            replyToId || null,
          ]
        );
        message = msg;

        await client.query(
          "UPDATE conversations SET updated_at = NOW() WHERE id = $1",
          [conversationId]
        );

        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      } finally {
        client.release();
      }

      // 4. Broadcast to room (everyone including sender — multi-device)
      io.to(`conversation:${conversationId}`).emit("message:new", message);

      // 5. Publish to RabbitMQ → notification-service
      const { rows: recipients } = await db.query(
        `SELECT user_id FROM conversation_members
         WHERE conversation_id = $1 AND user_id != $2 AND left_at IS NULL`,
        [conversationId, userId]
      );

      publishEvent(EXCHANGES.CHAT, ROUTING_KEYS.MESSAGE_SENT, {
        messageId:      message.id,
        conversationId: message.conversation_id,
        senderId:       message.sender_id,
        content:        message.content?.substring(0, 100),
        recipientIds:   recipients.map((r) => r.user_id),
        createdAt:      message.created_at,
      }).catch((err) => console.error("[message.handler] publish error", err));

      callback?.({ success: true, message });
    } catch (err) {
      console.error("[message.handler] message:send error", err);
      callback?.({ error: "Failed to send message" });
    }
  });

  // ────────────────────────────────────────────────────────
  // message:delete
  // ────────────────────────────────────────────────────────
  socket.on("message:delete", async ({ conversationId, messageId, forEveryone = false }, callback) => {
    if (!conversationId || !messageId) return callback?.({ error: "conversationId and messageId required" });

    try {
      const { rows: [message] } = await db.query(
        "SELECT id, sender_id FROM messages WHERE id = $1 AND conversation_id = $2 AND is_deleted = false AND deleted_for_all = false",
        [messageId, conversationId]
      );

      if (!message) return callback?.({ error: "Message not found" });

      if (forEveryone) {
        if (message.sender_id !== userId) return callback?.({ error: "Cannot unsend another user's message" });
        await db.query(
          "UPDATE messages SET deleted_for_all = true, content = NULL WHERE id = $1",
          [messageId]
        );
      } else {
        // Only mark deleted for self
        await db.query(
          "UPDATE messages SET is_deleted = true WHERE id = $1",
          [messageId]
        );
      }

      io.to(`conversation:${conversationId}`).emit("message:deleted", {
        messageId,
        conversationId,
        deletedBy:   userId,
        forEveryone,
      });

      callback?.({ success: true });
    } catch (err) {
      console.error("[message.handler] message:delete error", err);
      callback?.({ error: "Failed to delete message" });
    }
  });

  // ────────────────────────────────────────────────────────
  // message:seen
  // ────────────────────────────────────────────────────────
  socket.on("message:seen", async ({ conversationId, messageId }, callback) => {
    if (!conversationId || !messageId) return callback?.({ error: "conversationId and messageId required" });

    try {
      // Verify membership
      const { rows: [member] } = await db.query(
        "SELECT user_id FROM conversation_members WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL",
        [conversationId, userId]
      );
      if (!member) return callback?.({ error: "Not a member" });

      // Upsert receipt
      await db.query(
        `INSERT INTO message_receipts (message_id, user_id)
         VALUES ($1, $2)
         ON CONFLICT (message_id, user_id) DO NOTHING`,
        [messageId, userId]
      );

      // Update last_read_at
      await db.query(
        `UPDATE conversation_members SET last_read_at = NOW()
         WHERE conversation_id = $1 AND user_id = $2`,
        [conversationId, userId]
      );

      // Notify others in room
      socket.to(`conversation:${conversationId}`).emit("message:seen", {
        messageId,
        conversationId,
        userId,
        seenAt: new Date().toISOString(),
      });

      callback?.({ success: true });
    } catch (err) {
      console.error("[message.handler] message:seen error", err);
      callback?.({ error: "Failed to mark seen" });
    }
  });

  // ────────────────────────────────────────────────────────
  // message:react
  // ────────────────────────────────────────────────────────
  socket.on("message:react", async ({ conversationId, messageId, reactionType }, callback) => {
    if (!conversationId || !messageId || !reactionType) {
      return callback?.({ error: "conversationId, messageId, reactionType required" });
    }
    if (!VALID_REACTIONS.has(reactionType)) {
      return callback?.({ error: "Invalid reaction type" });
    }

    try {
      // Membership check
      const { rows: [member] } = await db.query(
        "SELECT user_id FROM conversation_members WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL",
        [conversationId, userId]
      );
      if (!member) return callback?.({ error: "Not a member" });

      // Message must exist and not deleted
      const { rows: [message] } = await db.query(
        "SELECT id FROM messages WHERE id = $1 AND conversation_id = $2 AND is_deleted = false AND deleted_for_all = false",
        [messageId, conversationId]
      );
      if (!message) return callback?.({ error: "Message not found" });

      // Toggle logic
      const { rows: [existing] } = await db.query(
        "SELECT reaction_type FROM message_reactions WHERE message_id = $1 AND user_id = $2",
        [messageId, userId]
      );

      let action;
      if (!existing) {
        await db.query(
          "INSERT INTO message_reactions (message_id, user_id, reaction_type) VALUES ($1, $2, $3)",
          [messageId, userId, reactionType]
        );
        action = "added";
      } else if (existing.reaction_type === reactionType) {
        await db.query(
          "DELETE FROM message_reactions WHERE message_id = $1 AND user_id = $2",
          [messageId, userId]
        );
        action = "removed";
      } else {
        await db.query(
          "UPDATE message_reactions SET reaction_type = $1 WHERE message_id = $2 AND user_id = $3",
          [reactionType, messageId, userId]
        );
        action = "updated";
      }

      io.to(`conversation:${conversationId}`).emit("message:reaction", {
        messageId,
        conversationId,
        userId,
        reactionType: action === "removed" ? null : reactionType,
        action,
      });

      callback?.({ success: true, action });
    } catch (err) {
      console.error("[message.handler] message:react error", err);
      callback?.({ error: "Failed to react" });
    }
  });
}