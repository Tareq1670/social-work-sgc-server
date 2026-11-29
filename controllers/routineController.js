import mongoose from "mongoose";
import Routine from "../models/Routine.js";

const YEARS = ["1st", "2nd", "3rd", "4th/final"];
const DAYS = ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday"];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const safeYear = (year) =>
  typeof year === "string" && YEARS.includes(year) ? year : null;

const safeDay = (day) =>
  typeof day === "string" && DAYS.includes(day) ? day : null;

const isOwnerOrAdmin = (routine, user) =>
  routine.createdBy.userId.toString() === String(user.id) ||
  user.role === "admin";

const normalizeSort = (sort) => {
  const allowed = ["startTime", "createdAt", "subjectName"];
  const desc = typeof sort === "string" && sort.startsWith("-");
  const field = desc ? sort.slice(1) : sort;
  if (!allowed.includes(field)) return { startTime: 1, day: 1 };
  return { [field]: desc ? -1 : 1 };
};

export const listRoutines = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 100, 1), 200);
    const { year, section, day, search, mine } = req.query;

    const filter = {};
    if (mine === "1" || mine === "true") {
      if (!req.user) {
        return res.status(401).json({ success: false, message: "অননুমোদিত প্রবেশ" });
      }
      filter["createdBy.userId"] = req.user.id;
    }
    const safe = safeYear(year);
    if (safe) filter.year = safe;
    if (section) filter.section = new RegExp(`^${escapeRegex(section)}$`, "i");
    const daySafe = safeDay(day);
    if (daySafe) filter.day = daySafe;
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ subjectName: rx }, { teacherName: rx }, { roomNo: rx }];
    }

    const [items, total] = await Promise.all([
      Routine.find(filter)
        .sort(normalizeSort(req.query.sort))
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Routine.countDocuments(filter),
    ]);

    res.json({
      success: true,
      message: "রুটিন সফলভাবে আনা হয়েছে",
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

export const getRoutine = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "রুটিন আইডি সঠিক নয়" });
    }

    const routine = await Routine.findById(id).lean();
    if (!routine) {
      return res.status(404).json({ success: false, message: "রুটিন পাওয়া যায়নি" });
    }

    res.json({
      success: true,
      message: "রুটিন সফলভাবে আনা হয়েছে",
      data: routine,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const pickFields = (body) => {
  const out = {};
  if (body.subjectName !== undefined) out.subjectName = String(body.subjectName).trim();
  if (body.roomNo !== undefined) out.roomNo = String(body.roomNo).trim();
  if (body.startTime !== undefined) out.startTime = String(body.startTime).trim();
  if (body.endTime !== undefined) out.endTime = String(body.endTime).trim();
  if (body.teacherName !== undefined) out.teacherName = String(body.teacherName).trim();
  if (body.section !== undefined) out.section = String(body.section).trim();
  if (body.year !== undefined) out.year = safeYear(body.year);
  if (body.day !== undefined) out.day = safeDay(body.day);
  return out;
};

export const createRoutine = async (req, res) => {
  try {
    const fields = pickFields(req.body || {});
    if (
      !fields.year ||
      !fields.day ||
      !fields.section ||
      !fields.subjectName ||
      !fields.roomNo ||
      !fields.startTime ||
      !fields.endTime
    ) {
      return res.status(400).json({
        success: false,
        message:
          "year, day, section, subjectName, roomNo, startTime ও endTime আবশ্যক",
      });
    }

    const routine = await Routine.create({
      ...fields,
      createdBy: {
        userId: req.user.id,
        name: req.user.name,
        role: req.user.role,
      },
    });

    res
      .status(201)
      .json({ success: true, message: "রুটিন সফলভাবে তৈরি করা হয়েছে", data: routine });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateRoutine = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "রুটিন আইডি সঠিক নয়" });
    }

    const routine = await Routine.findById(id);
    if (!routine) {
      return res.status(404).json({ success: false, message: "রুটিন পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(routine, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই রুটিনের মালিক নন" });
    }

    const fields = pickFields(req.body || {});
    for (const [key, value] of Object.entries(fields)) {
      if (key === "year" && !value) continue;
      if (key === "day" && !value) continue;
      routine[key] = value;
    }

    await routine.save();

    res.json({ success: true, message: "রুটিন সফলভাবে আপডেট করা হয়েছে", data: routine });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteRoutine = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "রুটিন আইডি সঠিক নয়" });
    }

    const routine = await Routine.findById(id);
    if (!routine) {
      return res.status(404).json({ success: false, message: "রুটিন পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(routine, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই রুটিনের মালিক নন" });
    }

    await routine.deleteOne();

    res.json({ success: true, message: "রুটিন সফলভাবে মুছে ফেলা হয়েছে", data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
