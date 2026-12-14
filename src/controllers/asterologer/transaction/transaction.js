const Astrologer = require("../../../models/asteroLogerSchema");
const Transaction = require("../../../models/transaction");
const User = require("../../../models/user"); // ✅ User model import
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const PoojaTransaction = require("../../../models/poojaTransaction");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const getName = require("../../../utils/getName");
const mongoose = require("mongoose");

// exports.getTransactionHistory = catchAsync(async (req, res, next) => {
//   const {
//     status,
//     type,
//     startDate,
//     endDate,
//     search,
//     lang = "en",
//     page: currentPage,
//     limit: currentLimit,
//   } = req.query;

//   let query = {};
//   const userId = req.user._id; // astrologer id

//   if (userId) {
//     query.astrologer = userId;
//   }

//   // ====================== STATUS FILTER ======================
//   if (status) {
//     if (!["pending", "success", "failed"].includes(status)) {
//       return next(new AppError("Invalid status value", 400));
//     }
//     query.status = status;
//   }

//   // ====================== TYPE FILTER ======================
//   if (type && type !== "all") {
//     if (
//       !["walletRecharge", "chat", "voice", "video", "giftCard", "whatsapp", "all"].includes(type)
//     ) {
//       return next(new AppError("Invalid type value", 400));
//     }
//     query.type = type;
//   }

//   // ====================== DATE FILTER ======================
//   if (startDate || endDate) {
//     query.createdAt = {};
//     if (startDate) query.createdAt.$gte = new Date(startDate);
//     if (endDate) {
//       const end = new Date(endDate);
//       end.setHours(23, 59, 59, 999);
//       query.createdAt.$lte = end;
//     }
//   }

//   // ====================== SEARCH FILTER ======================
//   // User.name is a Map type — can't query via populated field directly.
//   // Solution: First find matching User _ids, then filter transactions by user._id
//   if (search?.trim()) {
//     const searchRegex = { $regex: search.trim(), $options: "i" };

//     // Find users whose name.en or name.hi or mobile or email matches search
//     const matchedUsers = await User.find({
//       $or: [
//         { "name.en": searchRegex },
//         { "name.hi": searchRegex },
//         { mobile: searchRegex },
//         { email: searchRegex },
//       ],
//     }).select("_id");

//     const matchedUserIds = matchedUsers.map((u) => u._id);

//     // Also search by description field directly in transaction
//     query.$or = [
//       { description: searchRegex },
//       { astroDescription: searchRegex },
//       ...(matchedUserIds.length ? [{ user: { $in: matchedUserIds } }] : []),
//     ];
//   }

//   // ====================== CHECK ASTROLOGER ======================
//   const astrologer = await Astrologer.findById(userId);
//   if (!astrologer) {
//     return next(new AppError("Astrologer not found", 404));
//   }

//   // ====================== PAGINATION ======================
//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     Transaction,
//     null,
//     query,
//   );

//   // ====================== FETCH DATA ======================
//   const transactions = await Transaction.find(query)
//     .populate({
//       path: "user",
//       select: "name displayName mobile email profileImage",
//     })
//     .sort({ createdAt: -1 })
//     .skip(skip)
//     .limit(limit);

//   const preferredLang = lang || "en";

//   const transactionsWithDetails = transactions.map((transaction) => {
//     const transObj = transaction.toObject({ virtuals: true });

//     let platformCommission = 0;
//     let myCommission = 0;
//     let tdsCharge = 0;
//     let astroEarning = 0;

//     if (transaction.type !== "walletRecharge") {
//       const rate =
//         transaction.type === "giftCard"
//           ? astrologer.giftCommission || 0
//           : astrologer.commission || 0;

//       platformCommission = (transaction.amount * rate) / 100;
//       myCommission = transaction.amount - platformCommission;
//       tdsCharge = myCommission * 0.1;
//       astroEarning = myCommission - tdsCharge;
//     }

//     // User Name Handling
//     if (transObj.user) {
//       transObj.userName =
//         getLocalizedValue(transObj.user.name, preferredLang) ||
//         getLocalizedValue(transObj.user.displayName, preferredLang) ||
//         "Unknown User";

