import crypto from "node:crypto";
import Hero, { SINGLETON_KEY } from "../models/Hero.js";

const MAX_SLIDES = 8;
const MAX_SHORT_LENGTH = 200;
const MAX_TEXT_LENGTH = 1200;
const MAX_URL_LENGTH = 1000;
const MAX_HREF_LENGTH = 300;

const SLIDE_FIELDS = [
  { name: "image", kind: "image" },
  { name: "alt", max: MAX_SHORT_LENGTH },
  { name: "eyebrow", max: MAX_SHORT_LENGTH },
  { name: "title", max: MAX_SHORT_LENGTH },
  { name: "titleEm", max: MAX_SHORT_LENGTH },
  { name: "text", max: MAX_TEXT_LENGTH },
  { name: "quote", max: MAX_TEXT_LENGTH },
  { name: "primaryCtaText", max: MAX_SHORT_LENGTH },
  { name: "primaryCtaHref", max: MAX_HREF_LENGTH, kind: "href" },
  { name: "secondaryCtaText", max: MAX_SHORT_LENGTH },
  { name: "secondaryCtaHref", max: MAX_HREF_LENGTH, kind: "href" },
];

const TEXT_FIELDS = [
  { name: "primaryCtaText", max: MAX_SHORT_LENGTH },
  { name: "primaryCtaHref", max: MAX_HREF_LENGTH, kind: "href" },
  { name: "secondaryCtaText", max: MAX_SHORT_LENGTH },
  { name: "secondaryCtaHref", max: MAX_HREF_LENGTH, kind: "href" },
  { name: "noteAttribution", max: MAX_SHORT_LENGTH },
];

