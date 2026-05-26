export const serviceAuthFastify = async (req, reply) => {
  const userId = req.headers["x-user-id"];
  const role = req.headers["x-user-role"];
  const internalSecret = req.headers["x-internal-secret"];

  // 🔐 block direct access
  if (internalSecret !== process.env.INTERNAL_SECRET) {
    return reply.code(403).send({
      message: "Forbidden (Direct access blocked)",
    });
  }

  if (!userId) {
    return reply.code(401).send({
      message: "Unauthorized",
    });
  }

  // attach user
  req.user = {
    userId,
    role,
  };
};