import mongoose from "mongoose";
import Faculty from "../models/Faculty.js";
import User from "../models/User.js";

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const MAX_LIMIT = 50;
const MAX_NAME = 120;
const MAX_SHORT = 200;
const MAX_TEXT = 4000;
const MAX_LISTS = 12;
const MAX_LIST_ITEM = 200;
const MAX_ORDER = 100000;

const cleanText = (value, max) => {
  if (value === undefined || value === null) return "";
  return String(value).replace(/\u0000/g, "").trim().slice(0, max);
};

const cleanStringList = (value, max = MAX_LISTS, maxLen = MAX_LIST_ITEM) => {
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

const cleanOrder = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(-MAX_ORDER, Math.min(MAX_ORDER, Math.round(parsed)));
};

// A linked account must be a real ObjectId or omitted entirely.
const cleanUserId = (value) => {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  return mongoose.isValidObjectId(value) ? value : false;
};

const normalizeSort = (sort) => {
  const allowed = ["order", "createdAt", "name", "designation"];
  const desc = typeof sort === "string" && sort.startsWith("-");
  const field = desc ? sort.slice(1) : sort;
  if (!allowed.includes(field)) return { featured: -1, order: 1, createdAt: 1 };
  // Featured first regardless of the requested field keeps the pinned
  // profiles at the top of the public grid.
  return { featured: -1, [field]: desc ? -1 : 1, order: 1 };
};

// Shape a stored document for a response. `__v` and the creator audit block are
// internal; `userId` is kept because the staff dashboard uses it to tell an
// account-linked profile from a hand-entered one (it is the profile's own
// account id, never another user's data).
const publicShape = (doc) => {
  const { __v, createdBy, ...rest } = doc;
  return rest;
};

/**
 * Materialize a `Faculty` row for every approved, non-blocked teacher account
 * that does not have one yet, so the dashboard list is never empty for a
 * department that already has registered teachers and the public grid shows
 * them without an admin having to add each one by hand.
 *
 * Only ever called on the staff view (`all=1`) — the public read stays a pure
 * read. Idempotent: `userId` is unique per profile, and we skip accounts that
 * already have a row (including rows an admin deliberately unpublished). Also
 * repairs profiles whose linked account no longer exists.
 */
const syncTeacherProfiles = async (actor) => {
  const teachers = await User.find({
    role: "teacher",
    isApproved: true,
    isBlocked: { $ne: true },
  })
    .select("_id name designation qualifications avatar email bio subjects")
    .lean();

  // Repair orphaned links first: a profile can outlive the account it pointed at
  // (the account deleted, or the DB re-seeded). Clearing the dangling id turns
  // the row back into an ordinary manual profile instead of a link nothing can
  // resolve — and prevents the duplicate that would otherwise appear when the
  // same person signs up again.
  const linkedIds = await Faculty.distinct("userId", { userId: { $ne: null } });
  if (linkedIds.length > 0) {
    const alive = await User.find({ _id: { $in: linkedIds } }).select("_id").lean();
    const aliveSet = new Set(alive.map((u) => String(u._id)));
    const orphaned = linkedIds.filter((id) => !aliveSet.has(String(id)));
    if (orphaned.length > 0) {
      await Faculty.updateMany({ userId: { $in: orphaned } }, { $set: { userId: null } });
    }
  }

  if (teachers.length === 0) return;

  const existing = await Faculty.find({ userId: { $in: teachers.map((t) => t._id) } })
    .select("userId")
    .lean();
  const linked = new Set(existing.map((row) => String(row.userId)));

  const missing = teachers.filter((t) => !linked.has(String(t._id)));
  if (missing.length === 0) return;

  // Append new rows after whatever is already ordered, keeping the created
  // accounts' relative order stable.
  const last = await Faculty.findOne({}).sort({ order: -1 }).select("order").lean();
  let next = (last?.order ?? 0) + 1;

  await Faculty.insertMany(
    missing.map((teacher) => ({
      name: teacher.name,
      designation: teacher.designation || "প্রভাষক",
      userId: teacher._id,
      avatar: teacher.avatar || "",
      email: teacher.email || "",
      bio: teacher.bio || "",
      qualifications: teacher.qualifications ? [teacher.qualifications] : [],
      subjects: Array.isArray(teacher.subjects) ? teacher.subjects : [],
      isPublic: true,
      order: next++,
      createdBy: {
        userId: actor?.id,
        name: actor?.name || "সিস্টেম",
        role: actor?.role || "admin",
      },
    })),
    { ordered: false }
  );
};

