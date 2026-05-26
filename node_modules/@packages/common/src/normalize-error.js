import { ApiError } from "./api-error.js";
import { ApiErrorCode } from "./error-codes.js";

export function normalizeError(error, options = {}) {
  const {
    env = "development",
    includeStack = env !== "production",
    validationFormatter,
  } = options;

  if (error instanceof ApiError) {
    return {
      success: false,
      statusCode: error.statusCode,
      message: error.message,
      code: error.code,
      errors: error.errors || [],
      data: null,
      meta: error.meta ?? null,
      ...(includeStack ? { stack: error.stack } : {}),
    };
  }

  // 👇 validation logic already tumhara sahi hai
  if (error?.validation) {
    return {
      success: false,
      statusCode: 400,
      message: "Validation failed",
      code: ApiErrorCode.VALIDATION_ERROR,
      errors: validationFormatter
        ? validationFormatter(error)
        : error.validation.map((item) => ({
            field:
              item.instancePath ||
              item.params?.missingProperty ||
              item.dataPath ||
              "unknown",
            message: item.message,
          })),
      data: null,
      meta: null,
      ...(includeStack ? { stack: error.stack } : {}),
    };
  }

  // 👇 database / network level errors
  if (error.code === "ECONNREFUSED" || error.code === "ETIMEDOUT") {
    const statusCode = error.statusCode ? Number(error.statusCode) : 500;

    return {
      success: false,
      statusCode,
      message: error?.message || "Database or service connection error",
      code: ApiErrorCode.DATABASE_ERROR, // ya ApiErrorCode.EXTERNAL_SERVICE_ERROR
      errors: error?.errors || [],
      data: null,
      meta: error.meta ? error.meta : null,
      ...(includeStack ? { stack: error.stack } : {}),
    };
  }

  // 👇 generic fallback
  const statusCode =
    Number.isInteger(error?.statusCode) && error.statusCode >= 400
      ? error.statusCode
      : 500;

  const safeMessage =
    env === "production" && statusCode >= 500
      ? "Internal Server Error"
      : error?.message || "Internal Server Error";

  return {
    success: false,
    statusCode,
    message: safeMessage,
    code: error?.code || ApiErrorCode.INTERNAL_SERVER_ERROR, // enum se
    errors: error?.errors || [],
    data: null,
    meta: error?.meta ?? null,
    ...(includeStack ? { stack: error?.stack } : {}),
  };
}