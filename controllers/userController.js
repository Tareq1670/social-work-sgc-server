import mongoose from "mongoose";
import User from "../models/User.js";

const ROLES = ["student", "teacher", "moderator", "admin"];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parsePaging = (query) => {
  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);
  return { page, limit };
};

const buildFilter = (query, base = {}) => {
  const filter = { ...base };
  const { search, year, section, isBlocked } = query;

  if (search && search.trim()) {
    const rx = new RegExp(escapeRegex(search.trim()), "i");
    filter.$or = [{ name: rx }, { email: rx }, { phone: rx }];
  }
  if (year && year !== "all") filter.year = year;
  if (section) filter.section = section;
  if (isBlocked === "true") filter.isBlocked = true;
  if (isBlocked === "false") filter.isBlocked = false;

  return filter;
};

const listUsers = async (req, res, baseFilter) => {
  try {
    const { page, limit } = parsePaging(req.query);
    const filter = buildFilter(req.query, baseFilter);

    const [items, total] = await Promise.all([
      User.find(filter)
        .select("-__v")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    res.json({
      success: true,
      message: "ব্যবহারকারী সফলভাবে আনা হয়েছে",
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

// A teacher may only moderate students; a moderator may also moderate
// teachers; only an admin may touch moderators/admins. Enforced per action.
const canModerate = (actorRole, targetRole) => {
  if (actorRole === "admin") return true;
  if (actorRole === "moderator") return ["student", "teacher"].includes(targetRole);
  if (actorRole === "teacher") return targetRole === "student";
  return false;
};

export const listStudents = (req, res) =>
  listUsers(req, res, { role: "student" });

export const listTeachers = (req, res) =>
  listUsers(req, res, { role: "teacher" });

export const listModerators = (req, res) =>
  listUsers(req, res, { role: "moderator" });

// Admin directory. Only admins may read it (route guard in userRoutes.js), and
// `listUsers` already sorts/paginates at the DB level like the sibling lists.
export const listAdmins = (req, res) =>
  listUsers(req, res, { role: "admin" });

export const getPendingTeachers = (req, res) =>
  listUsers(req, res, { role: "teacher", isApproved: false });

export const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select("-__v").lean();
    if (!user) {
      return res.status(404).json({ success: false, message: "ব্যবহারকারী পাওয়া যায়নি" });
    }
    res.json({ success: true, message: "প্রোফাইল সফলভাবে আনা হয়েছে", data: user });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const blockUser = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "ব্যবহারকারী আইডি সঠিক নয়" });
    }
    if (String(id) === String(req.user.id)) {
      return res
        .status(400)
        .json({ success: false, message: "আপনি নিজের অ্যাকাউন্ট ব্লক করতে পারবেন না" });
    }

    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ success: false, message: "ব্যবহারকারী পাওয়া যায়নি" });
    }
    if (!canModerate(req.user.role, target.role)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: এই ব্যবহারকারীকে মডারেট করা যাবে না" });
    }

    const body = req.body || {};
    const next =
      typeof body.isBlocked === "boolean" ? body.isBlocked : !target.isBlocked;
    target.isBlocked = next;
    await target.save();

    res.json({
      success: true,
      message: next ? "ব্যবহারকারী সফলভাবে ব্লক করা হয়েছে" : "ব্যবহারকারী সফলভাবে আনব্লক করা হয়েছে",
      data: { _id: target._id, isBlocked: target.isBlocked },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const changeRole = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "ব্যবহারকারী আইডি সঠিক নয়" });
    }
    if (String(id) === String(req.user.id)) {
      return res
        .status(400)
        .json({ success: false, message: "আপনি নিজের রোল পরিবর্তন করতে পারবেন না" });
    }

    const { role } = req.body || {};
    if (!ROLES.includes(role)) {
      return res
        .status(400)
        .json({ success: false, message: `role অবশ্যই এগুলোর একটি হতে হবে: ${ROLES.join(", ")}` });
    }

    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ success: false, message: "ব্যবহারকারী পাওয়া যায়নি" });
    }

    target.role = role;
    // An explicit admin grant to the teacher role counts as approval.
    if (role === "teacher") target.isApproved = true;
    await target.save();

    res.json({
      success: true,
      message: `রোল পরিবর্তন করা হয়েছে: ${role}`,
      data: { _id: target._id, role: target.role, isApproved: target.isApproved },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const approveTeacher = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "ব্যবহারকারী আইডি সঠিক নয়" });
    }

    const target = await User.findById(id);
    if (!target) {
      return res.status(404).json({ success: false, message: "ব্যবহারকারী পাওয়া যায়নি" });
    }
    if (target.role !== "teacher") {
      return res
        .status(400)
        .json({ success: false, message: "লক্ষ্য ব্যবহারকারী একজন Teacher নন" });
    }

    const body = req.body || {};
    const approved = body.approved !== false;
    target.isApproved = approved;
    // Rejection also revokes access until an admin re-approves.
    if (!approved) target.isBlocked = true;
    await target.save();

    res.json({
      success: true,
      message: approved ? "Teacher অনুমোদিত" : "Teacher প্রত্যাখ্যাত",
      data: {
        _id: target._id,
        role: target.role,
        isApproved: target.isApproved,
        isBlocked: target.isBlocked,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
