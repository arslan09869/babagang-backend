// apps/post-service/src/plugins/cloudinary.plugin.js

import fp from "fastify-plugin";
import { v2 as cloudinary } from "cloudinary";
import config from "../config/config.js";

async function cloudinaryPlugin(fastify) {
    const { cloudName, apiKey, apiSecret, url } = config.cloudinary;

    cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret,
        secure: true,
    });

    try {
        await cloudinary.api.ping();
        fastify.log.info("[post-service] Cloudinary connected");
    } catch (err) {
        fastify.log.error("[post-service] Cloudinary connection failed", err);
        process.exit(1);
    }

    fastify.decorate("cloudinary", cloudinary);

    // Helper: upload buffer directly (no temp files)
    fastify.decorate("uploadToCloudinary", async (buffer, options = {}) => {
        return new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                {
                    folder: "social-media/posts",
                    resource_type: "auto",        // image + video both
                    transformation: [{ quality: "auto", fetch_format: "auto" }],
                    ...options,
                },
                (error, result) => {
                    if (error) return reject(error);
                    resolve(result);
                }
            );
            stream.end(buffer);
        });
    });
}

export default fp(cloudinaryPlugin, { name: "cloudinary-plugin"});