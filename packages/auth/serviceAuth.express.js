export const serviceAuthExpress = (req, res, next) => {
    const userId = req.headers["x-user-id"];
    const role = req.headers["x-user-role"];
    const internalSecret = req.headers["x-internal-secret"];

    if (internalSecret !== process.env.INTERNAL_SECRET) {
        return res.status(403).json({ message: "Forbidden (Direct access blocked)" });
    }

    if (!userId) {
        return res.status(401).json({ message: "Unauthorized" });
    }

    req.userId = userId;
    req.user = {
        userId,
        role,
    };

    next();
};