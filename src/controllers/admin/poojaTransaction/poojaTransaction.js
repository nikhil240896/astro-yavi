const mongoose = require("mongoose");
const moment = require("moment-timezone");
const Pooja = require("../../../models/pooja");
const PoojaTransaction = require("../../../models/poojaTransaction");
const AssignPoojaAstrologer = require("../../../models/assignPoojaAstrologer");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const Transaction = require("../../../models/transaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const Platform = require("../../../models/platformSetting");
const Rating = require("../../../models/rating");

// ─── Helpers ─────────────────────────────────────────────
const addTimeline = (txn, action, by, byId, note = "", meta = {}) => {
  txn.timeline = txn.timeline || [];
  txn.timeline.push({ action, by, byId, note, meta, at: new Date() });
};

const unlockWallet = async (userId, amount, session) => {
  const user = await User.findById(userId).session(session || null);
  if (!user) throw new Error("User not found");
  const lock = user.wallet?.lockedBalance || 0;
  const unlockAmt = Math.min(lock, amount);
  user.wallet.lockedBalance = lock - unlockAmt;
  user.wallet.balance = (user.wallet.balance || 0) + unlockAmt;
  await user.save({ session: session || undefined, validateBeforeSave: false });
  return user;
};

/** Capture locked amount on complete: lockedBalance kam, money not returned to user */
const captureLockedAmount = async (userId, amount, session) => {
  const user = await User.findById(userId).session(session || null);
  if (!user) throw new Error("User not found");
  const lock = user.wallet?.lockedBalance || 0;
  const capture = Math.min(lock, amount);
  user.wallet.lockedBalance = lock - capture;
  await user.save({ session: session || undefined, validateBeforeSave: false });
  return capture;
};

const createLedger = async (data, session) => {
  const [doc] = await Transaction.create([data], {
    session: session || undefined,
  });
  return doc;
};

const getMaxRejects = async () => {
  const p = await Platform.findOne().sort({ createdAt: -1 }).lean();
  return p?.maxPoojaRejectPerMonth ?? 5;
};

/** Monthly reject++ ; limit cross → assign.status = false */
const bumpAstrologerReject = async (poojaId, astrologerId, session) => {
  const maxRejects = await getMaxRejects();
  const monthKey = moment().tz("Asia/Kolkata").format("YYYY-MM");

  const assign = await AssignPoojaAstrologer.findOne({
    pooja: poojaId,
    astrologer: astrologerId,
  }).session(session || null);

  if (!assign) return null;

  if (assign.rejectCountMonth !== monthKey) {
    assign.rejectCountMonth = monthKey;
    assign.monthlyRejectCount = 0;
  }

  assign.monthlyRejectCount += 1;
  if (assign.monthlyRejectCount >= maxRejects) {
    assign.status = false;
  }
  await assign.save({
    session: session || undefined,
    validateBeforeSave: false,
  });
  return assign;
};



const flattenMap = (mapField, preferredLang) => {
  if (!mapField) return "";
  if (mapField instanceof Map) {
    return mapField.get(preferredLang) || mapField.get("en") || "";
  }
  if (typeof mapField === "object") {
    return mapField[preferredLang] || mapField.en || "";
  }
  return "";
};

// ====================== LIST ALL ======================
// exports.getAllPoojaTransactionsAdmin = catchAsync(async (req, res, next) => {
//   const lang = "en";
//   const {
//     page: currentPage,
//     limit: currentLimit,
//     poojaStatus,
//     status,
//     userId,
//     astrologerId,
//     search,
//     startDate,
//     endDate,
//   } = req.query;

//   const query = {};

//   if (poojaStatus) query.poojaStatus = poojaStatus;
//   if (status) query.status = status;
//   if (userId) query.user = userId;
//   if (astrologerId) query.astrologer = astrologerId;

//   if (startDate || endDate) {
//     query.createdAt = {};
//     if (startDate) {
//       const s = new Date(startDate);
//       s.setHours(0, 0, 0, 0);
//       query.createdAt.$gte = s;
//     }
//     if (endDate) {
//       const e = new Date(endDate);
//       e.setHours(23, 59, 59, 999);
//       query.createdAt.$lte = e;
//     }
//   }

//   if (search?.trim()) {
//     const regex = { $regex: search.trim(), $options: "i" };
//     const userIds = await User.find({
//       $or: [
//         { "name.en": regex },
//         { "name.hi": regex },
//         { mobile: regex },
//         { email: regex },
//       ],
//     }).distinct("_id");
//     const astroIds = await Astrologer.find({
//       $or: [{ "name.en": regex }, { "name.hi": regex }, { mobile: regex }],
//     }).distinct("_id");
//     query.$or = [{ user: { $in: userIds } }, { astrologer: { $in: astroIds } }];
//   }

//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     PoojaTransaction,
//     null,
//     query,
//   );

//   const list = await PoojaTransaction.find(query)
//     .populate("user", "name mobile email profileImage")
//     .populate("astrologer", "name displayName profileImage mobile")
//     .populate("previousAstrologer", "name displayName")
//     .populate("proposedAstrologer", "name displayName")
//     .populate("pooja", "name shortDescription image")
//     .populate("poojaCustomization", "name price image")
//     .populate("poojaRequestForm")
//     .sort({ createdAt: -1 })
//     .skip(skip)
//     .limit(limit);

//   const txnIds = list.map((t) => t._id);

//   const ratings = await Rating.find({
//     poojaTransaction: { $in: txnIds },
//   }).lean();

//   const ratingMap = {};
//   for (const r of ratings) {
//     ratingMap[String(r.poojaTransaction)] = r;
//   }

//   const data = list.map((t) => {
//     const obj = t.toObject();

//     if (obj.user) obj.user.name = getLocalizedValue(t.user.name, lang) || "";
//     if (obj.astrologer) {
//       obj.astrologer.name = getLocalizedValue(t.astrologer.name, lang) || "";
//       obj.astrologer.displayName =
//         getLocalizedValue(t.astrologer.displayName, lang) || "";
//     }
//     if (obj.pooja) {
//       obj.pooja.name = getLocalizedValue(t.pooja.name, lang) || "";
//       obj.pooja.shortDescription =
//         getLocalizedValue(t.pooja.shortDescription, lang) || "";
//     }
//     if (Array.isArray(obj.poojaCustomization) && t.poojaCustomization) {
//       obj.poojaCustomization = t.poojaCustomization.map((c) => ({
//         _id: c._id,
//         name: getLocalizedValue(c.name, lang) || "",
//         price: c.price,
//         image: c.image,
//       }));
//     }

//     const r = ratingMap[String(t._id)];
//     if (r) {
//       obj.rating = {
//         _id: r._id,
//         rating: r.rating,
//         comment: flattenMap(r.comment, lang),
//         reply: flattenMap(r.reply, lang),
//         selectedTags: r.selectedTags || [],
//         status: r.status,
//         createdAt: r.createdAt,
//       };
//       obj.hasRated = true;
//     } else {
//       obj.rating = null;
//       obj.hasRated = false;
//     }

//     return obj;
//   });

//   res.status(200).json({
//     status: true,
//     totalResult,
//     totalPage,
//     message: "Pooja transactions fetched successfully",
//     data,
//   });
// });


exports.getAllPoojaTransactionsAdmin = catchAsync(async (req, res, next) => {
  const lang = "en";
  const {
    page: currentPage,
    limit: currentLimit,
    poojaStatus,
    status,
    userId,
    astrologerId,
    search,
    startDate,
    endDate,
    isGroupPooja,
  } = req.query;

  const query = {};

  if (poojaStatus) query.poojaStatus = poojaStatus;
  if (status) query.status = status;
  if (userId) query.user = userId;
  if (astrologerId) query.astrologer = astrologerId;

  // By default isGroupPooja = false lekar chalna
  const filterGroupPooja = isGroupPooja === "true";

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      const s = new Date(startDate);
      s.setHours(0, 0, 0, 0);
      query.createdAt.$gte = s;
    }
    if (endDate) {
      const e = new Date(endDate);
      e.setHours(23, 59, 59, 999);
      query.createdAt.$lte = e;
    }
  }

  let searchOrConditions = null;
  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    const userIds = await User.find({
      $or: [
        { "name.en": regex },
        { "name.hi": regex },
        { mobile: regex },
        { email: regex },
      ],
    }).distinct("_id");
    const astroIds = await Astrologer.find({
      $or: [{ "name.en": regex }, { "name.hi": regex }, { mobile: regex }],
    }).distinct("_id");
    searchOrConditions = [
      { user: { $in: userIds } },
      { astrologer: { $in: astroIds } },
    ];
  }

  // Group pooja filter based on linked Pooja model (default false -> non-group poojas)
  const matchingPoojaIds = await Pooja.find({
    isGroupPooja: filterGroupPooja,
  }).distinct("_id");

  query.pooja = { $in: matchingPoojaIds };

  if (searchOrConditions) {
    query.$and = [{ $or: searchOrConditions }];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    PoojaTransaction,
    null,
    query,
  );

  const list = await PoojaTransaction.find(query)
    .populate("user", "name mobile email profileImage")
    .populate("astrologer", "name displayName profileImage mobile")
    .populate("previousAstrologer", "name displayName")
    .populate("proposedAstrologer", "name displayName")
    .populate("pooja", "name shortDescription image isGroupPooja")
    .populate("poojaCustomization", "name price image")
    .populate("poojaRequestForm")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const txnIds = list.map((t) => t._id);

  const ratings = await Rating.find({
    poojaTransaction: { $in: txnIds },
  }).lean();

  const ratingMap = {};
  for (const r of ratings) {
    ratingMap[String(r.poojaTransaction)] = r;
  }

  const data = list.map((t) => {
    const obj = t.toObject();

    const txnIsGroupPooja = Boolean(
      t.pooja?.isGroupPooja ?? obj.pooja?.isGroupPooja ?? false,
    );
    obj.isGroupPooja = txnIsGroupPooja;

    if (obj.user) obj.user.name = getLocalizedValue(t.user.name, lang) || "";
    if (obj.astrologer) {
      obj.astrologer.name = getLocalizedValue(t.astrologer.name, lang) || "";
      obj.astrologer.displayName =
        getLocalizedValue(t.astrologer.displayName, lang) || "";
    }
    if (obj.pooja) {
      obj.pooja.name = getLocalizedValue(t.pooja.name, lang) || "";
      obj.pooja.shortDescription =
        getLocalizedValue(t.pooja.shortDescription, lang) || "";
      obj.pooja.isGroupPooja = txnIsGroupPooja;
    }
    if (Array.isArray(obj.poojaCustomization) && t.poojaCustomization) {
      obj.poojaCustomization = t.poojaCustomization.map((c) => ({
        _id: c._id,
        name: getLocalizedValue(c.name, lang) || "",
        price: c.price,
        image: c.image,
      }));
    }

    const r = ratingMap[String(t._id)];
    if (r) {
      obj.rating = {
        _id: r._id,
        rating: r.rating,
        comment: flattenMap(r.comment, lang),
        reply: flattenMap(r.reply, lang),
        selectedTags: r.selectedTags || [],
        status: r.status,
        createdAt: r.createdAt,
      };
      obj.hasRated = true;
    } else {
      obj.rating = null;
      obj.hasRated = false;
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Pooja transactions fetched successfully",
    data,
  });
});

