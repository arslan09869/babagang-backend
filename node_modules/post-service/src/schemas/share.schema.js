import { errorResponseSchema, successResponseSchema } from "@packages/common";

const shareShape = {
  type: "object",
  properties: {
    id:             { type: "string", format: "uuid" },
    originalPostId: { type: "string", format: "uuid" },
    userId:         { type: "string", format: "uuid" },
    content:        { anyOf: [{ type: "string" }, { type: "null" }] },
    visibility:     { type: "string", enum: ["public", "friends", "only_me"] },
    createdAt:      { type: "string", format: "date-time" },
  },
};

export const createShareSchema = {
  params: {
    type: "object",
    required: ["postId"],
    properties: { postId: { type: "string", format: "uuid" } },
  },
  body: {
    type: "object",
    properties: {
      content:    { type: "string", maxLength: 2000 },
      visibility: { type: "string", enum: ["public", "friends", "only_me"], default: "friends" },
    },
    additionalProperties: false,
  },
  response: {
    201: successResponseSchema(shareShape),
    404: errorResponseSchema,
    409: errorResponseSchema,
    500: errorResponseSchema,
  },
};