//       if (transObj.user.name) {
//         transObj.user.name =
//           getLocalizedValue(transObj.user.name, preferredLang) || "";
//       }
//     } else {
//       transObj.userName = "Unknown User";
//     }

//     return {
//       ...transObj,
//       platformCommission: parseFloat(platformCommission.toFixed(2)),
//       myCommission: parseFloat(myCommission.toFixed(2)),
//       tdsCharge: parseFloat(tdsCharge.toFixed(2)),
//       astroEarning: parseFloat(astroEarning.toFixed(2)),
//     };
//   });

//   res.status(200).json({
//     status: true,
//     message: "Transaction history fetched successfully",
//     totalResult,
//     totalPage,
//     currentPage: Number(currentPage) || 1,
//     limit: Number(limit),
//     data: transactionsWithDetails,
//     usedLanguage: preferredLang,
//   });
// });



exports.getTransactionHistory = catchAsync(async (req, res, next) => {
  const {
    status,
    type,
    startDate,
    endDate,
    search,
    lang = "en",
    page: currentPage,
    limit: currentLimit,
  } = req.query;

  let query = {};
  const userId = req.user._id;

  if (userId) {
    query.astrologer = userId;
  }

  // ====================== STATUS FILTER ======================
  if (status) {
    if (!["pending", "success", "failed"].includes(status)) {
      return next(new AppError("Invalid status value", 400));
    }
    query.status = status;
  }

  // ====================== TYPE FILTER ======================
  if (type && type !== "all") {
    if (
      ![
        "walletRecharge",
        "chat",
        "voice",
        "video",
        "giftCard",
        "whatsapp",
        "all",
      ].includes(type)
    ) {
      return next(new AppError("Invalid type value", 400));
    }
    query.type = type;
  }

  // ====================== DATE FILTER ======================
  if (startDate || endDate) {
    query.createdAt = {};

    if (startDate) {
      query.createdAt.$gte = new Date(startDate);
    }

    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  // ====================== SEARCH FILTER ======================
  if (search?.trim()) {
    const searchRegex = {
      $regex: search.trim(),
      $options: "i",
    };

    const matchedUsers = await User.find({
      $or: [
        { "name.en": searchRegex },
        { "name.hi": searchRegex },
        { mobile: searchRegex },
        { email: searchRegex },
      ],
    }).select("_id");

    const matchedUserIds = matchedUsers.map((u) => u._id);

    query.$or = [
      { description: searchRegex },
      { astroDescription: searchRegex },
      ...(matchedUserIds.length
        ? [{ user: { $in: matchedUserIds } }]
        : []),
    ];
  }

  // ====================== CHECK ASTROLOGER ======================
  const astrologer = await Astrologer.findById(userId);

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  // ====================== PAGINATION ======================
  const {
    limit,
    skip,
    totalResult,
    totalPage,
  } = await pagination(
    currentPage,
    currentLimit,
    Transaction,
    null,
    query
  );

  // ====================== FETCH DATA ======================
  const transactions = await Transaction.find(query)
    .populate({
      path: "user",
      select: "name displayName mobile email profileImage",
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  // ====================== FORMAT RESPONSE ======================
  const transactionsWithDetails = transactions.map((transaction) => {
    const transObj = transaction.toObject({ virtuals: true });

    // New commission fields (saved in Transaction model)
    const platFormCommissionPercent =
      transaction.platFormCommissionPercent || 0;

    const astrologerCommissionPercent =
      transaction.astrologerCommissionPercent || 0;

    const platFormCommissionAmount =
      transaction.platFormCommissionAmount || 0;

    const astrologerCommissionAmount =
      transaction.astrologerCommissionAmount || 0;

    // User Name Handling
    if (transObj.user) {
      transObj.userName =
        getLocalizedValue(transObj.user.name, preferredLang) ||
        getLocalizedValue(transObj.user.displayName, preferredLang) ||
        "Unknown User";

      if (transObj.user.name) {
        transObj.user.name =
          getLocalizedValue(transObj.user.name, preferredLang) || "";
      }
    } else {
      transObj.userName = "Unknown User";
    }

    return {
      ...transObj,

      // New commission response fields
      platFormCommissionPercent,
      astrologerCommissionPercent,
      platFormCommissionAmount,
      astrologerCommissionAmount,

      // Old calculation fields (no longer applicable)
      platformCommission: 0,
      myCommission: 0,
      tdsCharge: 0,
      astroEarning: 0,
    };
  });

  // ====================== RESPONSE ======================
  res.status(200).json({
    status: true,
    message: "Transaction history fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    data: transactionsWithDetails,
    usedLanguage: preferredLang,
  });
});




exports.getPoojaTransactionHistory = catchAsync(async (req, res, next) => {
  const {
    status,
    startDate,
    endDate,
    search,
    page: currentPage,
    limit: currentLimit,
  } = req.query;

  console.log("Query Params:::::::::::::::::::::::", req.query);

  const astrologerId = req.user._id;
  const preferredLanguage = req.user.preferredLanguage || "en";
  // Build query object
  let query = {};

  // Filter by astrologerId
  if (astrologerId) {
    query.astrologer = astrologerId;
  }

  // Filter by poojaStatus if provided
  if (status) {
    if (!["booked", "cancel", "complete"].includes(status)) {
      return next(new AppError("Invalid poojaStatus value", 400));
    }
    query.poojaStatus = status;
  }

  // Filter by date range if provided
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      query.createdAt.$gte = new Date(startDate);
    }
    if (endDate) {
      query.createdAt.$lte = new Date(endDate);
    }
  }

  // Search by pooja name if provided
  if (search) {
    query.$or = [
      { transactionId: { $regex: search, $options: "i" } },
      { orderId: { $regex: search, $options: "i" } },
    ];
  }

  // Fetch astrologer to get pooja commission rate
  const astrologer = await Astrologer.findById(astrologerId);
  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    PoojaTransaction,
    null,
    query,
  );

  // Fetch transactions
  const transactions = await PoojaTransaction.find(query)
    .populate("user", "name email")
    .populate("pooja", "name sellPrice ")
    .populate("astrologer", "name mobile")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // Compute myCommission and tdsCharge for each transaction
  const transactionsWithDetails = transactions.map((transaction) => {
    const commissionRate = astrologer.poojaCommission / 100;
    const myCommission = transaction.amount * commissionRate;
    const tdsCharge = Math.ceil(myCommission * 0.1);

    const transactionObj = transaction.toObject();

    if (transactionObj.user) {
      transactionObj.user.name = getName(
        transactionObj.user.name,
        preferredLanguage,
      );
    }

    if (transactionObj.astrologer) {
      transactionObj.astrologer.name = getName(
        transactionObj.astrologer.name,
        preferredLanguage,
      );
    }

    if (transactionObj.pooja) {
      transactionObj.pooja.name = getName(
        transactionObj.pooja.name,
        preferredLanguage,
      );
    }

    return {
      ...transactionObj,
      myCommission: Math.floor(myCommission), // Assuming integer for currency
      tdsCharge: tdsCharge,
    };
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Pooja transaction history fetched successfully",
    data: transactionsWithDetails,
  });
});

