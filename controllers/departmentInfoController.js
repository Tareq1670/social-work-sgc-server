import { SINGLETON_KEY } from "../models/DepartmentInfo.js";
import DepartmentInfo from "../models/DepartmentInfo.js";

// ---------------------------------------------------------------------------
// Field whitelist. Everything the public page renders is editable, but unknown
// body keys are dropped (the same "validate in the controller, not in
// Mongoose" rule the sibling controllers follow).
// ---------------------------------------------------------------------------

const TEXT_FIELDS = [
  // ১. প্রধান পরিচিতি
  "collegeName",
  "collegeNameEn",
  "collegeAlias",
  "established",
  "collegeIntro",
  "collegeStory",
  "departmentNameEn",
  "departmentTagline",
  "departmentIntro",
  "departmentHistory",
  "vision",
  "mission",
  // ২. শিক্ষক ও কর্মকর্তা
  "facultyIntro",
  "facultyNote",
  // ৩. একাডেমিক তথ্য
  "academicIntro",
  "admissionInfo",
  "curriculum",
  "academicCalendar",
  // ৪. অবকাঠামো
  "facilitiesIntro",
  "researchPublications",
  // ৫. সহ-শিক্ষা
  "practicalTraining",
  "careerOutcomes",
  // ৬. নোটিশ ও যোগাযোগ
  "noticeBoardTitle",
  "noticeBoardNote",
  "officeHours",
  "contactAddress",
  "departmentRoom",
  "departmentBuilding",
  "mapEmbedUrl",
  // প্রশ্নোত্তর
  "queryFormNote",
  "queryRecipient",
];

// Hard caps keep a paste-bomb from producing a document the UI cannot render.
const MAX_TEXT_LENGTH = 6000;
const MAX_SHORT_LENGTH = 200;
const MAX_URL_LENGTH = 1000;
const MAX_LIST_ITEMS = 12;
// The FAQ archive is long by nature, so it gets a bigger cap than the
// card-style lists above.
const MAX_ARCHIVE_ITEMS = 40;

const SHORT_FIELDS = new Set([
  "collegeName",
  "collegeNameEn",
  "collegeAlias",
  "established",
  "departmentNameEn",
  "officeHours",
  "contactAddress",
  "departmentRoom",
  "departmentBuilding",
  "facultyNote",
  "noticeBoardTitle",
  "queryRecipient",
]);

const cleanText = (value, max) => {
  if (value === undefined || value === null) return "";
  return String(value).replace(/\u0000/g, "").trim().slice(0, max);
};

// Normalize a list of strings: trimmed, non-empty, deduplicated, capped.
const cleanStringList = (value, max = MAX_LIST_ITEMS, maxLen = MAX_SHORT_LENGTH) => {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  const out = [];
  for (const entry of value) {
    if (typeof entry !== "string") continue;
    const text = cleanText(entry, maxLen);
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= max) break;
  }
  return out;
};

// Image fields only ever hold uploader output: an absolute http(s) URL (ImageBB)
// or a site-relative path (`/Images/...`). Rejecting everything else keeps a
// mistyped caption out of an `<img src>`, where it would render as a broken
// image on the public page.
const IMAGE_URL_RE = /^(https?:\/\/|\/)[^\s<>"']+$/i;
// Links accept the same shapes and are additionally guarded at render time
// (only http/https become real `<a href>`), so `javascript:` can never land
// in a stored value that the page trusts blindly.
const LINK_URL_RE = IMAGE_URL_RE;

const cleanImage = (value, maxLen = MAX_URL_LENGTH) => {
  const text = cleanText(value, maxLen);
  return text && IMAGE_URL_RE.test(text) ? text : "";
};

const cleanLink = (value) => {
  const text = cleanText(value, MAX_URL_LENGTH);
  return text && LINK_URL_RE.test(text) ? text : "";
};

// Same list normalization as `cleanStringList`, but every surviving entry must
// also pass `cleanImage` (so `["https://…/a.jpg", "bad-not-a-string"]` keeps
// only the URL).
const cleanImageList = (value, max) => {
  if (!Array.isArray(value)) return undefined;
  const seen = new Set();
  const out = [];
  for (const entry of value) {
    const url = cleanImage(entry);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push(url);
    if (out.length >= max) break;
  }
  return out;
};

// ---------------------------------------------------------------------------
// Generic object-list cleaner. Every list-of-cards field (programs, facilities,
// FAQs, …) is "an array of objects, each with a fixed set of string keys" — one
// helper keeps them from drifting apart and guarantees the stored shape exactly
// matches what the public page maps over.
// ---------------------------------------------------------------------------

/**
 * @param {unknown} value            Raw body value (must be an array).
 * @param {Array<{name:string, max?:number, kind?:"text"|"image"|"link"|"enum", values?:string[], fallback?:string}>} schema
 * @param {number}  maxItems         Cap on stored entries.
 * @returns {object[]|undefined}     `undefined` when the body value was not an
 *                                   array (the caller answers 400).
 */
const cleanObjectList = (value, schema, maxItems = MAX_LIST_ITEMS) => {
  if (!Array.isArray(value)) return undefined;
  const out = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const row = {};
    let hasContent = false;

    for (const field of schema) {
      const raw = entry[field.name];
      let cleaned;
      if (field.kind === "image") cleaned = cleanImage(raw);
      else if (field.kind === "link") cleaned = cleanLink(raw);
      else if (field.kind === "enum") {
        const text = cleanText(raw, field.max ?? MAX_SHORT_LENGTH);
        cleaned = field.values.includes(text) ? text : field.fallback ?? field.values[0];
      } else {
        cleaned = cleanText(raw, field.max ?? MAX_TEXT_LENGTH);
      }
      row[field.name] = cleaned;
      if (cleaned) hasContent = true;
    }

    // A card the editor left entirely blank is dropped rather than stored as a
    // row of empty strings the page would render as an empty box.
    if (hasContent) out.push(row);
    if (out.length >= maxItems) break;
  }
  return out;
};

