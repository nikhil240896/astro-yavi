const moment = require("moment-timezone");
const Astrologer = require("../../../models/asteroLogerSchema");
const AssignPoojaAstrologerSlot = require("../../../models/assignPoojaAstrologerSlot");
const AstrologerAvailability = require("../../../models/astrologerAvailability");
const AstrologerUnavailability = require("../../../models/astrologerUnavailability");
const Leave = require("../../../models/leave");
const ConsultationBooking = require("../../../models/consultationBooking");
const PoojaTransaction = require("../../../models/poojaTransaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ---- Helper: "HH:mm" -> minutes ----
function toMinutes(t) {
  if (!t || typeof t !== "string") return null;
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

// ---- Helper: overlap check (edge touching = overlap nahi) ----
function overlaps(reqStart, reqEnd, bookStart, bookEnd) {
  const bs = toMinutes(bookStart);
  const be = toMinutes(bookEnd);
  if (bs === null || be === null) return false;
  return bs < reqEnd && be > reqStart;
}

// ---- Helper: ranges merge (10-14 aur 14-18 => 10-18) ----
function mergeRanges(ranges) {
  const sorted = ranges
    .map((r) => ({ start: toMinutes(r.startTime), end: toMinutes(r.endTime) }))
    .filter((r) => r.start !== null && r.end !== null && r.end > r.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ====================== GET FREE ASTROLOGERS (ADMIN) ======================
// GET /?date=YYYY-MM-DD&startTime=HH:mm&endTime=HH:mm&page=1&limit=10
// Optional: search=<name/mobile/email>, performPooja=true|false
exports.getFreeAstrologers = catchAsync(async (req, res, next) => {
  const {
    date,
    startTime,
    endTime,
    search,
    performPooja,
    page: currentPage,
    limit: currentLimit,
  } = req.query;

  const userLang = req.user?.preferredLanguage || "en";

  // ---- Validation ----
  if (!date || !startTime || !endTime) {
    return next(new AppError("date, startTime and endTime are required", 400));
  }

  if (!moment(date, "YYYY-MM-DD", true).isValid()) {
    return next(new AppError("Invalid date format. Use YYYY-MM-DD", 400));
  }

  if (
    !moment(startTime, "HH:mm", true).isValid() ||
    !moment(endTime, "HH:mm", true).isValid()
  ) {
    return next(new AppError("Invalid time format. Use HH:mm", 400));
  }

  const reqStart = toMinutes(startTime);
  const reqEnd = toMinutes(endTime);

  if (reqEnd <= reqStart) {
    return next(new AppError("endTime must be after startTime", 400));
  }

  // ---- IST day range ----
  const dayMoment = moment.tz(date, "YYYY-MM-DD", "Asia/Kolkata");
  const dayStart = dayMoment.clone().startOf("day").toDate();
  const dayEnd = dayMoment.clone().endOf("day").toDate();
  const nextDay = dayMoment.clone().add(1, "day").startOf("day").toDate();
  const dayOfWeek = dayMoment.format("dddd").toLowerCase();

  const emptyResponse = () =>
    res.status(200).json({
      status: true,
      totalResult: 0,
      totalPage: 0,
      currentPage: Number(currentPage) || 1,
      message: "No free astrologers found",
      data: [],
    });

  // ─────────────────────────────────────────────────────────────
  // STEP 1: Candidate astrologers (deleted / blocked nahi)
  // ─────────────────────────────────────────────────────────────
  const baseFilter = { isDeleted: { $ne: true }, isBlock: { $ne: true } };

  if (performPooja === "true") baseFilter.performPooja = true;
  if (performPooja === "false") baseFilter.performPooja = false;

  if (search && search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), "i");
    baseFilter.$or = [
      { mobile: regex },
      { email: regex },
      { "name.en": regex },
      { "name.hi": regex },
      { "displayName.en": regex },
      { "displayName.hi": regex },
    ];
  }

  const candidates = await Astrologer.find(baseFilter).select("_id").lean();

  if (candidates.length === 0) return emptyResponse();

  const candidateIds = candidates.map((a) => a._id);

  // ─────────────────────────────────────────────────────────────
  // STEP 2: Availability + busy data, sab parallel me
  // ─────────────────────────────────────────────────────────────
  const [
    availabilities,
    leaves,
    unavailabilities,
    poojaBookings,
    consultBookings,
    assignedSlots,
  ] = await Promise.all([
    AstrologerAvailability.find({
      astrologer: { $in: candidateIds },
      [`weeklySchedule.${dayOfWeek}.isAvailable`]: true,
    })
      .select(`astrologer weeklySchedule.${dayOfWeek}`)
      .lean(),

    Leave.find({
      astrologer: { $in: candidateIds },
      startDate: { $lte: dayEnd },
      $or: [
        { endDate: { $gte: dayStart } },
        { endDate: { $exists: false } },
        { endDate: null },
      ],
    })
      .select("astrologer startDate endDate startTime endTime")
      .lean(),

    // Astrologer ne is din jin time ranges mein unavailable mark kiya hai
    AstrologerUnavailability.find({
      astrologer: { $in: candidateIds },
      date: { $gte: dayStart, $lt: nextDay },
    })
      .select("astrologer startTime endTime")
      .lean(),

    // Busy pooja: sirf jab payment success ho aur pooja cancelled na ho
    // pending / failed / refunded => astrologer free
    PoojaTransaction.find({
      astrologer: { $in: candidateIds },
      poojaDate: { $gte: dayStart, $lt: nextDay },
      status: "success",
      poojaStatus: { $ne: "cancelled" },
      startTime: { $exists: true, $nin: [null, ""] },
      endTime: { $exists: true, $nin: [null, ""] },
    })
      .select("astrologer startTime endTime")
      .lean(),

    // "cancel" pe astrologer free maana jaayega
    ConsultationBooking.find({
      astrologer: { $in: candidateIds },
      bookingDate: { $gte: dayStart, $lt: nextDay },
      consultStatus: { $ne: "cancel" },
    })
      .select("astrologer consultationStartTime consultationEndTime")
      .lean(),

    // Astrologer ne apne liye jo pooja slots banaye hain (active)
    AssignPoojaAstrologerSlot.find({
      astrologer: { $in: candidateIds },
      poojaDate: { $gte: dayStart, $lt: nextDay },
      status: true,
    })
      .select("astrologer poojaStartTime poojaEndTime")
      .lean(),
  ]);

  // ─────────────────────────────────────────────────────────────
  // STEP 3: Busy astrologers ka set
  // ─────────────────────────────────────────────────────────────
  const busyIds = new Set();

  for (const l of leaves) {
    // endDate na ho to sirf startDate wale din hi leave maano
    if (!l.endDate && !(l.startDate >= dayStart && l.startDate <= dayEnd)) {
      continue;
    }

    const isFullDay = !l.startTime && !l.endTime;
    if (isFullDay) {
      busyIds.add(String(l.astrologer));
    } else if (
      l.startTime &&
      l.endTime &&
      overlaps(reqStart, reqEnd, l.startTime, l.endTime)
    ) {
      busyIds.add(String(l.astrologer));
    }
  }

  for (const u of unavailabilities) {
    if (overlaps(reqStart, reqEnd, u.startTime, u.endTime)) {
      busyIds.add(String(u.astrologer));
    }
  }

  for (const p of poojaBookings) {
    if (overlaps(reqStart, reqEnd, p.startTime, p.endTime)) {
      busyIds.add(String(p.astrologer));
    }
  }

  for (const c of consultBookings) {
    if (
      overlaps(reqStart, reqEnd, c.consultationStartTime, c.consultationEndTime)
    ) {
      busyIds.add(String(c.astrologer));
    }
  }

  for (const s of assignedSlots) {
    if (overlaps(reqStart, reqEnd, s.poojaStartTime, s.poojaEndTime)) {
      busyIds.add(String(s.astrologer));
    }
  }

  // ─────────────────────────────────────────────────────────────
  // STEP 4: Weekly availability ke andar aane wale astrologers
  // ─────────────────────────────────────────────────────────────
  const candidateIdSet = new Set(candidateIds.map(String));
  const freeIds = [];

  for (const av of availabilities) {
    const id = String(av.astrologer);
    if (busyIds.has(id) || !candidateIdSet.has(id)) continue;

    const daySchedule = av.weeklySchedule?.[dayOfWeek];
    if (!daySchedule || daySchedule.isAvailable !== true) continue;

    // Sirf availability model ke slots; slots khaali => astrologer free nahi
    const dayRanges = (daySchedule.slots || []).filter(
      (r) => r.startTime && r.endTime,
    );
    if (dayRanges.length === 0) continue;

    const merged = mergeRanges(dayRanges);
    const within = merged.some((r) => reqStart >= r.start && reqEnd <= r.end);

    if (within) freeIds.push(av.astrologer);
  }

  if (freeIds.length === 0) return emptyResponse();

  // ─────────────────────────────────────────────────────────────
  // STEP 5: Pagination (same util, filter = free astrologer IDs)
  // ─────────────────────────────────────────────────────────────
  const query = { _id: { $in: freeIds } };

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Astrologer,
    null,
    query,
  );

  const docs = await Astrologer.find(query)
    .select(
      "name displayName mobile email profileImage status isBusy isLive experience ratingAverage ratingCount performPooja consultSession isVerify speciality cities",
    )
    .sort({ priority: 1, _id: 1 })
    .skip(skip)
    .limit(limit)
    .lean();

  const astrologers = docs.map((a) => ({
    _id: a._id,
    name: getLocalizedValue(a.name, userLang) || "",
    displayName: getLocalizedValue(a.displayName, userLang) || "",
    mobile: a.mobile,
    email: a.email || "",
    profileImage: a.profileImage || "",
    status: a.status,
    isBusy: a.isBusy,
    isLive: a.isLive,
    experience: a.experience,
    ratingAverage: a.ratingAverage,
    ratingCount: a.ratingCount,
    performPooja: a.performPooja,
    consultSession: a.consultSession,
    isVerify: a.isVerify,
    speciality: a.speciality,
    cities: a.cities,
  }));

  res.status(200).json({
    status: true,
    message: "Free astrologers fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    data: astrologers,
  });
});