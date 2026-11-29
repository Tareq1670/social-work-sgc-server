import mongoose from "mongoose";

const { Schema, model } = mongoose;

const assignmentSchema = new Schema(
  {
    title: { type: String, required: true },
    description: { type: String, required: true },
    targetYear: {
      type: String,
      enum: ["1st", "2nd", "3rd", "4th/final", "প্রাক্তন"],
      required: true,
    },
    deadline: { type: Date, required: true },
    additionalInstructions: { type: String, default: "" },
    images: { type: [String], default: [] },
    createdBy: {
      userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
      name: { type: String, required: true },
      role: { type: String, required: true },
      avatar: { type: String, default: "" },
    },
    status: {
      type: String,
      enum: ["active", "expired"],
      default: "active",
    },
  },
  {
    timestamps: true,
  }
);

assignmentSchema.index({ targetYear: 1, createdAt: -1 });
assignmentSchema.index({ status: 1 });
assignmentSchema.index({ deadline: 1 });
assignmentSchema.index({ "createdBy.userId": 1 });

export default model("Assignment", assignmentSchema);