/**
 * GET /api/faculty
 *
 * Public by default (only `isPublic: true` profiles). Staff dashboards pass
 * `all=1`, which the router reaches through `optionalVerifyToken` — the
 * controller then requires `req.user` for the widened view (an anonymous
 * `all=1` is ignored, so a draft can never leak) — to also see drafts and to
 * filter by publication state.
 *
 * Query: search, specialization, featured, isPublic, sort, page, limit, all
 */
export const listFaculty = async (req, res) => {
  try {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), MAX_LIMIT);
    const { search, specialization, featured, isPublic, sort, all } = req.query;

    const staffView = (all === "1" || all === "true") && Boolean(req.user);

    // Dashboard views lazily back-fill rows for newly approved teachers.
    if (staffView) {
      await syncTeacherProfiles(req.user);
    }

    const filter = {};

    if (!staffView) {
      filter.isPublic = true;
    } else if (isPublic === "true" || isPublic === "false") {
      filter.isPublic = isPublic === "true";
    }

    if (featured === "true" || featured === "false") {
      filter.featured = featured === "true";
    }

    if (specialization && specialization !== "all") {
      filter.specializations = specialization;
    }

    if (search && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      filter.$or = [
        { name: rx },
        { designation: rx },
        { statusBadge: rx },
        { bio: rx },
        { qualifications: rx },
        { specializations: rx },
        { subjects: rx },
      ];
    }

    // Filter dropdown values are collected from *published* profiles only, so
    // the public UI never offers a category that would yield zero results.
    const [items, total, specializationPool] = await Promise.all([
      Faculty.find(filter)
        .sort(normalizeSort(sort))
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Faculty.countDocuments(filter),
      Faculty.distinct("specializations", { isPublic: true }),
    ]);

    res.json({
      success: true,
      message: "শিক্ষক তালিকা সফলভাবে আনা হয়েছে",
      data: items.map(publicShape),
      specializations: specializationPool.filter(Boolean).sort((a, b) =>
        a.localeCompare(b, "bn")
      ),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

const STAFF_ROLES = ["moderator", "admin"];

/**
 * POST /api/faculty
 * Moderator + admin (route guard). Staff-created only — never the teacher
 * themselves, so `createdBy` is always populated.
 */
export const createFaculty = async (req, res) => {
  try {
    const body = req.body || {};
    const name = cleanText(body.name, MAX_NAME);
    if (!name) {
      return res.status(400).json({ success: false, message: "শিক্ষকের নাম আবশ্যক" });
    }

    const linkedUserId = cleanUserId(body.userId);
    if (linkedUserId === false) {
      return res
        .status(400)
        .json({ success: false, message: "userId সঠিক ObjectId নয়" });
    }

    const qualifications = cleanStringList(body.qualifications);
    const specializations = cleanStringList(body.specializations);
    const subjects = cleanStringList(body.subjects);

    const faculty = await Faculty.create({
      name,
      designation: cleanText(body.designation, MAX_SHORT) || "প্রভাষক",
      statusBadge: cleanText(body.statusBadge, MAX_SHORT),
      userId: linkedUserId ?? null,
      avatar: cleanText(body.avatar, 1000),
      bio: cleanText(body.bio, MAX_TEXT),
      email: cleanText(body.email, MAX_SHORT),
      phone: cleanText(body.phone, MAX_SHORT),
      officeRoom: cleanText(body.officeRoom, MAX_SHORT),
      officeHours: cleanText(body.officeHours, MAX_SHORT),
      qualifications: qualifications ?? [],
      specializations: specializations ?? [],
      subjects: subjects ?? [],
      featured: Boolean(body.featured),
      isPublic: body.isPublic === undefined ? true : Boolean(body.isPublic),
      order: cleanOrder(body.order),
      createdBy: {
        userId: req.user.id,
        name: req.user.name || "",
        role: req.user.role,
      },
    });

    res.status(201).json({
      success: true,
      message: "শিক্ষক প্রোফাইল সফলভাবে তৈরি করা হয়েছে",
      data: faculty,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PATCH /api/faculty/:id
 * Moderator + admin. Owner-or-admin is *not* the rule here (unlike notices):
 * any moderator may edit any profile — that is the stated product requirement.
 */
export const updateFaculty = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "শিক্ষক আইডি সঠিক নয়" });
    }

    const faculty = await Faculty.findById(id);
    if (!faculty) {
      return res.status(404).json({ success: false, message: "শিক্ষক প্রোফাইল পাওয়া যায়নি" });
    }

    const body = req.body || {};

    if (body.name !== undefined) {
      const name = cleanText(body.name, MAX_NAME);
      if (!name) {
        return res.status(400).json({ success: false, message: "শিক্ষকের নাম আবশ্যক" });
      }
      faculty.name = name;
    }
    if (body.designation !== undefined) {
      faculty.designation = cleanText(body.designation, MAX_SHORT) || "প্রভাষক";
    }
    if (body.statusBadge !== undefined) {
      faculty.statusBadge = cleanText(body.statusBadge, MAX_SHORT);
    }
    if (body.userId !== undefined) {
      const linkedUserId = cleanUserId(body.userId);
      if (linkedUserId === false) {
        return res.status(400).json({ success: false, message: "userId সঠিক ObjectId নয়" });
      }
      faculty.userId = linkedUserId ?? null;
    }
    if (body.avatar !== undefined) faculty.avatar = cleanText(body.avatar, 1000);
    if (body.bio !== undefined) faculty.bio = cleanText(body.bio, MAX_TEXT);
    if (body.email !== undefined) faculty.email = cleanText(body.email, MAX_SHORT);
    if (body.phone !== undefined) faculty.phone = cleanText(body.phone, MAX_SHORT);
    if (body.officeRoom !== undefined) {
      faculty.officeRoom = cleanText(body.officeRoom, MAX_SHORT);
    }
    if (body.officeHours !== undefined) {
      faculty.officeHours = cleanText(body.officeHours, MAX_SHORT);
    }
    if (body.qualifications !== undefined) {
      const list = cleanStringList(body.qualifications);
      if (list === undefined) {
        return res
          .status(400)
          .json({ success: false, message: "qualifications অবশ্যই একটি অ্যারে হতে হবে" });
      }
      faculty.qualifications = list;
    }
    if (body.specializations !== undefined) {
      const list = cleanStringList(body.specializations);
      if (list === undefined) {
        return res
          .status(400)
          .json({ success: false, message: "specializations অবশ্যই একটি অ্যারে হতে হবে" });
      }
      faculty.specializations = list;
    }
    if (body.subjects !== undefined) {
      const list = cleanStringList(body.subjects);
      if (list === undefined) {
        return res
          .status(400)
          .json({ success: false, message: "subjects অবশ্যই একটি অ্যারে হতে হবে" });
      }
      faculty.subjects = list;
    }
    if (body.featured !== undefined) faculty.featured = Boolean(body.featured);
    if (body.isPublic !== undefined) faculty.isPublic = Boolean(body.isPublic);
    if (body.order !== undefined) faculty.order = cleanOrder(body.order);

    await faculty.save();

    res.json({
      success: true,
      message: "শিক্ষক প্রোফাইল সফলভাবে হালনাগাদ করা হয়েছে",
      data: faculty,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * DELETE /api/faculty/:id
 * Admin only (route guard) — removing a public-facing profile is destructive
 * enough to leave moderators out.
 */
export const deleteFaculty = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "শিক্ষক আইডি সঠিক নয়" });
    }

    const faculty = await Faculty.findById(id);
    if (!faculty) {
      return res.status(404).json({ success: false, message: "শিক্ষক প্রোফাইল পাওয়া যায়নি" });
    }

    await faculty.deleteOne();

    res.json({ success: true, message: "শিক্ষক প্রোফাইল মুছে ফেলা হয়েছে", data: null });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/faculty/reorder
 * Body: { items: [{ id, order }, ...] } — one transaction-free bulk write.
 * Admin + moderator, since the sidebar reorder UI is shared by both panels.
 */
export const reorderFaculty = async (req, res) => {
  try {
    const items = req.body?.items;
    if (!Array.isArray(items) || items.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: "items অবশ্যই একটি অ্যারে হতে হবে" });
    }
    if (items.length > MAX_LIMIT) {
      return res
        .status(400)
        .json({ success: false, message: `একবারে সর্বোচ্চ ${MAX_LIMIT}টি আইটেম সাজানো যাবে` });
    }

    const operations = [];
    for (const item of items) {
      if (!mongoose.isValidObjectId(item?.id)) {
        return res
          .status(400)
          .json({ success: false, message: "প্রতিটি আইটেমে সঠিক id থাকতে হবে" });
      }
      operations.push({
        updateOne: {
          filter: { _id: item.id },
          update: { $set: { order: cleanOrder(item.order) } },
        },
      });
    }

    const result = await Faculty.bulkWrite(operations);

    res.json({
      success: true,
      message: "শিক্ষক তালিকার ক্রম সফলভাবে সংরক্ষণ করা হয়েছে",
      data: { matched: result.matchedCount, modified: result.modifiedCount },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Re-exported so the route file can keep a single source of truth when it
// decides which roles may reach each handler.
export const FACULTY_STAFF_ROLES = STAFF_ROLES;
