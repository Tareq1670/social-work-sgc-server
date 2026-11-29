import mongoose from "mongoose";
import Blog from "../models/Blog.js";

const BLOG_TYPES = [
  "social-work",
  "academic",
  "field-work",
  "research",
  "development",
  "welfare",
  "experience",
  "others",
];

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalizeSort = (sort) => {
  const allowed = ["createdAt", "reactionCount", "commentCount", "title"];
  const desc = typeof sort === "string" && sort.startsWith("-");
  const field = desc ? sort.slice(1) : sort;
  if (!allowed.includes(field)) return { createdAt: -1 };
  return { [field]: desc ? -1 : 1 };
};

const isOwnerOrAdmin = (blog, user) =>
  blog.author.userId.toString() === String(user.id) ||
  user.role === "admin";

const isSafeType = (type) => typeof type === "string" && BLOG_TYPES.includes(type);

export const listBlogs = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 9, 1), 50);
    const { search, sort, type, mine } = req.query;

    const filter = {};
    if (mine === "1" || mine === "true") {
      if (!req.user) {
        return res.status(401).json({ success: false, message: "অননুমোদিত প্রবেশ" });
      }
      filter["author.userId"] = req.user.id;
    }
    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [{ title: rx }, { description: rx }];
    }
    if (type && isSafeType(type)) {
      filter.type = type;
    }

    const [items, total] = await Promise.all([
      Blog.find(filter)
        .sort(normalizeSort(sort))
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Blog.countDocuments(filter),
    ]);

    res.json({
      success: true,
      message: "ব্লগ সফলভাবে আনা হয়েছে",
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

export const getUserBlogs = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.isValidObjectId(userId)) {
      return res.status(400).json({ success: false, message: "ব্যবহারকারী আইডি সঠিক নয়" });
    }

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 9, 1), 50);

    const filter = { "author.userId": userId };
    const [items, total] = await Promise.all([
      Blog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      Blog.countDocuments(filter),
    ]);

    res.json({
      success: true,
      message: "ব্যবহারকারীর ব্লগ সফলভাবে আনা হয়েছে",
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

export const getBlog = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "ব্লগ আইডি সঠিক নয়" });
    }

    const blog = await Blog.findById(id).lean();
    if (!blog) {
      return res.status(404).json({ success: false, message: "ব্লগ পাওয়া যায়নি" });
    }

    const related = await Blog.find({ _id: { $ne: blog._id } })
      .sort({ createdAt: -1 })
      .limit(3)
      .lean();

    res.json({
      success: true,
      message: "ব্লগ সফলভাবে আনা হয়েছে",
      data: { ...blog, related },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createBlog = async (req, res) => {
  try {
    const { title, type, description, images } = req.body;
    if (!title?.trim() || !description?.trim() || !isSafeType(type)) {
      return res.status(400).json({
        success: false,
        message: "শিরোনাম, ধরণ ও বিবরণ আবশ্যক",
      });
    }

    const blog = await Blog.create({
      title: title.trim(),
      type,
      description: description.trim(),
      images: Array.isArray(images) ? images : [],
      author: {
        userId: req.user.id,
        name: req.user.name,
        role: req.user.role,
        avatar: req.user.avatar || "",
      },
    });

    res
      .status(201)
      .json({ success: true, message: "ব্লগ সফলভাবে তৈরি করা হয়েছে", data: blog });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateBlog = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "ব্লগ আইডি সঠিক নয়" });
    }

    const blog = await Blog.findById(id);
    if (!blog) {
      return res.status(404).json({ success: false, message: "ব্লগ পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(blog, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই ব্লগের মালিক নন" });
    }

    const { title, type, description, images } = req.body;
    if (title !== undefined) blog.title = String(title).trim();
    if (type !== undefined && isSafeType(type)) blog.type = type;
    if (description !== undefined) blog.description = String(description).trim();
    if (images !== undefined) blog.images = Array.isArray(images) ? images : [];

    await blog.save();

    res.json({ success: true, message: "ব্লগ সফলভাবে আপডেট করা হয়েছে", data: blog });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteBlog = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "ব্লগ আইডি সঠিক নয়" });
    }

    const blog = await Blog.findById(id);
    if (!blog) {
      return res.status(404).json({ success: false, message: "ব্লগ পাওয়া যায়নি" });
    }
    if (!isOwnerOrAdmin(blog, req.user)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই ব্লগের মালিক নন" });
    }

    await blog.deleteOne();

    res.json({ success: true, message: "ব্লগ সফলভাবে মুছে ফেলা হয়েছে", data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const incrementShare = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "ব্লগ আইডি সঠিক নয়" });
    }

    const blog = await Blog.findByIdAndUpdate(
      id,
      { $inc: { shareCount: 1 } },
      { new: true }
    )
      .select("shareCount")
      .lean();

    if (!blog) {
      return res.status(404).json({ success: false, message: "ব্লগ পাওয়া যায়নি" });
    }

    res.json({
      success: true,
      message: "শেয়ার সফলভাবে গণনা করা হয়েছে",
      data: { shareCount: blog.shareCount },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};