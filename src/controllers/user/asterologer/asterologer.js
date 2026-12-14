/* eslint-disable no-case-declarations */
// const Astrologer = require("../../../models/asteroLogerSchema");
// const Speciality = require("../../../models/speciality");
// const Pooja = require("../../../models/pooja");
// const Product = require("../../../models/product");
// const Transaction = require("../../../models/transaction");
// const ScheduleSession = require("../../../models/scheduleSession");
// const FavouriteAstrologer = require("../../../models/favouriteAstrologer");
// const LiveSession = require("../../../models/liveSession");
// const LiveSessionViewer = require("../../../models/liveSessionViewer");
// const AstrologerAvailability = require("../../../models/astrologerAvailability"); // ✅ add
// const AppError = require("../../../utils/AppError");
// const catchAsync = require("../../../utils/catchAsync");
// const getLocalizedValue = require("../../../utils/getLocalizedValue");
// const pagination = require("../../../utils/pagination");
// const moment = require("moment-timezone");
// const ChatSession = require("../../../models/chatSession");

// // Helper: check if currentTime (HH:mm) falls inside a slot
// function isWithinSlot(currentTime, startTime, endTime) {
//   // HH:mm string compare works when zero-padded
//   return currentTime >= startTime && currentTime <= endTime;
// }

// exports.getAllAstrologers = catchAsync(async (req, res) => {
//   const {
//     search,
//     speciality, // comma separated
//     languages, // comma separated
//     genders, // comma separated
//     service, // comma separated — chat, voice, video
//     offer, // single value — chat, voice, video (price sorting)
//     sortBy = "popularity",
//     startDate,
//     endDate,
//     page: currentPage = 1,
//     limit: currentLimit = 20,
//   } = req.query;

//   const userLang = req.user?.preferredLanguage || "en";

//   // ====================== CURRENT DAY + TIME (IST) ======================

//   // ====================== AVAILABILITY FILTER ======================
//   // Rule:
//   // 1. No availability record → hide
//   // 2. Today isAvailable === false → hide
//   // 3. isAvailable === true + slots empty → available all day → show
//   // 4. isAvailable === true + slots present → only if current time is inside any slot → show

//   let query = {
//     isVerify: true,
//     isBlock: false,
//   };

//   // ====================== SEARCH ======================
//   if (search?.trim()) {
//     const regex = { $regex: search.trim(), $options: "i" };
//     query.$or = [
//       { "name.en": regex },
//       { "name.hi": regex },
//       { email: regex },
//       { mobile: regex },
//     ];
//   }

//   // ====================== SPECIALITY ======================
//   if (speciality?.trim()) {
//     const specIds = speciality
//       .split(",")
//       .map((id) => id.trim())
//       .filter(Boolean);
//     if (specIds.length) query.speciality = { $in: specIds };
//   }

//   // ====================== LANGUAGES ======================
//   if (languages?.trim()) {
//     const langArr = languages
//       .split(",")
//       .map((l) => l.trim())
//       .filter(Boolean);
//     if (langArr.length) {
//       query["language.en"] = { $in: langArr };
//     }
//   }

//   // ====================== GENDERS ======================
//   if (genders?.trim()) {
//     const genderArr = genders
//       .split(",")
//       .map((g) => g.trim().toLowerCase())
//       .filter(Boolean);
//     if (genderArr.length) {
//       query["gender.en"] = { $in: genderArr };
//     }
//   }

//   // ====================== SERVICE FILTER ======================
//   if (service?.trim()) {
//     const serviceArr = service
//       .split(",")
//       .map((s) => s.trim())
//       .filter(Boolean);
//     serviceArr.forEach((s) => {
//       if (s === "chat") query["services.chat"] = true;
//       if (s === "voice") query["services.voice"] = true;
//       if (s === "video") query["services.video"] = true;
//     });
//   }

//   // ====================== OFFER → priceType for sorting ======================
//   const offerValue = offer?.trim().toLowerCase();
//   let priceType = "chat";
//   if (offerValue === "chat") priceType = "chat";
//   else if (offerValue === "voice") priceType = "voice";
//   else if (offerValue === "video") priceType = "video";

//   // ====================== DATE FILTER ======================
//   if (startDate || endDate) {
//     query.createdAt = {};
//     if (startDate) {
//       const start = new Date(startDate);
//       start.setHours(0, 0, 0, 0);
//       query.createdAt.$gte = start;
//     }
//     if (endDate) {
//       const end = new Date(endDate);
//       end.setHours(23, 59, 59, 999);
//       query.createdAt.$lte = end;
//     }
//   }

//   // ====================== PAGINATION ======================
//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     Astrologer,
//     null,
//     query,
//   );

//   // ====================== SORTING ======================
//   let sortCriteria = { isBusy: 1, priority: 1, _id: 1 };

