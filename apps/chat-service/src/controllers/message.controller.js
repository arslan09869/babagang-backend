// apps/chat-service/src/controllers/message.controller.js
import { ApiError, ApiResponse } from "@packages/common";

// ── GET /conversations/:conversationId/messages (cursor-based) ──
export const listMessages = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { conversationId }    = req.params;
  const { before, limit = 50 } = req.query;

  // Membership check
  const { rows: [member] } = await db.query(
    "SELECT user_id FROM conversation_members WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL",
    [conversationId, userId]
  );
  if (!member) throw ApiError.forbidden("Not a member of this conversation");

  const params  = [conversationId, Number(limit) + 1]; // fetch +1 to check hasMore
  let cursorSQL = "";

  if (before) {
    params.push(before);
    cursorSQL = `AND m.created_at < $${params.length}::timestamptz`;
  }

  const { rows } = await db.query(
    `SELECT
       m.id, m.conversation_id, m.sender_id, m.content, m.media_id,
       m.reply_to_id, m.is_deleted, m.deleted_for_all,
       m.created_at, m.updated_at,
       -- receipts
       COALESCE(
         json_agg(DISTINCT jsonb_build_object('userId', mr.user_id, 'seenAt', mr.seen_at))
         FILTER (WHERE mr.user_id IS NOT NULL),
         '[]'
       ) AS receipts,
       -- reactions
       COALESCE(
         json_agg(DISTINCT jsonb_build_object('userId', mrx.user_id, 'reactionType', mrx.reaction_type))
         FILTER (WHERE mrx.user_id IS NOT NULL),
         '[]'
       ) AS reactions
     FROM messages m
     LEFT JOIN message_receipts  mr  ON mr.message_id  = m.id
     LEFT JOIN message_reactions mrx ON mrx.message_id = m.id
     WHERE m.conversation_id = $1
       AND m.deleted_for_all = false
       ${cursorSQL}
     GROUP BY m.id
     ORDER BY m.created_at DESC
     LIMIT $2`,
    params
  );

  const hasMore = rows.length > Number(limit);
  const data    = hasMore ? rows.slice(0, Number(limit)) : rows;
  const nextCursor = hasMore ? data[data.length - 1].created_at : null;

  return reply.send(
    new ApiResponse({
      data,
      meta: { nextCursor, hasMore },
    })
  );
};