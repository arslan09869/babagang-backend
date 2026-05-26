// packages/common/src/api-error.js
import { ApiErrorCode } from "./error-codes.js";

export class ApiError extends Error {
  constructor({
    statusCode = 500,
    message = "Internal Server Error",
    code = ApiErrorCode.INTERNAL_SERVER_ERROR,
    errors = [],
    isOperational = true,
    meta = null,
  } = {}) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.success = false;
    this.errors = Array.isArray(errors) ? errors : [errors];
    this.isOperational = isOperational;
    this.meta = meta;

    Error.captureStackTrace?.(this, this.constructor);
  }

  static badRequest(message = "Bad Request", errors = [], meta = null) {
    return new ApiError({
      statusCode: 400,
      message,
      code: ApiErrorCode.BAD_REQUEST,
      errors,
      meta,
    });
  }

  static unauthorized(message = "Unauthorized", errors = [], meta = null) {
    return new ApiError({
      statusCode: 401,
      message,
      code: ApiErrorCode.UNAUTHORIZED,
      errors,
      meta,
    });
  }

  static forbidden(message = "Forbidden", errors = [], meta = null) {
    return new ApiError({
      statusCode: 403,
      message,
      code: ApiErrorCode.FORBIDDEN,
      errors,
      meta,
    });
  }

  static notFound(message = "Resource not found", errors = [], meta = null) {
    return new ApiError({
      statusCode: 404,
      message,
      code: ApiErrorCode.NOT_FOUND,
      errors,
      meta,
    });
  }

  static conflict(message = "Conflict", errors = [], meta = null) {
    return new ApiError({
      statusCode: 409,
      message,
      code: ApiErrorCode.CONFLICT,
      errors,
      meta,
    });
  }

  static unprocessable(message = "Unprocessable Entity", errors = [], meta = null) {
    return new ApiError({
      statusCode: 422,
      message,
      code: ApiErrorCode.UNPROCESSABLE_ENTITY,
      errors,
      meta,
    });
  }

  static internal(message = "Internal Server Error", errors = [], meta = null) {
    return new ApiError({
      statusCode: 500,
      message,
      code: ApiErrorCode.INTERNAL_SERVER_ERROR,
      errors,
      meta,
      isOperational: false,
    });
  }
}