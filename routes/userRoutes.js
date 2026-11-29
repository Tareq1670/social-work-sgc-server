import { Router } from "express";
import {
  listStudents,
  listTeachers,
  listModerators,
  listAdmins,
  getPendingTeachers,
  getProfile,
  blockUser,
  changeRole,
  approveTeacher,
} from "../controllers/userController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";

const router = Router();

router.use(verifyToken);

router.get("/profile", getProfile);

router.get("/students", verifyRole("teacher", "moderator", "admin"), listStudents);
router.get("/teachers", verifyRole("moderator", "admin"), listTeachers);
router.get("/moderators", verifyRole("admin"), listModerators);
// Admin-only directory; `verifyRole("admin")` means other roles are rejected
// while every admin passes regardless of their own approval state.
router.get("/admins", verifyRole("admin"), listAdmins);
router.get(
  "/pending-teachers",
  verifyRole("moderator", "admin"),
  getPendingTeachers
);

router.patch(
  "/:id/block",
  verifyRole("teacher", "moderator", "admin"),
  blockUser
);
router.patch("/:id/role", verifyRole("admin"), changeRole);
router.patch(
  "/:id/approve",
  verifyRole("moderator", "admin"),
  approveTeacher
);

export default router;
