import { Router } from "express";
import {
  authMiddleware,
  requireRole,
  checkBanned,
} from "../middlewares/auth.middleware.js";

// Controllers
import {
  register,
  login,
  refresh,
  logout,
  getMe,
} from "../controllers/auth.controller.js";

import {
  getProfile,
  updateProfile,
  searchUsers,
} from "../controllers/profile.controller.js";

import {
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  cancelFriendRequest,
  unfriend,
  listFriends,
  listPendingRequests,
  listSentRequests,
  getFriendshipStatus,
  getMutualFriends,
} from "../controllers/friendship.controller.js";

import {
  blockUser,
  unblockUser,
  listBlocked,
  checkBlock,
} from "../controllers/block.controller.js";

import {
  listUsers,
  getUserById,
  banUser,
  unbanUser,
  changeRole,
  setVerified,
  deleteUser,
  getStats,
} from "../controllers/admin.controller.js";

// ─── Shorthand Middleware Combos ──────────────────────────────────────────────

const auth = [authMiddleware, checkBanned];
const adminOnly = [authMiddleware, requireRole("admin")];
const modOrAdmin = [authMiddleware, requireRole("admin", "moderator")];

// ─── Auth Routes ──────────────────────────────────────────────────────────────

const authRouter = Router();

/**
 * @route  POST /api/auth/register
 * @desc   Register a new user (creates user + empty profile atomically)
 * @access Public
 */
authRouter.post("/register", register);

/**
 * @route  POST /api/auth/login
 * @desc   Login; sets httpOnly access + refresh cookies, returns access token
 * @access Public
 */
authRouter.post("/login", login);

/**
 * @route  POST /api/auth/refresh
 * @desc   Rotate refresh token and issue a new access token
 * @access Public (uses refresh cookie)
 */
authRouter.post("/refresh", refresh);

/**
 * @route  POST /api/auth/logout
 * @desc   Clear cookies and invalidate refresh token in Redis
 * @access Public (tolerant of expired tokens)
 */
authRouter.post("/logout", logout);

/**
 * @route  GET /api/auth/me
 * @desc   Get the currently authenticated user (with profile)
 * @access Private
 */
authRouter.get("/me", ...auth, getMe);

// ─── Profile Routes ───────────────────────────────────────────────────────────

const profileRouter = Router();

/**
 * @route  GET /api/users/search?q=&page=&limit=
 * @desc   Search users by username or full name
 * @access Private
 */
profileRouter.get("/search", ...auth, searchUsers);

/**
 * @route  GET /api/users/:username
 * @desc   Get any public (non-banned) user's profile
 * @access Private
 */
profileRouter.get("/:username", ...auth, getProfile);

/**
 * @route  PATCH /api/users/profile
 * @desc   Update the authenticated user's own profile
 * @access Private
 */
profileRouter.patch("/profile", ...auth, updateProfile);

// ─── Friendship Routes ────────────────────────────────────────────────────────

const friendshipRouter = Router();

/**
 * @route  GET /api/friends
 * @desc   List accepted friends of the current user
 * @access Private
 */
friendshipRouter.get("/", ...auth, listFriends);

/**
 * @route  GET /api/friends/requests/pending
 * @desc   List incoming (received) friend requests
 * @access Private
 */
friendshipRouter.get("/requests/pending", ...auth, listPendingRequests);

/**
 * @route  GET /api/friends/requests/sent
 * @desc   List outgoing (sent) friend requests
 * @access Private
 */
friendshipRouter.get("/requests/sent", ...auth, listSentRequests);

/**
 * @route  POST /api/friends/request/:targetUserId
 * @desc   Send a friend request to another user
 * @access Private
 */
friendshipRouter.post("/request/:targetUserId", ...auth, sendFriendRequest);

/**
 * @route  PATCH /api/friends/accept/:friendshipId
 * @desc   Accept a pending friend request (must be the receiver)
 * @access Private
 */
friendshipRouter.patch("/accept/:friendshipId", ...auth, acceptFriendRequest);

