import { Router } from "express";
import {
  getDepartmentInfo,
  updateDepartmentInfo,
} from "../controllers/departmentInfoController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";

const router = Router();

// Public: the /department-info page reads this on first paint.
router.get("/", getDepartmentInfo);

// Admin + moderator may edit every section (the product spec grants moderators
// section text/announcement updates; admin is a superset). Teachers are not
// part of this surface.
router.put("/", verifyToken, verifyRole("moderator", "admin"), updateDepartmentInfo);
router.patch("/", verifyToken, verifyRole("moderator", "admin"), updateDepartmentInfo);

export default router;