// exports.getAllPoojaTransactionsAdminExcel = catchAsync(async (req, res, next) => {
//   const lang = "en";
//   const {
//     poojaStatus,
//     status,
//     userId,
//     astrologerId,
//     search,
//     startDate,
//     endDate,
//   } = req.query;

//   const query = {};

//   if (poojaStatus) query.poojaStatus = poojaStatus;
//   if (status) query.status = status;
//   if (userId) query.user = userId;
//   if (astrologerId) query.astrologer = astrologerId;

//   if (startDate || endDate) {
//     query.createdAt = {};

//     if (startDate) {
//       const s = new Date(startDate);
//       s.setHours(0, 0, 0, 0);
//       query.createdAt.$gte = s;
//     }

//     if (endDate) {
//       const e = new Date(endDate);
//       e.setHours(23, 59, 59, 999);
//       query.createdAt.$lte = e;
//     }
//   }

//   if (search?.trim()) {
//     const regex = { $regex: search.trim(), $options: "i" };

//     const userIds = await User.find({
//       $or: [
//         { "name.en": regex },
//         { "name.hi": regex },
//         { mobile: regex },
//         { email: regex },
//       ],
//     }).distinct("_id");

//     const astroIds = await Astrologer.find({
//       $or: [
//         { "name.en": regex },
//         { "name.hi": regex },
//         { mobile: regex },
//       ],
//     }).distinct("_id");