//   switch (sortBy) {
//     case "experience_desc":
//       sortCriteria = { experience: -1, ...sortCriteria };
//       break;
//     case "experience_asc":
//       sortCriteria = { experience: 1, ...sortCriteria };
//       break;
//     case "price_desc":
//       sortCriteria = { [`pricing.${priceType}`]: -1, ...sortCriteria };
//       break;
//     case "price_asc":
//       sortCriteria = { [`pricing.${priceType}`]: 1, ...sortCriteria };
//       break;
//     case "rating_desc":
//       sortCriteria = { ratingAverage: -1, ...sortCriteria };
//       break;
//     case "rating_asc":
//       sortCriteria = { ratingAverage: 1, ...sortCriteria };
//       break;
//     case "popularity":
//     default:
//       sortCriteria = { isExpert: -1, priority: 1, _id: 1 };
//       break;
//   }

//   // ====================== FETCH DATA ======================
//   const astrologers = await Astrologer.find(query)
//     .populate("speciality")
//     .sort(sortCriteria)
//     .skip(skip)
//     .limit(limit);

//   const preferredLang = userLang || "en";

//   // ====================== FAVOURITE ASTROLOGERS ======================
//   let favouriteAstrologerIdsSet = new Set();

//   if (req.user?._id) {
//     const favourites = await FavouriteAstrologer.find({
//       user: req.user._id,
//       astrologer: { $in: astrologers.map((a) => a._id) },
//     }).select("astrologer -_id");

//     favouriteAstrologerIdsSet = new Set(
//       favourites.map((fav) => fav.astrologer.toString()),
//     );
//   }

//   const flattenedAstrologers = astrologers.map((astro) => {
//     const obj = astro.toObject();

//     obj.name = getLocalizedValue(astro.name, preferredLang) || "";
//     obj.displayName = getLocalizedValue(astro.displayName, preferredLang) || "";
//     obj.about = getLocalizedValue(astro.about, preferredLang) || "";
//     obj.qualification =
//       getLocalizedValue(astro.qualification, preferredLang) || "";
//     obj.city = getLocalizedValue(astro.city, preferredLang) || "";
//     obj.state = getLocalizedValue(astro.state, preferredLang) || "";
//     obj.address = getLocalizedValue(astro.address, preferredLang) || "";
//     obj.gender = getLocalizedValue(astro.gender, preferredLang) || "";

//     obj.language =
//       astro.language?.get(preferredLang) || astro.language?.get("en") || [];

//     if (obj.speciality && Array.isArray(obj.speciality)) {
//       obj.speciality = obj.speciality.map((spec) => ({
//         specialityId: spec._id,
//         name: getLocalizedValue(spec.name, preferredLang) || "",
//       }));
//     }

//     obj.isFavoriteAstrologer = favouriteAstrologerIdsSet.has(
//       astro._id.toString(),
//     );

//     return obj;
//   });

//   res.status(200).json({
//     status: true,
//     totalResult,
//     totalPage,
//     currentPage: Number(currentPage),
//     limit: Number(limit),
//     message: "Astrologers fetched successfully",
//     data: flattenedAstrologers,
//     usedLanguage: preferredLang,
//   });
// });

const Astrologer = require("../../../models/asteroLogerSchema");
const Speciality = require("../../../models/speciality");
const Pooja = require("../../../models/pooja");
const Product = require("../../../models/product");
const Transaction = require("../../../models/transaction");
const ScheduleSession = require("../../../models/scheduleSession");
const FavouriteAstrologer = require("../../../models/favouriteAstrologer");
const LiveSession = require("../../../models/liveSession");
const LiveSessionViewer = require("../../../models/liveSessionViewer");
const AstrologerAvailability = require("../../../models/astrologerAvailability");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");
const moment = require("moment-timezone");
const ChatSession = require("../../../models/chatSession");

// Helper: check if currentTime (HH:mm) falls inside a slot
function isWithinSlot(currentTime, startTime, endTime) {
  return currentTime >= startTime && currentTime <= endTime;
}

// Helper: time-based price override
function getEffectivePrice(basePrice, slots, currentTime) {
  if (!Array.isArray(slots) || !slots.length) return basePrice;

  const matched = slots.find((s) => {
    if (!s?.startTime || s.price === undefined || s.price === null)
      return false;
    const start = s.startTime;
    const end = s.endTime || "23:59";
    return currentTime >= start && currentTime <= end;
  });

  return matched ? Number(matched.price) : basePrice;
}

