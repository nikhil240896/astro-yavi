const BankRequest = require("../../../models/bankRequest");
const Astrologer = require("../../../models/asteroLogerSchema");
const Notification = require("../../../models/notification");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const mongoose = require("mongoose");
const chatNotificaion = require("../../../controllers/firebaseNotification/chatNotification"); // path adjust

/**
 * GET /api/admin/bank-requests
 * Query: status, astrologerId, startDate, endDate, search, page, limit
 */
exports.getAllBankRequests = catchAsync(async (req, res, next) => {
  const {
    status,
    astrologerId,
    startDate,
    endDate,
    search,
    page = 1,
    limit = 20,
  } = req.query;

  const filter = {};

  if (status) {
    if (!["pending", "approved", "rejected"].includes(status)) {
      return next(new AppError("Invalid status", 400));
    }
    filter.status = status;
  }

  if (astrologerId) {
    if (!mongoose.Types.ObjectId.isValid(astrologerId)) {
      return next(new AppError("Invalid astrologerId", 400));
    }
    filter.astrologer = astrologerId;
  }

  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  // Search by bank fields or astrologer name/mobile
  if (search?.trim()) {
    const q = search.trim();
    const matchingAstros = await Astrologer.find({
      $or: [
        { mobile: { $regex: q, $options: "i" } },
        { "name.en": { $regex: q, $options: "i" } },
        { "name.hi": { $regex: q, $options: "i" } },
        { accountNumber: { $regex: q, $options: "i" } },
      ],
    }).select("_id");

    const astroIds = matchingAstros.map((a) => a._id);

    filter.$or = [
      { bankName: { $regex: q, $options: "i" } },
      { ifscCode: { $regex: q, $options: "i" } },
      { accountNumber: { $regex: q, $options: "i" } },
      { accountHolderName: { $regex: q, $options: "i" } },
      ...(astroIds.length ? [{ astrologer: { $in: astroIds } }] : []),
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;

  const [rows, total] = await Promise.all([
    BankRequest.find(filter)
      .populate("astrologer", "name mobile email profileImage bankVerified")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    BankRequest.countDocuments(filter),
  ]);

  res.status(200).json({
    status: true,
    message: "Bank requests fetched successfully",
    pagination: {
      totalDocs: total,
      totalPages: Math.ceil(total / limitNum) || 1,
      currentPage: pageNum,
      limit: limitNum,
    },
    data: rows,
  });
});

/**
 * GET /api/admin/bank-requests/:id
 */
exports.getBankRequestDetail = catchAsync(async (req, res, next) => {
  const request = await BankRequest.findById(req.params.id)
    .populate(
      "astrologer",
      "name mobile email profileImage bankName ifscCode accountNumber accountHolderName bankVerified bankPassbookImage",
    )
    .lean();

  if (!request) return next(new AppError("Bank request not found", 404));

  res.status(200).json({
    status: true,
    message: "Bank request detail fetched",
    data: request,
  });
});

/**
 * PATCH /api/admin/bank-requests/:id/accept
 * Copy bank fields → Astrologer profile + notify
 */
exports.acceptBankRequest = catchAsync(async (req, res, next) => {
  const request = await BankRequest.findById(req.params.id).populate(
    "astrologer",
  );

  if (!request) return next(new AppError("Bank request not found", 404));

  if (request.status !== "pending") {
    return next(
      new AppError(`Request already ${request.status}`, 400),
    );
  }

  const astrologer = request.astrologer;
  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  // Update astrologer bank profile
  astrologer.bankName = request.bankName;
  astrologer.ifscCode = request.ifscCode;
  astrologer.accountNumber = request.accountNumber;
  astrologer.accountHolderName = request.accountHolderName;
  if (request.bankPassbookImage) {
    astrologer.bankPassbookImage = request.bankPassbookImage;
  }
  astrologer.bankVerified = true;
  await astrologer.save({ validateBeforeSave: false });

  // Update request
  request.status = "approved";
  request.updatedAt = new Date();
  await request.save();

  const title = "Bank Details Approved";
  const message =
    "Your bank account details have been verified and updated successfully.";

  // App notification
  try {
    await Notification.create({
      recipient: astrologer._id,
      recipientModel: "Astrologer",
      title,
      message,
      type: "bank_request_approved",
      referenceId: request._id,
      // referenceModel optional — add "BankRequest" to enum if needed
      metadata: {
        orderId: String(request._id),
      },
    });
  } catch (err) {
    console.error("acceptBankRequest notification error:", err.message);
  }

  // FCM
  if (astrologer.fcmToken && typeof chatNotificaion === "function") {
    try {
      await chatNotificaion(astrologer.fcmToken, title, message, {
        type: "bank_request_approved",
        bankRequestId: String(request._id),
        status: "approved",
      });
    } catch (err) {
      console.error("acceptBankRequest FCM error:", err.message);
    }
  }

  res.status(200).json({
    status: true,
    message: "Bank request approved. Astrologer profile updated.",
    data: {
      request,
      astrologer: {
        _id: astrologer._id,
        bankName: astrologer.bankName,
        ifscCode: astrologer.ifscCode,
        accountNumber: astrologer.accountNumber,
        accountHolderName: astrologer.accountHolderName,
        bankVerified: astrologer.bankVerified,
      },
    },
  });
});

/**
 * PATCH /api/admin/bank-requests/:id/reject
 * Body: { reason?: string }
 */
exports.rejectBankRequest = catchAsync(async (req, res, next) => {
  const { reason = "" } = req.body || {};

  const request = await BankRequest.findById(req.params.id).populate(
    "astrologer",
  );

  if (!request) return next(new AppError("Bank request not found", 404));

  if (request.status !== "pending") {
    return next(
      new AppError(`Request already ${request.status}`, 400),
    );
  }

  request.status = "rejected";
  request.updatedAt = new Date();
  // optional field — add to schema if you want to store it
  if (reason) request.rejectionReason = String(reason).trim();
  await request.save();

  const astrologer = request.astrologer;
  const title = "Bank Details Rejected";
  const message = reason?.trim()
    ? `Your bank update request was rejected. Reason: ${reason.trim()}`
    : "Your bank update request was rejected. Please resubmit with correct details.";

  if (astrologer) {
    try {
      await Notification.create({
        recipient: astrologer._id,
        recipientModel: "Astrologer",
        title,
        message,
        type: "bank_request_rejected",
        referenceId: request._id,
        metadata: {
          orderId: String(request._id),
        },
      });
    } catch (err) {
      console.error("rejectBankRequest notification error:", err.message);
    }

    if (astrologer.fcmToken && typeof chatNotificaion === "function") {
      try {
        await chatNotificaion(astrologer.fcmToken, title, message, {
          type: "bank_request_rejected",
          bankRequestId: String(request._id),
          status: "rejected",
          reason: String(reason || ""),
        });
      } catch (err) {
        console.error("rejectBankRequest FCM error:", err.message);
      }
    }
  }

  res.status(200).json({
    status: true,
    message: "Bank request rejected. Astrologer notified.",
    data: request,
  });
});