//     query.$or = [
//       { user: { $in: userIds } },
//       { astrologer: { $in: astroIds } },
//     ];
//   }

//   const list = await PoojaTransaction.find(query)
//     .populate("user", "name mobile email profileImage")
//     .populate("astrologer", "name displayName profileImage mobile")
//     .populate("previousAstrologer", "name displayName")
//     .populate("proposedAstrologer", "name displayName")
//     .populate("pooja", "name shortDescription image")
//     .populate("poojaCustomization", "name price image")
//     .populate("poojaRequestForm")
//     .sort({ createdAt: -1 });

//   const txnIds = list.map((t) => t._id);

//   const ratings = await Rating.find({
//     poojaTransaction: { $in: txnIds },
//   }).lean();

//   const ratingMap = {};

//   for (const r of ratings) {
//     ratingMap[String(r.poojaTransaction)] = r;
//   }

//   const data = list.map((t) => {
//     const obj = t.toObject();

//     if (obj.user) {
//       obj.user.name = getLocalizedValue(t.user.name, lang) || "";
//     }

//     if (obj.astrologer) {
//       obj.astrologer.name =
//         getLocalizedValue(t.astrologer.name, lang) || "";
//       obj.astrologer.displayName =
//         getLocalizedValue(t.astrologer.displayName, lang) || "";
//     }

