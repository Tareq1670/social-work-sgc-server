import { Router } from "express";
import {
  listNotices,
  getTicker,
  getNotice,
  createNotice,
  updateNotice,
  deleteNotice,
} from "../controllers/noticeController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";
import { optionalVerifyToken } from "../middleware/optionalVerifyToken.js";

const router = Router();

router.get("/", optionalVerifyToken, listNotices);
router.get("/ticker", getTicker);
router.get("/:id", getNotice);

router.post("/", verifyToken, verifyRole("teacher", "moderator", "admin"), createNotice);
router.patch("/:id", verifyToken, verifyRole("teacher", "moderator", "admin"), updateNotice);
router.delete("/:id", verifyToken, verifyRole("teacher", "moderator", "admin"), deleteNotice);

export default router;
