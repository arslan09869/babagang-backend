import { errorResponseSchema, successResponseSchema } from "@packages/common";

const postShape = {
  type: "object",
  properties: {
    id:         { type: "string", format: "uuid" },
    userId:     { type: "string", format: "uuid" },
    content:    { type: ["string", "null"] },
    visibility: { type: "string", enum: ["public", "friends", "only_me"] },
    isDeleted:  { type: "boolean" },
    createdAt:  { type: "string", format: "date-time" },
    updatedAt:  { type: "string", format: "date-time" },
    media:      { type: "array", items: {
      type: "object",
      properties: {
        id:         { type: "string", format: "uuid" },
        mediaId:    { type: "string", format: "uuid" },
        orderIndex: { type: "integer" },
        url:        { type: "string" },
      },
    }},
  },
};

const paginationMeta = {
  type: "object",
  properties: {
    total:  { type: "integer" },
    page:   { type: "integer" },
    limit:  { type: "integer" },
    pages:  { type: "integer" },
  },
};

export const createPostSchema = {
  response: {
    201: successResponseSchema(postShape),
    400: errorResponseSchema,
    401: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const getPostSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string", format: "uuid" } },
  },
  response: {
    200: successResponseSchema(postShape),
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const listPostsSchema = {
  querystring: {
    type: "object",
    properties: {
      page:       { type: "integer", minimum: 1, default: 1 },
      limit:      { type: "integer", minimum: 1, maximum: 50, default: 10 },
      visibility: { type: "string", enum: ["public", "friends", "only_me"] },
    },
    additionalProperties: false,
  },
  response: {
    200: successResponseSchema({ type: "array", items: postShape }, paginationMeta),
    500: errorResponseSchema,
  },
};

export const updatePostSchema = {
  params: {
    type: "object",
    required: ["id"],
    properties: { id: { type: "string", format: "uuid" } },
  },
  body: {
    type: "object",
    properties: {
      content:    { type: "string", minLength: 1, maxLength: 5000 },
      visibility: { type: "string", enum: ["public", "friends", "only_me"] },
    },
    additionalProperties: false,
  },
  response: {
    200: successResponseSchema(postShape),
    403: errorResponseSchema,
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const deletePostSchema = {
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