import { Router } from "express";
import {
  listBlogs,
  getUserBlogs,
  getBlog,
  createBlog,
  updateBlog,
  deleteBlog,
  incrementShare,
} from "../controllers/blogController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { optionalVerifyToken } from "../middleware/optionalVerifyToken.js";

const router = Router();

router.get("/", optionalVerifyToken, listBlogs);
router.get("/user/:userId", verifyToken, getUserBlogs);
router.get("/:id", getBlog);

router.post("/", verifyToken, createBlog);
router.patch("/:id", verifyToken, updateBlog);
router.delete("/:id", verifyToken, deleteBlog);

// Public: recording a share is a counter bump, not a privileged write.
router.post("/:id/share", incrementShare);

export default router;