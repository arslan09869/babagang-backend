// apps/story-service/src/controllers/story.controller.js
import { ApiError, ApiResponse } from "@packages/common";
import { publishEvent, EXCHANGES, ROUTING_KEYS } from "@packages/rabbitmq";

// ─── POST /stories ───────────────────────────────────────────
export const createStory = async (req, reply) => {
  const db = req.server.db;
  const redis = req.server.redis;
  const userId = req.user.userId;

  const { caption, visibility = "friends" } = req.body ?? {};
  const file = req.uploadedFile;

  console.log("Received request to create story with caption:", caption);
  console.log("Received file at story-service:", file);

  if (!file) throw ApiError.badRequest("Story must have a media file");

  // Store media metadata in media table (story-service owns its media ref)
  // mediaId here = cloudinary publicId (cross-service media-service call would go here in prod)
  const { rows: [story] } = await db.query(
    `INSERT INTO stories (user_id, media_id, caption, visibility)
     VALUES ($1, $2, $3, $4)
     RETURNING id, user_id, media_id, caption, visibility, created_at, expires_at`,
    [userId, file.publicId, caption?.trim() || null, visibility]
  );

  // Cache story with TTL = 24 hours (matches DB expires_at)
  const cacheKey = `story:${story.id}`;
  await redis.set(cacheKey, JSON.stringify({
    ...story,
    mediaUrl: file.url,
    mediaType: file.resourceType
  }), {
    EX: 86400
  });

  // Invalidate user's story list cache
  await redis.del(`stories:user:${userId}`);

  // Publish event → notification service will fan-out to followers
  publishEvent(EXCHANGES.STORIES, ROUTING_KEYS.STORY_CREATED, {
    storyId: story.id,
    userId: story.user_id,
    mediaId: story.media_id,
    visibility: story.visibility,
    expiresAt: story.expires_at,
  }).catch((err) => req.log.error(err, "Failed to publish story.created"));

  return reply.status(201).send(
    new ApiResponse({
      statusCode: 201,
      message: "Story created",
      data: {
        ...story,
        mediaUrl: file.url,
        mediaType: file.resourceType,
        viewCount: 0,
        viewedByMe: false,
      },
    })
  );
};

// ─── GET /stories ────────────────────────────────────────────
export const listStories = async (req, reply) => {
  const db = req.server.db;
  const redis = req.server.redis;
  const userId = req.user.userId;

  // friendIds: comma-separated string from query
  const rawFriendIds = req.query.friendIds ?? "";
  const friendIds = rawFriendIds
    ? rawFriendIds.split(",").map(id => id.trim()).filter(Boolean)
    : [];

  const viewerIds = [userId, ...friendIds];

  // Try cache first (own stories only cached; mixed queries hit DB)
  const cacheKey = `stories:user:${userId}`;
  if (!friendIds.length) {
    const cached = await redis.get(cacheKey);
    req.server.log.debug(`Cache ${cached ? "hit" : "miss"} for key: ${cacheKey}`);
    if (cached) {
      return reply.send(new ApiResponse({ data: JSON.parse(cached) }));
    }
  }

  const { rows } = await db.query(
    `SELECT
       s.id,
       s.user_id,
       s.media_id,
       s.caption,
       s.visibility,
       s.created_at,
       s.expires_at,
       COUNT(sv.viewer_id)                    AS view_count,
       BOOL_OR(sv.viewer_id = $2::uuid)       AS viewed_by_me
     FROM stories s
     LEFT JOIN story_views sv ON sv.story_id = s.id
     WHERE s.user_id = ANY($1::uuid[])
       AND s.expires_at > NOW()
       AND (
         s.visibility = 'public'
         OR (s.visibility = 'friends' AND s.user_id != $2::uuid)
         OR (s.user_id = $2::uuid)
       )
     GROUP BY s.id
     ORDER BY s.user_id, s.created_at DESC`,
    [viewerIds, userId]
  );

  // Cache own stories for 60 seconds
  if (!friendIds.length) {
    await redis.set(
      cacheKey,
      JSON.stringify(rows),
      {
        EX: 3600
      }
    );
  }

  return reply.send(new ApiResponse({ data: rows }));
};

