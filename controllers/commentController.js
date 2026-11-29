import mongoose from "mongoose";
import Comment from "../models/Comment.js";
import Blog from "../models/Blog.js";

const normalizeSort = (sort) => {
  if (sort === "oldest" || sort === "createdAt") return { createdAt: 1 };
  return { createdAt: -1 };
};

export const listComments = async (req, res) => {
  try {
    const { blogId } = req.params;
    if (!mongoose.isValidObjectId(blogId)) {
      return res.status(400).json({ success: false, message: "ব্লগ আইডি সঠিক নয়" });
    }

    const blog = await Blog.findById(blogId).select("_id").lean();
    if (!blog) {
      return res.status(404).json({ success: false, message: "ব্লগ পাওয়া যায়নি" });
    }

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 50);
    const filter = { blogId };

    const [items, total] = await Promise.all([
      Comment.find(filter)
        .sort(normalizeSort(req.query.sort))
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Comment.countDocuments(filter),
    ]);

    res.json({
      success: true,
      message: "মন্তব্য সফলভাবে আনা হয়েছে",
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

export const createComment = async (req, res) => {
  try {
    const { blogId } = req.params;
    if (!mongoose.isValidObjectId(blogId)) {
      return res.status(400).json({ success: false, message: "ব্লগ আইডি সঠিক নয়" });
    }

    const { content } = req.body;
    if (!content?.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "বিষয়বস্তু আবশ্যক" });
    }

    const blog = await Blog.findById(blogId).select("_id").lean();
    if (!blog) {
      return res.status(404).json({ success: false, message: "ব্লগ পাওয়া যায়নি" });
    }

    const comment = await Comment.create({
      blogId,
      author: {
        userId: req.user.id,
        name: req.user.name,
        avatar: req.user.avatar || "",
      },
      content: content.trim(),
    });

    await Blog.findByIdAndUpdate(blogId, { $inc: { commentCount: 1 } });

    res
      .status(201)
      .json({ success: true, message: "মন্তব্য সফলভাবে তৈরি করা হয়েছে", data: comment });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const deleteComment = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res
        .status(400)
        .json({ success: false, message: "মন্তব্য আইডি সঠিক নয়" });
    }

    const comment = await Comment.findById(id);
    if (!comment) {
      return res.status(404).json({ success: false, message: "মন্তব্য পাওয়া যায়নি" });
    }

    // PRD §10.4: only the comment's author may delete it (no admin override).
    if (comment.author.userId.toString() !== String(req.user.id)) {
      return res
        .status(403)
        .json({ success: false, message: "অনুমতি নেই: আপনি এই মন্তব্যের মালিক নন" });
    }

    await comment.deleteOne();
    await Blog.findByIdAndUpdate(comment.blogId, { $inc: { commentCount: -1 } });
    // Guard against a drifted counter ever reading negative.
    await Blog.updateOne(
      { _id: comment.blogId, commentCount: { $lt: 0 } },
      { $set: { commentCount: 0 } }
    );

    res.json({ success: true, message: "মন্তব্য সফলভাবে মুছে ফেলা হয়েছে", data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