exports.getPoojaTransactionById = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const astrologerId = req.user._id;
  const preferredLanguage = req.user.preferredLanguage || "en";

  if (!id) {
    return next(new AppError("Document id is required", 400));
  }

  // Fetch astrologer
  const astrologer = await Astrologer.findById(astrologerId);
  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  // Find transaction
  const transaction = await PoojaTransaction.findById(id)
    .populate("user", "name email mobile")
    .populate("pooja")
    .populate("poojaRequestForm")
    .populate("astrologer", "name mobile");

  if (!transaction) {
    return next(new AppError("Transaction not found", 404));
  }

  const transactionObj = transaction.toObject();

  // ✅ Language conversion
  if (transactionObj.user) {
    transactionObj.user.name = getName(
      transactionObj.user.name,
      preferredLanguage,
    );
  }

  if (transactionObj.astrologer) {
    transactionObj.astrologer.name = getName(
      transactionObj.astrologer.name,
      preferredLanguage,
    );
  }

  if (transactionObj.pooja) {
    transactionObj.pooja.name = getName(
      transactionObj.pooja.name,
      preferredLanguage,
    );

    transactionObj.pooja.shortDescription = getName(
      transactionObj.pooja.shortDescription,
      preferredLanguage,
    );

    transactionObj.pooja.about = getName(
      transactionObj.pooja.about,
      preferredLanguage,
    );

    transactionObj.pooja.purpose = getName(
      transactionObj.pooja.purpose,
      preferredLanguage,
    );

    // benefits is Map<lang, Array>
    if (transactionObj.pooja.benefits) {
      const benefitsMap = transactionObj.pooja.benefits;
      transactionObj.pooja.benefits =
        (benefitsMap.get && benefitsMap.get(preferredLanguage)) ||
        (benefitsMap.get && benefitsMap.get("en")) ||
        [];
    }
  }

  // ✅ Commission calculation
  const commissionRate = astrologer.poojaCommission / 100;
  const myCommission = transaction.amount * commissionRate;
  const tdsCharge = Math.ceil(myCommission * 0.1);

  const responseData = {
    ...transactionObj,
    myCommission: Math.floor(myCommission),
    tdsCharge,
  };

  res.status(200).json({
    status: true,
    message: "Pooja transaction details fetched successfully",
    data: responseData,
  });
});

