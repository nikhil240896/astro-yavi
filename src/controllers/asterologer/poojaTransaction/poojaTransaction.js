const moment = require("moment-timezone");
const PoojaTransaction = require("../../../models/poojaTransaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const Transaction = require("../../../models/transaction");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const mongoose = require("mongoose");

const addTimeline = (txn, action, by, byId, note = "", meta = {}) => {
  txn.timeline = txn.timeline || [];
  txn.timeline.push({ action, by, byId, note, meta, at: new Date() });
};

const Rating = require("../../../models/rating");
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

// ====================== LIST MY POOJA BOOKINGS ======================
exports.getAstrologerPoojaTransactions = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const lang = req.user.preferredLanguage || "en";
  const {
    page: currentPage,
    limit: currentLimit,
    poojaStatus,
    status,
  } = req.query;

  const query = { astrologer: astrologerId };
  if (poojaStatus) query.poojaStatus = poojaStatus;
  if (status) query.status = status;

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    PoojaTransaction,
    null,
    query,
  );

  const list = await PoojaTransaction.find(query)
    .populate("user", "name mobile email profileImage")
    .populate("pooja", "name shortDescription image isGroupPooja")
    .populate("poojaCustomization", "name price image")
    .populate("poojaRequestForm")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // Current time in IST — compute once, use for all
  const nowIST = moment().tz("Asia/Kolkata");

  const txnIds = list.map((t) => t._id);

  const ratings = await Rating.find({
    poojaTransaction: { $in: txnIds },
    astrologer: astrologerId,
  }).lean();

  const ratingMap = {};
  for (const r of ratings) {
    ratingMap[String(r.poojaTransaction)] = r;
  }

  const data = list.map((t) => {
    const obj = t.toObject();

    if (obj.user) {
      obj.user.name = getLocalizedValue(t.user.name, lang) || "";
    }
    if (obj.pooja) {
      obj.pooja.name = getLocalizedValue(t.pooja.name, lang) || "";
      obj.pooja.shortDescription =
        getLocalizedValue(t.pooja.shortDescription, lang) || "";
    }
    if (Array.isArray(obj.poojaCustomization)) {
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

    // ✅ isSupportMessageAllowed — true till end of (poojaDate + 1 day) IST
    let isSupportMessageAllowed = false;
    if (t.poojaDate) {
      const allowedTill = moment
        .tz(t.poojaDate, "Asia/Kolkata")
        .add(1, "day")
        .endOf("day"); // agle din ka 23:59:59.999 IST

      isSupportMessageAllowed = nowIST.isSameOrBefore(allowedTill);
    }
    obj.isSupportMessageAllowed = isSupportMessageAllowed;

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

// ====================== GET ONE ======================
exports.getAstrologerPoojaTransaction = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const lang = req.user.preferredLanguage || "en";

  const txn = await PoojaTransaction.findById(req.params.id)
    .populate("user", "name mobile email profileImage")
    .populate("pooja", "name shortDescription image")
    .populate("poojaCustomization", "name price image")
    .populate("poojaRequestForm")
    .populate("proposedAstrologer", "name displayName profileImage");

  if (!txn) return next(new AppError("Transaction not found", 404));

  const isCurrent = String(txn.astrologer) === String(astrologerId);
  const isPrevious =
    txn.previousAstrologer &&
    String(txn.previousAstrologer) === String(astrologerId);

  if (!isCurrent && !isPrevious) {
    return next(new AppError("Not authorized", 403));
  }

  const obj = txn.toObject();

  if (obj.user) {
    obj.user.name = getLocalizedValue(txn.user.name, lang) || "";
  }
  if (obj.pooja) {
    obj.pooja.name = getLocalizedValue(txn.pooja.name, lang) || "";
    obj.pooja.shortDescription =
      getLocalizedValue(txn.pooja.shortDescription, lang) || "";
  }
  if (Array.isArray(obj.poojaCustomization)) {
    obj.poojaCustomization = txn.poojaCustomization.map((c) => ({
      _id: c._id,
      name: getLocalizedValue(c.name, lang) || "",
      price: c.price,
      image: c.image,
    }));
  }
  if (obj.proposedAstrologer) {
    obj.proposedAstrologer.name =
      getLocalizedValue(txn.proposedAstrologer.name, lang) || "";
    obj.proposedAstrologer.displayName =
      getLocalizedValue(txn.proposedAstrologer.displayName, lang) || "";
  }

  const r = await Rating.findOne({
    poojaTransaction: txn._id,
    astrologer: txn.astrologer,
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

  // ✅ isSupportMessageAllowed — true till end of (poojaDate + 1 day) IST
  let isSupportMessageAllowed = false;
  if (txn.poojaDate) {
    const nowIST = moment().tz("Asia/Kolkata");
    const allowedTill = moment
      .tz(txn.poojaDate, "Asia/Kolkata")
      .add(1, "day")
      .endOf("day");

    isSupportMessageAllowed = nowIST.isSameOrBefore(allowedTill);
  }
  obj.isSupportMessageAllowed = isSupportMessageAllowed;

  res.status(200).json({
    status: true,
    message: "Pooja transaction fetched successfully",
    data: obj,
  });
});

// ====================== ACCEPT ======================
// booked → accepted
exports.astrologerAcceptPooja = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (String(txn.astrologer) !== String(astrologerId)) {
    return next(new AppError("Not authorized", 403));
  }

  // Normal accept OR admin denied reject → back to accept flow
  if (!["booked"].includes(txn.poojaStatus)) {
    return next(new AppError("Only booked requests can be accepted", 400));
  }

  txn.poojaStatus = "accepted";
  txn.pendingActionType = "";
  txn.rejectReason = "";
  addTimeline(
    txn,
    "accepted",
    "astrologer",
    astrologerId,
    "Astrologer accepted the pooja",
  );
  await txn.save();

  res.status(200).json({
    status: true,
    message: "Pooja accepted successfully",
    data: txn,
  });
});

// ====================== REQUEST REJECT (→ admin) ======================
// booked | accepted → pending_admin_reject
// Direct cancel NAHI hota
exports.astrologerRequestReject = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { reason = "" } = req.body;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (String(txn.astrologer) !== String(astrologerId)) {
    return next(new AppError("Not authorized", 403));
  }

  if (!["booked", "accepted"].includes(txn.poojaStatus)) {
    return next(new AppError("Cannot request reject in current status", 400));
  }

  if (!reason || !String(reason).trim()) {
    return next(new AppError("Reject reason is required", 400));
  }

  txn.poojaStatus = "pending_admin_reject";
  txn.pendingActionType = "reject_request";
  txn.rejectReason = String(reason).trim();
  addTimeline(
    txn,
    "reject_requested",
    "astrologer",
    astrologerId,
    txn.rejectReason,
  );
  await txn.save();

  res.status(200).json({
    status: true,
    message: "Reject request sent to admin for approval",
    data: txn,
  });
});

