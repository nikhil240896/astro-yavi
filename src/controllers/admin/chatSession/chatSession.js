const moment = require("moment-timezone");
const ChatSession = require("../../../models/chatSession");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const ChatSessionForWhatsapp = require("../../../models/chatSessionForWhatsapp");
const mongoose = require("mongoose");

moment.tz.setDefault("Asia/Kolkata");


exports.getAllChatSessions = catchAsync(async (req, res, next) => {
  const {
    page: currentPage,
    limit: currentLimit,
    user,
    astrologer,
    type,
    startDate,
    endDate,
    lang = "en",
  } = req.query;

  let query = {};

  // ✅ Filters
  if (user) query.user = user;
  if (astrologer) query.astrologer = astrologer;

  if (type) {
    if (!["chat", "video", "voice"].includes(type)) {
      return next(new AppError("Invalid type", 400));
    }
    query.type = type;
  }

  // ✅ Date Filter (STRICT)
  if (startDate && endDate) {
    const start = moment
      .tz(startDate, "YYYY-MM-DD", "Asia/Kolkata")
      .startOf("day")
      .utc()
      .toDate();

    const end = moment
      .tz(endDate, "YYYY-MM-DD", "Asia/Kolkata")
      .endOf("day")
      .utc()
      .toDate();

    query.createdAt = { $gte: start, $lte: end };
  }

  if ((startDate && !endDate) || (!startDate && endDate)) {
    return next(
      new AppError("Both startDate and endDate are required together", 400)
    );
  }

  // ✅ Pagination
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ChatSession,
    null,
    query
  );

  // ✅ Fetch
  const sessions = await ChatSession.find(query)
    .populate("user", "name email mobile")
    .populate("astrologer", "name displayName profileImage")
    .populate("chatRequest")
    .populate("transaction")
    .populate("suggestedProducts") // virtual populate
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // ✅ 🔥 Localization
  const localizedData = sessions.map((session) => {
    const obj = session.toObject();

    // USER
    if (obj.user?.name) {
      obj.user.name = getLocalizedValue(obj.user.name, lang);
    }

    // ASTROLOGER
    if (obj.astrologer?.name) {
      obj.astrologer.name = getLocalizedValue(obj.astrologer.name, lang);
    }

    if (obj.astrologer?.displayName) {
      obj.astrologer.displayName = getLocalizedValue(
        obj.astrologer.displayName,
        lang
      );
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Chat sessions fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    data: localizedData,
  });
});


exports.getSingleChatSession = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { lang = "en" } = req.query;

  if (!id) {
    return next(new AppError("ChatSession ID is required", 400));
  }

  const session = await ChatSession.findById(id)
    .populate("user", "name email mobile")
    .populate("astrologer", "name displayName profileImage")
    .populate("chatRequest")
    .populate("transaction")
    .populate("suggestedProducts");

  if (!session) {
    return next(new AppError("ChatSession not found", 404));
  }

  const obj = session.toObject();

  // USER
  if (obj.user?.name) {
    obj.user.name = getLocalizedValue(obj.user.name, lang);
  }

  // ASTROLOGER
  if (obj.astrologer?.name) {
    obj.astrologer.name = getLocalizedValue(obj.astrologer.name, lang);
  }

  if (obj.astrologer?.displayName) {
    obj.astrologer.displayName = getLocalizedValue(
      obj.astrologer.displayName,
      lang
    );
  }

  res.status(200).json({
    status: true,
    message: "Chat session fetched successfully",
    data: obj,
  });
});


/**
 * GET /api/admin/whatsapp-sessions
 * Query:
 *   userId, astrologerId
 *   status = active | paused | ended | all
 *   startDate, endDate (on startedAt)
 *   search
 *   page, limit
 */
