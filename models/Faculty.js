import mongoose from "mongoose";

const { Schema, model } = mongoose;

// Faculty profiles for the public "শিক্ষক-শিক্ষিকা পরিচিতি" section of
// /department-info. This is a *curated presentation* collection: it is not the
// `users` collection (which Better Auth owns and only exposes via User.js as a
// read/join model). A teacher may or may not have a linked account
// (`userId`), and an admin can list a retired/guest faculty member with no
// account at all.
//
// Ordering is explicit (`order`, ascending) so admins/moderators can reorder
// the public grid; ties fall back to `createdAt`.
const facultySchema = new Schema(
  {
    name: { type: String, required: true },

    // Free-text Bengali title, e.g. "সহকারী অধ্যাপক", "প্রভাষক",
    // "বিভাগীয় প্রধান". Kept free-text (not an enum) because the department
    // uses its own local titles; `specializations` below drives filtering.
    designation: { type: String, default: "প্রভাষক" },

    // Optional public status pill shown on the card, e.g. "অবসরপ্রাপ্ত" or
    // "ট্রান্সফার". Free-text (not an enum) so the department can also show
    // "প্রেষণে কর্মরত" / "ছুটিতে"; empty means no pill.
    statusBadge: { type: String, default: "" },

    // Linked account, when the profile belongs to a registered teacher.
    userId: { type: Schema.Types.ObjectId, ref: "User", default: null },

    avatar: { type: String, default: "" },
    bio: { type: String, default: "" },
    email: { type: String, default: "" },
    phone: { type: String, default: "" },
    officeRoom: { type: String, default: "" },
    officeHours: { type: String, default: "" },

    // e.g. ["M.S.S. in Social Work, University of Dhaka", "B.S.S. (Hons)"]
    qualifications: { type: [String], default: [] },

    // Filter categories used by the public grid (URLSearchParams `specialization`).
    specializations: { type: [String], default: [] },

    subjects: { type: [String], default: [] },

    // Featured profiles are pinned to the front of the public grid.
    featured: { type: Boolean, default: false },

    // Unpublished profiles stay in the dashboard but never reach the public page.
    isPublic: { type: Boolean, default: true },

    // Lower numbers first; negatives allowed so a profile can be pushed to the top.
    order: { type: Number, default: 0 },

    createdBy: {
      userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
      name: { type: String, required: true },
      role: { type: String, required: true },
    },
  },
  { timestamps: true }
);

facultySchema.index({ isPublic: 1, featured: -1, order: 1, createdAt: 1 });
facultySchema.index({ userId: 1 }, { sparse: true });
facultySchema.index({ specializations: 1 });

export default model("Faculty", facultySchema);
