import { Router } from "express";
import {
  createHeroSlide,
  deleteHeroSlide,
  getHero,
  reorderHeroSlides,
  updateHero,
  updateHeroSlide,
} from "../controllers/heroController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";

const router = Router();

// Public: landing page hero reads this on first paint.
router.get("/", getHero);

// Admin only: hero configuration and per-slide CRUD.
router.put("/", verifyToken, verifyRole("admin"), updateHero);
router.patch("/", verifyToken, verifyRole("admin"), updateHero);
router.post("/slides", verifyToken, verifyRole("admin"), createHeroSlide);
router.post("/slides/reorder", verifyToken, verifyRole("admin"), reorderHeroSlides);
router.put("/slides/:id", verifyToken, verifyRole("admin"), updateHeroSlide);
router.patch("/slides/:id", verifyToken, verifyRole("admin"), updateHeroSlide);
router.delete("/slides/:id", verifyToken, verifyRole("admin"), deleteHeroSlide);

export default router;
