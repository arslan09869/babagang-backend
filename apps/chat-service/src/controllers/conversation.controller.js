// apps/chat-service/src/controllers/conversation.controller.js
import { ApiError, ApiResponse } from "@packages/common";

// ── helper ───────────────────────────────────────────────────
async function assertMember(db, conversationId, userId) {
  const { rows: [member] } = await db.query(
    `SELECT user_id, is_admin FROM conversation_members
     WHERE conversation_id = $1 AND user_id = $2 AND left_at IS NULL`,
    [conversationId, userId]
  );
  if (!member) throw ApiError.forbidden("You are not a member of this conversation");
  return member;
}

// ── POST /conversations ──────────────────────────────────────
export const createConversation = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { memberIds, name, isGroup = false } = req.body;

  const allMembers = [...new Set([userId, ...memberIds])];

  if (!isGroup && allMembers.length !== 2) {
    throw ApiError.badRequest("Direct conversation must have exactly 2 members");
  }
  if (isGroup && !name?.trim()) {
    throw ApiError.badRequest("Group conversation must have a name");
  }
  if (isGroup && allMembers.length < 2) {
    throw ApiError.badRequest("Group must have at least 2 members");
  }

  // DM duplicate check
  if (!isGroup) {
    const otherUser = allMembers.find((id) => id !== userId);
    const { rows: [existing] } = await db.query(
      `SELECT c.id FROM conversations c
       JOIN conversation_members cm1
         ON cm1.conversation_id = c.id AND cm1.user_id = $1 AND cm1.left_at IS NULL
       JOIN conversation_members cm2
         ON cm2.conversation_id = c.id AND cm2.user_id = $2 AND cm2.left_at IS NULL
       WHERE c.is_group = false`,
      [userId, otherUser]
    );
    if (existing) throw ApiError.conflict("Direct conversation already exists");
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");

    const { rows: [conv] } = await client.query(
      `INSERT INTO conversations (is_group, name, created_by)
       VALUES ($1, $2, $3)
       RETURNING id, is_group, name, avatar_url, created_by, created_at, updated_at`,
      [isGroup, name?.trim() || null, userId]
    );

    for (const memberId of allMembers) {
      await client.query(
        `INSERT INTO conversation_members (conversation_id, user_id, is_admin)
         VALUES ($1, $2, $3)`,
        [conv.id, memberId, memberId === userId]
      );
    }

    await client.query("COMMIT");

    return reply.status(201).send(
      new ApiResponse({
        statusCode: 201,
        message:    "Conversation created",
        data:       {
          ...conv,
          members: allMembers.map((id) => ({
            userId:  id,
            isAdmin: id === userId,
          })),
        },
      })
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

// ── GET /conversations ───────────────────────────────────────
export const listConversations = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;

  const { rows } = await db.query(
    `SELECT
       c.id,
       c.is_group,
       c.name,
       c.avatar_url,
       c.created_by,
       c.created_at,
       c.updated_at,
       cm.last_read_at,
       -- last message (subquery)
       (
         SELECT row_to_json(t) FROM (
           SELECT m.id, m.sender_id, m.content, m.created_at
           FROM   messages m
           WHERE  m.conversation_id = c.id
             AND  m.deleted_for_all = false
           ORDER  BY m.created_at DESC
           LIMIT  1
         ) t
       ) AS last_message,
       -- unread count
       (
         SELECT COUNT(*)::int
         FROM   messages m
         WHERE  m.conversation_id = c.id
           AND  m.sender_id != $1
           AND  m.deleted_for_all = false
           AND  m.is_deleted = false
           AND  m.created_at > COALESCE(cm.last_read_at, '1970-01-01'::timestamptz)
       ) AS unread_count
     FROM conversations c
     JOIN conversation_members cm
       ON cm.conversation_id = c.id
      AND cm.user_id = $1
      AND cm.left_at IS NULL
     ORDER BY c.updated_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, limit, offset]
  );

  const { rows: [{ total }] } = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM conversation_members
     WHERE user_id = $1 AND left_at IS NULL`,
    [userId]
  );

  return reply.send(
    new ApiResponse({
      data: rows,
      meta: { total, page, limit, pages: Math.ceil(total / limit) },
    })
  );
};

// ── GET /conversations/:conversationId ───────────────────────
export const getConversation = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { conversationId } = req.params;

  await assertMember(db, conversationId, userId);

  const { rows: [conv] } = await db.query(
    `SELECT
       c.id, c.is_group, c.name, c.avatar_url, c.created_by,
       c.created_at, c.updated_at,
       COALESCE(
         json_agg(
           json_build_object(
             'userId',     cm.user_id,
             'isAdmin',    cm.is_admin,
             'joinedAt',   cm.joined_at,
             'lastReadAt', cm.last_read_at
           )
         ) FILTER (WHERE cm.left_at IS NULL),
         '[]'
       ) AS members
     FROM conversations c
     JOIN conversation_members cm ON cm.conversation_id = c.id
     WHERE c.id = $1
     GROUP BY c.id`,
    [conversationId]
  );

  if (!conv) throw ApiError.notFound("Conversation not found");

  return reply.send(new ApiResponse({ data: conv }));
};

// ── POST /conversations/:conversationId/members ──────────────
export const addMember = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { conversationId }  = req.params;
  const { userId: newUserId } = req.body;

  const requester = await assertMember(db, conversationId, userId);
  if (!requester.is_admin) throw ApiError.forbidden("Only admins can add members");

  // Check if conversation is a group
  const { rows: [conv] } = await db.query(
    "SELECT is_group FROM conversations WHERE id = $1",
    [conversationId]
  );
  if (!conv?.is_group) throw ApiError.badRequest("Cannot add members to a direct conversation");

  // Check existing member
  const { rows: [existing] } = await db.query(
    "SELECT user_id, left_at FROM conversation_members WHERE conversation_id = $1 AND user_id = $2",
    [conversationId, newUserId]
  );

  if (existing && !existing.left_at) throw ApiError.conflict("User is already a member");

  if (existing && existing.left_at) {
    // Rejoin
    await db.query(
      "UPDATE conversation_members SET left_at = NULL, joined_at = NOW() WHERE conversation_id = $1 AND user_id = $2",
      [conversationId, newUserId]
    );
  } else {
    await db.query(
      "INSERT INTO conversation_members (conversation_id, user_id) VALUES ($1, $2)",
      [conversationId, newUserId]
    );
  }

  return reply.send(new ApiResponse({ message: "Member added", data: null }));
};

// ── DELETE /conversations/:conversationId/leave ──────────────
export const leaveConversation = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { conversationId } = req.params;

  await assertMember(db, conversationId, userId);

  await db.query(
    "UPDATE conversation_members SET left_at = NOW() WHERE conversation_id = $1 AND user_id = $2",
    [conversationId, userId]
  );

  return reply.send(new ApiResponse({ message: "Left conversation", data: null }));
};