//     if (obj.pooja) {
//       obj.pooja.name = getLocalizedValue(t.pooja.name, lang) || "";
//       obj.pooja.shortDescription =
//         getLocalizedValue(t.pooja.shortDescription, lang) || "";
//     }

//     if (Array.isArray(obj.poojaCustomization) && t.poojaCustomization) {
//       obj.poojaCustomization = t.poojaCustomization.map((c) => ({
//         _id: c._id,
//         name: getLocalizedValue(c.name, lang) || "",
//         price: c.price,
//         image: c.image,
//       }));
//     }

//     const r = ratingMap[String(t._id)];

//     if (r) {
//       obj.rating = {
//         _id: r._id,
//         rating: r.rating,
//         comment: flattenMap(r.comment, lang),
//         reply: flattenMap(r.reply, lang),
//         selectedTags: r.selectedTags || [],
//         status: r.status,
//         createdAt: r.createdAt,
//       };
//       obj.hasRated = true;
//     } else {
//       obj.rating = null;
//       obj.hasRated = false;
//     }

//     return obj;
//   });

//   res.status(200).json({
//     status: true,
//     totalResult: data.length,
//     message: "Pooja transactions fetched successfully",
//     data,
//   });
// });

exports.getAllPoojaTransactionsAdminExcel = catchAsync(async (req, res, next) => {
  const lang = "en";
  const {
    poojaStatus,
    status,
    userId,
    astrologerId,
    search,
    startDate,
    endDate,
    isGroupPooja = "false",
  } = req.query;

  const query = {};

  if (poojaStatus) query.poojaStatus = poojaStatus;
  if (status) query.status = status;
  if (userId) query.user = userId;
  if (astrologerId) query.astrologer = astrologerId;

  const filterGroupPooja = String(isGroupPooja).toLowerCase() === "true";

  if (startDate || endDate) {
    query.createdAt = {};

    if (startDate) {
      const s = new Date(startDate);
      s.setHours(0, 0, 0, 0);
      query.createdAt.$gte = s;
    }

    if (endDate) {
      const e = new Date(endDate);
      e.setHours(23, 59, 59, 999);
      query.createdAt.$lte = e;
    }
  }

  let searchOrConditions = null;
  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };

    const userIds = await User.find({
      $or: [
        { "name.en": regex },
        { "name.hi": regex },
        { mobile: regex },
        { email: regex },
      ],
    }).distinct("_id");

    const astroIds = await Astrologer.find({
      $or: [
        { "name.en": regex },
        { "name.hi": regex },
        { mobile: regex },
      ],
    }).distinct("_id");

    searchOrConditions = [
      { user: { $in: userIds } },
      { astrologer: { $in: astroIds } },
    ];
  }

  const matchingPoojaIds = await Pooja.find({
    isGroupPooja: filterGroupPooja,
  }).distinct("_id");

  query.pooja = { $in: matchingPoojaIds };

  if (searchOrConditions) {
    query.$and = [{ $or: searchOrConditions }];
  }

  const list = await PoojaTransaction.find(query)
    .populate("user", "name mobile email profileImage")
    .populate("astrologer", "name displayName profileImage mobile")
    .populate("previousAstrologer", "name displayName")
    .populate("proposedAstrologer", "name displayName")
    .populate("pooja", "name shortDescription image isGroupPooja")
    .populate("poojaCustomization", "name price image")
    .populate("poojaRequestForm")
    .sort({ createdAt: -1 });

  const txnIds = list.map((t) => t._id);

  const ratings = await Rating.find({
    poojaTransaction: { $in: txnIds },
  }).lean();

  const ratingMap = {};

  for (const r of ratings) {
    ratingMap[String(r.poojaTransaction)] = r;
  }

  const data = list.map((t) => {
    const obj = t.toObject();

    const txnIsGroupPooja = Boolean(
      t.pooja?.isGroupPooja ?? obj.pooja?.isGroupPooja ?? false,
    );
    obj.isGroupPooja = txnIsGroupPooja;

    if (obj.user) {
      obj.user.name = getLocalizedValue(t.user.name, lang) || "";
    }

    if (obj.astrologer) {
      obj.astrologer.name =
        getLocalizedValue(t.astrologer.name, lang) || "";
      obj.astrologer.displayName =
        getLocalizedValue(t.astrologer.displayName, lang) || "";
    }

    if (obj.pooja) {
      obj.pooja.name = getLocalizedValue(t.pooja.name, lang) || "";
      obj.pooja.shortDescription =
        getLocalizedValue(t.pooja.shortDescription, lang) || "";
      obj.pooja.isGroupPooja = txnIsGroupPooja;
    }

    if (Array.isArray(obj.poojaCustomization) && t.poojaCustomization) {
      obj.poojaCustomization = t.poojaCustomization.map((c) => ({
        _id: c._id,
        name: getLocalizedValue(c.name, lang) || "",
        price: c.price,
        image: c.image,
      }));
    }

    const r = ratingMap[String(t._id)];

    if (r) {
      obj.rating = {
        _id: r._id,
        rating: r.rating,
        comment: flattenMap(r.comment, lang),
        reply: flattenMap(r.reply, lang),
        selectedTags: r.selectedTags || [],
        status: r.status,
        createdAt: r.createdAt,
      };
      obj.hasRated = true;
    } else {
      obj.rating = null;
      obj.hasRated = false;
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult: data.length,
    message: "Pooja transactions fetched successfully",
    data,
  });
});


