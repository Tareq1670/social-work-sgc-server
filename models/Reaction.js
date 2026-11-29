import mongoose from "mongoose";

const { Schema, model } = mongoose;

const reactionSchema = new Schema(
  {
    blogId: { type: Schema.Types.ObjectId, ref: "Blog", required: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: {
      type: String,
      enum: ["like", "love", "haha", "sad", "angry"],
      default: "like",
    },
  },
  {
    timestamps: true,
  }
);

reactionSchema.index({ blogId: 1, userId: 1 }, { unique: true });

export default model("Reaction", reactionSchema);