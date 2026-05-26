// apps/media-service/src/controllers/media.controller.js
import { ApiError, ApiResponse } from "@packages/common";

const ALLOWED_MIME = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "video/mp4", "video/quicktime", "video/webm",
  "audio/mpeg", "audio/wav", "audio/ogg",
]);
const MAX_SIZE = 100 * 1024 * 1024;  // 100MB

function getMediaType(mimeType) {
  if (mimeType.startsWith("image")) return "image";
  if (mimeType.startsWith("video")) return "video";
  if (mimeType.startsWith("audio")) return "audio";
  return null;
}

// POST /media/upload
export const uploadMedia = async (req, reply) => {
  const db      = req.server.db;
  const userId  = req.user.userId;
  const upload  = req.server.uploadToCloudinary;

  if (!req.isMultipart()) throw ApiError.badRequest("Request must be multipart");

  const parts = req.parts({ limits: { fileSize: MAX_SIZE, files: 1 } });
  let uploaded = null;

  for await (const part of parts) {
    if (part.type !== "file") continue;

    if (!ALLOWED_MIME.has(part.mimetype)) {
      throw ApiError.badRequest(`File type ${part.mimetype} not allowed`);
    }

    const mediaType = getMediaType(part.mimetype);
    const chunks    = [];
    for await (const chunk of part.file) chunks.push(chunk);
    const buffer = Buffer.concat(chunks);

    if (buffer.length === 0) throw ApiError.badRequest("Empty file");

    const result = await upload(buffer, {
      folder:        `social-media/media/${mediaType}`,
      resource_type: mediaType === "image" ? "image" : mediaType === "video" ? "video" : "raw",
    });

    // Generate thumbnail for video
    let thumbnailUrl = null;
    if (mediaType === "video") {
      thumbnailUrl = result.secure_url.replace(/\.[^.]+$/, ".jpg").replace("/video/", "/image/");
    }

    uploaded = {
      mediaUrl:     result.secure_url,
      mediaType,
      thumbnailUrl,
      durationSecs: result.duration ? Math.round(result.duration) : null,
      sizeBytes:    buffer.length,
      mimeType:     part.mimetype,
      width:        result.width  || null,
      height:       result.height || null,
    };
  }

  if (!uploaded) throw ApiError.badRequest("No file provided");

  const { rows: [media] } = await db.query(
    `INSERT INTO media
       (owner_id, media_url, media_type, thumbnail_url, duration_secs,
        size_bytes, mime_type, width, height)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
     RETURNING id, owner_id, media_url, media_type, thumbnail_url,
               duration_secs, size_bytes, mime_type, width, height,
               is_deleted, created_at`,
    [
      userId, uploaded.mediaUrl, uploaded.mediaType, uploaded.thumbnailUrl,
      uploaded.durationSecs, uploaded.sizeBytes, uploaded.mimeType,
      uploaded.width, uploaded.height,
    ]
  );

  return reply.status(201).send(
    new ApiResponse({ statusCode: 201, message: "Media uploaded", data: media })
  );
};

// GET /media/:id
export const getMedia = async (req, reply) => {
  const db  = req.server.db;
  const { id } = req.params;

  const { rows: [media] } = await db.query(
    `SELECT id, owner_id, media_url, media_type, thumbnail_url,
            duration_secs, size_bytes, mime_type, width, height,
            is_deleted, created_at
     FROM media WHERE id = $1 AND is_deleted = false`,
    [id]
  );
  if (!media) throw ApiError.notFound("Media not found");

  return reply.send(new ApiResponse({ data: media }));
};

// DELETE /media/:id
export const deleteMedia = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { id } = req.params;

  const { rows: [media] } = await db.query(
    "SELECT id, owner_id FROM media WHERE id = $1 AND is_deleted = false",
    [id]
  );
  if (!media) throw ApiError.notFound("Media not found");
  if (media.owner_id !== userId) throw ApiError.forbidden("Cannot delete another user's media");

  // Soft delete in DB
  await db.query("UPDATE media SET is_deleted = true WHERE id = $1", [id]);

  // Optionally delete from Cloudinary (async)
  // req.server.cloudinary.uploader.destroy(publicId).catch(...)

  return reply.send(new ApiResponse({ message: "Media deleted", data: null }));
};

// GET /media
export const listMedia = async (req, reply) => {
  const db     = req.server.db;
  const userId = req.user.userId;
  const { type, page = 1, limit = 20 } = req.query;
  const offset = (page - 1) * limit;

  const params     = [userId, limit, offset];
  let typeFilter   = "";
  if (type) { params.push(type); typeFilter = `AND media_type = $${params.length}`; }

  const { rows } = await db.query(
    `SELECT id, owner_id, media_url, media_type, thumbnail_url,
            duration_secs, size_bytes, mime_type, width, height, created_at
     FROM media
     WHERE owner_id = $1 AND is_deleted = false ${typeFilter}
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    params
  );

  return reply.send(new ApiResponse({ data: rows }));
};

// ── GET /media/owner/:ownerId ────────────────────────────────
export const getMediaByOwner = async (req, reply) => {
  const db      = req.server.db;
  const { ownerId } = req.params;
  const { type, page = 1, limit = 20 } = req.query;
  const offset = (Number(page) - 1) * Number(limit);

  const params    = [ownerId, Number(limit), offset];
  let typeFilter  = "";
  if (type) {
    params.push(type);
    typeFilter = `AND media_type = $${params.length}`;
  }

  const { rows } = await db.query(
    `SELECT
       id, owner_id, media_url, media_type, thumbnail_url,
       duration_secs, size_bytes, mime_type, width, height, created_at
     FROM media
     WHERE owner_id = $1
       AND is_deleted = false
       ${typeFilter}
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    params
  );

  return reply.send(new ApiResponse({ data: rows }));
};
