// apps/socket-service/src/handlers/notification.handler.js
import { getIO } from "../socket/socket.server.js";

// socket.emit.user → specific user ko emit
export function handleUserEmit(payload) {
  const { userId, event, data } = payload;

  if (!userId || !event) {
    console.warn("[notification.handler] Invalid payload — userId or event missing");
    return;
  }

  const io = getIO();

  // user:${userId} room me emit karo
  io.to(`user:${userId}`).emit(event, data);

  console.log(`[socket-service] Emitted '${event}' to user:${userId}`);
}