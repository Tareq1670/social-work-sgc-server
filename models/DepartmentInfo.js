import mongoose from "mongoose";

const { Schema, model } = mongoose;

// The public "বিভাগ পরিচিতি" (/department-info) page renders one singleton
// document. The controller always reads/writes the single `key: "main"` row, so
// `key` is effectively a constant that makes accidental duplicates impossible
// (also enforced by a unique index).
//
// Every sub-schema below sets `_id: false`: these are value objects inside one
// document, not standalone rows, and a stray ObjectId on each FAQ item would
// only bloat the payload the public page renders.

// অধ্যক্ষের বাণী / বিভাগীয় প্রধানের বাণী.
const MESSAGE_SCHEMA = new Schema(
  {
    name: { type: String, default: "" },
    designation: { type: String, default: "" },
    message: { type: String, default: "" },
    avatar: { type: String, default: "" },
  },
  { _id: false }
);

// সোশ্যাল মিডিয়া লিংক / পার্টনার ভিজিট লিংক. Same shape as a message, but the
// payload lives in `value` (the URL) instead of `message`, so it can go straight
// into an `<a href>` without a second normalization step.
const LINK_SCHEMA = new Schema(
  {
    name: { type: String, default: "" },
    designation: { type: String, default: "" },
    value: { type: String, default: "" },
  },
  { _id: false }
);

// অফারকৃত প্রোগ্রাম — e.g. বি.এস.এস. (অনার্স), এম.এস.এস.
const PROGRAM_SCHEMA = new Schema(
  {
    name: { type: String, default: "" },
    duration: { type: String, default: "" },
    seats: { type: String, default: "" },
    description: { type: String, default: "" },
  },
  { _id: false }
);

// সিলেবাস / কোর্স তালিকা — a labelled text list the dashboard edits as one
// multi-line block ("প্রথম বর্ষ\nদ্বিতীয় বর্ষ …").
const SYLLABUS_SCHEMA = new Schema(
  {
    title: { type: String, default: "" },
    details: { type: String, default: "" },
  },
  { _id: false }
);

// অবকাঠামো ও সুযোগ-সুবিধা কার্ড.
const FACILITY_SCHEMA = new Schema(
  {
    title: { type: String, default: "" },
    description: { type: String, default: "" },
    image: { type: String, default: "" },
  },
  { _id: false }
);

// সহ-শিক্ষা কার্যক্রম: ক্লাব / বার্ষিক ইভেন্ট / অর্জন.
const ACTIVITY_SCHEMA = new Schema(
  {
    title: { type: String, default: "" },
    description: { type: String, default: "" },
  },
  { _id: false }
);

// শিক্ষার্থীদের মতামত.
const TESTIMONIAL_SCHEMA = new Schema(
  {
    name: { type: String, default: "" },
    batch: { type: String, default: "" },
    message: { type: String, default: "" },
    avatar: { type: String, default: "" },
  },
  { _id: false }
);

// ফটো ও ভিডিও গ্যালারি.
const GALLERY_SCHEMA = new Schema(
  {
    url: { type: String, default: "" },
    caption: { type: String, default: "" },
    type: { type: String, enum: ["image", "video"], default: "image" },
  },
  { _id: false }
);

// সাধারণ প্রশ্ন (FAQ) — the page groups them by `group` (e.g. "ভর্তি").
const FAQ_SCHEMA = new Schema(
  {
    group: { type: String, default: "সাধারণ" },
    question: { type: String, default: "" },
    answer: { type: String, default: "" },
  },
  { _id: false }
);

// স্ট্যাট কাউন্টার — `value` is a free-text Bengali number so "১২০+" works.
const STAT_SCHEMA = new Schema(
  {
    label: { type: String, default: "" },
    value: { type: String, default: "" },
  },
  { _id: false }
);

