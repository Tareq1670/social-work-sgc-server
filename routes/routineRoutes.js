import { Router } from "express";
import {
  listRoutines,
  getRoutine,
  createRoutine,
  updateRoutine,
  deleteRoutine,
} from "../controllers/routineController.js";
import { verifyToken } from "../middleware/verifyToken.js";
import { verifyRole } from "../middleware/verifyRole.js";
import { optionalVerifyToken } from "../middleware/optionalVerifyToken.js";

const router = Router();

router.get("/", optionalVerifyToken, listRoutines);
router.get("/:id", getRoutine);

router.post("/", verifyToken, verifyRole("teacher", "admin"), createRoutine);
router.patch("/:id", verifyToken, verifyRole("teacher", "admin"), updateRoutine);
router.delete("/:id", verifyToken, verifyRole("teacher", "admin"), deleteRoutine);

export default router;
