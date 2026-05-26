import jwt from "jsonwebtoken";
import config from "../config/config.js";

export const signAccessToken = (payload) =>
  jwt.sign(payload, config.accessToken.secret, { expiresIn: config.accessToken.expiresIn });

export const signRefreshToken = (payload) =>
  jwt.sign(payload, config.refreshToken.secret, { expiresIn: config.refreshToken.expiresIn });

export const verifyAccessToken = (token) =>
  jwt.verify(token, config.accessToken.secret);

export const verifyRefreshToken = (token) =>
  jwt.verify(token, config.refreshToken.secret);
