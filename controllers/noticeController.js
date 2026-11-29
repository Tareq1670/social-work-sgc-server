import mongoose from "mongoose";
import Notice from "../models/Notice.js";

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const NOTICE_YEARS = ["all", "1st", "2nd", "3rd", "4th/final", "প্রাক্তন"];

const safeYear = (year) =>
  typeof year === "string" && NOTICE_YEARS.includes(year) ? year : "all";

const isOwnerOrAdmin = (notice, user) =>
  notice.publishedBy.userId.toString() === String(user.id) ||
  user.role === "admin";

const normalizeSort = (sort) => {
  const allowed = ["publishDate", "createdAt", "title"];
  const desc = typeof sort === "string" && sort.startsWith("-");
  const field = desc ? sort.slice(1) : sort;
  if (!allowed.includes(field)) return { publishDate: -1 };
  return { [field]: desc ? -1 : 1 };
};

export const listNotices = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const { search, sort, year, mine } = req.query;

    const filter = {};
    if (mine === "1" || mine === "true") {
      if (!req.user) {
        return res.status(401).json({ success: false, message: "অননুমোদিত প্রবেশ" });
      }
      filter["publishedBy.userId"] = req.user.id;
    }
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ title: rx }, { description: rx }];
    }
    if (year && year !== "all") {
      filter.year = { $in: [year, "all"] };
    }

    const [items, total] = await Promise.all([
      Notice.find(filter)
        .sort(normalizeSort(sort))
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notice.countDocuments(filter),
    ]);

    res.json({
      success: true,
      message: "নোটিশ সফলভাবে আনা হয়েছে",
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

export const getTicker = async (_req, res) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    let items = await Notice.find({ publishDate: { $gte: startOfMonth } })
      .sort({ publishDate: -1 })
      .limit(10)
      .lean();

    if (!items.length) {
      items = await Notice.find({}).sort({ createdAt: -1 }).limit(5).lean();
    }

    const data = items.map((n) => ({
      id: n._id,
      title: n.title,
      slug: `/notices/${n._id}`,
      createdAt: n.createdAt,
    }));

    res.json({ success: true, message: "টিকার নোটিশ সফলভাবে আনা হয়েছে", data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getNotice = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "নোটিশ আইডি সঠিক নয়" });
    }

    const notice = await Notice.findById(id).lean();
    if (!notice) {
      return res.status(404).json({ success: false, message: "নোটিশ পাওয়া যায়নি" });
    }

    const related = await Notice.find({ _id: { $ne: notice._id } })
      .sort({ publishDate: -1 })
      .limit(3)
      .lean();

    res.json({
      success: true,
      message: "নোটিশ সফলভাবে আনা হয়েছে",
      data: { ...notice, related },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createNotice = async (req, res) => {
  try {
    const { title, description, images, year, category, important } = req.body;
    if (!title?.trim() || !description?.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "শিরোনাম ও বিবরণ আবশ্যক" });
    }

    const notice = await Notice.create({
      title: title.trim(),
      description: description.trim(),
      images: Array.isArray(images) ? images : [],
      year: safeYear(year),
      category: (category || "সাধারণ নোটিশ").trim(),
      important: Boolean(important),
      publishedBy: {
        userId: req.user.id,
        name: req.user.name,
        role: req.user.role,
        avatar: req.user.avatar || "",
      },
      publishDate: new Date(),
    });

    res
      .status(201)
      .json({ success: true, message: "নোটিশ সফলভাবে তৈরি করা হয়েছে", data: notice });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateNotice = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "নোটিশ আইডি সঠিক নয়" });
    }

    const notice = await Notice.findById(id);
    if (!notice) {
      return res.status(404).json({ success: false, message: "নোটিশ পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(notice, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই নোটিশের মালিক নন" });
    }

    const { title, description, images, year, category, important } = req.body;
    if (title !== undefined) notice.title = String(title).trim();
    if (description !== undefined) notice.description = String(description).trim();
    if (images !== undefined) notice.images = Array.isArray(images) ? images : [];
    if (year !== undefined) notice.year = safeYear(year);
    if (category !== undefined) notice.category = String(category).trim();
    if (important !== undefined) notice.important = Boolean(important);

    await notice.save();

    res.json({ success: true, message: "নোটিশ সফলভাবে আপডেট করা হয়েছে", data: notice });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteNotice = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "নোটিশ আইডি সঠিক নয়" });
    }

    const notice = await Notice.findById(id);
    if (!notice) {
      return res.status(404).json({ success: false, message: "নোটিশ পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(notice, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই নোটিশের মালিক নন" });
    }

    await notice.deleteOne();

    res.json({ success: true, message: "নোটিশ সফলভাবে মুছে ফেলা হয়েছে", data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
