// apps/story-service/src/schemas/story.schema.js
import { errorResponseSchema, successResponseSchema } from "@packages/common";

const storyShape = {
  type: "object",
  properties: {
    id:         { type: "string", format: "uuid" },
    userId:     { type: "string", format: "uuid" },
    mediaUrl:   { type: "string" },
    mediaType:  { type: "string", enum: ["image", "video"] },
    caption:    { anyOf: [{ type: "string" }, { type: "null" }] },
    visibility: { type: "string", enum: ["public", "friends", "only_me"] },
    createdAt:  { type: "string", format: "date-time" },
    expiresAt:  { type: "string", format: "date-time" },
    viewCount:  { type: "integer" },
    viewedByMe: { type: "boolean" },
  },
};

// const viewerShape = {
//   type: "object",
//   properties: {
//     viewerId: { type: "string", format: "uuid" },
//     viewedAt: { type: "string", format: "date-time" },
//   },
// };

const viewerShape = {
  type: "object",
  properties: {
    viewer_id: { type: "string", format: "uuid" },
    viewed_at: { type: "string", format: "date-time" },
  },
  required: ["viewer_id", "viewed_at"],
  additionalProperties: false,
};

export const createStorySchema = {
  response: {
    201: successResponseSchema(storyShape),
    400: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const listStoriesSchema = {
  querystring: {
    type: "object",
    properties: {
      // comma-separated friend UUIDs passed by gateway/client
      friendIds: {
        type:  "string",
        description: "Comma-separated UUIDs of friends",
      },
    },
    additionalProperties: false,
  },
  response: {
    200: successResponseSchema({ type: "array", items: storyShape }),
    500: errorResponseSchema,
  },
};

export const getStorySchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string", format: "uuid" } },
  },
  response: {
    200: successResponseSchema(storyShape),
    403: errorResponseSchema,
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const deleteStorySchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string", format: "uuid" } },
  },
  response: {
    200: successResponseSchema({ type: "null" }),
    403: errorResponseSchema,
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const getViewersSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string", format: "uuid" } },
  },
  querystring: {
    type: "object",
    properties: {
      page:  { type: "integer", minimum: 1, default: 1 },
      limit: { type: "integer", minimum: 1, maximum: 100, default: 20 },
    },
    additionalProperties: false,
  },
  response: {
    200: successResponseSchema({ type: "array", items: viewerShape }),
    403: errorResponseSchema,
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};