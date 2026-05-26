// packages/common/src/not-found.js
import { ApiError } from "./api-error.js";

export const notFoundResponse = (entity = "Route") =>
  ApiError.notFound(`${entity} not found`);