// ====================== PROPOSE RESCHEDULE ======================
// accepted | confirmed → pending_user_action
exports.astrologerProposeReschedule = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { poojaDate, startTime, endTime, note = "" } = req.body;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (String(txn.astrologer) !== String(astrologerId)) {
    return next(new AppError("Not authorized", 403));
  }

  if (!["accepted", "confirmed"].includes(txn.poojaStatus)) {
    return next(new AppError("Reschedule not allowed in current status", 400));
  }

  if (!poojaDate || !startTime || !endTime) {
    return next(
      new AppError("poojaDate, startTime and endTime are required", 400),
    );
  }

  txn.proposedPoojaDate = poojaDate;
  txn.proposedStartTime = startTime;
  txn.proposedEndTime = endTime;
  txn.proposedBy = "astrologer";
  txn.proposedNote = note ? String(note).trim() : "";
  txn.pendingActionType = "reschedule";
  txn.poojaStatus = "pending_user_action";

  addTimeline(
    txn,
    "reschedule_proposed",
    "astrologer",
    astrologerId,
    txn.proposedNote,
    { poojaDate, startTime, endTime },
  );
  await txn.save();

  res.status(200).json({
    status: true,
    message: "Reschedule proposed. Waiting for user response.",
    data: txn,
  });
});

