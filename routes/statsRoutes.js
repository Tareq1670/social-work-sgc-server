import { Router } from "express";
import { getPublicStats, getDashboardStats } from "../controllers/statsController.js";
import { getOverviewStats } from "../controllers/overviewController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";

const router = Router();

router.get("/public", getPublicStats);
router.get(
  "/dashboard",
  verifyToken,
  verifyRole("teacher", "moderator", "admin"),
  getDashboardStats
);
// The enriched overview payload: metric cards, chart series and the derived
// activity timeline. `?search=` filters the timeline server-side and
// `?months=` picks the activity-chart window (3, 6 or 12).
router.get(
  "/overview",
  verifyToken,
  verifyRole("teacher", "moderator", "admin"),
  getOverviewStats
);

export default router;
