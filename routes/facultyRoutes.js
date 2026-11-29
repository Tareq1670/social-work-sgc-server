import { Router } from "express";
import {
  listFaculty,
  createFaculty,
  updateFaculty,
  deleteFaculty,
  reorderFaculty,
} from "../controllers/facultyController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";
import { optionalVerifyToken } from "../middleware/optionalVerifyToken.js";

const router = Router();

// Public read: only published profiles are returned. Passing `?all=1` widens
// the response to drafts/filters and requires a Bearer token — `listFaculty`
// checks `req.user`, and an anonymous `all=1` is simply ignored.
router.get("/", optionalVerifyToken, listFaculty);

// Creation and editing are open to moderators and admins per the product spec
// (moderators manage teacher listings; admins edit everything). Deleting is
// admin-only because it removes the profile from the public page.
router.post("/", verifyToken, verifyRole("moderator", "admin"), createFaculty);
router.post(
  "/reorder",
  verifyToken,
  verifyRole("moderator", "admin"),
  reorderFaculty
);
router.patch("/:id", verifyToken, verifyRole("moderator", "admin"), updateFaculty);
router.delete("/:id", verifyToken, verifyRole("admin"), deleteFaculty);

export default router;