const createLedger = async (data, session) => {
  const [doc] = await Transaction.create([data], {
    session: session || undefined,
  });
  return doc;
};

/** User lockedBalance se amount hatao (capture, refund nahi) */
const captureUserLocked = async (userId, amount, session) => {
  const user = await User.findById(userId).session(session || null);
  if (!user) throw new Error("User not found");
  const lock = user.wallet?.lockedBalance || 0;
  const capture = Math.min(lock, amount);
  user.wallet.lockedBalance = lock - capture;
  await user.save({ session: session || undefined, validateBeforeSave: false });
  return capture;
};

// ====================== START POOJA ======================
// accepted | confirmed → ongoing
exports.astrologerStartPooja = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Pooja transaction not found", 404));
  if (String(txn.astrologer) !== String(astrologerId)) {
    return next(new AppError("Not authorized", 403));
  }

  if (!["accepted", "confirmed"].includes(txn.poojaStatus)) {
    return next(
      new AppError("Only accepted or confirmed pooja can be started", 400),
    );
  }

  txn.poojaStatus = "ongoing";
  addTimeline(
    txn,
    "ongoing",
    "astrologer",
    astrologerId,
    "Astrologer started the pooja",
  );
  await txn.save();

  res.status(200).json({
    status: true,
    message: "Pooja started successfully",
    data: txn,
  });
});

// ====================== COMPLETE POOJA ======================
// ongoing → complete
// totalAmount: user locked se capture → astrologer wallet.lockedBalance
exports.astrologerCompletePooja = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Pooja transaction not found", 404));
  if (String(txn.astrologer) !== String(astrologerId)) {
    return next(new AppError("Not authorized", 403));
  }

  if (txn.poojaStatus !== "ongoing") {
    return next(
      new AppError(
        "Only ongoing pooja can be completed. Start pooja first.",
        400,
      ),
    );
  }

  if (txn.isSettled) {
    return next(new AppError("Pooja already settled", 400));
  }

  const totalAmount = Number(txn.totalAmount) || 0;
  if (totalAmount <= 0) {
    return next(new AppError("Invalid transaction amount", 400));
  }

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    // 1) User locked → capture (refund nahi)
    await captureUserLocked(txn.user, totalAmount, session);

    // 2) Full amount → astrologer lockedBalance
    const astro = await Astrologer.findById(astrologerId).session(session);
    if (!astro) throw new Error("Astrologer not found");

    if (!astro.wallet) {
      astro.wallet = { balance: 0, lockedBalance: 0 };
    }
    astro.wallet.lockedBalance =
      (astro.wallet.lockedBalance || 0) + totalAmount;
    await astro.save({ session, validateBeforeSave: false });

    // 3) Update transaction
    txn.poojaStatus = "complete";
    txn.isSettled = true;
    addTimeline(
      txn,
      "completed",
      "astrologer",
      astrologerId,
      "Pooja completed. Amount moved to astrologer locked wallet.",
      { totalAmount },
    );
    await txn.save({ session });

    // 4) Ledger
    await createLedger(
      {
        type: "poojaEarning",
        entryType: "credit",
        user: txn.user,
        astrologer: astrologerId,
        poojaTransaction: txn._id,
        pooja: txn.pooja,
        amount: totalAmount,
        gstAmount: txn.gstAmount || 0,
        status: "success",
        isSettled: false,
        astroDescription: "Pooja completed - amount credited to locked wallet",
        description: "Pooja earning",
      },
      session,
    );

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      status: true,
      message:
        "Pooja completed successfully. Amount credited to your locked wallet.",
      data: {
        transaction: txn,
        creditedToLockedWallet: totalAmount,
        astrologerLockedBalance: astro.wallet.lockedBalance,
      },
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    return next(new AppError(err.message || "Failed to complete pooja", 400));
  }
});
