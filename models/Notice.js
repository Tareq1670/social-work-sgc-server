import mongoose from "mongoose";

const { Schema, model } = mongoose;

const YEARS = ["all", "1st", "2nd", "3rd", "4th/final", "প্রাক্তন"];

const noticeSchema = new Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    images: { type: [String], default: [] },
    year: { type: String, enum: YEARS, default: "all" },
    category: { type: String, default: "সাধারণ নোটিশ" },
    important: { type: Boolean, default: false },
    publishedBy: {
      userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
      name: { type: String, required: true },
      role: { type: String, required: true },
      avatar: { type: String, default: "" },
    },
    publishDate: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

noticeSchema.index({ publishDate: -1 });
noticeSchema.index({ createdAt: -1 });
noticeSchema.index({ year: 1 });
noticeSchema.index({ "publishedBy.userId": 1 });

export default model("Notice", noticeSchema);