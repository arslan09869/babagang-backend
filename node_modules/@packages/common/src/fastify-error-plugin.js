// packages/common/src/fastify-error-plugin.js
import fp from "fastify-plugin";
import { normalizeError } from "./normalize-error.js";
import { ApiErrorCode } from "./error-codes.js";


async function fastifyErrorPlugin(fastify, opts = {}) {
  const env = opts.env || process.env.NODE_ENV || "development";

  fastify.setErrorHandler((error, request, reply) => {
    request.log.error(
      {
        err: error,
        method: request.method,
        url: request.url,
      },
      "Unhandled request error"
    );

    const payload = normalizeError(error, { env });
    return reply.status(payload.statusCode).send(payload);
  });

  fastify.setNotFoundHandler((request, reply) => {
    const payload = {
      success: false,
      statusCode: 404,
      message: `Route ${request.method} ${request.url} not found`,
      code: ApiErrorCode.ROUTE_NOT_FOUND,
      errors: [],
      data: null,
      meta: null,
    };

    return reply.status(404).send(payload);
  });
}

export default fp(fastifyErrorPlugin);