const IMAGE_URL_RE = /^(https?:\/\/|\/)[^\s<>"']+$/i;
// Allow site-relative paths, hash anchors, and http(s) URLs for CTA links.
const HREF_RE = /^(https?:\/\/|\/|#)[^\s<>"']*$/i;

const cleanText = (value, max) => {
  if (value === undefined || value === null) return "";
  return String(value).replace(/\u0000/g, "").trim().slice(0, max);
};

const cleanImage = (value) => {
  const text = cleanText(value, MAX_URL_LENGTH);
  return text && IMAGE_URL_RE.test(text) ? text : "";
};

const cleanHref = (value) => {
  const text = cleanText(value, MAX_HREF_LENGTH);
  return text && HREF_RE.test(text) ? text : "";
};

const makeSlideId = () => {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return crypto.randomBytes(12).toString("hex");
};

const normalizeSlideId = (slide, fallbackIndex) => {
  const id = cleanText(slide?.id, 100);
  return id || `legacy-${fallbackIndex + 1}`;
};

const cleanSlide = (entry, { partial = false, existing = null } = {}) => {
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
  const base = existing || {};
  const row = {};

  for (const field of SLIDE_FIELDS) {
    if (partial && entry[field.name] === undefined) {
      row[field.name] = base[field.name] ?? "";
      continue;
    }
    if (field.kind === "image") row[field.name] = cleanImage(entry[field.name]);
    else if (field.kind === "href") row[field.name] = cleanHref(entry[field.name]);
    else row[field.name] = cleanText(entry[field.name], field.max ?? MAX_TEXT_LENGTH);
  }

  if (partial && entry.isActive === undefined) {
    row.isActive = typeof base.isActive === "boolean" ? base.isActive : true;
  } else if (entry.isActive === undefined) {
    row.isActive = typeof base.isActive === "boolean" ? base.isActive : true;
  } else {
    row.isActive = Boolean(entry.isActive);
  }

  row.id = normalizeSlideId(entry.id ? entry : base, 0);
  if (existing?.id) row.id = existing.id;
  else if (cleanText(entry.id, 100)) row.id = cleanText(entry.id, 100);

  return row;
};

const cleanSlides = (value) => {
  if (!Array.isArray(value)) return undefined;
  const out = [];

  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const row = cleanSlide(entry);
    if (!row) continue;
    if (!row.id) row.id = makeSlideId();

    const hasContent = SLIDE_FIELDS.some((f) => row[f.name]) || row.isActive === false;
    // Drop fully empty rows so the public slider never renders a blank slide.
    if (hasContent) out.push(row);
    if (out.length >= MAX_SLIDES) break;
  }

  return out;
};

const publicSlideShape = (slide, index) => ({
  id: normalizeSlideId(slide, index),
  image: slide?.image ?? "",
  alt: slide?.alt ?? "",
  eyebrow: slide?.eyebrow ?? "",
  title: slide?.title ?? "",
  titleEm: slide?.titleEm ?? "",
  text: slide?.text ?? "",
  quote: slide?.quote ?? "",
  primaryCtaText: slide?.primaryCtaText ?? "",
  primaryCtaHref: slide?.primaryCtaHref ?? "",
  secondaryCtaText: slide?.secondaryCtaText ?? "",
  secondaryCtaHref: slide?.secondaryCtaHref ?? "",
  isActive: typeof slide?.isActive === "boolean" ? slide.isActive : true,
});

const publicShape = (doc) => {
  if (!doc) return null;
  return {
    _id: doc._id,
    slides: Array.isArray(doc.slides)
      ? doc.slides.map((slide, index) => publicSlideShape(slide, index))
      : [],
    primaryCtaText: doc.primaryCtaText ?? "",
    primaryCtaHref: doc.primaryCtaHref ?? "",
    secondaryCtaText: doc.secondaryCtaText ?? "",
    secondaryCtaHref: doc.secondaryCtaHref ?? "",
    noteAttribution: doc.noteAttribution ?? "",
    lastUpdatedBy: doc.lastUpdatedBy
      ? {
          name: doc.lastUpdatedBy.name ?? "",
          role: doc.lastUpdatedBy.role ?? "",
          at: doc.lastUpdatedBy.at ?? null,
        }
      : null,
    updatedAt: doc.updatedAt ?? null,
  };
};

const touchMeta = (req) => ({
  "lastUpdatedBy.userId": req.user.id,
  "lastUpdatedBy.name": req.user.name || "",
  "lastUpdatedBy.role": req.user.role,
  "lastUpdatedBy.at": new Date(),
});

const ensureHeroDoc = async () =>
  Hero.findOneAndUpdate(
    { key: SINGLETON_KEY },
    { $setOnInsert: { key: SINGLETON_KEY, slides: [] } },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );

const validateSlidePayload = (row, indexLabel = "") => {
  if (!row.image) {
    return {
      ok: false,
      message: indexLabel
        ? `${indexLabel}-এর ব্যাকগ্রাউন্ড ছবি আবশ্যক`
        : "ব্যাকগ্রাউন্ড ছবি আবশ্যক",
    };
  }
  if (!row.title && !row.titleEm) {
    return {
      ok: false,
      message: indexLabel ? `${indexLabel}-এর শিরোনাম দিন` : "শিরোনাম দিন",
    };
  }
  if (!row.text) {
    return {
      ok: false,
      message: indexLabel ? `${indexLabel}-এর বিবরণ দিন` : "বিবরণ দিন",
    };
  }
  return { ok: true };
};

/**
 * GET /api/hero
 * Public. Returns null data with exists:false before the first admin save so
 * the landing page can fall back to its built-in defaults.
 */
export const getHero = async (_req, res) => {
  try {
    const doc = await Hero.findOne({ key: SINGLETON_KEY }).lean();
    res.json({
      success: true,
      message: "হিরো সেকশন সফলভাবে আনা হয়েছে",
      data: doc ? publicShape(doc) : null,
      exists: Boolean(doc),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * PUT/PATCH /api/hero
 * Admin only. Partial update: only present keys are written.
 */
export const updateHero = async (req, res) => {
  try {
    const body = req.body || {};
    const update = {};

    if (body.slides !== undefined) {
      const slides = cleanSlides(body.slides);
      if (slides === undefined) {
        return res
          .status(400)
          .json({ success: false, message: "slides অবশ্যই একটি অ্যারে হতে হবে" });
      }
      if (slides.length === 0) {
        return res.status(400).json({
          success: false,
          message: "কমপক্ষে একটি স্লাইড প্রয়োজন",
        });
      }
      for (let i = 0; i < slides.length; i += 1) {
        const check = validateSlidePayload(slides[i], `স্লাইড ${i + 1}`);
        if (!check.ok) {
          return res.status(400).json({ success: false, message: check.message });
        }
      }
      update.slides = slides;
    }

    for (const field of TEXT_FIELDS) {
      if (body[field.name] === undefined) continue;
      update[field.name] =
        field.kind === "href"
          ? cleanHref(body[field.name])
          : cleanText(body[field.name], field.max ?? MAX_SHORT_LENGTH);
    }

    if (Object.keys(update).length === 0) {
      return res.status(400).json({
        success: false,
        message: "হালনাগাদ করার জন্য কোনো তথ্য পাওয়া যায়নি",
      });
    }

    update.lastUpdatedBy = {
      userId: req.user.id,
      name: req.user.name || "",
      role: req.user.role,
      at: new Date(),
    };

    const doc = await Hero.findOneAndUpdate(
      { key: SINGLETON_KEY },
      { $set: update, $setOnInsert: { key: SINGLETON_KEY } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();

    res.json({
      success: true,
      message: "হিরো সেকশন সফলভাবে হালনাগাদ করা হয়েছে",
      data: publicShape(doc),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/** POST /api/hero/slides — admin only. */
export const createHeroSlide = async (req, res) => {
  try {
    const doc = await ensureHeroDoc();
    if ((doc.slides || []).length >= MAX_SLIDES) {
      return res.status(400).json({
        success: false,
        message: `সর্বোচ্চ ${MAX_SLIDES} টি স্লাইড যোগ করা যাবে`,
      });
    }

    const row = cleanSlide(req.body || {});
    if (!row) {
      return res.status(400).json({ success: false, message: "অবৈধ স্লাইড তথ্য" });
    }
    row.id = makeSlideId();

    const check = validateSlidePayload(row);
    if (!check.ok) {
      return res.status(400).json({ success: false, message: check.message });
    }

    doc.slides.push(row);
    doc.lastUpdatedBy = {
      userId: req.user.id,
      name: req.user.name || "",
      role: req.user.role,
      at: new Date(),
    };
    await doc.save();

    const fresh = doc.toObject();
    res.status(201).json({
      success: true,
      message: "হিরো স্লাইড যোগ করা হয়েছে",
      data: publicShape(fresh),
      slide: publicSlideShape(row, doc.slides.length - 1),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/** PUT/PATCH /api/hero/slides/:id — admin only. */
export const updateHeroSlide = async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await ensureHeroDoc();
    const index = (doc.slides || []).findIndex(
      (slide, i) => normalizeSlideId(slide, i) === id
    );
    if (index === -1) {
      return res.status(404).json({ success: false, message: "স্লাইড পাওয়া যায়নি" });
    }

    const existing = doc.slides[index].toObject
      ? doc.slides[index].toObject()
      : doc.slides[index];
    const row = cleanSlide(req.body || {}, { partial: true, existing });
    if (!row) {
      return res.status(400).json({ success: false, message: "অবৈধ স্লাইড তথ্য" });
    }
    row.id = existing.id || id;

    const check = validateSlidePayload(row);
    if (!check.ok) {
      return res.status(400).json({ success: false, message: check.message });
    }

    doc.slides[index] = row;
    doc.lastUpdatedBy = {
      userId: req.user.id,
      name: req.user.name || "",
      role: req.user.role,
      at: new Date(),
    };
    await doc.save();

    res.json({
      success: true,
      message: "হিরো স্লাইড হালনাগাদ করা হয়েছে",
      data: publicShape(doc.toObject()),
      slide: publicSlideShape(row, index),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/**
 * POST /api/hero/slides/reorder — admin only.
 * Body: { ids: [slideId, ...], slides?: [...] }. Slides are embedded, so the
 * array order *is* the display order; `slides` is only used when the singleton
 * has not been persisted yet (the client is reordering the built-in fallbacks).
 */
export const reorderHeroSlides = async (req, res) => {
  try {
    const body = req.body || {};
    const rawIds = Array.isArray(body.ids)
      ? body.ids
      : Array.isArray(body.items)
        ? body.items.map((item) => item?.id)
        : null;
    if (!rawIds || rawIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "ids অবশ্যই একটি অ্যারে হতে হবে",
      });
    }

    const ids = rawIds.map((id) => cleanText(id, 100));
    if (ids.some((id) => !id)) {
      return res.status(400).json({
        success: false,
        message: "প্রতিটি স্লাইডে সঠিক id থাকতে হবে",
      });
    }

    const doc = await ensureHeroDoc();
    let current = (doc.slides || []).map((slide, index) => {
      const row = slide.toObject ? slide.toObject() : { ...slide };
      return { ...row, id: normalizeSlideId(row, index) };
    });

    // First reorder before any admin save: accept the built-in slides so the
    // order can be persisted instead of failing on an empty singleton.
    if (current.length === 0 && body.slides !== undefined) {
      const incoming = cleanSlides(body.slides);
      if (incoming === undefined) {
        return res.status(400).json({
          success: false,
          message: "slides অবশ্যই একটি অ্যারে হতে হবে",
        });
      }
      for (let i = 0; i < incoming.length; i += 1) {
        const check = validateSlidePayload(incoming[i], `স্লাইড ${i + 1}`);
        if (!check.ok) {
          return res.status(400).json({ success: false, message: check.message });
        }
      }
      current = incoming.map((slide, index) => ({
        ...slide,
        id: normalizeSlideId(slide, index),
      }));
    }

    if (ids.length !== current.length) {
      return res.status(400).json({
        success: false,
        message: "সব স্লাইডের তালিকা পাঠাতে হবে",
      });
    }

    const byId = new Map(current.map((slide) => [slide.id, slide]));
    if (new Set(ids).size !== ids.length || ids.some((id) => !byId.has(id))) {
      return res.status(400).json({
        success: false,
        message: "স্লাইডের তালিকা বর্তমান তথ্যের সাথে মেলেনি",
      });
    }

    doc.slides = ids.map((id) => byId.get(id));
    doc.lastUpdatedBy = {
      userId: req.user.id,
      name: req.user.name || "",
      role: req.user.role,
      at: new Date(),
    };
    await doc.save();

    res.json({
      success: true,
      message: "হিরো স্লাইডের ক্রম সফলভাবে সংরক্ষণ করা হয়েছে",
      data: publicShape(doc.toObject()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/** DELETE /api/hero/slides/:id — admin only. */
export const deleteHeroSlide = async (req, res) => {
  try {
    const { id } = req.params;
    const doc = await ensureHeroDoc();
    const slides = doc.slides || [];
    const index = slides.findIndex((slide, i) => normalizeSlideId(slide, i) === id);
    if (index === -1) {
      return res.status(404).json({ success: false, message: "স্লাইড পাওয়া যায়নি" });
    }
    if (slides.length <= 1) {
      return res.status(400).json({
        success: false,
        message: "কমপক্ষে একটি স্লাইড থাকতে হবে",
      });
    }

    slides.splice(index, 1);
    doc.slides = slides;
    doc.lastUpdatedBy = {
      userId: req.user.id,
      name: req.user.name || "",
      role: req.user.role,
      at: new Date(),
    };
    await doc.save();

    res.json({
      success: true,
      message: "হিরো স্লাইড মুছে ফেলা হয়েছে",
      data: publicShape(doc.toObject()),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
