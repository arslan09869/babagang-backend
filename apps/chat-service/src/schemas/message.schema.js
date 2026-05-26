// apps/chat-service/src/schemas/message.schema.js
import { errorResponseSchema, successResponseSchema } from "@packages/common";

const receiptShape = {
  type: "object",
  properties: {
    userId: { type: "string", format: "uuid" },
    seenAt: { type: "string", format: "date-time" },
  },
};

const reactionShape = {
  type: "object",
  properties: {
    userId:       { type: "string", format: "uuid" },
    reactionType: { type: "string" },
  },
};

const messageShape = {
  type: "object",
  properties: {
    id:             { type: "string", format: "uuid" },
    conversationId: { type: "string", format: "uuid" },
    senderId:       { type: "string", format: "uuid" },
    content:        { anyOf: [{ type: "string" }, { type: "null" }] },
    mediaId:        { anyOf: [{ type: "string", format: "uuid" }, { type: "null" }] },
    replyToId:      { anyOf: [{ type: "string", format: "uuid" }, { type: "null" }] },
    isDeleted:      { type: "boolean" },
    deletedForAll:  { type: "boolean" },
    createdAt:      { type: "string", format: "date-time" },
    updatedAt:      { type: "string", format: "date-time" },
    receipts:       { type: "array", items: receiptShape },
    reactions:      { type: "array", items: reactionShape },
  },
};

const cursorMeta = {
  type: "object",
  properties: {
    nextCursor: { anyOf: [{ type: "string" }, { type: "null" }] },
    hasMore:    { type: "boolean" },
  },
};

export const listMessagesSchema = {
  params: {
    type: "object",
    required: ["conversationId"],
    properties: { conversationId: { type: "string", format: "uuid" } },
  },
  querystring: {
    type: "object",
    properties: {
      before: { type: "string" },           // ISO date cursor
      limit:  { type: "integer", minimum: 1, maximum: 100, default: 50 },
    },
    additionalProperties: false,
  },
  response: {
    200: successResponseSchema({ type: "array", items: messageShape }, cursorMeta),
    403: errorResponseSchema,
    500: errorResponseSchema,
  },
};