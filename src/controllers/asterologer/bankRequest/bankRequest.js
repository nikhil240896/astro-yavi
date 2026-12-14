const BankRequest = require("../../../models/bankRequest"); // path adjust
const Astrologer = require("../../../models/asteroLogerSchema");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");

/**
 * POST /api/asterologer/bank-request
 * Astrologer submits bank update request
 * multipart: bankName, ifscCode, accountNumber, accountHolderName, bankPassbookImage?
 */
exports.createBankRequest = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { bankName, ifscCode, accountNumber, accountHolderName } = req.body;

  if (!bankName?.trim()) {
    return next(new AppError("Bank name is required", 400));
  }
  if (!ifscCode?.trim()) {
    return next(new AppError("IFSC code is required", 400));
  }
  if (!accountNumber?.trim()) {
    return next(new AppError("Account number is required", 400));
  }
  if (!accountHolderName?.trim()) {
    return next(new AppError("Account holder name is required", 400));
  }

  // Optional: block if already a pending request
  const pending = await BankRequest.findOne({
    astrologer: astrologerId,
    status: "pending",
  });
  if (pending) {
    return next(
      new AppError(
        "You already have a pending bank update request. Wait for approval or rejection.",
        400,
      ),
    );
  }

  const data = {
    astrologer: astrologerId,
    bankName: String(bankName).trim(),
    ifscCode: String(ifscCode).trim().toUpperCase(),
    accountNumber: String(accountNumber).trim(),
    accountHolderName: String(accountHolderName).trim(),
    status: "pending",
  };

  let uploadedUrl = "";
  if (req.uploadedFiles?.bankPassbookImage?.[0]?.cdnUrl) {
    uploadedUrl = req.uploadedFiles.bankPassbookImage[0].cdnUrl;
    data.bankPassbookImage = uploadedUrl;
  }

  try {
    const request = await BankRequest.create(data);

    res.status(201).json({
      status: true,
      message: "Bank update request submitted successfully",
      data: request,
    });
  } catch (err) {
    if (uploadedUrl) {
      await deleteOldFiles(uploadedUrl).catch(() => {});
    }
    return next(err);
  }
});

/**
 * GET /api/asterologer/bank-request
 * List my bank requests
 * Query: status=pending|approved|rejected, page, limit
 */
exports.getMyBankRequests = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { status, page = 1, limit = 10 } = req.query;

  const filter = { astrologer: astrologerId };
  if (status) {
    if (!["pending", "approved", "rejected"].includes(status)) {
      return next(new AppError("Invalid status", 400));
    }
    filter.status = status;
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 10));
  const skip = (pageNum - 1) * limitNum;

  const [rows, total] = await Promise.all([
    BankRequest.find(filter)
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
 * GET /api/asterologer/bank-request/:id
 * Single request detail (own only)
 */
exports.getMyBankRequestDetail = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { id } = req.params;

  const request = await BankRequest.findOne({
    _id: id,
    astrologer: astrologerId,
  }).lean();

  if (!request) {
    return next(new AppError("Bank request not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Bank request detail fetched successfully",
    data: request,
  });
});