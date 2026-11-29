import mongoose from "mongoose";

const { Schema, model } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    phone: { type: String, unique: true, sparse: true },
    avatar: { type: String, default: "" },
    role: {
      type: String,
      enum: ["student", "teacher", "moderator", "admin"],
      default: "student",
    },
    isApproved: { type: Boolean, default: true },
    isBlocked: { type: Boolean, default: false },
    year: {
      type: String,
      enum: ["1st", "2nd", "3rd", "4th/final", "প্রাক্তন"],
    },
    section: String,
    studentId: { type: String, unique: true, sparse: true },
    designation: String,
    department: { type: String, default: "Social Work" },
    qualifications: String,
    teacherId: String,
    subjects: [String],
    bio: String,
    address: String,
    semester: String,
    expertise: String,
    // Moderators only: do they also hold student status? Left without a
    // schema default on purpose — an absent value means "not answered yet"
    // and lets the client fall back to detecting academic data.
    alsoStudent: { type: Boolean },
  },
  {
    collection: "users",
    timestamps: true,
  }
);

userSchema.index({ role: 1 });
userSchema.index({ isApproved: 1 });
userSchema.index({ isBlocked: 1 });

export default model("User", userSchema);