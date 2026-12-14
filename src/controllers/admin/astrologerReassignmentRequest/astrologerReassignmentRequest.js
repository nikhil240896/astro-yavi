const moment = require("moment-timezone");
const mongoose = require("mongoose");
const AstrologerReassignmentRequest = require("../../../models/astrologerReassignmentRequest");
const PoojaTransaction = require("../../../models/poojaTransaction");
const Pooja = require("../../../models/pooja");
const Astrologer = require("../../../models/asteroLogerSchema");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


// ─── Get All Astrologer Reassignment Requests ───────────────────────────────
exports.getAllAstrologerReassignmentRequests = catchAsync(async (req, res) => {
  const {
    search,
    astrologer,
    page: currentPage,
    limit: currentLimit,
    status,
    lang = "en",
  } = req.query;

  let query = {};

  if (astrologer) {
    query.astrologer = astrologer;
  }

  if (status) {
    query.status = status;
  }

  // Optional: search by related fields if needed later
  // (currently no direct searchable fields on the request itself)

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    AstrologerReassignmentRequest,
    null,
    query,
  );

  const requests = await AstrologerReassignmentRequest.find(query)
    .populate({
      path: "poojaTransaction",
      populate: [
        { path: "pooja", select: "name shortDescription image" },
        { path: "user", select: "name mobile profileImage" },
        { path: "astrologer", select: "name displayName profileImage" },
      ],
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = requests.map((request) => {
    const obj = request.toObject();

    if (obj.poojaTransaction?.pooja) {
      obj.poojaTransaction.pooja.name =
        getLocalizedValue(request.poojaTransaction.pooja.name, preferredLang) ||
        "";
      obj.poojaTransaction.pooja.shortDescription =
        getLocalizedValue(
          request.poojaTransaction.pooja.shortDescription,
          preferredLang,
        ) || "";
    }

    if (obj.poojaTransaction?.user) {
      obj.poojaTransaction.user.name =
        getLocalizedValue(request.poojaTransaction.user.name, preferredLang) ||
        "";
    }

    if (obj.poojaTransaction?.astrologer) {
      obj.poojaTransaction.astrologer.name =
        getLocalizedValue(
          request.poojaTransaction.astrologer.name,
          preferredLang,
        ) || "";
      obj.poojaTransaction.astrologer.displayName =
        getLocalizedValue(
          request.poojaTransaction.astrologer.displayName,
          preferredLang,
        ) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Astrologer reassignment requests fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ─── Get Single Astrologer Reassignment Request ─────────────────────────────
exports.getAstrologerReassignmentRequest = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const request = await AstrologerReassignmentRequest.findById(req.params.id).populate({
    path: "poojaTransaction",
    populate: [
      { path: "pooja", select: "name shortDescription image" },
      { path: "user", select: "name mobile profileImage" },
      { path: "astrologer", select: "name displayName profileImage" },
    ],
  });

  if (!request) {
    return next(new AppError("Astrologer reassignment request not found", 404));
  }

  const obj = request.toObject();
  const preferredLang = lang || "en";

  if (obj.poojaTransaction?.pooja) {
    obj.poojaTransaction.pooja.name =
      getLocalizedValue(request.poojaTransaction.pooja.name, preferredLang) || "";
    obj.poojaTransaction.pooja.shortDescription =
      getLocalizedValue(
        request.poojaTransaction.pooja.shortDescription,
        preferredLang,
      ) || "";
  }

  if (obj.poojaTransaction?.user) {
    obj.poojaTransaction.user.name =
      getLocalizedValue(request.poojaTransaction.user.name, preferredLang) || "";
  }

  if (obj.poojaTransaction?.astrologer) {
    obj.poojaTransaction.astrologer.name =
      getLocalizedValue(request.poojaTransaction.astrologer.name, preferredLang) ||
      "";
    obj.poojaTransaction.astrologer.displayName =
      getLocalizedValue(
        request.poojaTransaction.astrologer.displayName,
        preferredLang,
      ) || "";
  }

  res.status(200).json({
    status: true,
    message: "Astrologer reassignment request fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


// ─── Update Astrologer Reassignment Request (Admin) ─────────────────────────
exports.updateAstrologerReassignmentRequest = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { astrologer: newAstrologerId, status } = req.body;

  // Validate status
  if (!status || !["approved", "rejected"].includes(status)) {
    return next(
      new AppError("status must be either 'approved' or 'rejected'", 400),
    );
  }

  // Find reassignment request
  const request = await AstrologerReassignmentRequest.findById(id);

  if (!request) {
    return next(
      new AppError("Astrologer reassignment request not found", 404),
    );
  }

  if (request.status !== "pending") {
    return next(
      new AppError(
        `This request is already ${request.status}. Cannot update.`,
        400,
      ),
    );
  }

  // Find related transaction
  const txn = await PoojaTransaction.findById(request.poojaTransaction);

  if (!txn) {
    return next(
      new AppError("Related pooja transaction not found", 404),
    );
  }

  // ───────────── APPROVED ─────────────
  if (status === "approved") {
    if (!newAstrologerId) {
      return next(
        new AppError(
          "astrologer id is required when approving the request",
          400,
        ),
      );
    }

    if (!mongoose.Types.ObjectId.isValid(newAstrologerId)) {
      return next(new AppError("Invalid astrologer id", 400));
    }

    const newAstrologer = await Astrologer.findById(newAstrologerId);

    if (!newAstrologer) {
      return next(new AppError("New astrologer not found", 404));
    }

    // Update Pooja Transaction
    txn.previousAstrologer = txn.astrologer;
    txn.astrologer = newAstrologerId;

    txn.poojaDate = request.poojaDate;
    txn.startTime = request.poojaStartTime;
    txn.endTime = request.poojaEndTime;

    // Update timeline
    txn.timeline.push({
      action: "astrologer_reassigned",
      by: "admin",
      note: "Astrologer reassigned and pooja schedule updated",
      meta: {
        previousAstrologer: txn.previousAstrologer,
        newAstrologer: newAstrologerId,
        poojaDate: request.poojaDate,
        startTime: request.poojaStartTime,
        endTime: request.poojaEndTime,
      },
    });

    await txn.save();

    // Update reassignment request
    request.status = "approved";
    request.astrologer = newAstrologerId;

    await request.save();
  }

  // ───────────── REJECTED ─────────────
  if (status === "rejected") {
    request.status = "rejected";
    await request.save();
  }

  // ───────────── POPULATE & RETURN ─────────────
  const populated = await AstrologerReassignmentRequest.findById(request._id)
    .populate({
      path: "poojaTransaction",
      populate: [
        { path: "pooja", select: "name shortDescription image" },
        { path: "user", select: "name mobile profileImage" },
        { path: "astrologer", select: "name displayName profileImage" },
      ],
    })
    .populate({
      path: "astrologer",
      select: "name displayName profileImage",
    });

  const obj = populated.toObject();
  const preferredLang = req.query.lang || "en";

  if (obj.poojaTransaction?.pooja) {
    obj.poojaTransaction.pooja.name =
      getLocalizedValue(
        populated.poojaTransaction.pooja.name,
        preferredLang,
      ) || "";

    obj.poojaTransaction.pooja.shortDescription =
      getLocalizedValue(
        populated.poojaTransaction.pooja.shortDescription,
        preferredLang,
      ) || "";
  }

  if (obj.poojaTransaction?.user) {
    obj.poojaTransaction.user.name =
      getLocalizedValue(
        populated.poojaTransaction.user.name,
        preferredLang,
      ) || "";
  }

  if (obj.poojaTransaction?.astrologer) {
    obj.poojaTransaction.astrologer.name =
      getLocalizedValue(
        populated.poojaTransaction.astrologer.name,
        preferredLang,
      ) || "";

    obj.poojaTransaction.astrologer.displayName =
      getLocalizedValue(
        populated.poojaTransaction.astrologer.displayName,
        preferredLang,
      ) || "";
  }

  if (obj.astrologer) {
    obj.astrologer.name =
      getLocalizedValue(populated.astrologer.name, preferredLang) || "";

    obj.astrologer.displayName =
      getLocalizedValue(
        populated.astrologer.displayName,
        preferredLang,
      ) || "";
  }

  return res.status(200).json({
    status: true,
    message:
      status === "approved"
        ? "Astrologer reassigned and pooja schedule updated successfully"
        : "Reassignment request rejected successfully",
    data: obj,
  });
},
);
