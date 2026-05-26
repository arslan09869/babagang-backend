import { errorResponseSchema, successResponseSchema } from "@packages/common";

export const toggleReactionSchema = {
  params: {
    type: "object",
    required: ["targetId"],
    properties: { targetId: { type: "string", format: "uuid" } },
  },
  body: {
    type: "object",
    required: ["targetType", "reactionType"],
    properties: {
      targetType:   { type: "string", enum: ["post", "comment"] },
      reactionType: { type: "string", enum: ["like", "love", "haha", "sad", "angry", "wow"] },
    },
    additionalProperties: false,
  },
  response: {
    200: successResponseSchema({
      type: "object",
      properties: {
        action:       { type: "string", enum: ["added", "updated", "removed"] },
        reactionType: { type: ["string", "null"] },
      },
    }),
    404: errorResponseSchema,
    500: errorResponseSchema,
  },
};

export const getReactionsSchema = {
  params: {
    type: "object",
    required: ["targetId"],
    properties: { targetId: { type: "string", format: "uuid" } },
  },
  querystring: {
    type: "object",
    properties: {
      targetType: { type: "string", enum: ["post", "comment"] },
    },
    required: ["targetType"],
    additionalProperties: false,
  },
};