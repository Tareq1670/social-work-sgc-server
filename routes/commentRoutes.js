import { Router } from "express";
import {
  listComments,
  createComment,
  deleteComment,
} from "../controllers/commentController.js";
import { verifyToken } from "../middleware/verifyToken.js";

const router = Router();

// Reading comments is public; posting/deleting requires a valid token.
router.get("/blogs/:blogId/comments", listComments);
router.post("/blogs/:blogId/comments", verifyToken, createComment);
router.delete("/comments/:id", verifyToken, deleteComment);

export default router;
