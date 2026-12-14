const Rating = require("../../../models/rating");
const Astrologer = require("../../../models/asteroLogerSchema");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");
const PoojaTransaction = require("../../../models/poojaTransaction");
const ChatSession = require("../../../models/chatSession");

exports.createRating = catchAsync(async (req, res, next) => {
  const {
    rating,
    comment,
    selectedTags,
    astrologer,
    chatSession,
    poojaTransaction,
  } = req.body;

  const preferredLanguage = req.user.preferredLanguage || "en";
  const userId = req.user._id;

  // ─── Required ───
  if (rating === undefined || rating === null || !astrologer) {
    return next(new AppError("Rating and astrologer are required", 400));
  }

  // At least one reference
  if (!chatSession && !poojaTransaction) {
    return next(
      new AppError("chatSession or poojaTransaction is required", 400),
    );
  }

  // Both together not allowed (optional rule — remove if you want both)
  if (chatSession && poojaTransaction) {
    return next(
      new AppError(
        "Provide either chatSession or poojaTransaction, not both",
        400,
      ),
    );
  }

  const ratingNum = Number(rating);
  if (Number.isNaN(ratingNum)) {
    return next(new AppError("Rating must be a valid number", 400));
  }
  if (ratingNum < 1 || ratingNum > 5) {
    return next(new AppError("Rating must be between 1 and 5", 400));
  }

  // ─── Astrologer exists ───
  const astrologerDoc = await Astrologer.findById(astrologer);
  if (!astrologerDoc) {
    return next(new AppError("Astrologer not found", 404));
  }

  // ─── Validate session / transaction ownership ───
  if (chatSession) {
    const session = await ChatSession.findById(chatSession);
    if (!session) {
      return next(new AppError("Chat session not found", 404));
    }
    if (String(session.user) !== String(userId)) {
      return next(new AppError("Not authorized for this chat session", 403));
    }
    if (String(session.astrologer) !== String(astrologer)) {
      return next(
        new AppError("Astrologer does not match this chat session", 400),
      );
    }
  }

  if (poojaTransaction) {
    const txn = await PoojaTransaction.findById(poojaTransaction);
    if (!txn) {
      return next(new AppError("Pooja transaction not found", 404));
    }
    if (String(txn.user) !== String(userId)) {
      return next(new AppError("Not authorized for this pooja booking", 403));
    }
    if (String(txn.astrologer) !== String(astrologer)) {
      return next(
        new AppError("Astrologer does not match this pooja booking", 400),
      );
    }
    // Optional: only after complete
    // if (txn.poojaStatus !== "complete") {
    //   return next(new AppError("You can rate only after pooja is completed", 400));
    // }
  }

  // ─── Duplicate check ───
  const duplicateQuery = {
    user: userId,
    astrologer,
  };
  if (chatSession) duplicateQuery.chatSession = chatSession;
  if (poojaTransaction) duplicateQuery.poojaTransaction = poojaTransaction;

  const existingRating = await Rating.findOne(duplicateQuery);
  if (existingRating) {
    return next(
      new AppError(
        chatSession
          ? "You have already rated this chat session"
          : "You have already rated this pooja",
        400,
      ),
    );
  }

  // ─── Comment Map ───
  let commentMap = new Map();
  if (comment && String(comment).trim()) {
    commentMap.set(preferredLanguage, String(comment).trim());
  }

  // ─── Tags ───
  let tags = [];
  if (selectedTags !== undefined) {
    if (Array.isArray(selectedTags)) {
      tags = selectedTags.map(String);
    } else if (typeof selectedTags === "string") {
      try {
        const parsed = JSON.parse(selectedTags);
        tags = Array.isArray(parsed) ? parsed.map(String) : [selectedTags];
      } catch {
        tags = selectedTags
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean);
      }
    }
  }

  // ≥4 auto approve
  const status = ratingNum >= 4 ? "approved" : "pending";

  const newRating = await Rating.create({
    user: userId,
    rating: ratingNum,
    comment: commentMap,
    selectedTags: tags,
    astrologer,
    status,
    chatSession: chatSession || undefined,
    poojaTransaction: poojaTransaction || undefined,
  });

  // ─── Update astrologer average only if approved ───
  if (status === "approved") {
    const totalRating =
      (astrologerDoc.ratingAverage || 0) * (astrologerDoc.ratingCount || 0) +
      ratingNum;

    astrologerDoc.ratingCount = (astrologerDoc.ratingCount || 0) + 1;
    astrologerDoc.ratingAverage = totalRating / astrologerDoc.ratingCount;
    await astrologerDoc.save({ validateBeforeSave: false });
  }

  // Response: flatten comment
  const obj = newRating.toObject();
  obj.comment =
    (newRating.comment instanceof Map
      ? newRating.comment.get(preferredLanguage) || newRating.comment.get("en")
      : "") || "";

  res.status(201).json({
    status: true,
    message:
      status === "approved"
        ? "Rating submitted and approved"
        : "Rating submitted and pending approval",
    data: obj,
  });
});

exports.getAstroRating = catchAsync(async (req, res, next) => {
  const astrologerId = req.params.id;

  const {
    page: currentPage,
    limit: currentLimit,
    search,
    minRating,
    maxRating,
  } = req.query;

  const lang = req.user.preferredLanguage || "en";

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
