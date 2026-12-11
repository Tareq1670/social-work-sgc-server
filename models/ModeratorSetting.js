import mongoose from "mongoose";

const { Schema, model } = mongoose;

export const MODERATOR_SETTINGS_DEFAULTS = Object.freeze({
  department: "social-work",
  alerts: Object.freeze({
    newTeacherRegistration: true,
    newReport: true,
    contentReview: true,
  }),
  moderationRules: Object.freeze({
    defaultReportStatus: "Pending",
    requireBlockReason: true,
    confirmBeforePublishOrDelete: true,
  }),
  accessControls: Object.freeze({
    pauseRegistrations: false,
    registrationPauseMessage: "",
    pauseReportSubmissions: false,
  }),
  workspace: Object.freeze({
    defaultLandingRoute: "/dashboard/moderator",
    itemsPerPage: 20,
  }),
});

const moderatorSettingSchema = new Schema(
  {
    moderatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    department: { type: String, default: MODERATOR_SETTINGS_DEFAULTS.department },
    alerts: {
      newTeacherRegistration: { type: Boolean, default: true },
      newReport: { type: Boolean, default: true },
      contentReview: { type: Boolean, default: true },
    },
    moderationRules: {
      defaultReportStatus: {
        type: String,
        enum: ["Pending", "Investigating"],
        default: "Pending",
      },
      requireBlockReason: { type: Boolean, default: true },
      confirmBeforePublishOrDelete: { type: Boolean, default: true },
    },
    accessControls: {
      pauseRegistrations: { type: Boolean, default: false },
      registrationPauseMessage: { type: String, default: "", maxlength: 280 },
      pauseReportSubmissions: { type: Boolean, default: false },
    },
    workspace: {
      defaultLandingRoute: {
        type: String,
        enum: [
          "/dashboard/moderator",
          "/dashboard/moderator/approvals",
          "/dashboard/moderator/reports",
        ],
        default: "/dashboard/moderator",
      },
      itemsPerPage: {
        type: Number,
        enum: [10, 20, 50],
        default: 20,
      },
    },
  },
  {
    timestamps: true,
    collection: "moderator_settings",
  }
);

export default model("ModeratorSetting", moderatorSettingSchema);
