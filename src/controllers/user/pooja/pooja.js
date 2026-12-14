const mongoose = require("mongoose");
const moment = require("moment-timezone");
const AssignPoojaAstrologer = require("../../../models/assignPoojaAstrologer");
const AssignPoojaAstrologerSlot = require("../../../models/assignPoojaAstrologerSlot");
const AssignPoojaSamagri = require("../../../models/assignPoojaSamagri");
const Pooja = require("../../../models/pooja");
const Astrologer = require("../../../models/asteroLogerSchema");
const Leave = require("../../../models/leave");
const AstrologerAvailability = require("../../../models/astrologerAvailability");
const AstrologerUnavailability = require("../../../models/astrologerUnavailability");
const PoojaTransaction = require("../../../models/poojaTransaction");
const ConsultationBooking = require("../../../models/consultationBooking");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== GET ALL POOJAS ======================
exports.getAllPoojas = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    poojaCategory,
    isFaturedPooja,
    isGroupPooja,
    isOnlinePooja,
    isOfflinePooja,
  } = req.query;

  let query = { status: true };
  const lang = req.user.preferredLang || "en";

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "shortDescription.en": regex },
    ];
  }

  if (
    poojaCategory &&
    poojaCategory.trim() !== "" &&
    poojaCategory.trim() !== "6a71c11795bd9c737cdf2d34"
  ) {
    console.log("poojaCategory", poojaCategory);
    query.poojaCategory = poojaCategory.trim();
  }
  // if (status !== undefined) query.status = status === "true";

  if (isFaturedPooja !== undefined)
    query.isFaturedPooja = isFaturedPooja === "true";

  if (isGroupPooja !== undefined) query.isGroupPooja = isGroupPooja === "true";

  if (isOnlinePooja !== undefined)
    query.isOnlinePooja = isOnlinePooja === "true";
  if (isOfflinePooja !== undefined)
    query.isOfflinePooja = isOfflinePooja === "true";

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Pooja,
    null,
    query,
  );

  const poojas = await Pooja.find(query)
    .populate("poojaCategory")
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = poojas.map((pooja) => {
    const obj = pooja.toObject();

    // ─── Localize Pooja fields ───
    obj.name = getLocalizedValue(pooja.name, preferredLang) || "";
    obj.shortDescription =
      getLocalizedValue(pooja.shortDescription, preferredLang) || "";
    obj.about = getLocalizedValue(pooja.about, preferredLang) || "";
    obj.purpose = getLocalizedValue(pooja.purpose, preferredLang) || "";
    obj.benefits = pooja.benefits?.get(preferredLang) || [];

    // ─── Localize Populated PoojaCategory fields ───
    if (obj.poojaCategory) {
      obj.poojaCategory.name =
        getLocalizedValue(pooja.poojaCategory.name, preferredLang) || "";
      obj.poojaCategory.description =
        getLocalizedValue(pooja.poojaCategory.description, preferredLang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Poojas fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET UPCOMING GROUP POOJAS ======================
exports.getUpcomingGroupPoojas = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    poojaCategory,
    isFaturedPooja,
    isOnlinePooja,
    isOfflinePooja,
  } = req.query;

  const startOfTodayIST = moment.tz("Asia/Kolkata").startOf("day").toDate();

  let query = {
    status: true,
    isGroupPooja: true,
    groupPoojaDate: { $gte: startOfTodayIST },
  };

  const lang = req.user?.preferredLang || "en";

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "shortDescription.en": regex },
    ];
  }

  if (
    poojaCategory &&
    poojaCategory.trim() !== "" &&
    poojaCategory.trim() !== "6a71c11795bd9c737cdf2d34"
  ) {
    query.poojaCategory = poojaCategory.trim();
  }

  if (isFaturedPooja !== undefined)
    query.isFaturedPooja = isFaturedPooja === "true";

  if (isOnlinePooja !== undefined)
    query.isOnlinePooja = isOnlinePooja === "true";
  if (isOfflinePooja !== undefined)
    query.isOfflinePooja = isOfflinePooja === "true";

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Pooja,
    null,
    query,
  );

  const poojas = await Pooja.find(query)
    .populate("poojaCategory")
    .sort({ groupPoojaDate: 1, priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = poojas.map((pooja) => {
    const obj = pooja.toObject();

    // ─── Localize Pooja fields ───
    obj.name = getLocalizedValue(pooja.name, preferredLang) || "";
    obj.shortDescription =
      getLocalizedValue(pooja.shortDescription, preferredLang) || "";
    obj.about = getLocalizedValue(pooja.about, preferredLang) || "";
    obj.purpose = getLocalizedValue(pooja.purpose, preferredLang) || "";
    obj.benefits = pooja.benefits?.get(preferredLang) || [];

    // ─── Localize Populated PoojaCategory fields ───
    if (obj.poojaCategory) {
      obj.poojaCategory.name =
        getLocalizedValue(pooja.poojaCategory.name, preferredLang) || "";
      obj.poojaCategory.description =
        getLocalizedValue(pooja.poojaCategory.description, preferredLang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Upcoming group poojas fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE POOJA ======================
exports.getPooja = catchAsync(async (req, res, next) => {
  const lang = req.user?.preferredLanguage || req.query.lang || "en";

  const pooja = await Pooja.findById(req.params.id)
    .populate("poojaCategory")
    .populate("poojaCustomizations");

  if (!pooja) return next(new AppError("Pooja not found", 404));

  const obj = pooja.toObject();
  const preferredLang = lang || "en";

  // ─── Localize Pooja fields ───
  obj.name = getLocalizedValue(pooja.name, preferredLang) || "";
  obj.shortDescription =
    getLocalizedValue(pooja.shortDescription, preferredLang) || "";
  obj.about = getLocalizedValue(pooja.about, preferredLang) || "";
  obj.purpose = getLocalizedValue(pooja.purpose, preferredLang) || "";
  obj.benefits =
    (typeof pooja.benefits?.get === "function"
      ? pooja.benefits.get(preferredLang) || pooja.benefits.get("en")
      : pooja.benefits?.[preferredLang] || pooja.benefits?.en) || [];

  // ─── Localize PoojaCategory ───
  if (obj.poojaCategory && pooja.poojaCategory) {
    obj.poojaCategory = {
      _id: pooja.poojaCategory._id,
      name: getLocalizedValue(pooja.poojaCategory.name, preferredLang) || "",
      description:
        getLocalizedValue(pooja.poojaCategory.description, preferredLang) || "",
      priority: pooja.poojaCategory.priority,
      status: pooja.poojaCategory.status,
      createdAt: pooja.poojaCategory.createdAt,
    };
  }

  // ─── Localize PoojaCustomizations ───
  if (Array.isArray(pooja.poojaCustomizations)) {
    obj.poojaCustomizations = pooja.poojaCustomizations
      .filter((c) => c && (c.status === undefined || c.status === true))
      .map((c) => ({
        _id: c._id,
        name: getLocalizedValue(c.name, preferredLang) || "",
        description: getLocalizedValue(c.description, preferredLang) || "",
        price: c.price,
        image: c.image || "",
        status: c.status,
        createdAt: c.createdAt,
      }));
  } else {
    obj.poojaCustomizations = [];
  }

  res.status(200).json({
    status: true,
    message: "Pooja fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

exports.getSamagriByPooja = catchAsync(async (req, res, next) => {
  const { poojaId } = req.params;

  if (!poojaId) {
    return next(new AppError("Pooja ID is required", 400));
  }

  const samagris = await AssignPoojaSamagri.find({ pooja: poojaId })
    .populate({
      path: "poojaSamagri",
      select: "name image status",
    })
    .sort({ createdAt: -1 });

  res.status(200).json({
    status: true,
    message: "Pooja Samagri fetched successfully",
    total: samagris.length,
    data: samagris,
  });
});

exports.getAstrologersByPooja11 = catchAsync(async (req, res, next) => {
  const { poojaId } = req.params;
  const { date, time } = req.query;

  if (!poojaId) {
    return next(new AppError("Pooja ID is required", 400));
  }

  const assignments = await AssignPoojaAstrologer.find({ pooja: poojaId })
    .populate({
      path: "astrologer",
      select: "name displayName profileImage priority experience speciality",
    })
    .sort({ createdAt: -1 });

  res.status(200).json({
    status: true,
    message: "Pooja Astrologers fetched successfully",
    total: assignments.length,
    data: assignments,
  });
});

// exports.getAstrologersByPooja = catchAsync(async (req, res, next) => {
//   const { poojaId } = req.params;
//   const { city } = req.query;

//   if (!poojaId) {
//     return next(new AppError("Pooja ID is required", 400));
//   }

//   // Pagination
//   const page = parseInt(req.query.page) || 1;
//   const limit = parseInt(req.query.limit) || 10;
//   const skip = (page - 1) * limit;

//   const { latitude, longitude } = req.query;

//   // Search
//   const search = req.query.search?.trim() || "";

//   // Status filter (optional)
//   const statusFilter =
//     req.query.status !== undefined
//       ? { status: req.query.status === "true" || req.query.status === true }
//       : {};

//   const query = {
//     pooja: poojaId,
//     ...statusFilter,
//   };

//   // ─── Get all assignments ───
//   let assignments = await AssignPoojaAstrologer.find(query)
//     .populate({
//       path: "astrologer",
//       select:
//         "name displayName profileImage priority experience speciality language",
//       populate: {
//         path: "speciality",
//         select: "name",
//       },
//     })
//     .sort({ createdAt: -1 })
//     .lean();

//   // Filter out null / deleted astrologers
//   assignments = assignments.filter((a) => a.astrologer);

//   // ─── Helper: Safe name extraction ───
//   const getName = (value) => {
//     if (!value) return "";

//     // Case 1: Already a string
//     if (typeof value === "string") return value;

//     // Case 2: Localized object { en: "...", hi: "..." }
//     if (typeof value === "object") {
//       // Prefer English, then Hindi, then first available value
//       return (
//         value.en ||
//         value.hi ||
//         value["en"] ||
//         Object.values(value).find((v) => typeof v === "string" && v.trim()) ||
//         ""
//       );
//     }

//     return "";
//   };

//   // ─── Search (on name / displayName) ───
//   if (search) {
//     const searchLower = search.toLowerCase();

//     assignments = assignments.filter((assignment) => {
//       const name = getName(assignment.astrologer.name).toLowerCase();
//       const displayName = getName(
//         assignment.astrologer.displayName,
//       ).toLowerCase();

//       return name.includes(searchLower) || displayName.includes(searchLower);
//     });
//   }

//   // ─── Total after search ───
//   const total = assignments.length;

//   // ─── Pagination ───
//   const paginatedData = assignments.slice(skip, skip + limit);

//   // ─── Format response ───
//   const formatted = paginatedData.map((item) => {
//     const astro = item.astrologer;

//     return {
//       _id: item._id,
//       pooja: item.pooja,
//       astrologer: {
//         _id: astro._id,
//         name: getName(astro.name),
//         displayName: getName(astro.displayName),
//         profileImage: astro.profileImage || "",
//         experience: astro.experience || 0,
//         priority: astro.priority || 0,
//         speciality: astro.speciality || [],
//         language: astro.language || [],
//       },

//       // Prices
//       requestOnlinePrice: item.requestOnlinePrice || 0,
//       requestOfflinePrice: item.requestOfflinePrice || 0,
//       assignOnlinePrice: item.assignOnlinePrice || 0,
//       assignOfflinePrice: item.assignOfflinePrice || 0,

//       // Cancel charge
//       cancelChargeType: item.cancelChargeType || "none",
//       cancelFixedCharge: item.cancelFixedCharge || 0,
//       cancelPercentage: item.cancelPercentage || 0,
//       cancelSlabs: item.cancelSlabs || [],

//       // Status & tracking
//       status: item.status,
//       monthlyRejectCount: item.monthlyRejectCount || 0,
//       rejectCountMonth: item.rejectCountMonth || "",

//       createdAt: item.createdAt,
//       updatedAt: item.updatedAt,
//     };
//   });

//   res.status(200).json({
//     status: true,
//     message: "Astrologers fetched successfully",
//     total,
//     page,
//     limit,
//     totalPages: Math.ceil(total / limit) || 0,
//     hasNext: page < Math.ceil(total / limit),
//     hasPrev: page > 1,
//     data: formatted,
//   });
// });

exports.getAstrologersByPooja = catchAsync(async (req, res, next) => {
  const { poojaId } = req.params;
  const { city } = req.query;

  if (!poojaId) {
    return next(new AppError("Pooja ID is required", 400));
  }

  // ─── City validation (optional param) ───
  let cityId = null;
  if (city && String(city).trim()) {
    cityId = String(city).trim();
    if (!mongoose.Types.ObjectId.isValid(cityId)) {
      return next(new AppError("Invalid city id", 400));
    }
    cityId = new mongoose.Types.ObjectId(cityId);
  }

  // Pagination
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  // Search
  const search = req.query.search?.trim() || "";

  // Status filter (optional)
  const statusFilter =
    req.query.status !== undefined
      ? { status: req.query.status === "true" || req.query.status === true }
      : {};

  const query = {
    pooja: poojaId,
    ...statusFilter,
  };

  // ─── Astrologer populate config ───
  const astrologerPopulate = {
    path: "astrologer",
    select:
      "name displayName profileImage priority experience speciality language",
    populate: {
      path: "speciality",
      select: "name",
    },
  };

  // City aayi hai toh sirf wahi astrologers match honge jinke cities array mein yeh id ho.
  // Match na hone par astrologer null ho jata hai, jo neeche filter ho jayega.
  if (cityId) {
    astrologerPopulate.match = { cities: cityId };
  }

  // ─── Get all assignments ───
  let assignments = await AssignPoojaAstrologer.find(query)
    .populate(astrologerPopulate)
    .sort({ createdAt: -1 })
    .lean();

  // Filter out null / deleted / city-unmatched astrologers
  assignments = assignments.filter((a) => a.astrologer);

  // ─── Helper: Safe name extraction ───
  const getName = (value) => {
    if (!value) return "";

    // Case 1: Already a string
    if (typeof value === "string") return value;

    // Case 2: Localized object { en: "...", hi: "..." }
    if (typeof value === "object") {
      return (
        value.en ||
        value.hi ||
        value["en"] ||
        Object.values(value).find((v) => typeof v === "string" && v.trim()) ||
        ""
      );
    }

    return "";
  };

  // ─── Search (on name / displayName) ───
  if (search) {
    const searchLower = search.toLowerCase();

    assignments = assignments.filter((assignment) => {
      const name = getName(assignment.astrologer.name).toLowerCase();
      const displayName = getName(
        assignment.astrologer.displayName,
      ).toLowerCase();

      return name.includes(searchLower) || displayName.includes(searchLower);
    });
  }

  // ─── Total after city + search ───
  const total = assignments.length;

  // ─── Pagination ───
  const paginatedData = assignments.slice(skip, skip + limit);

  // ─── Format response ───
  const formatted = paginatedData.map((item) => {
    const astro = item.astrologer;

    return {
      _id: item._id,
      pooja: item.pooja,
      astrologer: {
        _id: astro._id,
        name: getName(astro.name),
        displayName: getName(astro.displayName),
        profileImage: astro.profileImage || "",
        experience: astro.experience || 0,
        priority: astro.priority || 0,
        speciality: astro.speciality || [],
        language: astro.language || [],
      },

      // Prices
      requestOnlinePrice: item.requestOnlinePrice || 0,
      requestOfflinePrice: item.requestOfflinePrice || 0,
      assignOnlinePrice: item.assignOnlinePrice || 0,
      assignOfflinePrice: item.assignOfflinePrice || 0,

      // Cancel charge
      cancelChargeType: item.cancelChargeType || "none",
      cancelFixedCharge: item.cancelFixedCharge || 0,
      cancelPercentage: item.cancelPercentage || 0,
      cancelSlabs: item.cancelSlabs || [],

      // Status & tracking
      status: item.status,
      monthlyRejectCount: item.monthlyRejectCount || 0,
      rejectCountMonth: item.rejectCountMonth || "",

      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  });

  res.status(200).json({
    status: true,
    message: "Astrologers fetched successfully",
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 0,
    hasNext: page < Math.ceil(total / limit),
    hasPrev: page > 1,
    data: formatted,
  });
});

exports.getUpcomingAstrologerSlots = catchAsync(async (req, res, next) => {
  const { astrologer: astrologerId, pooja: poojaId } = req.query;
  console.log("astrologerId, poojaId", astrologerId, poojaId);

  // ─── Validation ───
  if (!astrologerId || !poojaId) {
    return next(new AppError("astrologer and pooja are required", 400));
  }
  if (
    !mongoose.Types.ObjectId.isValid(astrologerId) ||
    !mongoose.Types.ObjectId.isValid(poojaId)
  ) {
    return next(new AppError("Invalid astrologer or pooja id", 400));
  }

  // ─── Existence check ───
  const [astrologer, pooja] = await Promise.all([
    Astrologer.findById(astrologerId).select("name isBlock isDeleted").lean(),
    Pooja.findById(poojaId).select("name").lean(),
  ]);
  if (!astrologer || astrologer.isDeleted) {
    return next(new AppError("Astrologer not found", 404));
  }
  if (!pooja) return next(new AppError("Pooja not found", 404));

  const lang = req.user?.preferredLanguage || "en";

  const baseResponse = {
    status: true,
    astrologer: {
      _id: astrologer._id,
      name: getLocalizedValue(astrologer.name, lang) || "",
    },
    pooja: {
      _id: pooja._id,
      name: getLocalizedValue(pooja.name, lang) || "",
    },
    usedLanguage: lang,
  };

  const emptyResponse = (message) =>
    res.status(200).json({
      ...baseResponse,
      totalResult: 0,
      message,
      data: [],
    });

  // Blocked astrologer ke slots user ko nahi dikhane
  if (astrologer.isBlock === true) {
    return emptyResponse("No upcoming slots found");
  }

  // ─── Helpers ───
  const toMinutes = (t) => {
    if (!t || typeof t !== "string") return null;
    const [h, m] = t.split(":").map(Number);
    if (Number.isNaN(h) || Number.isNaN(m)) return null;
    return h * 60 + m;
  };

  // "HH:mm" strings ko minutes me convert karke overlap check
  const isTimeOverlap = (startA, endA, startB, endB) => {
    const aS = toMinutes(startA);
    const aE = toMinutes(endA);
    const bS = toMinutes(startB);
    const bE = toMinutes(endB);
    if (aS === null || aE === null || bS === null || bE === null) return false;
    return aS < bE && aE > bS;
  };

  const toISTDateStr = (d) => moment.tz(d, "Asia/Kolkata").format("YYYY-MM-DD");

  // ─── Aaj (IST) ───
  const startOfTodayIST = moment.tz("Asia/Kolkata").startOf("day").toDate();
  const nowIST = moment().tz("Asia/Kolkata");

  // ─── 1) Is astrologer + pooja ke active slots (aaj ya aage ki date) ───
  const slots = await AssignPoojaAstrologerSlot.find({
    astrologer: astrologerId,
    pooja: poojaId,
    status: true,
    poojaDate: { $gte: startOfTodayIST },
  })
    .populate("pooja", "name shortDescription image poojaDuration")
    .sort({ poojaDate: 1, poojaStartTime: 1 })
    .lean();

  // ─── 2) Past slots hatao ───
  const upcomingSlots = slots.filter((s) => {
    const slotStart = moment.tz(
      `${toISTDateStr(s.poojaDate)} ${s.poojaStartTime}`,
      "YYYY-MM-DD HH:mm",
      "Asia/Kolkata",
    );
    return slotStart.isAfter(nowIST);
  });

  if (upcomingSlots.length === 0) {
    return emptyResponse("No upcoming slots found");
  }

  // ─── Saari dates ka range ───
  const uniqueDates = [
    ...new Set(upcomingSlots.map((s) => toISTDateStr(s.poojaDate))),
  ].sort();

  const minDayStart = moment
    .tz(uniqueDates[0], "YYYY-MM-DD", "Asia/Kolkata")
    .startOf("day")
    .toDate();
  const maxDayEnd = moment
    .tz(uniqueDates[uniqueDates.length - 1], "YYYY-MM-DD", "Asia/Kolkata")
    .endOf("day")
    .toDate();

  // ─── 3) Busy data (pooja + consultation + leave + unavailability) ───
  const [leaves, unavailabilities, poojaBookings, consultBookings] =
    await Promise.all([
      Leave.find({
        astrologer: astrologerId,
        startDate: { $lte: maxDayEnd },
        $or: [
          { endDate: { $gte: minDayStart } },
          { endDate: { $exists: false } },
          { endDate: null },
        ],
      })
        .select("startDate endDate startTime endTime")
        .lean(),

      AstrologerUnavailability.find({
        astrologer: astrologerId,
        date: { $gte: minDayStart, $lte: maxDayEnd },
      })
        .select("date startTime endTime")
        .lean(),

      // Kisi bhi pooja ki successful booking (cancelled nahi)
      // pending / failed / refunded => astrologer free
      PoojaTransaction.find({
        astrologer: astrologerId,
        poojaDate: { $gte: minDayStart, $lte: maxDayEnd },
        status: "success",
        poojaStatus: { $ne: "cancelled" },
        startTime: { $exists: true, $nin: [null, ""] },
        endTime: { $exists: true, $nin: [null, ""] },
      })
        .select("poojaDate startTime endTime")
        .lean(),

      // "cancel" ko chhodkar saari consultation bookings
      ConsultationBooking.find({
        astrologer: astrologerId,
        consultStatus: { $ne: "cancel" },
        bookingDate: { $gte: minDayStart, $lte: maxDayEnd },
      })
        .select("bookingDate consultationStartTime consultationEndTime")
        .lean(),
    ]);

  // ─── 4) Leave / unavailable wale slots hatao (pehle jaisa), baaki sab rakho ───
  const visibleSlots = upcomingSlots.filter((slot) => {
    const slotDateStr = toISTDateStr(slot.poojaDate);
    const dayMoment = moment.tz(slotDateStr, "YYYY-MM-DD", "Asia/Kolkata");
    const dayStartMs = dayMoment.clone().startOf("day").valueOf();
    const dayEndMs = dayMoment.clone().endOf("day").valueOf();

    const overlapsSlot = (start, end) =>
      isTimeOverlap(slot.poojaStartTime, slot.poojaEndTime, start, end);

    // Leave
    const onLeave = leaves.some((l) => {
      const lStartMs = moment(l.startDate).valueOf();
      const lEndMs = l.endDate ? moment(l.endDate).valueOf() : lStartMs;
      if (!(lStartMs <= dayEndMs && lEndMs >= dayStartMs)) return false;

      // Full day leave
      if (!l.startTime && !l.endTime) return true;
      // Partial leave
      return l.startTime && l.endTime && overlapsSlot(l.startTime, l.endTime);
    });
    if (onLeave) return false;

    // Astrologer ne khud unavailable mark kiya
    const unavailable = unavailabilities.some(
      (u) =>
        toISTDateStr(u.date) === slotDateStr &&
        overlapsSlot(u.startTime, u.endTime),
    );
    if (unavailable) return false;

    return true;
  });

  if (visibleSlots.length === 0) {
    return emptyResponse("No upcoming slots found");
  }

  // ─── 5) Response format + isBooked (pooja / consultation overlap) ───
  const data = visibleSlots.map((slot) => {
    const slotDateStr = toISTDateStr(slot.poojaDate);

    const overlapsSlot = (start, end) =>
      isTimeOverlap(slot.poojaStartTime, slot.poojaEndTime, start, end);

    // Kisi bhi pooja booking se time overlap (isi slot ki ya kisi aur pooja ki)
    const poojaBooked = poojaBookings.some(
      (tx) =>
        toISTDateStr(tx.poojaDate) === slotDateStr &&
        overlapsSlot(tx.startTime, tx.endTime),
    );

    // Kisi consultation booking se time overlap
    const consultBooked = consultBookings.some(
      (cb) =>
        toISTDateStr(cb.bookingDate) === slotDateStr &&
        overlapsSlot(cb.consultationStartTime, cb.consultationEndTime),
    );

    return {
      _id: slot._id,
      pooja: slot.pooja
        ? {
            ...slot.pooja,
            name: getLocalizedValue(slot.pooja.name, lang) || "",
            shortDescription:
              getLocalizedValue(slot.pooja.shortDescription, lang) || "",
          }
        : null,
      astrologer: slot.astrologer,
      poojaDate: slotDateStr,
      poojaStartTime: slot.poojaStartTime,
      poojaEndTime: slot.poojaEndTime,
      muhuratName: getLocalizedValue(slot.muhuratName, lang) || "",
      status: slot.status,
      isBooked: poojaBooked || consultBooked, // true = pooja ya consultation se overlap
      createdAt: slot.createdAt,
    };
  });

  res.status(200).json({
    ...baseResponse,
    totalResult: data.length,
    message: "Upcoming astrologer slots fetched successfully",
    data,
  });
});

// exports.getUpcomingAstrologerSlots = catchAsync(async (req, res, next) => {
//   const { astrologer: astrologerId, pooja: poojaId } = req.query;

//   // ─── Validation ───
//   if (!astrologerId || !poojaId) {
//     return next(new AppError("astrologer and pooja are required", 400));
//   }
//   if (
//     !mongoose.Types.ObjectId.isValid(astrologerId) ||
//     !mongoose.Types.ObjectId.isValid(poojaId)
//   ) {
//     return next(new AppError("Invalid astrologer or pooja id", 400));
//   }

//   // ─── Existence check ───
//   const [astrologer, pooja] = await Promise.all([
//     Astrologer.findById(astrologerId)
//       .select("name preferredLanguage availabilityStartTime availabilityEndTime")
//       .lean(),
//     Pooja.findById(poojaId).select("name").lean(),
//   ]);
//   if (!astrologer) return next(new AppError("Astrologer not found", 404));
//   if (!pooja) return next(new AppError("Pooja not found", 404));

//   const lang = req.user?.preferredLang || "en";

//   // ─── Today IST start ───
//   const startOfTodayIST = moment.tz("Asia/Kolkata").startOf("day").toDate();
//   const nowIST = moment().tz("Asia/Kolkata");

//   // ─── Query for slots ───
//   const query = {
//     astrologer: astrologerId,
//     pooja: poojaId,
//     status: true,
//     poojaDate: { $gte: startOfTodayIST },
//   };

//   const slots = await AssignPoojaAstrologerSlot.find(query)
//     .populate("pooja", "name about duration")
//     .sort({ poojaDate: 1, poojaStartTime: 1 })
//     .lean({ virtuals: true });

//   // ─── Filter out today's past slots ───
//   const upcomingSlots = slots.filter((s) => {
//     const slotStart = moment.tz(
//       `${moment.tz(s.poojaDate, "Asia/Kolkata").format("YYYY-MM-DD")} ${s.poojaStartTime}`,
//       "YYYY-MM-DD HH:mm",
//       "Asia/Kolkata",
//     );
//     if (slotStart.isSame(nowIST, "day")) {
//       return slotStart.isAfter(nowIST);
//     }
//     return true;
//   });

//   // ─── Unique IST dates ───
//   const uniqueDates = [
//     ...new Set(
//       upcomingSlots.map((s) =>
//         moment.tz(s.poojaDate, "Asia/Kolkata").format("YYYY-MM-DD"),
//       ),
//     ),
//   ];

//   // ─── Availability fetch (single doc) ───
//   const availability = await AstrologerAvailability.findOne({
//     astrologer: astrologerId,
//   }).lean();

//   // ─── Build day-wise UTC ranges for Mongo queries ───
//   const dateRanges = uniqueDates.map((d) => ({
//     dayStart: moment.tz(d, "YYYY-MM-DD", "Asia/Kolkata").startOf("day").toDate(),
//     dayEnd: moment.tz(d, "YYYY-MM-DD", "Asia/Kolkata").endOf("day").toDate(),
//     nextDay: moment
//       .tz(d, "YYYY-MM-DD", "Asia/Kolkata")
//       .add(1, "day")
//       .startOf("day")
//       .toDate(),
//   }));

//   // ─── Fetch leaves + pooja + consultation bookings ───
//   let leaves = [];
//   let poojaBookings = [];
//   let consultBookings = [];

//   if (uniqueDates.length > 0) {
//     const minDayStart = dateRanges[0].dayStart;
//     const maxDayEnd = dateRanges[dateRanges.length - 1].dayEnd;

//     [leaves, poojaBookings, consultBookings] = await Promise.all([
//       Leave.find({
//         astrologer: astrologerId,
//         startDate: { $lte: maxDayEnd },
//         $or: [
//           { endDate: { $gte: minDayStart } },
//           { endDate: { $exists: false } },
//           { endDate: null },
//         ],
//       })
//         .select("startDate endDate startTime endTime")
//         .lean(),

//       PoojaTransaction.find({
//         astrologer: astrologerId,
//         pooja: poojaId,
//         status: { $nin: ["pending", "failed"] },
//         startTime: { $exists: true, $nin: [null, ""] },
//         endTime: { $exists: true, $nin: [null, ""] },
//         $or: dateRanges.map(({ dayStart, nextDay }) => ({
//           poojaDate: { $gte: dayStart, $lt: nextDay },
//         })),
//       })
//         .select("poojaDate startTime endTime")
//         .lean(),

//       ConsultationBooking.find({
//         astrologer: astrologerId,
//         consultStatus: { $ne: "cancel" },
//         $or: dateRanges.map(({ dayStart, nextDay }) => ({
//           bookingDate: { $gte: dayStart, $lt: nextDay },
//         })),
//       })
//         .select("bookingDate consultationStartTime consultationEndTime")
//         .lean(),
//     ]);
//   }

//   // ─── Helpers ───
//   const toMinutes = (t) => {
//     const [h, m] = t.split(":").map(Number);
//     return h * 60 + m;
//   };
//   const isTimeOverlap = (startA, endA, startB, endB) =>
//     startA < endB && endA > startB;

//   const mergeRanges = (ranges) => {
//     const sorted = ranges
//       .map((r) => ({ start: toMinutes(r.startTime), end: toMinutes(r.endTime) }))
//       .sort((a, b) => a.start - b.start);
//     const merged = [];
//     for (const r of sorted) {
//       if (!merged.length || r.start > merged[merged.length - 1].end) {
//         merged.push({ ...r });
//       } else {
//         merged[merged.length - 1].end = Math.max(
//           merged[merged.length - 1].end,
//           r.end,
//         );
//       }
//     }
//     return merged;
//   };

//   // ─── Localize + compute isBooked + bookedReason ───
//   const flattened = upcomingSlots.map((slot) => {
//     const poojaName = slot.pooja
//       ? getLocalizedValue(slot.pooja.name, lang) || ""
//       : "";
//     const poojaAbout = slot.pooja
//       ? getLocalizedValue(slot.pooja.about, lang) || ""
//       : "";
//     const muhuratNameLocalized =
//       getLocalizedValue(slot.muhuratName, lang) || "";

//     const slotDateStr = moment
//       .tz(slot.poojaDate, "Asia/Kolkata")
//       .format("YYYY-MM-DD");

//     // ─── 0) Weekly availability check ───
//     const dayOfWeek = moment
//       .tz(slotDateStr, "YYYY-MM-DD", "Asia/Kolkata")
//       .format("dddd")
//       .toLowerCase();

//     const daySchedule = availability?.weeklySchedule?.[dayOfWeek];
//     let withinAvailability = true;
//     let isOffDay = false;

//     if (!daySchedule || daySchedule.isAvailable !== true) {
//       withinAvailability = false;
//       isOffDay = true;
//     } else {
//       let dayRanges = [];
//       if (daySchedule.slots && daySchedule.slots.length > 0) {
//         dayRanges = daySchedule.slots.filter((r) => r.startTime && r.endTime);
//       } else {
//         dayRanges = [
//           {
//             startTime: astrologer.availabilityStartTime || "00:00",
//             endTime: astrologer.availabilityEndTime || "23:59",
//           },
//         ];
//       }
//       const mergedRanges = mergeRanges(dayRanges);
//       const reqStart = toMinutes(slot.poojaStartTime);
//       const reqEnd = toMinutes(slot.poojaEndTime);
//       withinAvailability = mergedRanges.some(
//         (r) => reqStart >= r.start && reqEnd <= r.end,
//       );
//     }

//     // ─── 1) Leave check ───
//     const dayStartMs = moment
//       .tz(slotDateStr, "YYYY-MM-DD", "Asia/Kolkata")
//       .startOf("day")
//       .valueOf();
//     const dayEndMs = moment
//       .tz(slotDateStr, "YYYY-MM-DD", "Asia/Kolkata")
//       .endOf("day")
//       .valueOf();

//     const activeLeaves = leaves.filter((l) => {
//       const lStartMs = moment(l.startDate).valueOf();
//       const lEndMs = l.endDate ? moment(l.endDate).valueOf() : lStartMs;
//       return lStartMs <= dayEndMs && lEndMs >= dayStartMs;
//     });

//     const fullDayLeave = activeLeaves.some((l) => !l.startTime && !l.endTime);

//     const partialLeave =
//       !fullDayLeave &&
//       activeLeaves.some(
//         (l) =>
//           l.startTime &&
//           l.endTime &&
//           isTimeOverlap(
//             slot.poojaStartTime,
//             slot.poojaEndTime,
//             l.startTime,
//             l.endTime,
//           ),
//       );

//     // ─── 2) Pooja transaction overlap ───
//     const isBookedByPooja = poojaBookings.some((tx) => {
//       const txDateStr = moment
//         .tz(tx.poojaDate, "Asia/Kolkata")
//         .format("YYYY-MM-DD");
//       if (txDateStr !== slotDateStr) return false;
//       return isTimeOverlap(
//         slot.poojaStartTime,
//         slot.poojaEndTime,
//         tx.startTime,
//         tx.endTime,
//       );
//     });

//     // ─── 3) Consultation booking overlap ───
//     const isBookedByConsultation = consultBookings.some((cb) => {
//       const cbDateStr = moment
//         .tz(cb.bookingDate, "Asia/Kolkata")
//         .format("YYYY-MM-DD");
//       if (cbDateStr !== slotDateStr) return false;
//       return isTimeOverlap(
//         slot.poojaStartTime,
//         slot.poojaEndTime,
//         cb.consultationStartTime,
//         cb.consultationEndTime,
//       );
//     });

//     // ─── Decide isBooked + bookedReason (priority order) ───
//     let isBooked = false;
//     let bookedReason = "";

//     if (isOffDay) {
//       isBooked = true;
//       bookedReason = "off_day";
//     } else if (!withinAvailability) {
//       isBooked = true;
//       bookedReason = "outside_availability";
//     } else if (fullDayLeave) {
//       isBooked = true;
//       bookedReason = "on_leave";
//     } else if (partialLeave) {
//       isBooked = true;
//       bookedReason = "on_leave";
//     } else if (isBookedByPooja) {
//       isBooked = true;
//       bookedReason = "pooja_booked";
//     } else if (isBookedByConsultation) {
//       isBooked = true;
//       bookedReason = "consultation_booked";
//     }

//     return {
//       _id: slot._id,
//       pooja: slot.pooja
//         ? { ...slot.pooja, name: poojaName, about: poojaAbout }
//         : null,
//       astrologer: slot.astrologer,
//       poojaDate: slot.poojaDate,
//       poojaStartTime: slot.poojaStartTime,
//       poojaEndTime: slot.poojaEndTime,
//       muhuratName: muhuratNameLocalized,
//       status: slot.status,
//       createdAt: slot.createdAt,
//       isBooked,       // ✅ boolean
//       bookedReason,  // ✅ "" | "off_day" | "outside_availability" | "on_leave" | "pooja_booked" | "consultation_booked"
//     };
//   });

//   res.status(200).json({
//     status: true,
//     totalResult: flattened.length,
//     message: "Upcoming astrologer slots fetched successfully",
//     astrologer: {
//       _id: astrologer._id,
//       name: getLocalizedValue(astrologer.name, lang) || "",
//     },
//     pooja: {
//       _id: pooja._id,
//       name: getLocalizedValue(pooja.name, lang) || "",
//     },
//     data: flattened,
//     usedLanguage: lang,
//   });
// });
