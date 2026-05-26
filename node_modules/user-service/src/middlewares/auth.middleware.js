import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/apiError.js";
import { serviceAuthExpress, verifyToken } from "@packages/auth";
import config from "../config/config.js";
import pool from "../utils/postgres.js";

// export const authMiddleware = asyncHandler(async (req, res, next) => {
//   const token = req.cookies?.accessToken;

//   if (!token) {
//     throw new ApiError(401, "Access token missing or invalid");
//   }

//   try {
//     const payload = verifyToken(token, {
//       secret: config.accessToken.secret,
//     });

//     console.log("AUTH USER:", payload);

//     req.userId = payload.userId;
//     req.user = payload;

//     next();
//   } catch (error) {
//     throw new ApiError(401, "Unauthorized");
//   }
// });

export const authMiddleware = serviceAuthExpress;

export const requireRole =
  (...roles) =>
    (req, _res, next) => {
      if (!req.user) {
        return next(new ApiError(401, "Unauthorized"));
      }
      if (!roles.includes(req.user.role)) {
        return next(new ApiError(403, "Insufficient permissions"));
      }
      next();
    };

// ─── Check Ban Status (live DB check for sensitive routes) ───────────────────

export const checkBanned = async (req, _res, next) => {
  try {
    const result = await pool.query(
      "SELECT is_banned FROM users WHERE id = $1",
      [req.user.userId],
    );
    if (result.rows.length === 0 || result.rows[0].is_banned) {
      return next(new ApiError(403, "Your account has been suspended"));
    }
    next();
  } catch (err) {
    next(err);
  }
};