const PROGRAM_SCHEMA = [
  { name: "name", max: MAX_SHORT_LENGTH },
  { name: "duration", max: MAX_SHORT_LENGTH },
  { name: "seats", max: MAX_SHORT_LENGTH },
  { name: "description", max: MAX_TEXT_LENGTH },
];

const SYLLABUS_SCHEMA = [
  { name: "title", max: MAX_SHORT_LENGTH },
  { name: "details", max: MAX_TEXT_LENGTH },
];

const FACILITY_SCHEMA = [
  { name: "title", max: MAX_SHORT_LENGTH },
  { name: "description", max: MAX_TEXT_LENGTH },
  { name: "image", kind: "image" },
];

const ACTIVITY_SCHEMA = [
  { name: "title", max: MAX_SHORT_LENGTH },
  { name: "description", max: MAX_TEXT_LENGTH },
];

const MESSAGE_SCHEMA = [
  { name: "name", max: MAX_SHORT_LENGTH },
  { name: "designation", max: MAX_SHORT_LENGTH },
  { name: "message", max: MAX_TEXT_LENGTH },
  { name: "avatar", kind: "image" },
];

// Stored as `value` (the link URL) + `name` (the label) + `designation`
// (optional one-line description). Reusing MESSAGE_FIELDS keeps the editor's
// generic "name / designation / value" fields working for both messages and
// links without a second row type.
const LINK_SCHEMA = [
  { name: "name", max: MAX_SHORT_LENGTH },
  { name: "designation", max: MAX_SHORT_LENGTH },
  { name: "value", kind: "link" },
];

const TESTIMONIAL_SCHEMA = [
  { name: "name", max: MAX_SHORT_LENGTH },
  { name: "batch", max: MAX_SHORT_LENGTH },
  { name: "message", max: MAX_TEXT_LENGTH },
  { name: "avatar", kind: "image" },
];

const GALLERY_SCHEMA = [
  { name: "url", kind: "image" },
  { name: "caption", max: MAX_SHORT_LENGTH },
  { name: "type", kind: "enum", values: ["image", "video"], fallback: "image" },
];

const FAQ_SCHEMA = [
  { name: "group", max: MAX_SHORT_LENGTH },
  { name: "question", max: MAX_SHORT_LENGTH },
  { name: "answer", max: MAX_TEXT_LENGTH },
];

const STAT_SCHEMA = [
  { name: "label", max: MAX_SHORT_LENGTH },
  { name: "value", max: MAX_SHORT_LENGTH },
];

// Every object-list field on the document, with its sanitizer schema and cap.
const OBJECT_LIST_FIELDS = [
  ["programs", PROGRAM_SCHEMA, MAX_LIST_ITEMS],
  ["syllabus", SYLLABUS_SCHEMA, MAX_LIST_ITEMS],
  ["facilityCards", FACILITY_SCHEMA, MAX_LIST_ITEMS],
  ["clubs", ACTIVITY_SCHEMA, MAX_LIST_ITEMS],
  ["annualEvents", ACTIVITY_SCHEMA, MAX_LIST_ITEMS],
  ["achievements", ACTIVITY_SCHEMA, MAX_LIST_ITEMS],
  ["supportStaff", MESSAGE_SCHEMA, MAX_LIST_ITEMS],
  ["socialLinks", LINK_SCHEMA, MAX_LIST_ITEMS],
  ["testimonials", TESTIMONIAL_SCHEMA, MAX_LIST_ITEMS],
  ["gallery", GALLERY_SCHEMA, MAX_ARCHIVE_ITEMS],
  ["faqs", FAQ_SCHEMA, MAX_ARCHIVE_ITEMS],
  ["stats", STAT_SCHEMA, MAX_LIST_ITEMS],
];

