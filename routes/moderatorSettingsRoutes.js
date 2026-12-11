import { Router } from "express";
import {
  getModeratorSettings,
  updateModeratorSettings,
  resetModeratorSettings,
} from "../controllers/moderatorSettingsController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";

const router = Router();

router.use(verifyToken, verifyRole("moderator"));

router.get("/settings", getModeratorSettings);
router.put("/settings", updateModeratorSettings);
router.post("/settings/reset", resetModeratorSettings);

export default router;
