const ScheduleSession = require("../../../models/scheduleSession");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const moment = require("moment-timezone");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE SCHEDULE SESSION ======================
exports.createScheduleSession = catchAsync(async (req, res, next) => {
  const {
    title,
    description,
    scheduleDate,
    scheduleTime,
    endTime,
    lang = "en",
  } = req.body;
  const astrologerId = req.user._id;

  if (!title || !scheduleDate || !scheduleTime) {
    return next(
      new AppError("Title, schedule date and time are required", 400),
    );
  }

  // Combine date and time
  const scheduleDateTimeStr = `${scheduleDate} ${scheduleTime}`;
  const scheduleDateTime = moment
    .tz(scheduleDateTimeStr, "YYYY-MM-DD HH:mm", "Asia/Kolkata")
    .toDate();

  if (scheduleDateTime <= new Date()) {
    return next(new AppError("Schedule time must be in the future", 400));
  }

  // End Time Logic
  let sessionEndTime;
  if (endTime) {
    sessionEndTime = moment
      .tz(endTime, "YYYY-MM-DD HH:mm", "Asia/Kolkata")
      .toDate();
    if (sessionEndTime <= scheduleDateTime) {
      return next(new AppError("End time must be after start time", 400));
    }
  } else {
    sessionEndTime = moment(scheduleDateTime).add(60, "minutes").toDate(); // Default 1 hour
  }

  const scheduleSession = await ScheduleSession.create({
    astrologer: astrologerId,
    title: { [lang]: title.trim() },
    description: description ? { [lang]: description.trim() } : {},
    scheduleTimeAndDate: scheduleDateTime,
    endTime: sessionEndTime,
  });

  res.status(201).json({
    status: true,
    message: "Schedule session created successfully",
    data: {
      scheduleSessionId: scheduleSession._id,
      title: getLocalizedValue(scheduleSession.title, lang),
      description: getLocalizedValue(scheduleSession.description, lang),
      scheduleTimeAndDate: scheduleSession.scheduleTimeAndDate,
      scheduleTimeAndDateIST: moment(scheduleSession.scheduleTimeAndDate)
        .tz("Asia/Kolkata")
        .format("YYYY-MM-DD HH:mm:ss"),
      endTime: scheduleSession.endTime,
      endTimeIST: moment(scheduleSession.endTime)
        .tz("Asia/Kolkata")
        .format("YYYY-MM-DD HH:mm:ss"),
      isExpired: scheduleSession.isExpired,
    },
  });
});

// ====================== GET ALL SCHEDULES (Astrologer) ======================
// exports.getAllScheduleSessions = catchAsync(async (req, res, next) => {
//   const astrologerId = req.user._id;
//   const {
//     status = "upcoming",
//     page: currentPage,
//     limit: currentLimit,
//     lang = "en",
//   } = req.query;

//   let query = { astrologer: astrologerId };

//   const now = moment().tz("Asia/Kolkata").toDate();

//   if (status === "upcoming") {
//     // ✅ Correct Logic: Show session if it has not yet ended
//     query.$and = [
//       { endTime: { $gt: now } },           // End time abhi tak nahi hua
//       { isExpired: false }
//     ];
//   } 
//   else if (status === "past" || status === "completed") {
//     query.$or = [
//       { endTime: { $lte: now } },
//       { isExpired: true }
//     ];
//   }

//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     ScheduleSession,
//     null,
//     query
//   );

//   const sessions = await ScheduleSession.find(query)
//     .sort({ scheduleTimeAndDate: 1 })
//     .skip(skip)
//     .limit(limit);

//   const formatted = sessions.map((session) => ({
//     scheduleSessionId: session._id,
//     title: getLocalizedValue(session.title, lang),
//     description: getLocalizedValue(session.description, lang),
//     scheduleTimeAndDate: session.scheduleTimeAndDate,
//     scheduleTimeAndDateIST: moment(session.scheduleTimeAndDate)
//       .tz("Asia/Kolkata")
//       .format("YYYY-MM-DD HH:mm:ss"),
//     endTime: session.endTime,
//     endTimeIST: moment(session.endTime)
//       .tz("Asia/Kolkata")
//       .format("YYYY-MM-DD HH:mm:ss"),
//     isExpired: session.isExpired,
//     createdAtIST: session.createdAtIST,
//   }));

//   res.status(200).json({
//     status: true,
//     message: status === "upcoming" 
//       ? "Upcoming schedule sessions fetched successfully" 
//       : "Past schedule sessions fetched successfully",
//     totalResult,
//     totalPage,
//     currentPage: Number(currentPage) || 1,
//     limit: Number(limit),
//     data: formatted,
//     usedLanguage: lang,
//   });
// });

