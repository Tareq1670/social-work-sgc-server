import mongoose from "mongoose";
import Report from "../models/Report.js";
import User from "../models/User.js";
import ModeratorSetting from "../models/ModeratorSetting.js";

const REPORT_TTL_DAYS = 7;

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const isOwnerOrAdmin = (report, user) =>
  report.reportedBy.userId.toString() === String(user.id) || user.role === "admin";

const expiryDate = () =>
  new Date(Date.now() + REPORT_TTL_DAYS * 24 * 60 * 60 * 1000);

export const listReports = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const { search, mine, studentId } = req.query;

    const filter = {};
    // A teacher only ever sees the reports they filed; staff above see everything.
    if (req.user.role === "teacher" || mine === "1" || mine === "true") {
      filter["reportedBy.userId"] = req.user.id;
    }
    // Optional per-student view for the user-directory detail drawer. Combined
    // with the reporter scoping above, so a teacher still only sees their own.
    if (studentId) {
      if (!mongoose.isValidObjectId(studentId)) {
        return res
          .status(400)
          .json({ success: false, message: "studentId সঠিক নয়" });
      }
      filter["reportedStudent.userId"] = studentId;
    }
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ "reportedStudent.name": rx }, { message: rx }];
    }

    const [items, total] = await Promise.all([
      Report.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Report.countDocuments(filter),
    ]);

    res.json({
      success: true,
      message: "রিপোর্ট সফলভাবে আনা হয়েছে",
      data: items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getMyReports = async (req, res) => {
  try {
    const reports = await Report.find({
      "reportedStudent.userId": req.user.id,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      success: true,
      message: "রিপোর্ট সফলভাবে আনা হয়েছে",
      data: reports,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createReport = async (req, res) => {
  try {
    const pause = await ModeratorSetting.findOne({
      "accessControls.pauseReportSubmissions": true,
    })
      .select("_id")
      .lean();
    if (pause) {
      return res.status(403).json({
        success: false,
        message:
          "এই মুহূর্তে নতুন রিপোর্ট জমা দেওয়া সাময়িকভাবে বন্ধ রয়েছে। অনুগ্রহ করে পরে আবার চেষ্টা করুন।",
      });
    }

    const { studentId, message } = req.body || {};

    if (!message?.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "বার্তা আবশ্যক" });
    }
    if (!mongoose.isValidObjectId(studentId)) {
      return res
        .status(400)
        .json({ success: false, message: "একটি বৈধ studentId আবশ্যক" });
    }

    const student = await User.findById(studentId).select("name role").lean();
    if (!student || student.role !== "student") {
      return res
        .status(404)
        .json({ success: false, message: "Student পাওয়া যায়নি" });
    }

    const report = await Report.create({
      reportedStudent: { userId: student._id, name: student.name },
      reportedBy: {
        userId: req.user.id,
        name: req.user.name,
        role: req.user.role,
      },
      message: message.trim(),
      expiresAt: expiryDate(),
    });

    res
      .status(201)
      .json({ success: true, message: "রিপোর্ট সফলভাবে জমা দেওয়া হয়েছে", data: report });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteReport = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "রিপোর্ট আইডি সঠিক নয়" });
    }

    const report = await Report.findById(id);
    if (!report) {
      return res.status(404).json({ success: false, message: "রিপোর্ট পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(report, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই রিপোর্টের মালিক নন" });
    }

    await report.deleteOne();

    res.json({ success: true, message: "রিপোর্ট সফলভাবে মুছে ফেলা হয়েছে", data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
