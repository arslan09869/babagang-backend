// apps/story-service/src/middlewares/upload.middleware.js
import { ApiError } from "@packages/common";

const ALLOWED_MIME = new Set([
  "image/jpeg", "image/png", "image/webp", "image/gif",
  "video/mp4", "video/quicktime", "video/webm",
]);

const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB

export async function uploadMiddleware(req, reply) {
  if (!req.isMultipart()) return;

  console.log("isMultipart:", req.isMultipart());

  const uploadToCloudinary = req.server.uploadToCloudinary;
  const fields = {};
  let uploadedFile = null;

  const parts = req.parts({ limits: { fileSize: MAX_FILE_SIZE, files: 1 } });

  for await (const part of parts) {
     console.log("PART:", part.type, part.fieldname);
    if (part.type === "file") {
      if (!ALLOWED_MIME.has(part.mimetype)) {
        throw ApiError.badRequest(`File type ${part.mimetype} not allowed for stories`);
      }

      const chunks = [];
      for await (const chunk of part.file) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);

      if (buffer.length === 0) throw ApiError.badRequest("Empty file");
      if (buffer.length > MAX_FILE_SIZE) throw ApiError.badRequest("File exceeds 50MB limit");

      const resourceType = part.mimetype.startsWith("video") ? "video" : "image";

      const result = await uploadToCloudinary(buffer, {
        resource_type: resourceType,
        // Stories auto-expire from cloudinary too (optional)
        // invalidate: true,
      });

      uploadedFile = {
        url: result.secure_url,
        publicId: result.public_id,
        resourceType,
        width: result.width || null,
        height: result.height || null,
        durationSecs: result.duration ? Math.round(result.duration) : null,
        sizeBytes: buffer.length,
        mimeType: part.mimetype,
      };
    } else {
      fields[part.fieldname] = part.value;
    }
  }

  req.body = fields;
  req.uploadedFile = uploadedFile;
}