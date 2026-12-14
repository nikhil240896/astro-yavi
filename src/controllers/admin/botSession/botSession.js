const moment = require("moment-timezone");
const mongoose = require("mongoose");

const BotSession = require("../../../models/botSession");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

moment.tz.setDefault("Asia/Kolkata");

exports.getAllBotSessions = catchAsync(async (req, res, next) => {
  const {
    page: currentPage,
    limit: currentLimit,
    user,
    bot,
    type,
    status,
    isFree,
    startDate,
    endDate,
    lang = "en",
  } = req.query;

  const query = {};

  if (user) {
    if (!mongoose.Types.ObjectId.isValid(user)) {
      return next(new AppError("Invalid user ID", 400));
    }

    query.user = user;
  }

  if (bot) {
    if (!mongoose.Types.ObjectId.isValid(bot)) {
      return next(new AppError("Invalid bot ID", 400));
    }

    query.bot = bot;
  }

  if (type) {
    if (!["botChat", "botVoice"].includes(type)) {
      return next(new AppError("Invalid type", 400));
    }

    query.type = type;
  }

  if (status) {
    if (!["active", "paused", "ended"].includes(status)) {
      return next(new AppError("Invalid status", 400));
    }

    query.status = status;
  }

  if (isFree !== undefined) {
    if (!["true", "false"].includes(isFree)) {
      return next(
        new AppError("isFree must be either true or false", 400)
      );
    }

    query.isFree = isFree === "true";
  }

  if ((startDate && !endDate) || (!startDate && endDate)) {
    return next(
      new AppError(
        "Both startDate and endDate are required together",
        400
      )
    );
  }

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

    query.createdAt = {
      $gte: start,
      $lte: end,
    };
  }

  const {
    limit,
    skip,
    totalResult,
    totalPage,
  } = await pagination(
    currentPage,
    currentLimit,
    BotSession,
    null,
    query
  );

  const sessions = await BotSession.find(query)
    .populate("user", "name email mobile")
    .populate("bot")
    .populate("transaction")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const localizedData = sessions.map((session) => {
    const obj = session.toObject();

    if (obj.user?.name) {
      obj.user.name = getLocalizedValue(obj.user.name, lang);
    }

    if (obj.bot?.name) {
      obj.bot.name = getLocalizedValue(obj.bot.name, lang);
    }

    if (obj.bot?.displayName) {
      obj.bot.displayName = getLocalizedValue(
        obj.bot.displayName,
        lang
      );
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Bot sessions fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    data: localizedData,
  });
});

exports.getSingleBotSession = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { lang = "en" } = req.query;

  if (!id) {
    return next(new AppError("BotSession ID is required", 400));
  }

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid BotSession ID", 400));
  }

  const session = await BotSession.findById(id)
    .populate("user", "name email mobile")
    .populate("bot")
    .populate("transaction");

  if (!session) {
    return next(new AppError("Bot session not found", 404));
  }

  const obj = session.toObject();

  if (obj.user?.name) {
    obj.user.name = getLocalizedValue(obj.user.name, lang);
  }

  if (obj.bot?.name) {
    obj.bot.name = getLocalizedValue(obj.bot.name, lang);
  }

  if (obj.bot?.displayName) {
    obj.bot.displayName = getLocalizedValue(
      obj.bot.displayName,
      lang
    );
  }

  res.status(200).json({
    status: true,
    message: "Bot session fetched successfully",
    data: obj,
  });
});