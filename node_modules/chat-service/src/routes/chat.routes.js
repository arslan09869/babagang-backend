// apps/chat-service/src/routes/chat.routes.js
import { serviceAuthFastify }  from "@packages/auth";
import {
  createConversation,
  listConversations,
  getConversation,
  addMember,
  leaveConversation,
} from "../controllers/conversation.controller.js";
import { listMessages } from "../controllers/message.controller.js";
import {
  createConversationSchema,
  listConversationsSchema,
  getConversationSchema,
  addMemberSchema,
  leaveConversationSchema,
} from "../schemas/conversation.schema.js";
import { listMessagesSchema } from "../schemas/message.schema.js";

export default async function chatRoutes(fastify) {
  // All REST routes validated through gateway (x-internal-secret)
  fastify.addHook("preHandler", serviceAuthFastify);

  // ── Conversations ────────────────────────────────────────
  fastify.post("/", {
    schema:  createConversationSchema,
    handler: createConversation,
  });

  fastify.get("/", {
    schema:  listConversationsSchema,
    handler: listConversations,
  });

  fastify.get("/:conversationId", {
    schema:  getConversationSchema,
    handler: getConversation,
  });

  fastify.post("/:conversationId/members", {
    schema:  addMemberSchema,
    handler: addMember,
  });

  fastify.delete("/:conversationId/leave", {
    schema:  leaveConversationSchema,
    handler: leaveConversation,
  });

  // ── Messages (history — real-time via Socket.IO) ─────────
  fastify.get("/:conversationId/messages", {
    schema:  listMessagesSchema,
    handler: listMessages,
  });
}