exports.getAllAstrologers = catchAsync(async (req, res) => {
  const {
    search,
    speciality,
    tags,
    languages,
    genders,
    service,
    offer,
    sortBy = "popularity",
    startDate,
    endDate,
    page: currentPage = 1,
    limit: currentLimit = 20,
  } = req.query;

  const userLang = req.user?.preferredLanguage || "en";

  let query = {
    isVerify: true,
    isBlock: false,
  };

  // ====================== SEARCH ======================
  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { email: regex },
      { mobile: regex },
    ];
  }

  // ====================== SPECIALITY ======================
  if (speciality?.trim()) {
    const specIds = speciality
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if (specIds.length) query.speciality = { $in: specIds };
  }

  // ====================== TAGS ======================   ← yeh naya block add karo
  if (tags?.trim()) {
    const tagIds = tags
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean);
    if (tagIds.length) {
      query.tags = { $in: tagIds };
    }
  }

  // ====================== LANGUAGES ======================
  if (languages?.trim()) {
    const langArr = languages
      .split(",")
      .map((l) => l.trim())
      .filter(Boolean);
    if (langArr.length) {
      query["language.en"] = { $in: langArr };
    }
  }

  // ====================== GENDERS ======================
  if (genders?.trim()) {
    const genderArr = genders
      .split(",")
      .map((g) => g.trim().toLowerCase())
      .filter(Boolean);
    if (genderArr.length) {
      query["gender.en"] = { $in: genderArr };
    }
  }

  // ====================== SERVICE FILTER ======================
  if (service?.trim()) {
    const serviceArr = service
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    serviceArr.forEach((s) => {
      if (s === "chat") query["services.chat"] = true;
      if (s === "voice") query["services.voice"] = true;
      if (s === "video") query["services.video"] = true;
    });
  }

  // ====================== OFFER → priceType for sorting ======================
  const offerValue = offer?.trim().toLowerCase();
  let priceType = "chat";
  if (offerValue === "chat") priceType = "chat";
  else if (offerValue === "voice") priceType = "voice";
  else if (offerValue === "video") priceType = "video";

  // ====================== DATE FILTER ======================
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      query.createdAt.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  // ====================== PAGINATION ======================
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Astrologer,
    null,
    query,
  );

  // ====================== SORTING ======================
  let sortCriteria = { isBusy: 1, priority: 1, _id: 1 };

  switch (sortBy) {
    case "experience_desc":
      sortCriteria = { experience: -1, ...sortCriteria };
      break;
    case "experience_asc":
      sortCriteria = { experience: 1, ...sortCriteria };
      break;
    case "price_desc":
      sortCriteria = { [`pricing.${priceType}`]: -1, ...sortCriteria };
      break;
    case "price_asc":
      sortCriteria = { [`pricing.${priceType}`]: 1, ...sortCriteria };
      break;
    case "rating_desc":
      sortCriteria = { ratingAverage: -1, ...sortCriteria };
      break;
    case "rating_asc":
      sortCriteria = { ratingAverage: 1, ...sortCriteria };
      break;
    case "popularity":
    default:
      sortCriteria = { isExpert: -1, priority: 1, _id: 1 };
      break;
  }

  // ====================== FETCH DATA ======================
  const astrologers = await Astrologer.find(query)
    .populate("speciality")
    .populate("tags")
    .populate("cities")
    .sort(sortCriteria)
    .skip(skip)
    .limit(limit);

  const preferredLang = userLang || "en";

  // ====================== FAVOURITE ASTROLOGERS ======================
  let favouriteAstrologerIdsSet = new Set();

  if (req.user?._id) {
    const favourites = await FavouriteAstrologer.find({
      user: req.user._id,
      astrologer: { $in: astrologers.map((a) => a._id) },
    }).select("astrologer -_id");

    favouriteAstrologerIdsSet = new Set(
      favourites.map((fav) => fav.astrologer.toString()),
    );
  }

  // Current IST time for time-based pricing
  const currentTime = moment().tz("Asia/Kolkata").format("HH:mm");

  const flattenedAstrologers = astrologers.map((astro) => {
    const obj = astro.toObject();

    obj.name = getLocalizedValue(astro.name, preferredLang) || "";
    obj.displayName = getLocalizedValue(astro.displayName, preferredLang) || "";
    obj.about = getLocalizedValue(astro.about, preferredLang) || "";
    obj.qualification =
      getLocalizedValue(astro.qualification, preferredLang) || "";
    obj.city = getLocalizedValue(astro.city, preferredLang) || "";
    obj.state = getLocalizedValue(astro.state, preferredLang) || "";
    obj.address = getLocalizedValue(astro.address, preferredLang) || "";
    obj.gender = getLocalizedValue(astro.gender, preferredLang) || "";

    obj.language =
      astro.language?.get(preferredLang) || astro.language?.get("en") || [];

    if (obj.speciality && Array.isArray(obj.speciality)) {
      obj.speciality = obj.speciality.map((spec) => ({
        specialityId: spec._id,
        name: getLocalizedValue(spec.name, preferredLang) || "",
      }));
    }

    if (obj.tags && Array.isArray(obj.tags)) {
      obj.tags = obj.tags.map((tag) => ({
        tagId: tag._id,
        name: getLocalizedValue(tag.name, preferredLang) || "",
      }));
    }

    if (obj.cities && Array.isArray(obj.cities)) {
      obj.cities = obj.cities.map((city) => ({
        cityId: city._id,
        name: getLocalizedValue(city.name, preferredLang) || "",
      }));
    }

    obj.isFavoriteAstrologer = favouriteAstrologerIdsSet.has(
      astro._id.toString(),
    );

    // ─── Override pricing with time-based price if matched ───
    const base = obj.pricing || {};
    const tbp = obj.timeBasedPricing || {};

    obj.pricing = {
      chat: getEffectivePrice(base.chat, tbp.chat, currentTime),
      chatFix: getEffectivePrice(base.chatFix, tbp.chatFix, currentTime),
      voice: getEffectivePrice(base.voice, tbp.voice, currentTime),
      voiceFix: getEffectivePrice(base.voiceFix, tbp.voiceFix, currentTime),
      video: getEffectivePrice(base.video, tbp.video, currentTime),
      videoFix: getEffectivePrice(base.videoFix, tbp.videoFix, currentTime),
    };

    // response se hatao
    delete obj.timeBasedPricing;

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    currentPage: Number(currentPage),
    limit: Number(limit),
    message: "Astrologers fetched successfully",
    data: flattenedAstrologers,
    usedLanguage: preferredLang,
  });
});

