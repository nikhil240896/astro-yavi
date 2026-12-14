const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const PoojaTransaction = require("../../../models/poojaTransaction"); // path adjust
const Notification = require("../../../models/notification");
const getLocalizedValue = require("../../../utils/getLocalizedValue"); // if available
const { chatNotificaion } = require("../../firebaseNotification/chatNotification");
const AssignPoojaAstrologer = require("../../../models/assignPoojaAstrologer");
const Astrologer = require("../../../models/asteroLogerSchema");

const getName = (field, lang = "en") => {
  if (!field) return "";
  if (typeof field === "string") return field;
  if (typeof getLocalizedValue === "function") {
    return getLocalizedValue(field, lang) || "";
  }
  if (typeof field.get === "function") {
    return field.get(lang) || field.get("en") || "";
  }
  return field[lang] || field.en || "";
};

/**
 * PATCH /api/astrologer/pooja-transactions/:id/start
 * Pooja start → status ongoing + user FCM + in-app notification
 */
exports.startPooja = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { id } = req.params;

  const txn = await PoojaTransaction.findOne({
    _id: id,
    astrologer: astrologerId,
  })
    .populate("user", "name preferredLanguage fcmToken profileImage")
    .populate("pooja", "name");

  if (!txn) return next(new AppError("Pooja transaction not found", 404));

  if (txn.status !== "success") {
    return next(new AppError("Payment not successful for this pooja", 400));
  }

  if (["cancel", "complete"].includes(txn.poojaStatus)) {
    return next(
      new AppError(`Cannot start pooja in status: ${txn.poojaStatus}`, 400),
    );
  }

  txn.poojaStatus = "ongoing";
  await txn.save();

  const lang = txn.user?.preferredLanguage || "en";
  const poojaName = getName(txn.pooja?.name, lang) || "Pooja";
  const userName = getName(txn.user?.name, lang) || "User";

  const title = "Pooja Started";
  const message = `Your ${poojaName} has started.`;

  // In-app notification
  try {
    await Notification.create({
      recipient: txn.user._id,
      recipientModel: "User",
      sender: astrologerId,
      senderModel: "Astrologer",
      title,
      message,
      type: "pooja_started",
      referenceId: txn._id,
      referenceModel: "PoojaTransaction",
      metadata: {
        poojaName,
        amount: txn.amount,
        orderId: txn.orderId || "",
      },
    });
  } catch (err) {
    console.error("startPooja notification error:", err.message);
  }

  // FCM
  if (txn.user?.fcmToken) {
    try {
      await chatNotificaion(txn.user.fcmToken, title, message, {
        transactionId: String(txn._id || ""),
        orderId: String(txn.orderId || ""),
        poojaName: String(poojaName),
        amount: String(txn.amount ?? 0),
        poojaStatus: "ongoing",
        type: "pooja_started",
      });
    } catch (err) {
      console.error("startPooja FCM error:", err.message);
    }
  }

  res.status(200).json({
    status: true,
    message: "Pooja started. User notified.",
    data: {
      id: txn._id,
      poojaStatus: txn.poojaStatus,
      orderId: txn.orderId,
    },
  });
});

/**
 * POST /api/astrologer/pooja-transactions/:id/notify-schedule
 * Astrologer reminds user: scheduled pooja is about to start
 * Body (optional): { customMessage?: string }
 */
