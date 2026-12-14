const BotRating = require("../../../models/botRating"); // Update path if needed
const Bot = require("../../../models/bot"); // Update path if needed
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE BOT RATING ======================
exports.createBotRating = catchAsync(async (req, res, next) => {
  const { rating, comment, selectedTags, bot } = req.body;
  const preferredLanguage = req.user.preferredLanguage || "en";

  // Validate required fields
  if (rating === undefined || !bot) {
    return next(new AppError("Rating and bot are required", 400));
  }

  // Validate rating type
  if (typeof rating !== "number" || isNaN(rating)) {
    return next(new AppError("Rating must be a valid number", 400));
  }

  // Validate rating range
  if (rating < 1 || rating > 5) {
    return next(new AppError("Rating must be between 1 and 5", 400));
  }

  // Prevent duplicate rating (One user -> One bot)
  const existingRating = await BotRating.findOne({
    user: req.user._id,
    bot,
  });

  if (existingRating) {
    return next(
      new AppError("You have already rated this bot", 400)
    );
  }

  // ✅ Handle Map type comment
  let commentMap = {};
  if (comment) {
    commentMap[preferredLanguage] = comment;
  }

  // ✅ Decide status
  const status = rating >= 4 ? "approved" : "pending";

  // Create rating
  const newRating = await BotRating.create({
    user: req.user._id,
    rating,
    comment: commentMap,
    selectedTags,
    bot,
    status,
  });

  // ✅ Update bot only if approved
  if (status === "approved") {
    const botDoc = await Bot.findById(bot);

    if (!botDoc) {
      return next(new AppError("Bot not found", 404));
    }

    const totalRating =
      botDoc.ratingAverage * botDoc.ratingCount + rating;

    botDoc.ratingCount += 1;
    botDoc.ratingAverage =
      totalRating / botDoc.ratingCount;

    await botDoc.save();
  }

  res.status(201).json({
    status: true,
    message:
      status === "approved"
        ? "Rating submitted and approved"
        : "Rating submitted and pending approval",
    data: newRating,
  });
});


// ====================== GET BOT RATINGS ======================
exports.getBotRating = catchAsync(async (req, res, next) => {
  const botId = req.params.id;

  const {
    page: currentPage,
    limit: currentLimit,
    search,
    minRating,
    maxRating,
  } = req.query;

  const lang = req.user.preferredLanguage || "en";

  let query = {
    bot: botId, // Targeting Bot ID here
    status: "approved",
  };

  // Search Filter
  if (search?.trim()) {
    query.$or = [
      { "user.name.en": { $regex: search.trim(), $options: "i" } },
      { "user.name.hi": { $regex: search.trim(), $options: "i" } },
      { comment: { $regex: search.trim(), $options: "i" } },
    ];
  }

  // Rating Range Filter
  if (minRating || maxRating) {
    query.rating = {};
    if (minRating) query.rating.$gte = Number(minRating);
    if (maxRating) query.rating.$lte = Number(maxRating);
  }

  // ====================== RATING STATS ======================
  const statsPipeline = [
    { $match: query },
    {
      $group: {
        _id: null,
        totalReviews: { $sum: 1 },
        averageRating: { $avg: "$rating" },
        fiveStar: { $sum: { $cond: [{ $eq: ["$rating", 5] }, 1, 0] } },
        fourStar: { $sum: { $cond: [{ $eq: ["$rating", 4] }, 1, 0] } },
        threeStar: { $sum: { $cond: [{ $eq: ["$rating", 3] }, 1, 0] } },
        twoStar: { $sum: { $cond: [{ $eq: ["$rating", 2] }, 1, 0] } },
        oneStar: { $sum: { $cond: [{ $eq: ["$rating", 1] }, 1, 0] } },
      },
    },
  ];

  const statsResult = await BotRating.aggregate(statsPipeline);
  const stats = statsResult[0] || { totalReviews: 0, averageRating: 0 };

  const ratingDistribution = [
    { star: 5, count: stats.fiveStar || 0, percentage: stats.totalReviews ? Math.round(((stats.fiveStar || 0) / stats.totalReviews) * 100) : 0 },
    { star: 4, count: stats.fourStar || 0, percentage: stats.totalReviews ? Math.round(((stats.fourStar || 0) / stats.totalReviews) * 100) : 0 },
    { star: 3, count: stats.threeStar || 0, percentage: stats.totalReviews ? Math.round(((stats.threeStar || 0) / stats.totalReviews) * 100) : 0 },
    { star: 2, count: stats.twoStar || 0, percentage: stats.totalReviews ? Math.round(((stats.twoStar || 0) / stats.totalReviews) * 100) : 0 },
    { star: 1, count: stats.oneStar || 0, percentage: stats.totalReviews ? Math.round(((stats.oneStar || 0) / stats.totalReviews) * 100) : 0 },
  ];

  // ====================== PAGINATION ======================
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    BotRating,
    null,
    query
  );

  const ratings = await BotRating.find(query)
    .populate("user", "name displayName profileImage")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattenedRatings = ratings.map((rating) => {
    const obj = rating.toObject();

    // Localize and flatten user name
    if (rating.user) {
      obj.userName =
        getLocalizedValue(rating.user.name, preferredLang) ||
        rating.user.displayName ||
        "Anonymous";
    } else {
      obj.userName = "Anonymous";
    }

    // ✅ Remove raw name object & displayName from user to avoid empty {} in response
    if (obj.user) {
      delete obj.user.name;
      delete obj.user.displayName;
    }

    obj.comment = getLocalizedValue(rating.comment, preferredLang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Approved ratings fetched successfully",
    stats: {
      averageRating: Number((stats.averageRating || 0).toFixed(1)),
      totalReviews: stats.totalReviews || 0,
      ratingDistribution,
    },
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    data: flattenedRatings,
    usedLanguage: preferredLang,
  });
});