exports.getLiveAstrologers = catchAsync(async (req, res, next) => {
  const { speciality } = req.query;
  const now = new Date();

  // ====================== BASE ASTROLOGER FILTER ======================
  let astrologerQuery = { isVerify: true };
  if (speciality) {
    const specialities = Array.isArray(speciality)
      ? speciality
      : speciality.split(",");
    astrologerQuery.speciality = { $in: specialities };
  }

  // ====================== INLINE CLEANUP (Expired Sessions) ======================
  const expiredSessions = await ScheduleSession.find({
    endTime: { $lte: now },
    isExpired: false,
  }).select("astrologer _id");

  if (expiredSessions.length > 0) {
    const expiredAstrologerIds = [
      ...new Set(expiredSessions.map((s) => s.astrologer)),
    ];

    await ScheduleSession.updateMany(
      { _id: { $in: expiredSessions.map((s) => s._id) } },
      { $set: { isExpired: true } },
    );

    await LiveSession.updateMany(
      { astrologer: { $in: expiredAstrologerIds }, status: "live" },
      { $set: { status: "ended", endTime: now } },
    );

    await Astrologer.updateMany(
      { _id: { $in: expiredAstrologerIds } },
      { $set: { isLive: false, currentLiveSession: null } },
    );
  }

  // ====================== FETCH LIVE ASTROLOGERS ======================
  const liveAstrologers = await Astrologer.find({
    ...astrologerQuery,
    isLive: true,
  })
    .select(
      "name profileImage pricing speciality gif isLive currentLiveSession",
    )
    .populate("speciality", "name")
    .populate({
      path: "currentLiveSession",
      select: "title description startTime channelName viewCount status",
    })
    .lean();

  // ====================== FETCH SCHEDULED SESSIONS ======================
  // 🔑 FIX: Sirf endTime > now check karo — scheduleTimeAndDate filter mat lagao
  // Taaki 6 baje se 7 baje tak session dikhta rahe
  const upcomingSessions = await ScheduleSession.find({
    endTime: { $gt: now }, // ✅ 7 baje tak dikhega
    isExpired: false,
  })
    .populate({
      path: "astrologer",
      match: astrologerQuery,
      select:
        "name profileImage pricing speciality gif isLive currentLiveSession",
      populate: { path: "speciality", select: "name" },
    })
    .sort({ scheduleTimeAndDate: 1 })
    .lean();

  const validUpcoming = upcomingSessions.filter((s) => s.astrologer !== null);

  // ====================== LIVE ASTROLOGER IDs SET ======================
  const liveAstrologerIds = new Set(
    liveAstrologers.map((a) => a._id.toString()),
  );

  // ====================== BUILD RESULT ======================
  const result = [];
  const processedAstrologers = new Set();

  // --- 1. Add Live Astrologers First ---
  liveAstrologers.forEach((astro) => {
    const liveSession = astro.currentLiveSession;

    result.push({
      astrologerId: astro._id,
      name: astro.name,
      profileImage: astro.profileImage,
      gif: astro.gif,
      pricing: astro.pricing,
      speciality: astro.speciality,
      sessionType: "running",
      isLive: true,
      liveSession: liveSession
        ? {
          liveSessionId: liveSession._id,
          title: liveSession.title,
          description: liveSession.description,
          channelName: liveSession.channelName,
          viewCount: liveSession.viewCount,
          status: liveSession.status,
          startTime: liveSession.startTime,
          startTimeIST: moment(liveSession.startTime)
            .tz("Asia/Kolkata")
            .format("YYYY-MM-DD HH:mm:ss"),
        }
        : null,
      scheduleSession: null,
    });

    processedAstrologers.add(astro._id.toString());
  });

  // --- 2. Add Scheduled Sessions ---
  validUpcoming.forEach((session) => {
    const astro = session.astrologer;
    const astroId = astro._id.toString();

    // Skip agar astrologer already live hai
    if (processedAstrologers.has(astroId)) return;

    // 🔑 FIX: sessionType correctly determine karo
    const scheduleStart = new Date(session.scheduleTimeAndDate);
    const scheduleEnd = new Date(session.endTime);

    let sessionType;
    if (scheduleStart <= now && scheduleEnd > now) {
      // 6 baje aa gaye, 7 nahi aaye — ONGOING dikhao
      sessionType = "ongoing";
    } else if (scheduleStart > now) {
      // Abhi 6 baje nahi — UPCOMING
      sessionType = "upcoming";
    } else {
      // End ho gaya — skip karo, list mein mat dikhao
      return;
    }

    result.push({
      astrologerId: astro._id,
      name: astro.name,
      profileImage: astro.profileImage,
      gif: astro.gif,
      pricing: astro.pricing,
      speciality: astro.speciality,
      sessionType,
      isLive: false,
      liveSession: null,
      scheduleSession: {
        scheduleSessionId: session._id,
        title: session.title,
        description: session.description,
        scheduleTimeAndDate: session.scheduleTimeAndDate,
        scheduleTimeAndDateIST: moment(session.scheduleTimeAndDate)
          .tz("Asia/Kolkata")
          .format("YYYY-MM-DD HH:mm:ss"),
        endTime: session.endTime,
        endTimeIST: moment(session.endTime)
          .tz("Asia/Kolkata")
          .format("YYYY-MM-DD HH:mm:ss"),
        isExpired: session.isExpired,
        createdAtIST: moment(session.createdAt)
          .tz("Asia/Kolkata")
          .format("YYYY-MM-DD HH:mm:ss"),
      },
    });

    processedAstrologers.add(astroId);
  });

  // ====================== SORT ======================
  result.sort((a, b) => {
    const order = { running: 0, ongoing: 1, upcoming: 2 };
    if (order[a.sessionType] !== order[b.sessionType]) {
      return order[a.sessionType] - order[b.sessionType];
    }

    const timeA = a.isLive
      ? new Date(a.liveSession?.startTime || 0)
      : new Date(a.scheduleSession?.scheduleTimeAndDate || 0);

    const timeB = b.isLive
      ? new Date(b.liveSession?.startTime || 0)
      : new Date(b.scheduleSession?.scheduleTimeAndDate || 0);

    return timeA - timeB;
  });

  res.status(200).json({
    status: true,
    results: result.length,
    message: "Live and upcoming astrologers fetched successfully",
    data: result,
  });
});

