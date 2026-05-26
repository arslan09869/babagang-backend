// apps/socket-service/src/handlers/post.handler.js
import { getIO } from "../socket/socket.server.js";

// socket.emit.room → specific room ko emit
export function handleRoomEmit(payload) {
  const { room, event, data } = payload;

  if (!room || !event) {
    console.warn("[post.handler] Invalid payload — room or event missing");
    return;
  }

  const io = getIO();

  io.to(room).emit(event, data);

  console.log(`[socket-service] Emitted '${event}' to room '${room}'`);
}