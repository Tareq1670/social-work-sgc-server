import { createRemoteJWKSet, jwtVerify } from "jose";
import User from "../models/User.js";
import { JWKS_URL } from "../config/clientUrl.js";

const JWKS = createRemoteJWKSet(JWKS_URL);

export const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res
      .status(401)
      .send({ success: false, message: "অননুমোদিত প্রবেশ" });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res
      .status(401)
      .send({ success: false, message: "অননুমোদিত প্রবেশ" });
  }

  let payload;
  try {
    ({ payload } = await jwtVerify(token, JWKS));
  } catch (error) {
    return res
      .status(401)
      .send({ success: false, message: "অননুমোদিত প্রবেশ" });
  }

  const userId = payload.sub || payload.id;
  if (!userId) {
    return res
      .status(401)
      .send({ success: false, message: "অননুমোদিত প্রবেশ" });
  }

  try {
    const user = await User.findById(userId)
      .select("role isApproved isBlocked")
      .lean();

    if (!user || user.isBlocked) {
      return res
        .status(403)
        .send({ success: false, message: "অনুমতি নেই: অ্যাকাউন্টটি অনুপলব্ধ" });
    }

    req.user = {
      ...payload,
      id: String(userId),
      role: user.role,
      isApproved: user.isApproved,
      isBlocked: user.isBlocked,
    };
    next();
  } catch (error) {
    if (error?.name === "CastError") {
      return res
        .status(401)
        .send({ success: false, message: "অননুমোদিত প্রবেশ" });
    }
    return res
      .status(500)
      .send({ success: false, message: "প্রমাণীকরণ যাচাই ব্যর্থ হয়েছে" });
  }
};