// exports.getAstrologer = catchAsync(async (req, res, next) => {
//   const userLang = req.user?.preferredLanguage || req.query.lang || "en";
//   const astrologerId = req.params.id;

//   const astrologer =
//     await Astrologer.findById(astrologerId).populate("speciality");

//   if (!astrologer) {
//     return next(new AppError("Astrologer not found", 404));
//   }

//   const isFavourite = await FavouriteAstrologer.exists({
//     user: req.user?._id,
//     astrologer: astrologerId,
//   });

//   // ====================== SESSION COUNTS ======================
//   const sessionCounts = await ChatSession.aggregate([
//     { $match: { astrologer: astrologerId } },
//     {
//       $group: {
//         _id: "$type",
//         count: { $sum: 1 },
//       },
//     },
//   ]);

//   const chatCount = sessionCounts.find((s) => s._id === "chat")?.count || 0;
//   const videoCount = sessionCounts.find((s) => s._id === "video")?.count || 0;
//   const voiceCount = sessionCounts.find((s) => s._id === "voice")?.count || 0;
//   const totalSessions = chatCount + videoCount + voiceCount;

//   // Convert to plain object
//   const obj = astrologer.toObject();

//   const preferredLang = userLang || "en";

//   // Flatten main translatable fields
//   obj.name = getLocalizedValue(astrologer.name, preferredLang) || "";
//   obj.displayName =
//     getLocalizedValue(astrologer.displayName, preferredLang) || "";
//   obj.about = getLocalizedValue(astrologer.about, preferredLang) || "";
//   obj.qualification =
//     getLocalizedValue(astrologer.qualification, preferredLang) || "";
//   obj.city = getLocalizedValue(astrologer.city, preferredLang) || "";
//   obj.state = getLocalizedValue(astrologer.state, preferredLang) || "";
//   obj.address = getLocalizedValue(astrologer.address, preferredLang) || "";
//   obj.gender = getLocalizedValue(astrologer.gender, preferredLang) || "";

//   // Spoken languages
//   obj.language =
//     astrologer.language?.get(preferredLang) ||
//     astrologer.language?.get("en") ||
//     [];

//   // Speciality names
//   if (obj.speciality && Array.isArray(obj.speciality)) {
//     obj.speciality = obj.speciality.map((spec) => {
//       const specObj = spec.toObject ? spec.toObject() : spec;
//       specObj.name =
//         getLocalizedValue(spec.name, preferredLang) ||
//         spec.name?.get?.("en") ||
//         spec.name ||
//         "";
//       return specObj;
//     });
//   }

//   // ====================== ADD SESSION COUNTS ======================
//   obj.chatCount = chatCount;
//   obj.videoCount = videoCount;
//   obj.voiceCount = voiceCount;
//   obj.totalSessions = totalSessions;
//   obj.isFavourite = !!isFavourite;

//   res.status(200).json({
//     status: true,
//     message: "Astrologer fetched successfully",
//     data: obj,
//     usedLanguage: preferredLang,
//   });
// });