exports.getAllWhatsappSessions = catchAsync(async (req, res, next) => {
  const {
    userId,
    astrologerId,
    status = "all",
    startDate,
    endDate,
    search,
    page = 1,
    limit = 20,
  } = req.query;

  const filter = {};

  if (userId) {
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return next(new AppError("Invalid userId", 400));
    }
    filter.user = userId;
  }

  if (astrologerId) {
    if (!mongoose.Types.ObjectId.isValid(astrologerId)) {
      return next(new AppError("Invalid astrologerId", 400));
    }
    filter.astrologer = astrologerId;
  }

  if (status && status !== "all") {
    if (!["active", "paused", "ended"].includes(status)) {
      return next(new AppError("Invalid status", 400));
    }
    filter.status = status;
  }

  if (startDate || endDate) {
    filter.startedAt = {};
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      filter.startedAt.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.startedAt.$lte = end;
    }
  }

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    const [users, astrologers] = await Promise.all([
      User.find({
        $or: [
          { mobile: regex },
          { email: regex },
          { "name.en": regex },
          { "name.hi": regex },
        ],
      }).select("_id"),
      Astrologer.find({
        $or: [
          { mobile: regex },
          { email: regex },
          { "name.en": regex },
          { "name.hi": regex },
        ],
      }).select("_id"),
    ]);

    const userIds = users.map((u) => u._id);
    const astroIds = astrologers.map((a) => a._id);

    filter.$or = [
      ...(userIds.length ? [{ user: { $in: userIds } }] : []),
      ...(astroIds.length ? [{ astrologer: { $in: astroIds } }] : []),
    ];

    if (!filter.$or.length) {
      filter.$or = [{ _id: null }];
    }
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [sessions, total] = await Promise.all([
    ChatSessionForWhatsapp.find(filter)
      .populate("user", "name mobile email profileImage preferredLanguage")
      .populate("astrologer", "name mobile email profileImage")
      .populate("chatRequestForWhatsapp")
      .populate("transaction", "amount status type orderId")
      .sort({ startedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    ChatSessionForWhatsapp.countDocuments(filter),
  ]);

  const lang = req.query.lang || "en";
  const data = sessions.map((s) => {
    const row = { ...s };
    if (row.user?.name) {
      row.user = {
        ...row.user,
        name:
          typeof getLocalizedValue === "function"
            ? getLocalizedValue(row.user.name, lang) ||
              row.user.name?.en ||
              ""
            : row.user.name?.en || row.user.name || "",
      };
    }
    if (row.astrologer?.name) {
      row.astrologer = {
        ...row.astrologer,
        name:
          typeof getLocalizedValue === "function"
            ? getLocalizedValue(row.astrologer.name, lang) ||
              row.astrologer.name?.en ||
              ""
            : row.astrologer.name?.en || row.astrologer.name || "",
      };
    }
    return row;
  });

  res.status(200).json({
    status: true,
    message: "WhatsApp sessions fetched successfully",
    pagination: {
      totalDocs: total,
      totalPages: Math.ceil(total / limitNum) || 1,
      currentPage: pageNum,
      limit: limitNum,
      hasNextPage: pageNum * limitNum < total,
      hasPrevPage: pageNum > 1,
    },
    filters: {
      userId: userId || null,
      astrologerId: astrologerId || null,
      status,
      startDate: startDate || null,
      endDate: endDate || null,
      search: search || null,
    },
    data,
  });
});



exports.getSingleWhatsappSession = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { lang = "en" } = req.query;

  if (!id) {
    return next(new AppError("WhatsApp Session ID is required", 400));
  }

  const session = await ChatSessionForWhatsapp.findById(id)
    .populate("user", "name mobile email profileImage preferredLanguage")
    .populate("astrologer", "name mobile email profileImage")
    .populate("chatRequestForWhatsapp")
    .populate("transaction", "amount status type orderId")
    .populate("suggestedProducts");

  if (!session) {
    return next(new AppError("WhatsApp session not found", 404));
  }

  // toObject() will automatically include virtuals 
  // (startedAtIST, endedAtIST, suggestedProducts) because of your schema settings
  const obj = session.toObject();

  // USER
  if (obj.user?.name) {
    obj.user.name = getLocalizedValue(obj.user.name, lang) || "";
  }

  // ASTROLOGER
  if (obj.astrologer?.name) {
    obj.astrologer.name = getLocalizedValue(obj.astrologer.name, lang) || "";
  }

  res.status(200).json({
    status: true,
    message: "WhatsApp session fetched successfully",
    data: obj,
  });
});
