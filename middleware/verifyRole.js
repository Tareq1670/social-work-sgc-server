export const verifyRole = (...allowedRoles) => {
  return (req, res, next) => {
    const user = req.user;
    if (!user || !allowedRoles.includes(user.role)) {
      return res.status(403).send({
        success: false,
        message: "অনুমতি নেই: পর্যাপ্ত অনুমতি নেই",
      });
    }

    // PRD objective O7: an unapproved account must not reach role-gated
    // endpoints. The dashboard layout only hides the UI, and `verifyToken`
    // deliberately does not reject unapproved users (they must still be able
    // to sign in, view their profile, and wait for review) — this is the real
    // server-side boundary for the pending state.
    //
    // The gate is role-agnostic on purpose: signup only ever leaves an
    // explicit `isApproved: false` on pending teachers, but an admin can
    // promote such an account to moderator/admin, and that must not silently
    // grant access. Any explicitly unapproved account is blocked here.
    if (user.isApproved === false) {
      return res.status(403).send({
        success: false,
        message: "আপনার অ্যাকাউন্ট এখনো অনুমোদিত হয়নি",
      });
    }

    next();
  };
};