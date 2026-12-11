import ModeratorSetting, {
  MODERATOR_SETTINGS_DEFAULTS,
} from "../models/ModeratorSetting.js";

const ALLOWED_REPORT_STATUSES = ["Pending", "Investigating"];
const ALLOWED_LANDING_ROUTES = [
  "/dashboard/moderator",
  "/dashboard/moderator/approvals",
  "/dashboard/moderator/reports",
];
const ALLOWED_ITEMS_PER_PAGE = [10, 20, 50];

const isPlainObject = (value) =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const toBoolean = (value, fallback) =>
  typeof value === "boolean" ? value : fallback;

function buildDefaults(moderatorId) {
  return {
    moderatorId,
    department: MODERATOR_SETTINGS_DEFAULTS.department,
    alerts: { ...MODERATOR_SETTINGS_DEFAULTS.alerts },
    moderationRules: { ...MODERATOR_SETTINGS_DEFAULTS.moderationRules },
    accessControls: { ...MODERATOR_SETTINGS_DEFAULTS.accessControls },
    workspace: { ...MODERATOR_SETTINGS_DEFAULTS.workspace },
  };
}

function sanitizeSettings(body = {}, current = {}) {
  const errors = [];
  const base = buildDefaults(current.moderatorId);

  const alertsIn = isPlainObject(body.alerts) ? body.alerts : {};
  const rulesIn = isPlainObject(body.moderationRules) ? body.moderationRules : {};
  const accessIn = isPlainObject(body.accessControls) ? body.accessControls : {};
  const workspaceIn = isPlainObject(body.workspace) ? body.workspace : {};

  const alerts = {
    newTeacherRegistration: toBoolean(
      body.alerts === undefined ? current.alerts?.newTeacherRegistration : alertsIn.newTeacherRegistration,
      current.alerts?.newTeacherRegistration ?? base.alerts.newTeacherRegistration
    ),
    newReport: toBoolean(
      body.alerts === undefined ? current.alerts?.newReport : alertsIn.newReport,
      current.alerts?.newReport ?? base.alerts.newReport
    ),
    contentReview: toBoolean(
      body.alerts === undefined ? current.alerts?.contentReview : alertsIn.contentReview,
      current.alerts?.contentReview ?? base.alerts.contentReview
    ),
  };

  const requestedStatus =
    body.moderationRules === undefined
      ? current.moderationRules?.defaultReportStatus
      : rulesIn.defaultReportStatus;
  const defaultReportStatus = ALLOWED_REPORT_STATUSES.includes(requestedStatus)
    ? requestedStatus
    : (current.moderationRules?.defaultReportStatus ?? base.moderationRules.defaultReportStatus);
  if (
    body.moderationRules !== undefined &&
    rulesIn.defaultReportStatus !== undefined &&
    !ALLOWED_REPORT_STATUSES.includes(rulesIn.defaultReportStatus)
  ) {
    errors.push("ডিফল্ট রিপোর্ট স্ট্যাটাস সঠিক নয়।");
  }

  const moderationRules = {
    defaultReportStatus,
    requireBlockReason: toBoolean(
      body.moderationRules === undefined
        ? current.moderationRules?.requireBlockReason
        : rulesIn.requireBlockReason,
      current.moderationRules?.requireBlockReason ?? base.moderationRules.requireBlockReason
    ),
    confirmBeforePublishOrDelete: toBoolean(
      body.moderationRules === undefined
        ? current.moderationRules?.confirmBeforePublishOrDelete
        : rulesIn.confirmBeforePublishOrDelete,
      current.moderationRules?.confirmBeforePublishOrDelete ??
        base.moderationRules.confirmBeforePublishOrDelete
    ),
  };

  let registrationPauseMessage =
    body.accessControls === undefined
      ? (current.accessControls?.registrationPauseMessage ?? base.accessControls.registrationPauseMessage)
      : accessIn.registrationPauseMessage;
  if (registrationPauseMessage === undefined) {
    registrationPauseMessage =
      current.accessControls?.registrationPauseMessage ?? base.accessControls.registrationPauseMessage;
  }
  if (typeof registrationPauseMessage !== "string") {
    errors.push("নিবন্ধন বিরতির বার্তা সঠিক নয়।");
    registrationPauseMessage =
      current.accessControls?.registrationPauseMessage ?? base.accessControls.registrationPauseMessage;
  } else {
    registrationPauseMessage = registrationPauseMessage.trim().slice(0, 280);
  }

  const accessControls = {
    pauseRegistrations: toBoolean(
      body.accessControls === undefined
        ? current.accessControls?.pauseRegistrations
        : accessIn.pauseRegistrations,
      current.accessControls?.pauseRegistrations ?? base.accessControls.pauseRegistrations
    ),
    registrationPauseMessage,
    pauseReportSubmissions: toBoolean(
      body.accessControls === undefined
        ? current.accessControls?.pauseReportSubmissions
        : accessIn.pauseReportSubmissions,
      current.accessControls?.pauseReportSubmissions ?? base.accessControls.pauseReportSubmissions
    ),
  };

  const requestedRoute =
    body.workspace === undefined
      ? current.workspace?.defaultLandingRoute
      : workspaceIn.defaultLandingRoute;
  const defaultLandingRoute = ALLOWED_LANDING_ROUTES.includes(requestedRoute)
    ? requestedRoute
    : (current.workspace?.defaultLandingRoute ?? base.workspace.defaultLandingRoute);
  if (
    body.workspace !== undefined &&
    workspaceIn.defaultLandingRoute !== undefined &&
    !ALLOWED_LANDING_ROUTES.includes(workspaceIn.defaultLandingRoute)
  ) {
    errors.push("ডিফল্ট ল্যান্ডিং রুট সঠিক নয়।");
  }

  const requestedItems =
    body.workspace === undefined ? current.workspace?.itemsPerPage : workspaceIn.itemsPerPage;
  const parsedItems = Number(requestedItems);
  const itemsPerPage = ALLOWED_ITEMS_PER_PAGE.includes(parsedItems)
    ? parsedItems
    : (current.workspace?.itemsPerPage ?? base.workspace.itemsPerPage);
  if (
    body.workspace !== undefined &&
    workspaceIn.itemsPerPage !== undefined &&
    !ALLOWED_ITEMS_PER_PAGE.includes(Number(workspaceIn.itemsPerPage))
  ) {
    errors.push("প্রতি পেজে আইটেম সংখ্যা সঠিক নয়।");
  }

  return {
    errors,
    value: {
      moderatorId: current.moderatorId,
      department: MODERATOR_SETTINGS_DEFAULTS.department,
      alerts,
      moderationRules,
      accessControls,
      workspace,
    },
  };
}

