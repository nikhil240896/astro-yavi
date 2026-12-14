const Rating = require("../../../models/rating");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

exports.getMyApprovedRatings = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;

  const {
    page: currentPage,
    limit: currentLimit,
    search,
    minRating,
    maxRating,
    lang = "en",
  } = req.query;

  let query = {
    astrologer: astrologerId,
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

  const statsResult = await Rating.aggregate(statsPipeline);
  const stats = statsResult[0] || { totalReviews: 0, averageRating: 0 };

  const ratingDistribution = [
    {
      star: 5,
      count: stats.fiveStar || 0,
      percentage: stats.totalReviews
        ? Math.round(((stats.fiveStar || 0) / stats.totalReviews) * 100)
        : 0,
    },
    {
      star: 4,
      count: stats.fourStar || 0,
      percentage: stats.totalReviews
        ? Math.round(((stats.fourStar || 0) / stats.totalReviews) * 100)
        : 0,
    },
    {
      star: 3,
      count: stats.threeStar || 0,
      percentage: stats.totalReviews
        ? Math.round(((stats.threeStar || 0) / stats.totalReviews) * 100)
        : 0,
    },
    {
      star: 2,
      count: stats.twoStar || 0,
      percentage: stats.totalReviews
        ? Math.round(((stats.twoStar || 0) / stats.totalReviews) * 100)
        : 0,
    },
    {
      star: 1,
      count: stats.oneStar || 0,
      percentage: stats.totalReviews
        ? Math.round(((stats.oneStar || 0) / stats.totalReviews) * 100)
        : 0,
    },
  ];

  // ====================== PAGINATION ======================
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Rating,
    null,
    query,
  );

  const ratings = await Rating.find(query)
    .populate("user", "name displayName profileImage")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattenedRatings = ratings.map((rating) => {
    const obj = rating.toObject();
    obj.comment = getLocalizedValue(rating.comment, preferredLang) || "";
    obj.reply = getLocalizedValue(rating.reply, preferredLang) || "";

    if (obj.user) {
      obj.userName =
        getLocalizedValue(rating.user?.name, preferredLang) ||
        rating.user?.displayName ||
        "Anonymous";
    }
    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Approved ratings fetched successfully",
    stats: {
      averageRating: Number(stats.averageRating.toFixed(1)) || 0,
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


exports.replyToRating = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { reply } = req.body;

  const preferredLanguage = req.user.preferredLanguage || "en";

  if (!reply) {
    return next(new AppError("Reply is required", 400));
  }

  const rating = await Rating.findById(id);

  if (!rating) {
    return next(new AppError("Rating not found", 404));
  }

  // Same as comment
  let replyMap = {};
  replyMap[preferredLanguage] = reply;

  rating.reply = replyMap;

  await rating.save();

  res.status(200).json({
    status: true,
    message: "Reply submitted successfully",
    data: rating,
  });
});
