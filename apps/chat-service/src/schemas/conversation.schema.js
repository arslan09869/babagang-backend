// apps/chat-service/src/schemas/conversation.schema.js
import { errorResponseSchema, successResponseSchema } from "@packages/common";

const memberShape = {
  type: "object",
  properties: {
    userId:     { type: "string", format: "uuid" },
    isAdmin:    { type: "boolean" },
    joinedAt:   { type: "string", format: "date-time" },
    lastReadAt: { anyOf: [{ type: "string", format: "date-time" }, { type: "null" }] },
  },
};

const conversationShape = {
  type: "object",
  properties: {
    id:        { type: "string", format: "uuid" },
    isGroup:   { type: "boolean" },
    name:      { anyOf: [{ type: "string" }, { type: "null" }] },
    avatarUrl: { anyOf: [{ type: "string" }, { type: "null" }] },
    createdBy: { type: "string", format: "uuid" },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
    members:   { type: "array", items: memberShape },
  },
};

const paginationMeta = {
  type: "object",
  properties: {
    total: { type: "integer" },
    page:  { type: "integer" },
    limit: { type: "integer" },
    pages: { type: "integer" },
  },
};

export const createConversationSchema = {
  body: {
    type: "object",
    required: ["memberIds"],
    properties: {
      memberIds: {
        type:     "array",
        items:    { type: "string", format: "uuid" },
        minItems: 1,
        maxItems: 49,
      },
      name:    { type: "string", minLength: 1, maxLength: 100 },
      isGroup: { type: "boolean", default: false },
    },
    additionalProperties: false,
  },
  response: {
    201: successResponseSchema(conversationShape),
    400: errorResponseSchema,
    409: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const listConversationsSchema = {
  querystring: {
    type: "object",
    properties: {
      page:  { type: "integer", minimum: 1, default: 1 },
      limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
    },
    additionalProperties: false,
  },
  response: {
    200: successResponseSchema(
      { type: "array", items: conversationShape },
      paginationMeta
    ),
    500: errorResponseSchema,
  },
};

export const getConversationSchema = {
  params: {
    type: "object",
    required: ["conversationId"],
    properties: { conversationId: { type: "string", format: "uuid" } },
  },
  response: {
    200: successResponseSchema(conversationShape),
    403: errorResponseSchema,
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const addMemberSchema = {
  params: {
    type: "object",
    required: ["conversationId"],
    properties: { conversationId: { type: "string", format: "uuid" } },
  },
  body: {
    type: "object",
    required: ["userId"],
    properties: { userId: { type: "string", format: "uuid" } },
    additionalProperties: false,
  },
  response: {
    200: successResponseSchema({ type: "null" }),
    400: errorResponseSchema,
    403: errorResponseSchema,
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const leaveConversationSchema = {
  params: {
    type: "object",
    required: ["conversationId"],
    properties: { conversationId: { type: "string", format: "uuid" } },
  },
  response: {
    200: successResponseSchema({ type: "null" }),
    403: errorResponseSchema,
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};