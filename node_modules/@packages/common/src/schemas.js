// packages/common/src/schemas.js
export const errorResponseSchema = {
  type: "object",
  required: ["success", "statusCode", "message", "code", "errors", "data", "meta"],
  properties: {
    success: { type: "boolean", const: false },
    statusCode: { type: "integer" },
    message: { type: "string" },
    code: { type: "string" },
    errors: {
      type: "array",
      items: {
        anyOf: [
          { type: "string" },
          { type: "object", additionalProperties: true },
        ],
      },
    },
    data: { type: "null" },
    meta: { anyOf: [{ type: "null" }, { type: "object", additionalProperties: true }] },
  },
};

export const successResponseSchema = (dataSchema, metaSchema = { type: "null" }) => ({
  type: "object",
  required: ["success", "statusCode", "message", "data", "meta"],
  properties: {
    success: { type: "boolean", const: true },
    statusCode: { type: "integer" },
    message: { type: "string" },
    data: dataSchema,
    meta: metaSchema,
  },
});