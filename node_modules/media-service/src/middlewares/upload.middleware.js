// apps/media-service/src/middlewares/upload.middleware.js

import { ApiError } from "@packages/common";

const ALLOWED_MIME = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "video/mp4", "video/quicktime",
]);
const MAX_FILE_SIZE = 50 * 1024 * 1024;  // 50 MB
const MAX_FILES     = 10;

// Fastify preHandler — processes multipart before controller
export async function uploadMiddleware(req, reply) {
  // JSON-only request — skip
  if (!req.isMultipart()) return;

  const cloudinary = req.server.uploadToCloudinary;
  const uploadedFiles = [];
  const fields        = {};

  const parts = req.parts({ limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES } });

  for await (const part of parts) {
    if (part.type === "file") {
      if (!ALLOWED_MIME.has(part.mimetype)) {
        throw ApiError.badRequest(`File type ${part.mimetype} not allowed`);
      }

      // Read buffer (memory-safe for reasonable sizes)
      const chunks = [];
      for await (const chunk of part.file) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);

      if (buffer.length > MAX_FILE_SIZE) {
        throw ApiError.badRequest("File exceeds 50 MB limit");
      }

      const result = await cloudinary(buffer, {
        resource_type: part.mimetype.startsWith("video") ? "video" : "image",
      });

      // mediaId stored in post_media — real ID from media-service would come here
      // For now using cloudinary public_id as mediaId
      uploadedFiles.push({
        mediaId:  result.public_id,
        url:      result.secure_url,
        format:   result.format,
        width:    result.width,
        height:   result.height,
      });

    } else {
      // Regular field
      fields[part.fieldname] = part.value;
    }
  }

  // Attach to request for controller
  req.body          = fields;
  req.uploadedFiles = uploadedFiles;
}