exports.notifyPoojaSchedule = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { id } = req.params;
  const { customMessage } = req.body || {};

  const txn = await PoojaTransaction.findOne({
    _id: id,
    astrologer: astrologerId,
  })
    .populate("user", "name preferredLanguage fcmToken profileImage")
    .populate("pooja", "name");

  if (!txn) return next(new AppError("Pooja transaction not found", 404));

  if (txn.status !== "success") {
    return next(new AppError("Payment not successful for this pooja", 400));
  }

  if (["cancel", "complete"].includes(txn.poojaStatus)) {
    return next(
      new AppError(`Cannot notify for pooja in status: ${txn.poojaStatus}`, 400),
    );
  }

  const lang = txn.user?.preferredLanguage || "en";
  const poojaName = getName(txn.pooja?.name, lang) || "Pooja";

  const scheduleText = [
    txn.poojaDate
      ? new Date(txn.poojaDate).toLocaleDateString("en-IN")
      : null,
    txn.poojaTime || null,
  ]
    .filter(Boolean)
    .join(" ");

  const title = "Pooja Reminder";
  const message =
    customMessage ||
    (scheduleText
      ? `Your ${poojaName} is scheduled at ${scheduleText} and will start soon.`
      : `Your ${poojaName} is scheduled and will start soon.`);

  try {
    await Notification.create({
      recipient: txn.user._id,
      recipientModel: "User",
      sender: astrologerId,
      senderModel: "Astrologer",
      title,
      message,
      type: "pooja_schedule_reminder",
      referenceId: txn._id,
      referenceModel: "PoojaTransaction",
      metadata: {
        poojaName,
        amount: txn.amount,
        orderId: txn.orderId || "",
      },
    });
  } catch (err) {
    console.error("notifyPoojaSchedule notification error:", err.message);
  }

  if (txn.user?.fcmToken) {
    try {
      await chatNotificaion(txn.user.fcmToken, title, message, {
        transactionId: String(txn._id || ""),
        orderId: String(txn.orderId || ""),
        poojaName: String(poojaName),
        poojaDate: txn.poojaDate
          ? String(new Date(txn.poojaDate).toISOString())
          : "",
        poojaTime: String(txn.poojaTime || ""),
        poojaStatus: String(txn.poojaStatus || ""),
        type: "pooja_schedule_reminder",
      });
    } catch (err) {
      console.error("notifyPoojaSchedule FCM error:", err.message);
    }
  }

  res.status(200).json({
    status: true,
    message: "Schedule reminder sent to user",
    data: {
      id: txn._id,
      orderId: txn.orderId,
      poojaStatus: txn.poojaStatus,
    },
  });
});

/**
 * PATCH /api/astrologer/pooja-transactions/:id/complete
 * Pooja complete → status complete + user FCM + in-app notification
 */
exports.completePooja = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { id } = req.params;

  const txn = await PoojaTransaction.findOne({
    _id: id,
    astrologer: astrologerId,
  })
    .populate("user", "name preferredLanguage fcmToken profileImage")
    .populate("pooja", "name");

  if (!txn) return next(new AppError("Pooja transaction not found", 404));

  if (txn.status !== "success") {
    return next(new AppError("Payment not successful for this pooja", 400));
  }

  if (txn.poojaStatus === "cancel") {
    return next(new AppError("Cannot complete a cancelled pooja", 400));
  }

  if (txn.poojaStatus === "complete") {
    return next(new AppError("Pooja already completed", 400));
  }

  txn.poojaStatus = "completed";
  await txn.save();

  const lang = txn.user?.preferredLanguage || "en";
  const poojaName = getName(txn.pooja?.name, lang) || "Pooja";

  const title = "Pooja Completed";
  const message = `Your ${poojaName} has been completed successfully.`;

  // In-app
  try {
    await Notification.create({
      recipient: txn.user._id,
      recipientModel: "User",
      sender: astrologerId,
      senderModel: "Astrologer",
      title,
      message,
      type: "pooja_completed",
      referenceId: txn._id,
      referenceModel: "PoojaTransaction",
      metadata: {
        poojaName,
        amount: txn.amount,
        orderId: txn.orderId || "",
      },
    });
  } catch (err) {
    console.error("completePooja notification error:", err.message);
  }

  // FCM
  if (txn.user?.fcmToken) {
    try {
      await chatNotificaion(txn.user.fcmToken, title, message, {
        transactionId: String(txn._id || ""),
        orderId: String(txn.orderId || ""),
        poojaName: String(poojaName),
        amount: String(txn.amount ?? 0),
        poojaStatus: "complete",
        type: "pooja_completed",
      });
    } catch (err) {
      console.error("completePooja FCM error:", err.message);
    }
  }

  res.status(200).json({
    status: true,
    message: "Pooja completed. User notified.",
    data: {
      id: txn._id,
      poojaStatus: txn.poojaStatus,
      orderId: txn.orderId,
      referralAmount: txn.referralAmount,
      commissionAmount: txn.commissionAmount,
    },
  });
});


