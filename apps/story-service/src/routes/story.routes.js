// apps/story-service/src/routes/story.routes.js

import { serviceAuthFastify }   from "@packages/auth";
import { uploadMiddleware }     from "../middlewares/upload.middleware.js";
import {
  createStory, listStories,
  getStory,    deleteStory, getStoryViewers,
} from "../controllers/story.controller.js";
import {
  createStorySchema, listStoriesSchema,
  getStorySchema,    deleteStorySchema, getViewersSchema,
} from "../schemas/story.schema.js";

export default async function storyRoutes(fastify) {
  fastify.addHook("preHandler", serviceAuthFastify);

   /**
   * POST /stories
   * multipart/form-data: { file (required), caption?, visibility? }
   * Allowed: image/jpeg, image/png, image/webp, image/gif,
   *          video/mp4, video/quicktime, video/webm
   * Max: 50MB, 1 file per story
   * Story auto-expires after 24h (expires_at = NOW() + 24h in DB)
   * Uploads to Cloudinary → stores publicId as media_id
   * Caches story in Redis with 24h TTL
   * Publishes story.created to RabbitMQ
   */

  fastify.post("/", {
    schema:     createStorySchema,
    preHandler: [serviceAuthFastify, uploadMiddleware],
    handler:    createStory,
  });


  /**
   * GET /stories
   * Query: { friendIds?: comma-separated UUIDs }
   * Returns active (non-expired) stories of current user + friends
   * Includes view_count + viewed_by_me per story
   * Results cached 60s for own-only queries
   * visibility = "only_me" stories excluded from others' feeds
   */
  
  fastify.get("/", {
    schema:  listStoriesSchema,
    handler: listStories,
  });

  fastify.get("/:id", {
    schema:  getStorySchema,
    handler: getStory,
  });

  fastify.delete("/:id", {
    schema:  deleteStorySchema,
    handler: deleteStory,
  });

  fastify.get("/:id/viewers", {
    schema:  getViewersSchema,
    handler: getStoryViewers,
  });
}