exports.getAllScheduleSessions = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const {
    status = "upcoming",
    page: currentPage,
    limit: currentLimit,
    lang = "en",
  } = req.query;

  let query = { astrologer: astrologerId };

  const now = moment().tz("Asia/Kolkata").toDate();

  if (status === "upcoming") {
    // ✅ Show session jab tak:
    // 1. endTime cross na ho (7 baje tak dikhao)
    // 2. isExpired false ho (live session manually end na hua ho)
    query.$and = [
      { endTime: { $gt: now } },         // ✅ 7 baje tak dikhega
      { isExpired: { $ne: true } },      // ✅ Live session end hua toh hide
    ];
  } 
  else if (status === "past" || status === "completed") {
    query.$or = [
      { endTime: { $lte: now } },        // Time cross ho gaya
      { isExpired: true },               // Ya manually end hua
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ScheduleSession,
    null,
    query
  );

  const sessions = await ScheduleSession.find(query)
    .sort({ scheduleTimeAndDate: 1 })
    .skip(skip)
    .limit(limit);

  const formatted = sessions.map((session) => ({
    scheduleSessionId: session._id,
    title: getLocalizedValue(session.title, lang),
    description: getLocalizedValue(session.description, lang),
    scheduleTimeAndDate: session.scheduleTimeAndDate,
    scheduleTimeAndDateIST: moment(session.scheduleTimeAndDate)
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD HH:mm:ss"),
    endTime: session.endTime,
    endTimeIST: moment(session.endTime)
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD HH:mm:ss"),
    isExpired: session.isExpired,
    createdAtIST: session.createdAtIST,
  }));

  res.status(200).json({
    status: true,
    message:
      status === "upcoming"
        ? "Upcoming schedule sessions fetched successfully"
        : "Past schedule sessions fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    data: formatted,
    usedLanguage: lang,
  });
});
// ====================== GET SINGLE SCHEDULE ======================
exports.getScheduleSession = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const session = await ScheduleSession.findById(req.params.id);

  if (!session) return next(new AppError("Schedule session not found", 404));

  res.status(200).json({
    status: true,
    message: "Schedule session fetched successfully",
    data: {
      scheduleSessionId: session._id,
      title: getLocalizedValue(session.title, lang),
      description: getLocalizedValue(session.description, lang),
      scheduleTimeAndDate: session.scheduleTimeAndDate,
      scheduleTimeAndDateIST: moment(session.scheduleTimeAndDate)
        .tz("Asia/Kolkata")
        .format("YYYY-MM-DD HH:mm:ss"),
      endTime: session.endTime,
      endTimeIST: moment(session.endTime)
        .tz("Asia/Kolkata")
        .format("YYYY-MM-DD HH:mm:ss"),
      isExpired: session.isExpired,
    },
  });
});

// ====================== UPDATE SCHEDULE ======================
exports.updateScheduleSession = catchAsync(async (req, res, next) => {
  const {
    title,
    description,
    scheduleDate,
    scheduleTime,
    endTime,
    lang = "en",
  } = req.body;
  const sessionId = req.params.id;

  const session = await ScheduleSession.findById(sessionId);
  if (!session) return next(new AppError("Schedule session not found", 404));

  const updateData = {};

  // Translatable fields
  if (title) {
    updateData.title = new Map(session.title || []);
    updateData.title.set(lang, title.trim());
  }
  if (description !== undefined) {
    updateData.description = new Map(session.description || []);
    updateData.description.set(lang, description.trim());
  }

  // Update Schedule Time
  if (scheduleDate && scheduleTime) {
    const newScheduleStr = `${scheduleDate} ${scheduleTime}`;
    const newScheduleTime = moment
      .tz(newScheduleStr, "YYYY-MM-DD HH:mm", "Asia/Kolkata")
      .toDate();

    if (newScheduleTime <= new Date()) {
      return next(new AppError("Schedule time must be in the future", 400));
    }
    updateData.scheduleTimeAndDate = newScheduleTime;
  }

  // Update End Time
  if (endTime) {
    const newEndTime = moment
      .tz(endTime, "YYYY-MM-DD HH:mm", "Asia/Kolkata")
      .toDate();
    if (
      newEndTime <=
      (updateData.scheduleTimeAndDate || session.scheduleTimeAndDate)
    ) {
      return next(new AppError("End time must be after start time", 400));
    }
    updateData.endTime = newEndTime;
  }

  const updatedSession = await ScheduleSession.findByIdAndUpdate(
    sessionId,
    updateData,
    { new: true, runValidators: true },
  );

  res.status(200).json({
    status: true,
    message: "Schedule session updated successfully",
    data: updatedSession,
  });
});

// ====================== DELETE SCHEDULE ======================
exports.deleteScheduleSession = catchAsync(async (req, res, next) => {
  const session = await ScheduleSession.findByIdAndDelete(req.params.id);

  if (!session) return next(new AppError("Schedule session not found", 404));

  res.status(200).json({
    status: true,
    message: "Schedule session deleted successfully",
  });
});
