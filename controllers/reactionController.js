import mongoose from "mongoose";
import Reaction from "../models/Reaction.js";
import Blog from "../models/Blog.js";

const REACTION_TYPES = ["like", "love", "haha", "sad", "angry"];

// PRD §10.4 shape: { like, love, haha, sad, angry, userReaction }.
const summarize = async (blogId, userId) => {
  const rows = await Reaction.aggregate([
    { $match: { blogId: new mongoose.Types.ObjectId(blogId) } },
    { $group: { _id: "$type", count: { $sum: 1 } } },
  ]);

  const counts = { like: 0, love: 0, haha: 0, sad: 0, angry: 0 };
  for (const row of rows) counts[row._id] = row.count;

  let userReaction = null;
  if (userId) {
    const mine = await Reaction.findOne({ blogId, userId })
      .select("type")
      .lean();
    userReaction = mine?.type ?? null;
  }

  return { ...counts, userReaction };
};

export const getReactions = async (req, res) => {
  try {
    const { blogId } = req.params;
    if (!mongoose.isValidObjectId(blogId)) {
      return res.status(400).json({ success: false, message: "ব্লগ আইডি সঠিক নয়" });
    }

    const blog = await Blog.findById(blogId).select("_id").lean();
    if (!blog) {
      return res.status(404).json({ success: false, message: "ব্লগ পাওয়া যায়নি" });
    }

    const data = await summarize(blogId, req.user?.id);

    res.json({
      success: true,
      message: "রিঅ্যাকশন সফলভাবে আনা হয়েছে",
      data,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

export const toggleReaction = async (req, res) => {
  try {
    const { blogId } = req.params;
    if (!mongoose.isValidObjectId(blogId)) {
      return res.status(400).json({ success: false, message: "ব্লগ আইডি সঠিক নয়" });
    }

    const { type } = req.body;
    if (!REACTION_TYPES.includes(type)) {
      return res.status(400).json({
        success: false,
        message: `type অবশ্যই এগুলোর একটি হতে হবে: ${REACTION_TYPES.join(", ")}`,
      });
    }

    const blog = await Blog.findById(blogId).select("_id").lean();
    if (!blog) {
      return res.status(404).json({ success: false, message: "ব্লগ পাওয়া যায়নি" });
    }

    const existing = await Reaction.findOne({ blogId, userId: req.user.id });

    if (!existing) {
      // No reaction yet -> add.
      await Reaction.create({ blogId, userId: req.user.id, type });
    } else if (existing.type === type) {
      // Same reaction -> remove (toggle off).
      await existing.deleteOne();
    } else {
      // Different reaction -> change.
      existing.type = type;
      await existing.save();
    }

    // Recompute from the source of truth so the counter can never drift.
    const reactionCount = await Reaction.countDocuments({ blogId });
    await Blog.findByIdAndUpdate(blogId, { reactionCount });

    const data = await summarize(blogId, req.user.id);

    res.json({
      success: true,
      message: "রিঅ্যাকশন সফলভাবে আপডেট করা হয়েছে",
      data,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
