import { rateLimit } from "express-rate-limit";

// Throttles the public reaction toggle, the most abusable write path exposed by
// the API (a signed-in user can otherwise POST in a tight loop). Reads and the
// dashboard routes are intentionally left unlimited here — tune in Phase 7.
export const reactionLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "অনেক বেশি অনুরোধ পাঠানো হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  },
});