// The two standalone message value-objects (not arrays).
const cleanMessage = (value, schema = MESSAGE_SCHEMA) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out = {};
  for (const field of schema) {
    if (value[field.name] === undefined) continue;
    out[field.name] =
      field.kind === "image"
        ? cleanImage(value[field.name])
        : cleanText(value[field.name], field.max ?? MAX_TEXT_LENGTH);
  }
  return out;
};

// Shape the stored document for the public page. The projection is rebuilt from
// the whitelist below rather than spread from the raw doc, so a key left behind
// by an older schema (e.g. a field that was since removed) can never leak to the
// client — the model no longer strips them itself on `.lean()` reads.
const publicShape = (doc) => {
  if (!doc) return null;

  const out = { _id: doc._id, updatedAt: doc.updatedAt };

  for (const field of TEXT_FIELDS) out[field] = doc[field] ?? "";
  for (const field of ["coverImages", "facilities"]) out[field] = doc[field] ?? [];
  for (const [field] of OBJECT_LIST_FIELDS) out[field] = doc[field] ?? [];
  for (const field of ["principalMessage", "headMessage"]) out[field] = doc[field] ?? null;

  out.lastUpdatedBy = doc.lastUpdatedBy
    ? { name: doc.lastUpdatedBy.name, role: doc.lastUpdatedBy.role, at: doc.lastUpdatedBy.at }
    : null;

  return out;
};

/**
 * GET /api/department-info
 * Public. Always answers 200 with a document — when nothing has been saved yet
 * the response carries `exists: false` and the model defaults, so the public
 * page can render its fallback copy without a special error path.
 */
export const getDepartmentInfo = async (_req, res) => {
  try {
    const doc = await DepartmentInfo.findOne({ key: SINGLETON_KEY }).lean();
    res.json({
      success: true,
      message: "বিভাগ পরিচিতি সফলভাবে আনা হয়েছে",
      data: doc ? publicShape(doc) : null,
      exists: Boolean(doc),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT /api/department-info
 * Admin + moderator. Creates the singleton on first save, then patches it.
 * Partial bodies are fine: only present keys are written.
 */
export const updateDepartmentInfo = async (req, res) => {
  try {
    const body = req.body || {};
    const update = {};

    for (const field of TEXT_FIELDS) {
      if (body[field] === undefined) continue;
      update[field] = cleanText(
        body[field],
        SHORT_FIELDS.has(field) ? MAX_SHORT_LENGTH : MAX_TEXT_LENGTH
      );
    }

    if (body.coverImages !== undefined) {
      const images = cleanImageList(body.coverImages, 8);
      if (images === undefined) {
        return res
          .status(400)
          .json({ success: false, message: "coverImages অবশ্যই একটি অ্যারে হতে হবে" });
      }
      update.coverImages = images;
    }

    if (body.facilities !== undefined) {
      const facilities = cleanStringList(body.facilities, MAX_LIST_ITEMS, MAX_SHORT_LENGTH);
      if (facilities === undefined) {
        return res
          .status(400)
          .json({ success: false, message: "facilities অবশ্যই একটি অ্যারে হতে হবে" });
      }
      update.facilities = facilities;
    }

    for (const [field, schema, maxItems] of OBJECT_LIST_FIELDS) {
      if (body[field] === undefined) continue;
      const rows = cleanObjectList(body[field], schema, maxItems);
      if (rows === undefined) {
        return res
          .status(400)
          .json({ success: false, message: `${field} অবশ্যই একটি অ্যারে হতে হবে` });
      }
      update[field] = rows;
    }

    for (const field of ["principalMessage", "headMessage"]) {
      if (body[field] === undefined) continue;
      const message = cleanMessage(body[field]);
      if (message === undefined) {
        return res
          .status(400)
          .json({ success: false, message: `${field} অবশ্যই একটি অবজেক্ট হতে হবে` });
      }
      update[field] = message;
    }

    if (Object.keys(update).length === 0) {
      return res
        .status(400)
        .json({ success: false, message: "হালনাগাদ করার জন্য কোনো তথ্য পাওয়া যায়নি" });
    }

    update.lastUpdatedBy = {
      userId: req.user.id,
      name: req.user.name || "",
      role: req.user.role,
      at: new Date(),
    };

    // `upsert` keeps the singleton creation race-free enough for a two-admin
    // dashboard; the unique index on `key` is the real guard.
    const doc = await DepartmentInfo.findOneAndUpdate(
      { key: SINGLETON_KEY },
      { $set: update, $setOnInsert: { key: SINGLETON_KEY } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();

    res.json({
      success: true,
      message: "বিভাগ পরিচিতি সফলভাবে হালনাগাদ করা হয়েছে",
      data: publicShape(doc),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
