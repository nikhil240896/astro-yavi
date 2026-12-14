const mongoose = require("mongoose");

const Rating = require("../../../models/rating");
const Astrologer = require("../../../models/asteroLogerSchema");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");



exports.getAllRatings = catchAsync(async (req, res) => {
  const { page: currentPage, astrologerId, userId, limit: currentLimit, status, lang = "en" } = req.query;

  const query = {};

  if (astrologerId) {
    query.astrologer = astrologerId;
  }

  if (userId) {
    query.user = userId;
  }

  if (status) query.status = status;

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Rating,
    null,
    query
  );

  const ratings = await Rating.find(query)
    .populate({
      path: "user",
      select: "name mobile email", // ✅ only these fields
    })
    .populate({
      path: "astrologer",
      select: "name mobile email", // ✅ only these fields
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

    // astrologer name is also Map → use .get()
    if (rating.astrologer) {
      obj.astrologer.name = getLocalizedValue(
        rating.astrologer.name,
        preferredLang
      );
    }

    if(rating.user) {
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
    message: "Pending ratings fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

exports.getRatingById = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { lang = "en" } = req.query;

  const rating = await Rating.findById(id)
    .populate({
      path: "user",
      select: "name mobile email",
    })
    .populate({
      path: "astrologer",
      select: "name mobile email",
    });

  if (!rating) {
    return next(new AppError("Rating not found", 404));
  }

  const preferredLang = lang || "en";

  const obj = rating.toObject();

  // ✅ Localize fields using helper
  obj.comment = getLocalizedValue(rating.comment, preferredLang);

  if (rating.astrologer) {
    obj.astrologer.name = getLocalizedValue(
      rating.astrologer.name,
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
    message: "Rating fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


exports.updateRatingStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { status, lang = "en" } = req.body;

  // ✅ Validate status
  if (!["approved", "rejected"].includes(status)) {
    return next(new AppError("Invalid status value", 400));
  }

  const rating = await Rating.findById(id);

  if (!rating) {
    return next(new AppError("Rating not found", 404));
  }

  if (!rating.astrologer) {
    return next(new AppError("Astrologer not linked", 400));
  }

  // ✅ Prevent same update
  if (rating.status === status) {
    return next(new AppError(`Rating already ${status}`, 400));
  }

  // ✅ Update status
  rating.status = status;
  await rating.save();

  // ✅ ALWAYS recalculate stats (important fix)
  const astrologerId = new mongoose.Types.ObjectId(rating.astrologer);

  const stats = await Rating.aggregate([
    {
      $match: {
        astrologer: astrologerId,
        status: "approved",
      },
    },
    {
      $group: {
        _id: "$astrologer",
        avgRating: { $avg: "$rating" },
        totalRatings: { $sum: 1 },
      },
    },
  ]);

  // ✅ Handle empty result properly
  const ratingAverage = stats.length > 0 ? stats[0].avgRating : 0;
  const ratingCount = stats.length > 0 ? stats[0].totalRatings : 0;

  await Astrologer.findByIdAndUpdate(
    astrologerId,
    {
      ratingAverage,
      ratingCount,
    },
    { new: true }
  );

  // ✅ Populate response
  const updatedRating = await Rating.findById(id)
    .populate({
      path: "user",
      select: "name mobile email",
    })
    .populate({
      path: "astrologer",
      select: "name mobile email ratingAverage ratingCount",
    });

  const preferredLang = lang || "en";
  const obj = updatedRating.toObject();

  // ✅ Localization
  obj.comment = getLocalizedValue(updatedRating.comment, preferredLang);

  if (updatedRating.astrologer) {
    obj.astrologer.name = getLocalizedValue(
      updatedRating.astrologer.name,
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
    message: `Rating ${status} successfully`,
    data: obj,
    usedLanguage: preferredLang,
  });
});