/**
 * @route  PATCH /api/friends/reject/:friendshipId
 * @desc   Reject a pending friend request (must be the receiver)
 * @access Private
 */
friendshipRouter.patch("/reject/:friendshipId", ...auth, rejectFriendRequest);

/**
 * @route  DELETE /api/friends/cancel/:friendshipId
 * @desc   Cancel (withdraw) a pending request you sent
 * @access Private
 */
friendshipRouter.delete("/cancel/:friendshipId", ...auth, cancelFriendRequest);

/**
 * @route  DELETE /api/friends/unfriend/:targetUserId
 * @desc   Remove an accepted friendship
 * @access Private
 */
friendshipRouter.delete("/unfriend/:targetUserId", ...auth, unfriend);

/**
 * @route  GET /api/friends/status/:targetUserId
 * @desc   Get the friendship status between current user and target
 * @access Private
 */
friendshipRouter.get("/status/:targetUserId", ...auth, getFriendshipStatus);

/**
 * @route  GET /api/friends/mutual/:targetUserId
 * @desc   List mutual friends between current user and target
 * @access Private
 */
friendshipRouter.get("/mutual/:targetUserId", ...auth, getMutualFriends);

// ─── Block Routes ─────────────────────────────────────────────────────────────

const blockRouter = Router();

/**
 * @route  GET /api/blocks
 * @desc   List all users blocked by the current user
 * @access Private
 */
blockRouter.get("/", ...auth, listBlocked);

/**
 * @route  POST /api/blocks/:targetUserId
 * @desc   Block a user (also removes any existing friendship)
 * @access Private
 */
blockRouter.post("/:targetUserId", ...auth, blockUser);

/**
 * @route  DELETE /api/blocks/:targetUserId
 * @desc   Unblock a user
 * @access Private
 */
blockRouter.delete("/:targetUserId", ...auth, unblockUser);

/**
 * @route  GET /api/blocks/check/:targetUserId
 * @desc   Check block status in both directions between current user and target
 * @access Private
 */
blockRouter.get("/check/:targetUserId", ...auth, checkBlock);

// ─── Admin Routes ─────────────────────────────────────────────────────────────

const adminRouter = Router();

/**
 * @route  GET /api/admin/stats
 * @desc   Platform-wide user and friendship statistics
 * @access Admin
 */
adminRouter.get("/stats", ...adminOnly, getStats);

/**
 * @route  GET /api/admin/users
 * @desc   List all users (paginated) with optional role/is_banned filters
 * @access Admin, Moderator
 */
adminRouter.get("/users", ...modOrAdmin, listUsers);

/**
 * @route  GET /api/admin/users/:userId
 * @desc   Get full details for a specific user
 * @access Admin, Moderator
 */
adminRouter.get("/users/:userId", ...modOrAdmin, getUserById);

/**
 * @route  PATCH /api/admin/users/:userId/ban
 * @desc   Ban a user and invalidate their session
 * @access Admin, Moderator
 */
adminRouter.patch("/users/:userId/ban", ...modOrAdmin, banUser);

/**
 * @route  PATCH /api/admin/users/:userId/unban
 * @desc   Unban a user
 * @access Admin, Moderator
 */
adminRouter.patch("/users/:userId/unban", ...modOrAdmin, unbanUser);

/**
 * @route  PATCH /api/admin/users/:userId/role
 * @desc   Change a user's role (user / moderator / admin)
 * @access Admin only
 */
adminRouter.patch("/users/:userId/role", ...adminOnly, changeRole);

/**
 * @route  PATCH /api/admin/users/:userId/verify
 * @desc   Set or unset user verification badge
 * @access Admin, Moderator
 */
adminRouter.patch("/users/:userId/verify", ...modOrAdmin, setVerified);

/**
 * @route  DELETE /api/admin/users/:userId
 * @desc   Permanently delete a user account
 * @access Admin only
 */
adminRouter.delete("/users/:userId", ...adminOnly, deleteUser);

// ─── Export ───────────────────────────────────────────────────────────────────

export { authRouter, profileRouter, friendshipRouter, blockRouter, adminRouter };