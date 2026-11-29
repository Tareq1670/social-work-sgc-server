import User from "../models/User.js";
import Notice from "../models/Notice.js";
import Blog from "../models/Blog.js";
import Assignment from "../models/Assignment.js";
import Report from "../models/Report.js";

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const DAY = 24 * 60 * 60 * 1000;

// How many documents are pulled per source before the feeds are merged. A
// source with more than this many newer documents simply dominates the top of
// the timeline, so the merge never needs to see them.
const ACTIVITY_SCAN = 60;
// How many timeline entries are actually returned.
const ACTIVITY_LIMIT = 25;
// Supported ranges for the monthly activity chart.
const MONTH_OPTIONS = [3, 6, 12];
const DEFAULT_MONTHS = 6;
// Student year buckets, in academic order.
const YEAR_ORDER = ["1st", "2nd", "3rd", "4th/final", "প্রাক্তন"];

const countOf = (rows) => rows?.[0]?.n ?? 0;

const actorOf = (source) => ({
  name: source?.name ?? "অজানা",
  role: source?.role ?? "",
  avatar: source?.avatar ?? "",
});

// Buckets are cut on UTC month boundaries and the axis is built the same way,
// so the chart labels and the aggregation can never drift apart by a few
// hours at the edge of a month.
const utcMonthKey = (date) =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;

const monthAxis = (months) => {
  const now = new Date();
  const axis = [];
  for (let back = months - 1; back >= 0; back -= 1) {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1)
    );
    axis.push({
      key: utcMonthKey(date),
      month: date.getUTCMonth(),
      year: date.getUTCFullYear(),
    });
  }
  return axis;
};

// Counts documents per UTC month for one collection.
const countByMonth = async (Model, since) => {
  const rows = await Model.aggregate([
    { $match: { createdAt: { $gte: since } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m", date: "$createdAt" } },
        n: { $sum: 1 },
      },
    },
  ]);
  return new Map(rows.map((row) => [row._id, row.n]));
};

