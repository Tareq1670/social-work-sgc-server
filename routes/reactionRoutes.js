import { Router } from "express";
import {
  getReactions,
  toggleReaction,
} from "../controllers/reactionController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { optionalVerifyToken } from "../middleware/optionalVerifyToken.js";
import { reactionLimiter } from "../middleware/rateLimit.js";

const router = Router();

// Reading counts is public (optionalVerifyToken fills in `userReaction` when a
// valid token is present); toggling requires a valid token.
router.get("/blogs/:blogId/reactions", optionalVerifyToken, getReactions);
router.post(
  "/blogs/:blogId/reactions",
  reactionLimiter,
  verifyToken,
  toggleReaction
);

export default router;
