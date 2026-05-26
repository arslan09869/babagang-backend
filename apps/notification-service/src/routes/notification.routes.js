// apps/notification-service/src/routes/notification.routes.js
import { serviceAuthFastify } from "@packages/auth";
import {
  listNotifications, markRead, markAllRead, deleteNotification,
} from "../controllers/notification.controller.js";

export default async function notificationRoutes(fastify) {
  fastify.addHook("preHandler", serviceAuthFastify);

  fastify.get("/",                    { handler: listNotifications });
  fastify.patch("/:id/read",          { handler: markRead });
  fastify.patch("/read-all",          { handler: markAllRead });
  fastify.delete("/:id",              { handler: deleteNotification });
}