export const getOverviewStats = async (req, res) => {
  try {
    const role = req.user.role;
    const userId = req.user.id;

    const search = String(req.query.search ?? "").trim();
    const requestedMonths = Number(req.query.months);
    const months = MONTH_OPTIONS.includes(requestedMonths)
      ? requestedMonths
      : DEFAULT_MONTHS;

    const now = new Date();
    const periodStart = new Date(now.getTime() - 30 * DAY);
    const previousStart = new Date(now.getTime() - 60 * DAY);

    // One round trip for every user-shaped number. `isApproved: false` is
    // matched strictly, exactly like `getPendingTeachers`, so the badge on the
    // overview always counts the same accounts the approval queue lists.
    const [userFacet] = await User.aggregate([
      {
        $facet: {
          students: [{ $match: { role: "student" } }, { $count: "n" }],
          studentsCurrent: [
            {
              $match: { role: "student", createdAt: { $gte: periodStart } },
            },
            { $count: "n" },
          ],
          studentsPrevious: [
            {
              $match: {
                role: "student",
                createdAt: { $gte: previousStart, $lt: periodStart },
              },
            },
            { $count: "n" },
          ],
          teachers: [
            { $match: { role: "teacher", isApproved: true } },
            { $count: "n" },
          ],
          moderators: [{ $match: { role: "moderator" } }, { $count: "n" }],
          admins: [{ $match: { role: "admin" } }, { $count: "n" }],
          pending: [
            { $match: { role: "teacher", isApproved: false } },
            { $count: "n" },
          ],
          studentsByYear: [
            { $match: { role: "student" } },
            { $group: { _id: "$year", n: { $sum: 1 } } },
          ],
        },
      },
    ]);

    const studentsTotal = countOf(userFacet?.students);
    const studentsCurrent = countOf(userFacet?.studentsCurrent);
    const studentsPrevious = countOf(userFacet?.studentsPrevious);
    const teachers = countOf(userFacet?.teachers);
    const moderators = countOf(userFacet?.moderators);
    const admins = countOf(userFacet?.admins);
    const pending = countOf(userFacet?.pending);

    // Growth is a real month-over-month comparison of new accounts: the last
    // 30 days against the 30 days before it. There is no snapshot collection,
    // so nothing is invented here.
    //
    // A percentage needs a base. When the previous 30 days held no accounts
    // there is nothing to divide by, so the percentage stays null and the
    // client shows the absolute delta instead of a made-up number.
    let growthPct = null;
    if (studentsPrevious > 0) {
      growthPct = Math.round(
        ((studentsCurrent - studentsPrevious) / studentsPrevious) * 100
      );
    } else if (studentsCurrent === 0) {
      growthPct = 0;
    }
    const trend =
      growthPct === null
        ? "up"
        : growthPct > 0
          ? "up"
          : growthPct < 0
            ? "down"
            : "flat";

    const yearCounts = new Map(
      (userFacet?.studentsByYear ?? []).map((row) => [row._id ?? null, row.n])
    );
    const studentsByYear = [
      ...YEAR_ORDER.map((key) => ({
        key,
        value: yearCounts.get(key) ?? 0,
      })),
      ...(yearCounts.get(null)
        ? [{ key: null, value: yearCounts.get(null) }]
        : []),
    ];

    // `status` on an assignment is derived from its deadline on every read, so
    // the stored field can be stale. Count by the same rule the list uses.
    const [
      notices,
      activeAssignments,
      blogs,
      myNotices,
      myAssignments,
      myActiveAssignments,
      myBlogs,
    ] = await Promise.all([
      Notice.countDocuments({}),
      Assignment.countDocuments({ deadline: { $gte: now } }),
      Blog.countDocuments({}),
      Notice.countDocuments({ "publishedBy.userId": userId }),
      Assignment.countDocuments({ "createdBy.userId": userId }),
      Assignment.countDocuments({
        "createdBy.userId": userId,
        deadline: { $gte: now },
      }),
      Blog.countDocuments({ "author.userId": userId }),
    ]);

    const axis = monthAxis(months);
    const since = new Date(
      Date.UTC(axis[0].year, axis[0].month, 1)
    );
    const [noticeMonths, blogMonths, assignmentMonths] = await Promise.all([
      countByMonth(Notice, since),
      countByMonth(Blog, since),
      countByMonth(Assignment, since),
    ]);
    const monthlyActivity = axis.map((entry) => {
      const noticesCount = noticeMonths.get(entry.key) ?? 0;
      const blogsCount = blogMonths.get(entry.key) ?? 0;
      const assignmentsCount = assignmentMonths.get(entry.key) ?? 0;
      return {
        key: entry.key,
        month: entry.month,
        year: entry.year,
        notices: noticesCount,
        blogs: blogsCount,
        assignments: assignmentsCount,
        total: noticesCount + blogsCount + assignmentsCount,
      };
    });

    // The activity stream is derived from the collections that already carry
    // an actor and a timestamp, so the timeline shows real history instead of
    // a second write path that would only remember the future.
    const reportFilter =
      role === "teacher" ? { "reportedBy.userId": userId } : {};
    const [noticeDocs, blogDocs, assignmentDocs, reportDocs, pendingDocs] =
      await Promise.all([
        Notice.find({})
          .select("title publishedBy createdAt")
          .sort({ createdAt: -1 })
          .limit(ACTIVITY_SCAN)
          .lean(),
        Blog.find({})
          .select("title author createdAt")
          .sort({ createdAt: -1 })
          .limit(ACTIVITY_SCAN)
          .lean(),
        Assignment.find({})
          .select("title createdBy createdAt")
          .sort({ createdAt: -1 })
          .limit(ACTIVITY_SCAN)
          .lean(),
        Report.find(reportFilter)
          .select("message reportedBy createdAt")
          .sort({ createdAt: -1 })
          .limit(ACTIVITY_SCAN)
          .lean(),
        // Only the roles that can actually act on an approval see it in the
        // timeline, otherwise it would point at a queue they cannot open.
        role === "teacher"
          ? Promise.resolve([])
          : User.find({ role: "teacher", isApproved: false })
              .select("name email avatar createdAt")
              .sort({ createdAt: -1 })
              .limit(ACTIVITY_SCAN)
              .lean(),
      ]);

    const entries = [
      ...noticeDocs.map((doc) => ({
        id: `notice-${doc._id}`,
        kind: "notice",
        actor: actorOf(doc.publishedBy),
        title: doc.title,
        detail: "নোটিশ প্রকাশ করেছেন",
        at: doc.createdAt,
        href: `/notices/${doc._id}`,
      })),
      ...blogDocs.map((doc) => ({
        id: `blog-${doc._id}`,
        kind: "blog",
        actor: actorOf(doc.author),
        title: doc.title,
        detail: "ব্লগ প্রকাশ করেছেন",
        at: doc.createdAt,
        href: `/blogs/${doc._id}`,
      })),
      ...assignmentDocs.map((doc) => ({
        id: `assignment-${doc._id}`,
        kind: "assignment",
        actor: actorOf(doc.createdBy),
        title: doc.title,
        detail: "অ্যাসাইনমেন্ট যোগ করেছেন",
        at: doc.createdAt,
        href: `/assignments/${doc._id}`,
      })),
      ...reportDocs.map((doc) => ({
        id: `report-${doc._id}`,
        kind: "report",
        actor: actorOf(doc.reportedBy),
        title: doc.message,
        detail: "রিপোর্ট জমা দিয়েছেন",
        at: doc.createdAt,
        href: `/dashboard/${role}/reports`,
      })),
      ...pendingDocs.map((doc) => ({
        id: `approval-${doc._id}`,
        kind: "approval",
        actor: { name: doc.name, role: "teacher", avatar: doc.avatar ?? "" },
        title: `${doc.name} এর শিক্ষক অ্যাকাউন্ট`,
        detail: "অনুমোদনের অপেক্ষায়",
        at: doc.createdAt,
        href: `/dashboard/${role}/approvals`,
      })),
    ].sort((a, b) => new Date(b.at) - new Date(a.at));

    const matcher = search
      ? new RegExp(escapeRegex(search), "i")
      : null;
    const matches = (entry) =>
      !matcher ||
      matcher.test(entry.title ?? "") ||
      matcher.test(entry.actor?.name ?? "") ||
      matcher.test(entry.detail ?? "");

    const matched = entries.filter(matches);

    // The staff breakdown follows the same hierarchy as the user list: a
    // moderator can moderate students and teachers, an admin can see every
    // role, and a teacher only ever sees the faculty count.
    const detailed = role === "admin";

    res.json({
      success: true,
      message: "ড্যাশবোর্ড সারসংক্ষেপ সফলভাবে আনা হয়েছে",
      data: {
        role,
        generatedAt: now.toISOString(),
        metrics: {
          students: {
            total: studentsTotal,
            added: studentsCurrent,
            previous: studentsPrevious,
            growthPct,
            trend,
          },
          staff: {
            total: detailed ? teachers + moderators + admins : teachers,
            teachers,
            moderators: detailed ? moderators : null,
            admins: detailed ? admins : null,
            detailed,
          },
          pending: { total: pending },
          content: { notices, activeAssignments, blogs },
          mine: {
            notices: myNotices,
            assignments: myAssignments,
            activeAssignments: myActiveAssignments,
            blogs: myBlogs,
          },
        },
        charts: {
          studentsByYear,
          monthlyActivity,
        },
        activity: {
          items: matched.slice(0, ACTIVITY_LIMIT),
          total: matched.length,
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
