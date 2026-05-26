import { errorResponseSchema, successResponseSchema } from "@packages/common";

const mediaShape = {
  type: "object",
  properties: {
    id:           { type: "string", format: "uuid" },
    ownerId:      { type: "string", format: "uuid" },
    mediaUrl:     { type: "string" },
    mediaType:    { type: "string", enum: ["image", "video", "audio"] },
    thumbnailUrl: { anyOf: [{ type: "string" }, { type: "null" }] },
    durationSecs: { anyOf: [{ type: "integer" }, { type: "null" }] },
    sizeBytes:    { anyOf: [{ type: "integer" }, { type: "null" }] },
    mimeType:     { anyOf: [{ type: "string" }, { type: "null" }] },
    width:        { anyOf: [{ type: "integer" }, { type: "null" }] },
    height:       { anyOf: [{ type: "integer" }, { type: "null" }] },
    isDeleted:    { type: "boolean" },
    createdAt:    { type: "string", format: "date-time" },
  },
};

export const uploadMediaSchema = {
  response: {
    201: successResponseSchema(mediaShape),
    400: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const getMediaSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string", format: "uuid" } },
  },
  response: {
    200: successResponseSchema(mediaShape),
    404: errorResponseSchema,
  },
};

export const deleteMediaSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string", format: "uuid" } },
  },
};

export const listMediaSchema = {
  querystring: {
    type: "object",
    properties: {
      type:  { type: "string", enum: ["image", "video", "audio"] },
      page:  { type: "integer", minimum: 1, default: 1 },
      limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
    },
    additionalProperties: false,
  },
};