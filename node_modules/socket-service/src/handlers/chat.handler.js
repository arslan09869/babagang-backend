// apps/socket-service/src/handlers/chat.handler.js
import { getIO } from "../socket/socket.server.js";

// socket.emit.broadcast → sab connected clients ko emit
export function handleBroadcastEmit(payload) {
  const { event, data } = payload;

  if (!event) {
    console.warn("[chat.handler] Invalid payload — event missing");
    return;
  }

  const io = getIO();

  io.emit(event, data);

  console.log(`[socket-service] Broadcast '${event}' to all clients`);
}