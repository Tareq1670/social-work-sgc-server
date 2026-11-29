import User from "../models/User.js";
import Notice from "../models/Notice.js";
import Blog from "../models/Blog.js";
import Assignment from "../models/Assignment.js";
import Routine from "../models/Routine.js";
import Report from "../models/Report.js";

export const getPublicStats = async (_req, res) => {
  try {
    const [students, teachers, notices, blogs] = await Promise.all([
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "teacher", isApproved: true }),
      Notice.countDocuments({}),
      Blog.countDocuments({}),
    ]);

    res.json({
      success: true,
      message: "সার্বজনীন পরিসংখ্যান সফলভাবে আনা হয়েছে",
      data: { students, teachers, notices, blogs },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getDashboardStats = async (req, res) => {
  try {
    const userId = req.user.id;

    const [
      students,
      teachers,
      moderators,
      admins,
      pendingTeachers,
      blockedUsers,
      notices,
      blogs,
      assignments,
      routines,
      reports,
      myNotices,
      myBlogs,
      myAssignments,
    ] = await Promise.all([
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "teacher" }),
      User.countDocuments({ role: "moderator" }),
      User.countDocuments({ role: "admin" }),
      User.countDocuments({ role: "teacher", isApproved: false }),
      User.countDocuments({ isBlocked: true }),
      Notice.countDocuments({}),
      Blog.countDocuments({}),
      Assignment.countDocuments({}),
      Routine.countDocuments({}),
      Report.countDocuments({}),
      Notice.countDocuments({ "publishedBy.userId": userId }),
      Blog.countDocuments({ "author.userId": userId }),
      Assignment.countDocuments({ "createdBy.userId": userId }),
    ]);

    const totals = {
      students,
      teachers,
      moderators,
      admins,
      pendingTeachers,
      blockedUsers,
      notices,
      blogs,
      assignments,
      routines,
      reports,
    };

    let data;
    if (req.user.role === "admin") {
      data = totals;
    } else if (req.user.role === "moderator") {
      // Moderators may see teachers but not the moderator/admin tallies.
      const { moderators: _omitModerators, admins: _omitAdmins, ...moderatorView } =
        totals;
      data = moderatorView;
    } else {
      data = {
        students,
        notices,
        blogs,
        assignments,
        routines,
        reports,
        myNotices,
        myBlogs,
        myAssignments,
      };
    }

    res.json({
      success: true,
      message: "ড্যাশবোর্ড পরিসংখ্যান সফলভাবে আনা হয়েছে",
      data,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