exports.getPoojasByAstrologer = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { isOnlinePooja, isOfflinePooja } = req.query;

  if (!astrologerId) {
    return next(new AppError("Astrologer ID is required", 400));
  }

  // Check if astrologer exists
  const astrologer =
    await Astrologer.findById(astrologerId).select("_id isDeleted");
  if (!astrologer || astrologer.isDeleted) {
    return next(new AppError("Astrologer not found", 404));
  }

  // Pagination
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  // Search (optional)
  const search = req.query.search?.trim() || "";
  const lang = req.query.lang || "en";

  // Base query
  const query = {
    astrologer: astrologerId,
  };

  // Optional status filter
  if (req.query.status !== undefined) {
    query.status = req.query.status === "true" || req.query.status === true;
  }

  // Fetch assignments with populated pooja
  let assignments = await AssignPoojaAstrologer.find(query)
    .populate({
      path: "pooja",
      // select: "name shortDescription about image gallery basePriceOnline basePriceOffline status isOnlinePooja isOfflinePooja",
    })
    .sort({ createdAt: -1 })
    .lean();

  // Filter out null poojas
  assignments = assignments.filter((a) => a.pooja);

  // ─── Online / Offline filter ───
  if (isOnlinePooja === "true" || isOnlinePooja === true) {
    assignments = assignments.filter((item) => item.pooja.isOnlinePooja === true);
  }

  if (isOfflinePooja === "true" || isOfflinePooja === true) {
    assignments = assignments.filter((item) => item.pooja.isOfflinePooja === true);
  }

  // ─── Search on pooja name ───
  if (search) {
    const searchLower = search.toLowerCase();

    assignments = assignments.filter((item) => {
      const name =
        getLocalizedValue(item.pooja.name, lang)?.toLowerCase() || "";
      const shortDesc =
        getLocalizedValue(item.pooja.shortDescription, lang)?.toLowerCase() ||
        "";

      return name.includes(searchLower) || shortDesc.includes(searchLower);
    });
  }

  const total = assignments.length;
  const paginatedData = assignments.slice(skip, skip + limit);

  // ─── Format response ───
  const formatted = paginatedData.map((item) => {
    const p = item.pooja;

    return {
      _id: item._id, // assignment id
      astrologer: item.astrologer,

      pooja: {
        _id: p._id,
        name: getLocalizedValue(p.name, lang) || "",
        shortDescription: getLocalizedValue(p.shortDescription, lang) || "",
        about: getLocalizedValue(p.about, lang) || "",
        image: p.image || "",
        gallery: p.gallery || [],
        basePriceOnline: p.basePriceOnline || 0,
        basePriceOffline: p.basePriceOffline || 0,
        isOnlinePooja: p.isOnlinePooja || false,
        isOfflinePooja: p.isOfflinePooja || false,
        status: p.status,
        poojaDuration: p.poojaDuration || "",
      },

      // Prices (assignment level)
      requestOnlinePrice: item.requestOnlinePrice || 0,
      requestOfflinePrice: item.requestOfflinePrice || 0,
      assignOnlinePrice: item.assignOnlinePrice || 0,
      assignOfflinePrice: item.assignOfflinePrice || 0,

      // Useful for UI
      onlinePrice: item.assignOnlinePrice || item.requestOnlinePrice || 0,
      offlinePrice: item.assignOfflinePrice || item.requestOfflinePrice || 0,

      // Cancel charge
      cancelChargeType: item.cancelChargeType || "none",
      cancelFixedCharge: item.cancelFixedCharge || 0,
      cancelPercentage: item.cancelPercentage || 0,
      cancelSlabs: item.cancelSlabs || [],

      status: item.status,
      monthlyRejectCount: item.monthlyRejectCount || 0,
      rejectCountMonth: item.rejectCountMonth || "",

      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  });

  res.status(200).json({
    status: true,
    message: "Poojas fetched successfully",
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    hasNext: page < Math.ceil(total / limit),
    hasPrev: page > 1,
    data: formatted,
    usedLanguage: lang,
  });
});