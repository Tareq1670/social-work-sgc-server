import mongoose from "mongoose";

const { Schema, model } = mongoose;

// Each hero slide is a value object inside the singleton document, not a
// standalone row — no _id keeps the public payload small and stable.
const SLIDE_SCHEMA = new Schema(
  {
    // Stable id for CRUD operations; generated in controller for new slides.
    id: { type: String, default: "" },
    image: { type: String, default: "" },
    alt: { type: String, default: "" },
    eyebrow: { type: String, default: "" },
    title: { type: String, default: "" },
    titleEm: { type: String, default: "" },
    text: { type: String, default: "" },
    quote: { type: String, default: "" },
    // Optional per-slide CTA overrides; empty values fall back to shared CTA.
    primaryCtaText: { type: String, default: "" },
    primaryCtaHref: { type: String, default: "" },
    secondaryCtaText: { type: String, default: "" },
    secondaryCtaHref: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const heroSchema = new Schema(
  {
    // Singleton guard: the controller always reads/writes key "main".
    key: { type: String, default: "main", unique: true, immutable: true },

    slides: { type: [SLIDE_SCHEMA], default: [] },

    // CTA buttons rendered on every slide.
    primaryCtaText: { type: String, default: "" },
    primaryCtaHref: { type: String, default: "" },
    secondaryCtaText: { type: String, default: "" },
    secondaryCtaHref: { type: String, default: "" },

    // Attribution shown under the quote card.
    noteAttribution: { type: String, default: "" },

    lastUpdatedBy: {
      userId: { type: Schema.Types.ObjectId, ref: "User" },
      name: { type: String, default: "" },
      role: { type: String, default: "" },
      at: { type: Date },
    },
  },
  { timestamps: true }
);

heroSchema.index({ updatedAt: -1 });

export const SINGLETON_KEY = "main";

export default model("Hero", heroSchema);