function toResponse(doc, moderatorId) {
  if (!doc) {
    return {
      ...buildDefaults(moderatorId),
      isDefault: true,
    };
  }
  const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
  return {
    _id: obj._id,
    moderatorId: obj.moderatorId,
    department: obj.department ?? MODERATOR_SETTINGS_DEFAULTS.department,
    alerts: {
      newTeacherRegistration:
        obj.alerts?.newTeacherRegistration ?? MODERATOR_SETTINGS_DEFAULTS.alerts.newTeacherRegistration,
      newReport: obj.alerts?.newReport ?? MODERATOR_SETTINGS_DEFAULTS.alerts.newReport,
      contentReview: obj.alerts?.contentReview ?? MODERATOR_SETTINGS_DEFAULTS.alerts.contentReview,
    },
    moderationRules: {
      defaultReportStatus:
        obj.moderationRules?.defaultReportStatus ??
        MODERATOR_SETTINGS_DEFAULTS.moderationRules.defaultReportStatus,
      requireBlockReason:
        obj.moderationRules?.requireBlockReason ??
        MODERATOR_SETTINGS_DEFAULTS.moderationRules.requireBlockReason,
      confirmBeforePublishOrDelete:
        obj.moderationRules?.confirmBeforePublishOrDelete ??
        MODERATOR_SETTINGS_DEFAULTS.moderationRules.confirmBeforePublishOrDelete,
    },
    accessControls: {
      pauseRegistrations:
        obj.accessControls?.pauseRegistrations ??
        MODERATOR_SETTINGS_DEFAULTS.accessControls.pauseRegistrations,
      registrationPauseMessage:
        obj.accessControls?.registrationPauseMessage ??
        MODERATOR_SETTINGS_DEFAULTS.accessControls.registrationPauseMessage,
      pauseReportSubmissions:
        obj.accessControls?.pauseReportSubmissions ??
        MODERATOR_SETTINGS_DEFAULTS.accessControls.pauseReportSubmissions,
    },
    workspace: {
      defaultLandingRoute:
        obj.workspace?.defaultLandingRoute ??
        MODERATOR_SETTINGS_DEFAULTS.workspace.defaultLandingRoute,
      itemsPerPage:
        obj.workspace?.itemsPerPage ?? MODERATOR_SETTINGS_DEFAULTS.workspace.itemsPerPage,
    },
    updatedAt: obj.updatedAt ?? null,
    isDefault: false,
  };
}

export const getModeratorSettings = async (req, res) => {
  try {
    const moderatorId = req.user.id;
    const doc = await ModeratorSetting.findOne({ moderatorId }).lean();
    return res.json({
      success: true,
      message: "মডারেটর সেটিংস সফলভাবে আনা হয়েছে।",
      data: toResponse(doc, moderatorId),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const updateModeratorSettings = async (req, res) => {
  try {
    const moderatorId = req.user.id;
    const existing = await ModeratorSetting.findOne({ moderatorId }).lean();
    const { errors, value } = sanitizeSettings(req.body || {}, existing || { moderatorId });

    if (errors.length > 0) {
      return res.status(400).json({ success: false, message: errors[0] });
    }

    const doc = await ModeratorSetting.findOneAndUpdate(
      { moderatorId },
      { $set: value },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).lean();

    return res.json({
      success: true,
      message: "সেটিংস সফলভাবে সংরক্ষণ করা হয়েছে।",
      data: toResponse(doc, moderatorId),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

export const resetModeratorSettings = async (req, res) => {
  try {
    const moderatorId = req.user.id;
    const defaults = buildDefaults(moderatorId);

    const doc = await ModeratorSetting.findOneAndUpdate(
      { moderatorId },
      { $set: defaults },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).lean();

    return res.json({
      success: true,
      message: "সেটিংস ডিফল্ট মানে ফিরিয়ে দেওয়া হয়েছে।",
      data: toResponse(doc, moderatorId),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
};

