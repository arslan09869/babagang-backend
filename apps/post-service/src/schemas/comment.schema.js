import { errorResponseSchema, successResponseSchema } from "@packages/common";

const commentShape = {
  type: "object",
  properties: {
    id:        { type: "string", format: "uuid" },
    postId:    { type: "string", format: "uuid" },
    userId:    { type: "string", format: "uuid" },
    parentId:  { anyOf: [{ type: "string", format: "uuid" }, { type: "null" }] },
    depth:     { type: "integer" },
    content:   { type: "string" },
    isDeleted: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
};

export const createCommentSchema = {
  params: {
    type: "object",
    required: ["postId"],
    properties: { postId: { type: "string", format: "uuid" } },
  },
  body: {
    type: "object",
    required: ["content"],
    properties: {
      content:  { type: "string", minLength: 1, maxLength: 2000 },
      parentId: { type: "string", format: "uuid" },
    },
    additionalProperties: false,
  },
  response: {
    201: successResponseSchema(commentShape),
    400: errorResponseSchema,
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const listCommentsSchema = {
  params: {
    type: "object",
    required: ["postId"],
    properties: { postId: { type: "string", format: "uuid" } },
  },
  querystring: {
    type: "object",
    properties: {
      page:     { type: "integer", minimum: 1, default: 1 },
      limit:    { type: "integer", minimum: 1, maximum: 50, default: 10 },
      parentId: { type: "string", format: "uuid" },
    },
    additionalProperties: false,
  },
};

export const deleteCommentSchema = {
  params: {
    type: "object",
    required: ["postId", "commentId"],
    properties: {
      postId:    { type: "string", format: "uuid" },
      commentId: { type: "string", format: "uuid" },
    },
  },
};