exports.getAstrologer = catchAsync(async (req, res, next) => {
  const userLang = req.user?.preferredLanguage || req.query.lang || "en";
  const astrologerId = req.params.id;

  const astrologer =
    await Astrologer.findById(astrologerId)
      .populate("speciality")
      .populate("tags")
      .populate("cities");

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  const isFavourite = await FavouriteAstrologer.exists({
    user: req.user?._id,
    astrologer: astrologerId,
  });

  // ====================== SESSION COUNTS ======================
  const sessionCounts = await ChatSession.aggregate([
    { $match: { astrologer: astrologerId } },
    {
      $group: {
        _id: "$type",
        count: { $sum: 1 },
      },
    },
  ]);

  const chatCount = sessionCounts.find((s) => s._id === "chat")?.count || 0;
  const videoCount = sessionCounts.find((s) => s._id === "video")?.count || 0;
  const voiceCount = sessionCounts.find((s) => s._id === "voice")?.count || 0;
  const totalSessions = chatCount + videoCount + voiceCount;

  // Convert to plain object
  const obj = astrologer.toObject();

  const preferredLang = userLang || "en";

  // Flatten main translatable fields
  obj.name = getLocalizedValue(astrologer.name, preferredLang) || "";
  obj.displayName =
    getLocalizedValue(astrologer.displayName, preferredLang) || "";
  obj.about = getLocalizedValue(astrologer.about, preferredLang) || "";
  obj.qualification =
    getLocalizedValue(astrologer.qualification, preferredLang) || "";
  obj.city = getLocalizedValue(astrologer.city, preferredLang) || "";
  obj.state = getLocalizedValue(astrologer.state, preferredLang) || "";
  obj.address = getLocalizedValue(astrologer.address, preferredLang) || "";
  obj.gender = getLocalizedValue(astrologer.gender, preferredLang) || "";

  // Spoken languages
  obj.language =
    astrologer.language?.get(preferredLang) ||
    astrologer.language?.get("en") ||
    [];

  // Speciality names
  if (obj.speciality && Array.isArray(obj.speciality)) {
    obj.speciality = obj.speciality.map((spec) => {
      const specObj = spec.toObject ? spec.toObject() : spec;
      specObj.name =
        getLocalizedValue(spec.name, preferredLang) ||
        spec.name?.get?.("en") ||
        spec.name ||
        "";
      return specObj;
    });
  }

  if (obj.tags && Array.isArray(obj.tags)) {
    obj.tags = obj.tags.map((spec) => {
      const specObj = spec.toObject ? spec.toObject() : spec;
      specObj.name =
        getLocalizedValue(spec.name, preferredLang) ||
        spec.name?.get?.("en") ||
        spec.name ||
        "";
      return specObj;
    });
  }

  if (obj.cities && Array.isArray(obj.cities)) {
    obj.cities = obj.cities.map((city) => {
      const cityObj = city.toObject ? city.toObject() : city;
      cityObj.name =
        getLocalizedValue(city.name, preferredLang) ||
        city.name?.get?.("en") ||
        city.name ||
        "";
      return cityObj;
    });
  }

  // ====================== ADD SESSION COUNTS ======================
  obj.chatCount = chatCount;
  obj.videoCount = videoCount;
  obj.voiceCount = voiceCount;
  obj.totalSessions = totalSessions;
  obj.isFavourite = !!isFavourite;

  // ====================== TIME-BASED PRICING OVERRIDE ======================
  const currentTime = moment().tz("Asia/Kolkata").format("HH:mm");

  const getEffectivePrice = (basePrice, slots, currentTime) => {
    if (!Array.isArray(slots) || !slots.length) return basePrice;

    const matched = slots.find((s) => {
      if (!s?.startTime || s.price === undefined || s.price === null)
        return false;
      const start = s.startTime;
      const end = s.endTime || "23:59";
      return currentTime >= start && currentTime <= end;
    });

    return matched ? Number(matched.price) : basePrice;
  };

  const base = obj.pricing || {};
  const tbp = obj.timeBasedPricing || {};

  obj.pricing = {
    chat: getEffectivePrice(base.chat, tbp.chat, currentTime),
    chatFix: getEffectivePrice(base.chatFix, tbp.chatFix, currentTime),
    voice: getEffectivePrice(base.voice, tbp.voice, currentTime),
    voiceFix: getEffectivePrice(base.voiceFix, tbp.voiceFix, currentTime),
    video: getEffectivePrice(base.video, tbp.video, currentTime),
    videoFix: getEffectivePrice(base.videoFix, tbp.videoFix, currentTime),
  };

  // response se hatao
  delete obj.timeBasedPricing;

  res.status(200).json({
    status: true,
    message: "Astrologer fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

exports.universalSearchOld = catchAsync(async (req, res, next) => {
  const { search, page: currentPage = 1, limit: currentLimit = 20 } = req.query;

  if (!search?.trim()) {
    return next(new AppError("Search term is required", 400));
  }

  const userLang = req.user?.preferredLanguage || "en";
  const searchRegex = new RegExp(search.trim(), "i");

  // ───────── ASTROLOGER SEARCH ─────────
  const astrologerQuery = {
    $or: [
      { "name.en": searchRegex },
      { "name.hi": searchRegex },
      { "displayName.en": searchRegex },
      { "displayName.hi": searchRegex },
    ],
  };

  const astrologerPagination = await pagination(
    currentPage,
    currentLimit,
    Astrologer,
    null,
    astrologerQuery,
  );

  let astrologers = await Astrologer.find(astrologerQuery)
    .populate("speciality")
    .sort({ createdAt: -1 })
    .skip(astrologerPagination.skip)
    .limit(astrologerPagination.limit);

  // ─── Flatten astrologer response ───
  astrologers = astrologers.map((astro) => {
    const obj = astro.toObject();
    const preferredLang = userLang || "en";

    obj.name = getLocalizedValue(astro.name, preferredLang);
    obj.displayName = getLocalizedValue(astro.displayName, preferredLang);
    obj.about = getLocalizedValue(astro.about, preferredLang);
    obj.qualification = getLocalizedValue(astro.qualification, preferredLang);
    obj.city = getLocalizedValue(astro.city, preferredLang);
    obj.state = getLocalizedValue(astro.state, preferredLang);
    obj.address = getLocalizedValue(astro.address, preferredLang);
    obj.gender = getLocalizedValue(astro.gender, preferredLang) || "";

    // ✅ Return COMPLETE language object
    obj.language = astro.language
      ? Array.from(astro.language.values()).flat()
      : [];

    if (obj.speciality && Array.isArray(obj.speciality)) {
      obj.speciality = obj.speciality.map((spec) => ({
        ...spec,
        name:
          getLocalizedValue(spec.name, preferredLang) || spec?.name?.en || "",
      }));
    }

    return obj;
  });

  // ───────── POOJA SEARCH ─────────
  // const poojaQuery = {
  //   $or: [{ "name.en": searchRegex }, { "name.hi": searchRegex }],
  // };


  const searchTerm = search.trim();

  const poojaQuery = {
    status: true,                    // only active poojas
    $or: [
      { "name.en": { $regex: searchTerm, $options: "i" } },
      { "name.hi": { $regex: searchTerm, $options: "i" } },
      { "name.pa": { $regex: searchTerm, $options: "i" } },
      { "name.bn": { $regex: searchTerm, $options: "i" } },
      { "name.ta": { $regex: searchTerm, $options: "i" } },
      { "name.te": { $regex: searchTerm, $options: "i" } },
      { "name.gu": { $regex: searchTerm, $options: "i" } },
      { "name.mr": { $regex: searchTerm, $options: "i" } },

      // optional – also search shortDescription
      { "shortDescription.en": { $regex: searchTerm, $options: "i" } },
      { "shortDescription.hi": { $regex: searchTerm, $options: "i" } },
    ],
  };

  const poojaPagination = await pagination(
    currentPage,
    currentLimit,
    Pooja,
    null,
    poojaQuery,
  );

  let poojas = await Pooja.find(poojaQuery)
    .sort({ createdAt: -1 })
    .skip(poojaPagination.skip)
    .limit(poojaPagination.limit)
    .lean();

  // console.log("poojas+++++++++++++++++++++++++++++++", poojas);

  poojas = poojas.map((p) => {
    const obj = { ...p };

    obj.name = getLocalizedValue(p.name, userLang) || "";
    obj.shortDescription =
      getLocalizedValue(p.shortDescription, userLang) || "";
    obj.about = getLocalizedValue(p.about, userLang) || "";

    return obj;
  });

  // ───────── PRODUCT SEARCH ─────────
  const productQuery = {
    $or: [{ "name.en": searchRegex }, { "name.hi": searchRegex }],
  };

  const productPagination = await pagination(
    currentPage,
    currentLimit,
    Product,
    null,
    productQuery,
  );

  let products = await Product.find(productQuery)
    .populate("category")
    .sort({ createdAt: -1 })
    .skip(productPagination.skip)
    .limit(productPagination.limit)
    .lean();

  products = products.map((prod) => {
    const obj = { ...prod };

    obj.name = getLocalizedValue(prod.name, userLang) || "";
    obj.description = getLocalizedValue(prod.description, userLang) || "";
    obj.benefits = getLocalizedValue(prod.benefits, userLang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Search results fetched successfully",
    data: {
      astrologers: {
        results: astrologers,
        totalResult: astrologerPagination.totalResult,
        totalPage: astrologerPagination.totalPage,
      },
      poojas: {
        results: poojas,
        totalResult: poojaPagination.totalResult,
        totalPage: poojaPagination.totalPage,
      },
      products: {
        results: products,
        totalResult: productPagination.totalResult,
        totalPage: productPagination.totalPage,
      },
    },
    usedLanguage: userLang,
  });
});

exports.universalSearch = catchAsync(async (req, res, next) => {
  const { search, page: currentPage = 1, limit: currentLimit = 20 } = req.query;

  if (!search?.trim()) {
    return next(new AppError("Search term is required", 400));
  }

  const userLang = req.user?.preferredLanguage || "en";
  const searchTerm = search.trim();
  const searchRegex = new RegExp(searchTerm, "i");

  // ───────── ASTROLOGER SEARCH ─────────
  const astrologerQuery = {
    $or: [
      { "name.en": searchRegex },
      { "name.hi": searchRegex },
      { "name.pa": searchRegex },
      { "name.bn": searchRegex },
      { "name.ta": searchRegex },
      { "name.te": searchRegex },
      { "name.gu": searchRegex },
      { "name.mr": searchRegex },
      { "displayName.en": searchRegex },
      { "displayName.hi": searchRegex },
      { "displayName.pa": searchRegex },
      { "displayName.bn": searchRegex },
      { "displayName.ta": searchRegex },
      { "displayName.te": searchRegex },
      { "displayName.gu": searchRegex },
      { "displayName.mr": searchRegex },
    ],
  };

  const astrologerPagination = await pagination(
    currentPage,
    currentLimit,
    Astrologer,
    null,
    astrologerQuery
  );

  let astrologers = await Astrologer.find(astrologerQuery)
    .populate("speciality")
    .sort({ createdAt: -1 })
    .skip(astrologerPagination.skip)
    .limit(astrologerPagination.limit);

  // Flatten astrologer response
  astrologers = astrologers.map((astro) => {
    const obj = astro.toObject();
    const preferredLang = userLang || "en";

    obj.name = getLocalizedValue(astro.name, preferredLang);
    obj.displayName = getLocalizedValue(astro.displayName, preferredLang);
    obj.about = getLocalizedValue(astro.about, preferredLang);
    obj.qualification = getLocalizedValue(astro.qualification, preferredLang);
    obj.city = getLocalizedValue(astro.city, preferredLang);
    obj.state = getLocalizedValue(astro.state, preferredLang);
    obj.address = getLocalizedValue(astro.address, preferredLang);
    obj.gender = getLocalizedValue(astro.gender, preferredLang) || "";

    // Return COMPLETE language array
    obj.language = astro.language
      ? Array.from(astro.language.values()).flat()
      : [];

    if (obj.speciality && Array.isArray(obj.speciality)) {
      obj.speciality = obj.speciality.map((spec) => ({
        ...spec,
        name:
          getLocalizedValue(spec.name, preferredLang) ||
          spec?.name?.en ||
          "",
      }));
    }

    return obj;
  });

  // ───────── POOJA SEARCH ─────────
  const poojaQuery = {
    status: true,
    $or: [
      { "name.en": searchRegex },
      { "name.hi": searchRegex },
      { "name.pa": searchRegex },
      { "name.bn": searchRegex },
      { "name.ta": searchRegex },
      { "name.te": searchRegex },
      { "name.gu": searchRegex },
      { "name.mr": searchRegex },

      { "shortDescription.en": searchRegex },
      { "shortDescription.hi": searchRegex },
      { "shortDescription.pa": searchRegex },
      { "shortDescription.bn": searchRegex },
      { "shortDescription.ta": searchRegex },
      { "shortDescription.te": searchRegex },
      { "shortDescription.gu": searchRegex },
      { "shortDescription.mr": searchRegex },
    ],
  };

  const poojaPagination = await pagination(
    currentPage,
    currentLimit,
    Pooja,
    null,
    poojaQuery
  );

  let poojas = await Pooja.find(poojaQuery)
    .sort({ createdAt: -1 })
    .skip(poojaPagination.skip)
    .limit(poojaPagination.limit);

  // Flatten pooja response (same pattern as astrologer)
  poojas = poojas.map((p) => {
    const obj = p.toObject();

    obj.name = getLocalizedValue(p.name, userLang) || "";
    obj.shortDescription = getLocalizedValue(p.shortDescription, userLang) || "";
    obj.about = getLocalizedValue(p.about, userLang) || "";
    obj.purpose = getLocalizedValue(p.purpose, userLang) || "";

    // benefits is Map of arrays
    if (p.benefits) {
      obj.benefits = getLocalizedValue(p.benefits, userLang) || [];
    }

    return obj;
  });

  // ───────── PRODUCT SEARCH ─────────
  const productQuery = {
    $or: [
      { "name.en": searchRegex },
      { "name.hi": searchRegex },
      { "name.pa": searchRegex },
      { "name.bn": searchRegex },
      { "name.ta": searchRegex },
      { "name.te": searchRegex },
      { "name.gu": searchRegex },
      { "name.mr": searchRegex },
    ],
  };

  const productPagination = await pagination(
    currentPage,
    currentLimit,
    Product,
    null,
    productQuery
  );

  let products = await Product.find(productQuery)
    .populate("category")
    .sort({ createdAt: -1 })
    .skip(productPagination.skip)
    .limit(productPagination.limit);

  products = products.map((prod) => {
    const obj = prod.toObject();

    obj.name = getLocalizedValue(prod.name, userLang) || "";
    obj.description = getLocalizedValue(prod.description, userLang) || "";
    obj.benefits = getLocalizedValue(prod.benefits, userLang) || "";

    // Resolve category name (and other translatable fields)
    if (obj.category) {
      obj.category = {
        ...obj.category,
        name: getLocalizedValue(prod.category?.name, userLang) || "",
        title: getLocalizedValue(prod.category?.title, userLang) || "",
        description: getLocalizedValue(prod.category?.description, userLang) || "",
      };
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Search results fetched successfully",
    data: {
      astrologers: {
        results: astrologers,
        totalResult: astrologerPagination.totalResult,
        totalPage: astrologerPagination.totalPage,
      },
      poojas: {
        results: poojas,
        totalResult: poojaPagination.totalResult,
        totalPage: poojaPagination.totalPage,
      },
      products: {
        results: products,
        totalResult: productPagination.totalResult,
        totalPage: productPagination.totalPage,
      },
    },
    usedLanguage: userLang,
  });
});
