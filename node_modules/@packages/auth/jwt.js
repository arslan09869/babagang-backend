import jwt from "jsonwebtoken";

// 🔐 Sign Token
export const signToken = (payload, { secret, expiresIn }) => {
  return jwt.sign(payload, secret, { expiresIn });
};

// 🔍 Verify Token
export const verifyToken = (token, { secret }) => {
  return jwt.verify(token, secret);
};
