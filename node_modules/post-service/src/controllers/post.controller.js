// apps/post-service/src/controllers/post.controller.js
import { ApiError, ApiResponse } from "@packages/common";
import { publishEvent, EXCHANGES, ROUTING_KEYS } from "@packages/rabbitmq";

const POST_WITH_MEDIA_SQL = `
  SELECT
    p.id, p.user_id, p.content, p.visibility,
    p.is_deleted, p.created_at, p.updated_at,
    COALESCE(
      json_agg(
        json_build_object(
          'id',         pm.id,
          'mediaId',    pm.media_id,
          'orderIndex', pm.order_index
        ) ORDER BY pm.order_index
      ) FILTER (WHERE pm.id IS NOT NULL),
      '[]'
    ) AS media
  FROM posts p
  LEFT JOIN post_media pm ON pm.post_id = p.id
  WHERE p.id = $1 AND p.is_deleted = false
  GROUP BY p.id
`;

export const createPost = async (req, reply) => {
  const db = req.server.db;
  const userId = req.user.userId;
  const { content, visibility = "friends" } = req.body ?? {};
  const files = req.uploadedFiles ?? [];

  if (!content?.trim() && files.length === 0) {
    throw ApiError.badRequest("Post must have content or at least one media file");
  }

  const client = await db.connect();
  try {
    await client.query("BEGIN");

    const { rows: [post] } = await client.query(
      `INSERT INTO posts (user_id, content, visibility)
       VALUES ($1, $2, $3)
       RETURNING id, user_id, content, visibility, is_deleted, created_at, updated_at`,
      [userId, content?.trim() || null, visibility]
    );

    const mediaRows = [];
    for (let i = 0; i < files.length; i++) {
      const { rows: [media] } = await client.query(
        `INSERT INTO post_media (post_id, media_id, order_index)
         VALUES ($1, $2, $3)
         RETURNING id, media_id, order_index`,
        [post.id, files[i].mediaId, i]
      );
      mediaRows.push({ ...media, url: files[i].url });
    }

    await client.query("COMMIT");

    // Publish to notification service
    publishEvent(EXCHANGES.POSTS, ROUTING_KEYS.POST_CREATED, {
      postId: post.id,
      userId: post.user_id,
      visibility: post.visibility,
      createdAt: post.created_at,
    }).catch((err) => req.log.error(err, "Failed to publish post.created"));

    return reply.status(201).send(
      new ApiResponse({
        statusCode: 201,
        message: "Post created",
        data: { ...post, media: mediaRows },
      })
    );
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
};

export const getPost = async (req, reply) => {
  const db = req.server.db;
  const userId = req.user.userId;
  const { id } = req.params;

  const { rows } = await db.query(POST_WITH_MEDIA_SQL, [id]);
  if (!rows.length) throw ApiError.notFound("Post not found");

  const post = rows[0];
  if (post.visibility === "only_me" && post.user_id !== userId) {
    throw ApiError.forbidden("You cannot view this post");
  }

  return reply.send(new ApiResponse({ data: post }));
};

export const listPosts = async (req, reply) => {
  const db = req.server.db;
  const userId = req.user.userId;
  const { page = 1, limit = 10, visibility } = req.query;
  const offset = (page - 1) * limit;

  const conditions = ["p.user_id = $1", "p.is_deleted = false"];
  const params = [userId];

  if (visibility) {
    params.push(visibility);
    conditions.push(`p.visibility = $${params.length}`);
  }

  const where = conditions.join(" AND ");

  const { rows: [{ total }] } = await db.query(
    `SELECT COUNT(*)::int AS total FROM posts p WHERE ${where}`,
    params
  );

  params.push(limit, offset);
  const { rows: posts } = await db.query(
    `SELECT
       p.id, p.user_id, p.content, p.visibility,
       p.is_deleted, p.created_at, p.updated_at,
       COALESCE(
         json_agg(
           json_build_object('id', pm.id, 'mediaId', pm.media_id, 'orderIndex', pm.order_index)
           ORDER BY pm.order_index
         ) FILTER (WHERE pm.id IS NOT NULL), '[]'
       ) AS media
     FROM posts p
     LEFT JOIN post_media pm ON pm.post_id = p.id
     WHERE ${where}
     GROUP BY p.id
     ORDER BY p.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return reply.send(
    new ApiResponse({
      data: posts,
      meta: {
        total,
        page,
        limit,
        pages: Math.ceil(total / limit),
      },
    })
  );
};

export const updatePost = async (req, reply) => {
  const db = req.server.db;
  const userId = req.user.userId;
  const { id } = req.params;
  const { content, visibility } = req.body;

  const { rows } = await db.query(
    "SELECT id, user_id FROM posts WHERE id = $1 AND is_deleted = false",
    [id]
  );
  if (!rows.length) throw ApiError.notFound("Post not found");
  if (rows[0].user_id !== userId) throw ApiError.forbidden("Cannot edit another user's post");

  const { rows: [updated] } = await db.query(
    `UPDATE posts
     SET content    = COALESCE($1, content),
         visibility = COALESCE($2, visibility)
     WHERE id = $3
     RETURNING id, user_id, content, visibility, is_deleted, created_at, updated_at`,
    [content ?? null, visibility ?? null, id]
  );

  return reply.send(new ApiResponse({ message: "Post updated", data: updated }));
};

export const deletePost = async (req, reply) => {
  const db = req.server.db;
  const userId = req.user.userId;
  const { id } = req.params;

  const { rows } = await db.query(
    "SELECT id, user_id FROM posts WHERE id = $1 AND is_deleted = false",
    [id]
  );
  if (!rows.length) throw ApiError.notFound("Post not found");
  if (rows[0].user_id !== userId) throw ApiError.forbidden("Cannot delete another user's post");

  await db.query("UPDATE posts SET is_deleted = true WHERE id = $1", [id]);
  await req.server.redis.del(`post:${id}`);

  return reply.send(new ApiResponse({ message: "Post deleted", data: null }));
};