// ====================== GET ONE ======================
exports.getPoojaTransactionAdmin = catchAsync(async (req, res, next) => {
  const lang = "en";
  const txn = await PoojaTransaction.findById(req.params.id)
    .populate("user", "name mobile email profileImage wallet")
    .populate("astrologer", "name displayName profileImage mobile")
    .populate("previousAstrologer", "name displayName")
    .populate("proposedAstrologer", "name displayName")
    .populate("pooja", "name shortDescription image")
    .populate("poojaCustomization", "name price image")
    .populate("poojaRequestForm").populate("city");

  if (!txn) return next(new AppError("Transaction not found", 404));

  const obj = txn.toObject();

  if (obj.user) obj.user.name = getLocalizedValue(txn.user.name, lang) || "";
  if (obj.astrologer) {
    obj.astrologer.name = getLocalizedValue(txn.astrologer.name, lang) || "";
    obj.astrologer.displayName =
      getLocalizedValue(txn.astrologer.displayName, lang) || "";
  }
  if (obj.pooja) {
    obj.pooja.name = getLocalizedValue(txn.pooja.name, lang) || "";
    obj.pooja.shortDescription =
      getLocalizedValue(txn.pooja.shortDescription, lang) || "";
  }
  if (Array.isArray(obj.poojaCustomization) && txn.poojaCustomization) {
    obj.poojaCustomization = txn.poojaCustomization.map((c) => ({
      _id: c._id,
      name: getLocalizedValue(c.name, lang) || "",
      price: c.price,
      image: c.image,
    }));
  }

  if (obj.city) {
    console.log(obj.city.name, "city name log", lang)
    obj.city = {
      _id: obj.city._id,
      name: getLocalizedValue(obj.city.name, lang) || "",
      status: obj.city.status,
    };
  }

  const r = await Rating.findOne({
    poojaTransaction: txn._id,
  }).lean();

  if (r) {
    obj.rating = {
      _id: r._id,
      rating: r.rating,
      comment: flattenMap(r.comment, lang),
      reply: flattenMap(r.reply, lang),
      selectedTags: r.selectedTags || [],
      status: r.status,
      createdAt: r.createdAt,
    };
    obj.hasRated = true;
  } else {
    obj.rating = null;
    obj.hasRated = false;
  }

  res.status(200).json({
    status: true,
    message: "Pooja transaction fetched successfully",
    data: obj,
  });
});
// ====================== APPROVE REJECT ======================
// pending_admin_reject → cancel + full refund + monthly reject bump
exports.adminApproveReject = catchAsync(async (req, res, next) => {
  const adminId = req.user._id;
  const { note = "" } = req.body;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (txn.poojaStatus !== "pending_admin_reject") {
    return next(new AppError("No pending reject request", 400));
  }

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    await unlockWallet(txn.user, txn.totalAmount, session);
    await bumpAstrologerReject(txn.pooja, txn.astrologer, session);

    txn.poojaStatus = "cancel";
    txn.cancelBy = "astrologer";
    txn.cancelReason =
      txn.rejectReason || "Astrologer reject approved by admin";
    txn.refundAmount = txn.totalAmount;
    txn.cancelCharge = 0;
    txn.status = "refunded";
    txn.pendingActionType = "";
    addTimeline(
      txn,
      "admin_approved_reject",
      "admin",
      adminId,
      note || "Reject approved",
      { refund: txn.totalAmount },
    );
    await txn.save({ session });

    await createLedger(
      {
        type: "poojaRefund",
        entryType: "credit",
        user: txn.user,
        astrologer: txn.astrologer,
        poojaTransaction: txn._id,
        pooja: txn.pooja,
        amount: txn.totalAmount,
        status: "success",
        userDescription: "Full refund - admin approved astrologer reject",
        description: "Pooja refund",
      },
      session,
    );

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      status: true,
      message: "Reject approved. Amount refunded to user wallet.",
      data: txn,
    });
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    return next(e);
  }
});

