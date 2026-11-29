import mongoose from "mongoose";

const { Schema, model } = mongoose;

const commentSchema = new Schema(
  {
    blogId: { type: Schema.Types.ObjectId, ref: "Blog", required: true },
    author: {
      userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
      name: { type: String, required: true },
      avatar: { type: String, default: "" },
    },
    content: { type: String, required: true },
  },
  {
    timestamps: true,
  }
);

commentSchema.index({ blogId: 1, createdAt: -1 });

export default model("Comment", commentSchema);