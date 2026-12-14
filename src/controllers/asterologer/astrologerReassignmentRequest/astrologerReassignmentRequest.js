const moment = require("moment-timezone");
const AstrologerReassignmentRequest = require("../../../models/astrologerReassignmentRequest");
const PoojaTransaction = require("../../../models/poojaTransaction");
const Pooja = require("../../../models/pooja");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");
const { chatNotificaion } = require("../../firebaseNotification/chatNotification");


// ─── Create Astrologer Reassignment Request (Astrologer Side) ───────────────
exports.createAstrologerReassignmentRequest = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { poojaTransaction, poojaDate, poojaStartTime, poojaEndTime } = req.body;

  if (!poojaTransaction) {
    return next(new AppError("poojaTransaction is required", 400));
  }

  if (!poojaDate) {
    return next(new AppError("poojaDate is required", 400));
  }

  if (!poojaStartTime) {
    return next(new AppError("poojaStartTime is required", 400));
  }

  if (!poojaEndTime) {
    return next(new AppError("poojaEndTime is required", 400));
  }

  const txn = await PoojaTransaction.findById(poojaTransaction);
  if (!txn) {
    return next(new AppError("Pooja transaction not found", 404));
  }

  // Verify ki yeh transaction isi logged-in astrologer ko assigned hai
  if (!txn.astrologer || String(txn.astrologer) !== String(astrologerId)) {
    return next(
      new AppError(
        "You are not authorized to request reassignment for this transaction",
        403,
      ),
    );
  }

  // Check agar is transaction ke liye pehle se pending request exist karti hai
  const existingPending = await AstrologerReassignmentRequest.findOne({
    poojaTransaction,
    status: "pending",
  });

  if (existingPending) {
    return next(
      new AppError(
        "A reassignment request is already pending for this transaction",
        400,
      ),
    );
  }

  const request = await AstrologerReassignmentRequest.create({
    poojaTransaction,
    astrologer: astrologerId,
    poojaDate,
    poojaStartTime,
    poojaEndTime,
    status: "pending",
  });

  const populated = await AstrologerReassignmentRequest.findById(
    request._id,
  ).populate({
    path: "poojaTransaction",
    populate: [
      { path: "pooja", select: "name shortDescription image" },
      { path: "user", select: "name mobile profileImage fcmToken" },
      { path: "astrologer", select: "name displayName profileImage" },
    ],
  });

  const obj = populated.toObject();

  if (obj.poojaTransaction?.pooja) {
    obj.poojaTransaction.pooja.name =
      getLocalizedValue(populated.poojaTransaction.pooja.name, "en") || "";
    obj.poojaTransaction.pooja.shortDescription =
      getLocalizedValue(
        populated.poojaTransaction.pooja.shortDescription,
        "en",
      ) || "";
  }
  if (obj.poojaTransaction?.user) {
    obj.poojaTransaction.user.name =
      getLocalizedValue(populated.poojaTransaction.user.name, "en") || "";
  }
  if (obj.poojaTransaction?.astrologer) {
    obj.poojaTransaction.astrologer.name =
      getLocalizedValue(populated.poojaTransaction.astrologer.name, "en") ||
      "";
    obj.poojaTransaction.astrologer.displayName =
      getLocalizedValue(
        populated.poojaTransaction.astrologer.displayName,
        "en",
      ) || "";
  }

  
  // Send notification to user after successful reassignment request
  try {

     const user = populated?.poojaTransaction?.user;

    if (user.fcmToken) {
      await chatNotificaion(
        user.fcmToken,
        "Pooja Reassignment Request",
        "Your astrologer has submitted a request to reassign your pooja. Please wait for admin approval.",
        {
          type: "pooja_reassignment_request",
          poojaTransactionId: String(txn._id),
          reassignmentRequestId: String(request._id),
        },
        3,
        "user",
        String(txn.user)
      );
    }
  } catch (error) {
    console.error(
      "Pooja reassignment notification failed:",
      error.message
    );
  }


  res.status(201).json({
    status: true,
    message: "Astrologer reassignment request created successfully",
    data: obj,
  });
},
);


// ─── Get All Astrologer Reassignment Requests ───────────────────────────────
exports.getAllAstrologerReassignmentRequests = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    status,
    lang = "en",
  } = req.query;

  const astrologerId = req.user._id;

  let query = { astrologer: astrologerId };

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