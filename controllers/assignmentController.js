import mongoose from "mongoose";
import Assignment from "../models/Assignment.js";

const ASSIGNMENT_YEARS = ["1st", "2nd", "3rd", "4th/final", "প্রাক্তন"];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const safeYear = (year) =>
  typeof year === "string" && ASSIGNMENT_YEARS.includes(year) ? year : "1st";

const isOwnerOrAdmin = (assignment, user) =>
  assignment.createdBy.userId.toString() === String(user.id) ||
  user.role === "admin";

const normalizeSort = (sort) => {
  const allowed = ["createdAt", "deadline", "title"];
  const desc = typeof sort === "string" && sort.startsWith("-");
  const field = desc ? sort.slice(1) : sort;
  if (!allowed.includes(field)) return { createdAt: -1 };
  return { [field]: desc ? -1 : 1 };
};

// status is derived from deadline; refresh on every read so stale rows self-heal.
const withStatus = (assignment) => {
  const expired =
    assignment.deadline && new Date(assignment.deadline).getTime() < Date.now();
  return { ...assignment, status: expired ? "expired" : "active" };
};

export const listAssignments = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const { search, sort, year, status, mine } = req.query;

    const filter = {};
    if (mine === "1" || mine === "true") {
      if (!req.user) {
        return res.status(401).json({ success: false, message: "অননুমোদিত প্রবেশ" });
      }
      filter["createdBy.userId"] = req.user.id;
    }
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ title: rx }, { description: rx }];
    }
    if (year && ASSIGNMENT_YEARS.includes(year)) {
      filter.targetYear = year;
    }
    if (status === "active") filter.deadline = { $gte: new Date() };
    if (status === "expired") filter.deadline = { $lt: new Date() };

    const [items, total] = await Promise.all([
      Assignment.find(filter)
        .sort(normalizeSort(sort))
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Assignment.countDocuments(filter),
    ]);

    res.json({
      success: true,
      message: "অ্যাসাইনমেন্ট সফলভাবে আনা হয়েছে",
      data: items.map(withStatus),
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

export const getAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "অ্যাসাইনমেন্ট আইডি সঠিক নয়" });
    }

    const assignment = await Assignment.findById(id).lean();
    if (!assignment) {
      return res.status(404).json({ success: false, message: "অ্যাসাইনমেন্ট পাওয়া যায়নি" });
    }

    const related = await Assignment.find({
      _id: { $ne: assignment._id },
      targetYear: assignment.targetYear,
    })
      .sort({ createdAt: -1 })
      .limit(3)
      .lean();

    res.json({
      success: true,
      message: "অ্যাসাইনমেন্ট সফলভাবে আনা হয়েছে",
      data: { ...withStatus(assignment), related: related.map(withStatus) },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createAssignment = async (req, res) => {
  try {
    const { title, description, targetYear, deadline, additionalInstructions, images } =
      req.body;

    if (!title?.trim() || !description?.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "শিরোনাম ও বিবরণ আবশ্যক" });
    }
    const when = deadline ? new Date(deadline) : null;
    if (!when || Number.isNaN(when.getTime())) {
      return res
        .status(400)
        .json({ success: false, message: "একটি বৈধ সময়সীমা আবশ্যক" });
    }

    const assignment = await Assignment.create({
      title: title.trim(),
      description: description.trim(),
      targetYear: safeYear(targetYear),
      deadline: when,
      additionalInstructions: (additionalInstructions || "").trim(),
      images: Array.isArray(images) ? images : [],
      status: when.getTime() < Date.now() ? "expired" : "active",
      createdBy: {
        userId: req.user.id,
        name: req.user.name,
        role: req.user.role,
        avatar: req.user.avatar || "",
      },
    });

    res.status(201).json({
      success: true,
      message: "অ্যাসাইনমেন্ট সফলভাবে তৈরি করা হয়েছে",
      data: withStatus(assignment.toObject()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "অ্যাসাইনমেন্ট আইডি সঠিক নয়" });
    }

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({ success: false, message: "অ্যাসাইনমেন্ট পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(assignment, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই অ্যাসাইনমেন্টের মালিক নন" });
    }

    const { title, description, targetYear, deadline, additionalInstructions, images } =
      req.body || {};

    if (title !== undefined) assignment.title = String(title).trim();
    if (description !== undefined) assignment.description = String(description).trim();
    if (targetYear !== undefined) assignment.targetYear = safeYear(targetYear);
    if (additionalInstructions !== undefined) {
      assignment.additionalInstructions = String(additionalInstructions).trim();
    }
    if (images !== undefined) assignment.images = Array.isArray(images) ? images : [];
    if (deadline !== undefined) {
      const when = new Date(deadline);
      if (Number.isNaN(when.getTime())) {
        return res
          .status(400)
          .json({ success: false, message: "একটি বৈধ সময়সীমা আবশ্যক" });
      }
      assignment.deadline = when;
    }
    assignment.status =
      assignment.deadline && assignment.deadline.getTime() < Date.now()
        ? "expired"
        : "active";

    await assignment.save();

    res.json({
      success: true,
      message: "অ্যাসাইনমেন্ট সফলভাবে আপডেট করা হয়েছে",
      data: withStatus(assignment.toObject()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteAssignment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "অ্যাসাইনমেন্ট আইডি সঠিক নয়" });
    }

    const assignment = await Assignment.findById(id);
    if (!assignment) {
      return res.status(404).json({ success: false, message: "অ্যাসাইনমেন্ট পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(assignment, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই অ্যাসাইনমেন্টের মালিক নন" });
    }

    await assignment.deleteOne();

    res.json({ success: true, message: "অ্যাসাইনমেন্ট সফলভাবে মুছে ফেলা হয়েছে", data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