// ─── GET /stories/:id ────────────────────────────────────────
export const getStory = async (req, reply) => {
  const db = req.server.db;
  const redis = req.server.redis;
  const userId = req.user.userId;
  const { id } = req.params;

  // Cache check
  const cacheKey = `story:${id}`;
  const cached = await redis.get(cacheKey);
  let story = cached ? JSON.parse(cached) : null;

  if (!story) {
    const { rows: [row] } = await db.query(
      `SELECT id, user_id, media_id, caption, visibility, created_at, expires_at
       FROM stories WHERE id = $1 AND expires_at > NOW()`,
      [id]
    );
    if (!row) throw ApiError.notFound("Story not found or expired");
    story = row;
  }

  // Visibility check
  if (story.visibility === "only_me" && story.user_id !== userId) {
    throw ApiError.forbidden("You cannot view this story");
  }

  // Record view — only if viewer != owner
  if (story.user_id !== userId) {
    await db.query(
      `INSERT INTO story_views (story_id, viewer_id)
       VALUES ($1, $2)
       ON CONFLICT (story_id, viewer_id) DO NOTHING`,
      [id, userId]
    );

    // Publish story_viewed event
    publishEvent(EXCHANGES.STORIES, ROUTING_KEYS.STORY_VIEWED, {
      storyId: id,
      viewerId: userId,
      ownerId: story.user_id,
      viewedAt: new Date().toISOString(),
    }).catch((err) => req.log.error(err, "Failed to publish story.viewed"));
  }

  // Get view count
  const { rows: [{ count }] } = await db.query(
    "SELECT COUNT(*) AS count FROM story_views WHERE story_id = $1",
    [id]
  );

  // Has current user viewed?
  const { rows: [viewedRow] } = await db.query(
    "SELECT viewer_id FROM story_views WHERE story_id = $1 AND viewer_id = $2",
    [id, userId]
  );

  return reply.send(
    new ApiResponse({
      data: {
        ...story,
        viewCount: Number(count),
        viewedByMe: !!viewedRow,
      },
    })
  );
};

// ─── DELETE /stories/:id ─────────────────────────────────────
export const deleteStory = async (req, reply) => {
  const db = req.server.db;
  const redis = req.server.redis;
  const userId = req.user.userId;
  const { id } = req.params;

  const { rows: [story] } = await db.query(
    "SELECT id, user_id, media_id FROM stories WHERE id = $1",
    [id]
  );
  if (!story) throw ApiError.notFound("Story not found");
  if (story.user_id !== userId) throw ApiError.forbidden("Cannot delete another user's story");

  // Hard delete (story expires anyway — no need for soft delete)
  await db.query("DELETE FROM stories WHERE id = $1", [id]);

  // Delete from cloudinary (async — don't block response)
  req.server.cloudinary.uploader
    .destroy(story.media_id, { resource_type: "image" })
    .catch((err) => req.log.warn(err, "Cloudinary delete failed (non-critical)"));

  // Invalidate caches
  await redis.del(`story:${id}`);
  await redis.del(`stories:user:${userId}`);

  return reply.send(new ApiResponse({ message: "Story deleted", data: null }));
};

// ─── GET /stories/:id/viewers ────────────────────────────────
export const getStoryViewers = async (req, reply) => {
  const db = req.server.db;
  const userId = req.user.userId;
  const { id } = req.params;
  const { page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;

  const { rows: [story] } = await db.query(
    "SELECT id, user_id FROM stories WHERE id = $1",
    [id]
  );
  console.log("rows:", story);
  console.log("first row:", story.id);
  console.log("types:", typeof story?.id);
  if (!story) throw ApiError.notFound("Story not found");
  if (story.user_id !== userId) {
    throw ApiError.forbidden("Only story owner can see viewers");
  }

  const { rows } = await db.query(
    `SELECT viewer_id, viewed_at
     FROM story_views
     WHERE story_id = $1
     ORDER BY viewed_at DESC
     LIMIT $2 OFFSET $3`,
    [id, limit, offset]
  );

  const { rows: [{ total }] } = await db.query(
    "SELECT COUNT(*) AS total FROM story_views WHERE story_id = $1",
    [id]
  );

  return reply.send(
    new ApiResponse({
      data: rows,
      meta: {
        total: Number(total),
        page,
        limit,
        pages: Math.ceil(Number(total) / limit),
      },
    })
  );
};