const departmentInfoSchema = new Schema(
  {
    key: { type: String, default: "main", unique: true, immutable: true },

    // ---- ১. প্রধান পরিচিতি (Overview & Header) ----
    collegeName: { type: String, default: "সখিপুর সরকারি কলেজ" },
    collegeNameEn: { type: String, default: "Sakhipur Govt. College" },
    collegeAlias: { type: String, default: "" },
    established: { type: String, default: "" },
    collegeIntro: { type: String, default: "" },
    collegeStory: { type: String, default: "" },
    coverImages: { type: [String], default: [] },

    departmentNameEn: { type: String, default: "Department of Social Work" },
    departmentTagline: { type: String, default: "" },
    departmentIntro: { type: String, default: "" },
    departmentHistory: { type: String, default: "" },
    vision: { type: String, default: "" },
    mission: { type: String, default: "" },

    // ---- ২. শিক্ষক ও কর্মকর্তা ----
    principalMessage: { type: MESSAGE_SCHEMA, default: () => ({}) },
    headMessage: { type: MESSAGE_SCHEMA, default: () => ({}) },
    // The faculty grid itself lives in the `faculties` collection; this is only
    // the caption/note the department adds above it.
    facultyIntro: { type: String, default: "" },
    facultyNote: { type: String, default: "" },
    supportStaff: { type: [MESSAGE_SCHEMA], default: [] },

    // ---- ৩. একাডেমিক তথ্য ----
    academicIntro: { type: String, default: "" },
    programs: { type: [PROGRAM_SCHEMA], default: [] },
    admissionInfo: { type: String, default: "" },
    curriculum: { type: String, default: "" },
    syllabus: { type: [SYLLABUS_SCHEMA], default: [] },
    academicCalendar: { type: String, default: "" },

    // ---- ৪. অবকাঠামো ও সুযোগ-সুবিধা ----
    facilities: { type: [String], default: [] },
    facilitiesIntro: { type: String, default: "" },
    facilityCards: { type: [FACILITY_SCHEMA], default: [] },
    researchPublications: { type: String, default: "" },

    // ---- ৫. সহ-শিক্ষা ও শিক্ষার্থী কার্যক্রম ----
    clubs: { type: [ACTIVITY_SCHEMA], default: [] },
    annualEvents: { type: [ACTIVITY_SCHEMA], default: [] },
    achievements: { type: [ACTIVITY_SCHEMA], default: [] },
    practicalTraining: { type: String, default: "" },
    careerOutcomes: { type: String, default: "" },

    // ---- ৭. নোটিশ ও যোগাযোগ ----
    noticeBoardTitle: { type: String, default: "" },
    noticeBoardNote: { type: String, default: "" },
    officeHours: { type: String, default: "" },
    contactAddress: { type: String, default: "" },
    departmentRoom: { type: String, default: "" },
    departmentBuilding: { type: String, default: "" },
    mapEmbedUrl: { type: String, default: "" },
    socialLinks: { type: [LINK_SCHEMA], default: [] },

    // ---- ইন্টারেক্টিভ এলিমেন্ট ও মিডিয়া ----
    gallery: { type: [GALLERY_SCHEMA], default: [] },
    testimonials: { type: [TESTIMONIAL_SCHEMA], default: [] },
    stats: { type: [STAT_SCHEMA], default: [] },

    // ---- প্রশ্নোত্তর ও দ্রুত সহায়তা ----
    faqs: { type: [FAQ_SCHEMA], default: [] },
    queryFormNote: { type: String, default: "" },
    queryRecipient: { type: String, default: "" },

    lastUpdatedBy: {
      userId: { type: Schema.Types.ObjectId, ref: "User" },
      name: { type: String, default: "" },
      role: { type: String, default: "" },
      at: { type: Date },
    },
  },
  { timestamps: true }
);

// Whichever serverless/browser request wins the first create, this index keeps
// the singleton honest even if two admins save at the same moment.
departmentInfoSchema.index({ updatedAt: -1 });

export const SINGLETON_KEY = "main";

export default model("DepartmentInfo", departmentInfoSchema);