const resolveMap = (mapField, lang = "en") => {
  if (!mapField) return "";
  if (typeof mapField === "string") return mapField;
  if (typeof mapField.get === "function")
    return mapField.get(lang) || mapField.get("en") || "";
  return mapField[lang] || mapField["en"] || Object.values(mapField)[0] || "";
};

const calculateAstrologerEarning = (
  grossAmount,
  commissionPercent,
  tdsPercent = 10,
) => {
  const platformCommission = (grossAmount * commissionPercent) / 100;
  const afterCommission = grossAmount - platformCommission;
  const tdsDeducted = afterCommission * (tdsPercent / 100);
  const netEarning = afterCommission - tdsDeducted;
  return {
    grossAmount: parseFloat(grossAmount.toFixed(2)),
    afterCommission: parseFloat(afterCommission.toFixed(2)),
    tdsDeducted: parseFloat(tdsDeducted.toFixed(2)),
    netEarning: parseFloat(netEarning.toFixed(2)),
  };
};

exports.getAstrologerDateWiseStats = catchAsync(async (req, res, next) => {
  const id = req.user._id;
  const lang = req.query.lang || "en";
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid astrologer ID", 400));
  }

  const astrologer = await Astrologer.findById(id).lean();
  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  const commission = astrologer.commission || 0;
  const giftCommission = astrologer.giftCommission || 0;
  const TDS_PERCENT = 10;

  // ── Aggregate transactions date-wise using MongoDB aggregation ────────────
  const aggregation = await Transaction.aggregate([
    {
      $match: {
        astrologer: new mongoose.Types.ObjectId(id),
        status: "success",
        type: { $in: ["chat", "voice", "video", "giftCard"] },
      },
    },
    {
      // Group by date (IST: UTC+5:30 = +330 minutes)
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        // Chat
        chatCount: {
          $sum: { $cond: [{ $eq: ["$type", "chat"] }, 1, 0] },
        },
        chatDuration: {
          $sum: { $cond: [{ $eq: ["$type", "chat"] }, "$duration", 0] },
        },
        chatAmount: {
          $sum: { $cond: [{ $eq: ["$type", "chat"] }, "$amount", 0] },
        },
        // Voice
        voiceCount: {
          $sum: { $cond: [{ $eq: ["$type", "voice"] }, 1, 0] },
        },
        voiceDuration: {
          $sum: { $cond: [{ $eq: ["$type", "voice"] }, "$duration", 0] },
        },
        voiceAmount: {
          $sum: { $cond: [{ $eq: ["$type", "voice"] }, "$amount", 0] },
        },
        // Video
        videoCount: {
          $sum: { $cond: [{ $eq: ["$type", "video"] }, 1, 0] },
        },
        videoDuration: {
          $sum: { $cond: [{ $eq: ["$type", "video"] }, "$duration", 0] },
        },
        videoAmount: {
          $sum: { $cond: [{ $eq: ["$type", "video"] }, "$amount", 0] },
        },
        // Gift card
        giftCardAmount: {
          $sum: { $cond: [{ $eq: ["$type", "giftCard"] }, "$amount", 0] },
        },
      },
    },
    { $sort: { _id: -1 } }, // Latest date first
  ]);

  // ── Total unique dates count (for pagination) ────────────────────────────
  const totalDates = aggregation.length;
  const totalPages = Math.ceil(totalDates / limit);

  // ── Apply pagination manually on aggregated result ───────────────────────
  const paginatedData = aggregation.slice(skip, skip + limit);

  // ── Build date-wise stats with earnings ──────────────────────────────────
  const dateWiseStats = paginatedData.map((day) => {
    const chatEarning = calculateAstrologerEarning(
      day.chatAmount,
      commission,
      TDS_PERCENT,
    );
    const voiceEarning = calculateAstrologerEarning(
      day.voiceAmount,
      commission,
      TDS_PERCENT,
    );
    const videoEarning = calculateAstrologerEarning(
      day.videoAmount,
      commission,
      TDS_PERCENT,
    );
    const giftEarning = calculateAstrologerEarning(
      day.giftCardAmount,
      giftCommission,
      TDS_PERCENT,
    );

    const totalUserAmount = parseFloat(
      (
        chatEarning.grossAmount +
        voiceEarning.grossAmount +
        videoEarning.grossAmount +
        giftEarning.grossAmount
      ).toFixed(2),
    );
    const totalNetEarning = parseFloat(
      (
        chatEarning.netEarning +
        voiceEarning.netEarning +
        videoEarning.netEarning +
        giftEarning.netEarning
      ).toFixed(2),
    );
    const totalTds = parseFloat(
      (
        chatEarning.tdsDeducted +
        voiceEarning.tdsDeducted +
        videoEarning.tdsDeducted +
        giftEarning.tdsDeducted
      ).toFixed(2),
    );
    const totalCommission = parseFloat(
      (
        chatEarning.grossAmount -
        chatEarning.afterCommission +
        (voiceEarning.grossAmount - voiceEarning.afterCommission) +
        (videoEarning.grossAmount - videoEarning.afterCommission) +
        (giftEarning.grossAmount - giftEarning.afterCommission)
      ).toFixed(2),
    );

    return {
      date: day._id, // "YYYY-MM-DD"

      consultationCount: {
        chat: day.chatCount,
        voice: day.voiceCount,
        video: day.videoCount,
        overall: day.chatCount + day.voiceCount + day.videoCount,
      },

      duration: {
        chatDuration: day.chatDuration,
        voiceCallDuration: day.voiceDuration,
        videoDuration: day.videoDuration,
        overall: day.chatDuration + day.voiceDuration + day.videoDuration,
      },

      earning: {
        chat: {
          total: chatEarning.grossAmount,
          commission: parseFloat(
            (chatEarning.grossAmount - chatEarning.afterCommission).toFixed(2),
          ),
          afterCommission: chatEarning.afterCommission,
          tds: chatEarning.tdsDeducted,
          netEarning: chatEarning.netEarning,
        },
        voice: {
          total: voiceEarning.grossAmount,
          commission: parseFloat(
            (voiceEarning.grossAmount - voiceEarning.afterCommission).toFixed(
              2,
            ),
          ),
          afterCommission: voiceEarning.afterCommission,
          tds: voiceEarning.tdsDeducted,
          netEarning: voiceEarning.netEarning,
        },
        video: {
          total: videoEarning.grossAmount,
          commission: parseFloat(
            (videoEarning.grossAmount - videoEarning.afterCommission).toFixed(
              2,
            ),
          ),
          afterCommission: videoEarning.afterCommission,
          tds: videoEarning.tdsDeducted,
          netEarning: videoEarning.netEarning,
        },
        giftCard: {
          total: giftEarning.grossAmount,
          commission: parseFloat(
            (giftEarning.grossAmount - giftEarning.afterCommission).toFixed(2),
          ),
          afterCommission: giftEarning.afterCommission,
          tds: giftEarning.tdsDeducted,
          netEarning: giftEarning.netEarning,
        },
        daySummary: {
          totalUserAmount,
          totalCommission,
          totalTds,
          totalNetEarning,
        },
      },
    };
  });

  // ── Send response ─────────────────────────────────────────────────────────
  res.status(200).json({
    status: true,
    message: "Date-wise stats fetched successfully",
    pagination: {
      currentPage: page,
      totalPages,
      totalDates,
      limit,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
    data: dateWiseStats,
  });
});









