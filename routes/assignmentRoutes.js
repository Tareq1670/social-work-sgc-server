import { Router } from "express";
import {
  listAssignments,
  getAssignment,
  createAssignment,
  updateAssignment,
  deleteAssignment,
} from "../controllers/assignmentController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";
import { optionalVerifyToken } from "../middleware/optionalVerifyToken.js";

const router = Router();

router.get("/", optionalVerifyToken, listAssignments);
router.get("/:id", getAssignment);

router.post(
  "/",
  verifyToken,
  verifyRole("teacher", "moderator", "admin"),
  createAssignment
);
router.patch(
  "/:id",
  verifyToken,
  verifyRole("teacher", "moderator", "admin"),
  updateAssignment
);
router.delete(
  "/:id",
  verifyToken,
  verifyRole("teacher", "moderator", "admin"),
  deleteAssignment
);

export default router;
