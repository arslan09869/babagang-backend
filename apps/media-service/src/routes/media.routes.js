import { serviceAuthFastify } from "@packages/auth";
import { uploadMedia, getMedia, deleteMedia, listMedia } from "../controllers/media.controller.js";
import { uploadMediaSchema, getMediaSchema, deleteMediaSchema, listMediaSchema } from "../schemas/media.schema.js";

export default async function mediaRoutes(fastify) {
  fastify.addHook("preHandler", serviceAuthFastify);

  fastify.post("/upload", { schema: uploadMediaSchema, handler: uploadMedia });
  fastify.get("/",        { schema: listMediaSchema,   handler: listMedia });
  fastify.get("/:id",     { schema: getMediaSchema,    handler: getMedia });
  fastify.delete("/:id",  { schema: deleteMediaSchema, handler: deleteMedia });
}