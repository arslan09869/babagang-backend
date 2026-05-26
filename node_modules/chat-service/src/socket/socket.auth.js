// apps/chat-service/src/socket/socket.auth.js
import jwt from "jsonwebtoken";

// Socket.IO middleware — runs on every new connection handshake
export function socketAuth(accessTokenSecret) {
  return (socket, next) => {
    try {
      // Client: io(url, { auth: { token: "Bearer xxx" } })
      const raw =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization;

      if (!raw) return next(new Error("UNAUTHORIZED: No token provided"));

      const token = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
      const decoded = jwt.verify(token, accessTokenSecret);

      socket.userId = String(decoded.userId);
      socket.role   = decoded.role || "user";

      next();
    } catch (err) {
      next(new Error("UNAUTHORIZED: " + err.message));
    }
  };
}