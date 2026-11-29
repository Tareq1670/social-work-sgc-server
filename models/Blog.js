import mongoose from "mongoose";

const { Schema, model } = mongoose;

const blogSchema = new Schema(
  {
    title: { type: String, required: true },
    type: {
      type: String,
      enum: [
        "social-work",
        "academic",
        "field-work",
        "research",
        "development",
        "welfare",
        "experience",
        "others",
      ],
      required: true,
    },
    description: { type: String, required: true },
    images: { type: [String], default: [] },
    author: {
      userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
      name: { type: String, required: true },
      role: { type: String, required: true },
      avatar: { type: String, default: "" },
    },
    reactionCount: { type: Number, default: 0 },
    commentCount: { type: Number, default: 0 },
    shareCount: { type: Number, default: 0 },
  },
  {
    timestamps: true,
  }
);

blogSchema.index({ createdAt: -1 });
blogSchema.index({ type: 1 });
blogSchema.index({ "author.userId": 1 });

export default model("Blog", blogSchema);