import { serviceAuthFastify } from "@packages/auth";

import {
  createPost, getPost, listPosts, updatePost, deletePost,
} from "../controllers/post.controller.js";
import { createComment, listComments, deleteComment } from "../controllers/comment.controller.js";
import { toggleReaction, getReactions }              from "../controllers/reaction.controller.js";
import { createShare }                               from "../controllers/share.controller.js";

import {
  createPostSchema, getPostSchema,
  listPostsSchema,  updatePostSchema, deletePostSchema,
} from "../schemas/post.schema.js";
import { createCommentSchema, listCommentsSchema, deleteCommentSchema } from "../schemas/comment.schema.js";
import { toggleReactionSchema, getReactionsSchema }                    from "../schemas/reaction.schema.js";
import { createShareSchema }                                           from "../schemas/share.schema.js";
import { uploadMiddleware } from "../middleware/upload.middleware.js";

export default async function postRoutes(fastify) {
  // All routes go through gateway auth — serviceAuthFastify validates x-internal-secret
  fastify.addHook("preHandler", serviceAuthFastify);

  // ── Posts ──────────────────────────────────────────────────
  fastify.post("/", {
    schema:     createPostSchema,
    preHandler: [serviceAuthFastify, uploadMiddleware],
    handler:    createPost,
  });

  fastify.get("/", {
    schema:  listPostsSchema,
    handler: listPosts,
  });

  fastify.get("/:id", {
    schema:  getPostSchema,
    handler: getPost,
  });

  fastify.patch("/:id", {
    schema:  updatePostSchema,
    handler: updatePost,
  });

  fastify.delete("/:id", {
    schema:  deletePostSchema,
    handler: deletePost,
  });

  // ── Comments ───────────────────────────────────────────────
  fastify.post("/:postId/comments", {
    schema:  createCommentSchema,
    handler: createComment,
  });

  fastify.get("/:postId/comments", {
    schema:  listCommentsSchema,
    handler: listComments,
  });

  fastify.delete("/:postId/comments/:commentId", {
    schema:  deleteCommentSchema,
    handler: deleteComment,
  });

  // ── Reactions ──────────────────────────────────────────────
  fastify.post("/reactions/:targetId", {
    schema:  toggleReactionSchema,
    handler: toggleReaction,
  });

  fastify.get("/reactions/:targetId", {
    schema:  getReactionsSchema,
    handler: getReactions,
  });

  // ── Shares ─────────────────────────────────────────────────
  fastify.post("/:postId/share", {
    schema:  createShareSchema,
    handler: createShare,
  });
}