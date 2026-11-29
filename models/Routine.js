import mongoose from "mongoose";

const { Schema, model } = mongoose;

const routineSchema = new Schema(
  {
    year: {
      type: String,
      enum: ["1st", "2nd", "3rd", "4th/final"],
      required: true,
    },
    section: { type: String, required: true },
    subjectName: { type: String, required: true },
    roomNo: { type: String, required: true },
    day: {
      type: String,
      enum: [
        "Saturday",
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
      ],
      required: true,
    },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    teacherName: { type: String, default: "" },
    createdBy: {
      userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
      name: { type: String, required: true },
      role: { type: String, required: true },
    },
  },
  {
    timestamps: true,
  }
);

routineSchema.index({ year: 1, section: 1, day: 1 });
routineSchema.index({ "createdBy.userId": 1 });

export default model("Routine", routineSchema);