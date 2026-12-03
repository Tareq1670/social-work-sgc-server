import { createRemoteJWKSet, jwtVerify } from "jose";
import User from "../models/User.js";
import { JWKS_URL } from "../config/clientUrl.js";
import { verifyToken } from "./verifyToken.js";

const JWKS = createRemoteJWKSet(JWKS_URL);

export const optionalVerifyToken = async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) return next();

  const token = authHeader.split(" ")[1];
  if (!token) return next();

  try {
    const { payload } = await jwtVerify(token, JWKS);
    const userId = payload.sub || payload.id;
    if (!userId) return next();

    const user = await User.findById(userId)
      .select("role isApproved isBlocked")
      .lean();

    if (!user || user.isBlocked) return next();

    req.user = {
      ...payload,
      id: String(userId),
      role: user.role,
      isApproved: user.isApproved,
      isBlocked: user.isBlocked,
    };
  } catch {
    // Public route: an invalid/expired token simply means "anonymous".
  }

  next();
};

// For subtrees where most routes are public but one query flag (`all=1`) must
// stay behind a real login, e.g. /api/faculty: the public grid is open, the
// dashboard listing (which includes unpublished drafts) is not. Same contract
// as `verifyToken` — missing/invalid token is 401 rather than "anonymous".
export const optionalVerifyTokenStrict = verifyToken;
