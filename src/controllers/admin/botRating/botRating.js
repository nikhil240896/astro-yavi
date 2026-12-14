const mongoose = require("mongoose");

const BotRating = require("../../../models/botRating"); // Update path if needed
const Bot = require("../../../models/bot"); // Update path if needed
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== GET ALL BOT RATINGS ======================
exports.getAllBotRatings = catchAsync(async (req, res) => {
  const { page: currentPage, botId, userId, limit: currentLimit, status, lang = "en" } = req.query;

  const query = {};

  if (botId) {
    query.bot = botId;
  }

  if (userId) {
    query.user = userId;
  }

  if (status) query.status = status;

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    BotRating,
    null,
    query
  );

  const ratings = await BotRating.find(query)
    .populate({
      path: "user",
      select: "name mobile email", // ✅ only these fields
    })
    .populate({
      path: "bot",
      select: "name", // ✅ Bots don't have mobile/email in your schema, so just name
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  // ✅ Flatten + Map `.get()` usage
  const flattened = ratings.map((rating) => {
    const obj = rating.toObject();

    // comment is Map → use .get()
    obj.comment = getLocalizedValue(rating.comment, preferredLang);

    // bot name is also Map → use .get()
    if (rating.bot) {
      obj.bot.name = getLocalizedValue(
        rating.bot.name,
        preferredLang
      );
    }

    if (rating.user) {
      obj.user.name = getLocalizedValue(
        rating.user.name,
        preferredLang
      );
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Bot ratings fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET SINGLE BOT RATING ======================
exports.getBotRatingById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { lang = "en" } = req.query;

  const rating = await BotRating.findById(id)
    .populate({
      path: "user",
      select: "name mobile email",
    })
    .populate({
      path: "bot",
      select: "name",
    });

  if (!rating) {
    return next(new AppError("Bot rating not found", 404));
  }

  const preferredLang = lang || "en";

  const obj = rating.toObject();

  // ✅ Localize fields using helper
  obj.comment = getLocalizedValue(rating.comment, preferredLang);

  if (rating.bot) {
    obj.bot.name = getLocalizedValue(
      rating.bot.name,
      preferredLang
    );
  }

  if (rating.user) {
    obj.user.name = getLocalizedValue(
      rating.user.name,
      preferredLang
    );
  }

  res.status(200).json({
    status: true,
    message: "Bot rating fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== UPDATE BOT RATING STATUS ======================
exports.updateBotRatingStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { status, lang = "en" } = req.body;

  // ✅ Validate status
  if (!["approved", "rejected"].includes(status)) {
    return next(new AppError("Invalid status value", 400));
  }

  const rating = await BotRating.findById(id);

  if (!rating) {
    return next(new AppError("Bot rating not found", 404));
  }

  if (!rating.bot) {
    return next(new AppError("Bot not linked", 400));
  }

  // ✅ Prevent same update
  if (rating.status === status) {
    return next(new AppError(`Rating already ${status}`, 400));
  }

  // ✅ Update status
  rating.status = status;
  await rating.save();

  // ✅ ALWAYS recalculate stats (important fix)
  const botId = new mongoose.Types.ObjectId(rating.bot);

  const stats = await BotRating.aggregate([
    {
      $match: {
        bot: botId,
        status: "approved",
      },
    },
    {
      $group: {
        _id: "$bot",
        avgRating: { $avg: "$rating" },
        totalRatings: { $sum: 1 },
      },
    },
  ]);

  // ✅ Handle empty result properly
  const ratingAverage = stats.length > 0 ? stats[0].avgRating : 0;
  const ratingCount = stats.length > 0 ? stats[0].totalRatings : 0;

  await Bot.findByIdAndUpdate(
    botId,
    {
      ratingAverage,
      ratingCount,
    },
    { new: true }
  );

  // ✅ Populate response
  const updatedRating = await BotRating.findById(id)
    .populate({
      path: "user",
      select: "name mobile email",
    })
    .populate({
      path: "bot",
      select: "name ratingAverage ratingCount",
    });

  const preferredLang = lang || "en";
  const obj = updatedRating.toObject();

  // ✅ Localization
  obj.comment = getLocalizedValue(updatedRating.comment, preferredLang);

  if (updatedRating.bot) {
    obj.bot.name = getLocalizedValue(
      updatedRating.bot.name,
      preferredLang
    );
  }

  if (updatedRating.user) {
    obj.user.name = getLocalizedValue(
      updatedRating.user.name,
      preferredLang
    );
  }

  res.status(200).json({
    status: true,
    message: `Bot rating ${status} successfully`,
    data: obj,
    usedLanguage: preferredLang,
  });
});