import { Router } from "express";
import {
  listReports,
  getMyReports,
  createReport,
  deleteReport,
} from "../controllers/reportController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";

const router = Router();

router.use(verifyToken);

// Must precede "/:id" style routes; declared first for clarity.
router.get("/mine", getMyReports);

router.get("/", verifyRole("teacher", "moderator", "admin"), listReports);
router.post("/", verifyRole("teacher", "moderator", "admin"), createReport);
router.delete("/:id", verifyRole("teacher", "moderator", "admin"), deleteReport);

export default router;