// ====================== DENY REJECT ======================
// pending_admin_reject → accepted (diagram: Admin denies reject)
exports.adminDenyReject = catchAsync(async (req, res, next) => {
  const adminId = req.user._id;
  const { note = "" } = req.body;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (txn.poojaStatus !== "pending_admin_reject") {
    return next(new AppError("No pending reject request", 400));
  }

  txn.poojaStatus = "accepted";
  txn.pendingActionType = "";
  txn.rejectReason = "";
  addTimeline(
    txn,
    "admin_denied_reject",
    "admin",
    adminId,
    note || "Reject denied, booking stays with astrologer",
  );
  await txn.save();

  res.status(200).json({
    status: true,
    message: "Reject denied. Booking remains accepted with astrologer.",
    data: txn,
  });
});

// ====================== PROPOSE RESCHEDULE / REASSIGN ======================
// Works from pending_admin_reject | booked | accepted | confirmed
// → pending_user_action
exports.adminProposeChange = catchAsync(async (req, res, next) => {
  const adminId = req.user._id;
  const {
    poojaDate,
    startTime,
    endTime,
    newAstrologerId,
    note = "",
  } = req.body;

  const txn = await PoojaTransaction.findById(req.params.id);
  if (!txn) return next(new AppError("Transaction not found", 404));

  if (
    !["pending_admin_reject", "booked", "accepted", "confirmed"].includes(
      txn.poojaStatus,
    )
  ) {
    return next(new AppError("Cannot propose change in current status", 400));
  }

  if (!newAstrologerId && !poojaDate) {
    return next(
      new AppError("Provide newAstrologerId and/or new schedule fields", 400),
    );
  }

  if (newAstrologerId) {
    if (String(newAstrologerId) === String(txn.astrologer)) {
      return next(new AppError("New astrologer is same as current", 400));
    }
    const assign = await AssignPoojaAstrologer.findOne({
      pooja: txn.pooja,
      astrologer: newAstrologerId,
      status: true,
    });
    if (!assign) {
      return next(
        new AppError("New astrologer not available for this pooja", 400),
      );
    }
    txn.proposedAstrologer = newAstrologerId;
    txn.pendingActionType = "reassign";
  } else {
    txn.pendingActionType = "reschedule";
  }

  if (poojaDate) txn.proposedPoojaDate = poojaDate;
  if (startTime) txn.proposedStartTime = startTime;
  if (endTime) txn.proposedEndTime = endTime;

  txn.proposedBy = "admin";
  txn.proposedNote = note ? String(note).trim() : "";
  txn.poojaStatus = "pending_user_action";

  addTimeline(
    txn,
    newAstrologerId ? "reassign_proposed" : "reschedule_proposed",
    "admin",
    adminId,
    txn.proposedNote,
    { poojaDate, startTime, endTime, newAstrologerId },
  );
  await txn.save();

  res.status(200).json({
    status: true,
    message: "Change proposed. Waiting for user accept/reject.",
    data: txn,
  });
});

// ====================== MARK ONGOING ======================
exports.adminMarkOngoing = catchAsync(async (req, res, next) => {
  const adminId = req.user._id;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (!["accepted", "confirmed"].includes(txn.poojaStatus)) {
    return next(
      new AppError("Only accepted/confirmed can be marked ongoing", 400),
    );
  }

  txn.poojaStatus = "ongoing";
  addTimeline(txn, "ongoing", "admin", adminId, "Marked ongoing");
  await txn.save();

  res.status(200).json({
    status: true,
    message: "Pooja marked ongoing",
    data: txn,
  });
});

// ====================== MARK COMPLETE ======================
// Capture locked amount + create poojaEarning ledger for astrologer
exports.adminMarkComplete = catchAsync(async (req, res, next) => {
  const adminId = req.user._id;
  const {
    commissionPercentage, // optional override
  } = req.body;

  const txn = await PoojaTransaction.findById(req.params.id).populate(
    "astrologer",
    "poojaCommission commission",
  );

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (!["ongoing", "accepted", "confirmed"].includes(txn.poojaStatus)) {
    return next(new AppError("Cannot complete in current status", 400));
  }
  if (txn.isSettled) {
    return next(new AppError("Already settled", 400));
  }

  const total = txn.totalAmount || 0;
  const commissionPct =
    commissionPercentage !== undefined
      ? Number(commissionPercentage)
      : Number(
        txn.astrologer?.poojaCommission ?? txn.astrologer?.commission ?? 0,
      );

  const commissionAmount =
    Math.round(((total * commissionPct) / 100) * 100) / 100;
  const astroEarning = Math.round((total - commissionAmount) * 100) / 100;

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    // locked amount captured (not returned to user)
    await captureLockedAmount(txn.user, total, session);

    // Credit astrologer wallet (adjust if your astro wallet path differs)
    const astro = await Astrologer.findById(
      txn.astrologer._id || txn.astrologer,
    ).session(session);
    if (astro) {
      if (!astro.wallet) astro.wallet = { balance: 0, lockedBalance: 0 };
      // common pattern: credit to lockedBalance until withdrawal
      astro.wallet.lockedBalance =
        (astro.wallet.lockedBalance || 0) + astroEarning;
      await astro.save({ session, validateBeforeSave: false });
    }

    txn.poojaStatus = "complete";
    txn.isSettled = true;
    addTimeline(txn, "completed", "admin", adminId, "Pooja completed", {
      total,
      commissionAmount,
      astroEarning,
    });
    await txn.save({ session });

    await createLedger(
      {
        type: "poojaEarning",
        entryType: "credit",
        user: txn.user,
        astrologer: txn.astrologer._id || txn.astrologer,
        poojaTransaction: txn._id,
        pooja: txn.pooja,
        amount: astroEarning,
        commissionAmount,
        status: "success",
        isSettled: false,
        astroDescription: "Pooja completed earning",
        description: "Pooja earning",
      },
      session,
    );

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      status: true,
      message: "Pooja completed. Astrologer earning credited.",
      data: {
        transaction: txn,
        commissionAmount,
        astroEarning,
      },
    });
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    return next(e);
  }
});
