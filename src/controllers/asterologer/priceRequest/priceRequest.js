// controllers/consultPriceRequestController.js
const Astrologer = require("../../../models/asteroLogerSchema");
const ConsultPriceRequest = require("../../../models/consultPriceRequest");
const AssignPoojaAstrologer = require("../../../models/assignPoojaAstrologer");
const AssignVastuAstrologer = require("../../../models/assignVastuAstrologer");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ── Allowed changeType map for FIXED mode ──
const ALLOWED_FIXED = {
  consult: ["chat", "voice", "video", "whatsappChat"],
  sessionConsult: ["chat", "voice", "video"],
  writtenReport: ["price"],
  pooja: ["requestOnlinePrice", "requestOfflinePrice"],
  vastu: ["requestOnlinePrice", "requestOfflinePrice"],
};

// ── Allowed changeType map for TIME-BASED mode ──
// Must match buckets in Astrologer.timeBasedPricing
const ALLOWED_TIME_BASED = {
  consult: ["chat", "chatFix", "voice", "voiceFix", "video", "videoFix"],
};

// Only these categories support timeBased
const TIME_BASED_CATEGORIES = ["consult"];

// ── Helpers ──
const isAdminUser = (user) => user?.role === "admin" || user?.role === "Admin";

const validateFixedChangeType = (category, changeType) => {
  if (!ALLOWED_FIXED[category]) return false;
  return ALLOWED_FIXED[category].includes(changeType);
};

const validateTimeBasedChangeType = (category, changeType) => {
  if (!ALLOWED_TIME_BASED[category]) return false;
  return ALLOWED_TIME_BASED[category].includes(changeType);
};

// HH:mm validation
const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const isValidTime = (t) => typeof t === "string" && TIME_REGEX.test(t);

const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

// [start, end) overlap — adjacent slots allowed
const slotsOverlap = (a, b) => {
  const aStart = toMinutes(a.startTime);
  const aEnd = toMinutes(a.endTime || "23:59");
  const bStart = toMinutes(b.startTime);
  const bEnd = toMinutes(b.endTime || "23:59");
  return aStart < bEnd && bStart < aEnd;
};

// ═══════════════════════════════════════════════════════════
// CREATE (Astrologer)
// ═══════════════════════════════════════════════════════════
exports.createPriceRequest = catchAsync(async (req, res, next) => {
  const {
    category,
    changeType,
    changeReason,
    changePrice,
    currentPrice,
    pooja,
    vastu,
    pricingMode = "fixed",
    requestType,
    slotIndex,
    timeSlot,
  } = req.body;

  const astrologerId = req.user._id;

  if (
    !category ||
    !changeType ||
    changePrice === undefined ||
    currentPrice === undefined
  ) {
    return next(
      new AppError(
        "category, changeType, changePrice and currentPrice are required",
        400,
      ),
    );
  }

  if (!["fixed", "timeBased"].includes(pricingMode)) {
    return next(
      new AppError('pricingMode must be "fixed" or "timeBased"', 400),
    );
  }

  // ─── FIXED mode validation ───
  if (pricingMode === "fixed") {
    if (!validateFixedChangeType(category, changeType)) {
      return next(
        new AppError(
          `Invalid changeType "${changeType}" for category "${category}". Allowed: ${(ALLOWED_FIXED[category] || []).join(", ")}`,
          400,
        ),
      );
    }

    if (category === "pooja" && !pooja) {
      return next(
        new AppError("pooja id is required for pooja price request", 400),
      );
    }
    if (category === "vastu" && !vastu) {
      return next(
        new AppError("vastu id is required for vastu price request", 400),
      );
    }
  }

  // ─── TIME-BASED mode validation ───
  if (pricingMode === "timeBased") {
    if (!TIME_BASED_CATEGORIES.includes(category)) {
      return next(
        new AppError(
          `Time-based pricing is only supported for: ${TIME_BASED_CATEGORIES.join(", ")}`,
          400,
        ),
      );
    }

    if (!validateTimeBasedChangeType(category, changeType)) {
      return next(
        new AppError(
          `Invalid time-based changeType "${changeType}". Allowed: ${(ALLOWED_TIME_BASED[category] || []).join(", ")}`,
          400,
        ),
      );
    }

    if (!["updateSlot", "addSlot", "removeSlot"].includes(requestType)) {
      return next(
        new AppError(
          'requestType is required and must be one of "updateSlot" | "addSlot" | "removeSlot" for timeBased pricing',
          400,
        ),
      );
    }

    if (requestType === "updateSlot" || requestType === "removeSlot") {
      if (slotIndex === undefined || slotIndex === null) {
        return next(
          new AppError(`slotIndex is required for ${requestType}`, 400),
        );
      }
      if (!Number.isInteger(Number(slotIndex)) || Number(slotIndex) < 0) {
        return next(
          new AppError("slotIndex must be a non-negative integer", 400),
        );
      }
    }

    if (requestType === "updateSlot" || requestType === "addSlot") {
      if (!timeSlot || typeof timeSlot !== "object") {
        return next(
          new AppError(`timeSlot object is required for ${requestType}`, 400),
        );
      }
      if (!isValidTime(timeSlot.startTime)) {
        return next(
          new AppError(
            "timeSlot.startTime must be in HH:mm format (00:00–23:59)",
            400,
          ),
        );
      }
      if (timeSlot.endTime && !isValidTime(timeSlot.endTime)) {
        return next(
          new AppError(
            "timeSlot.endTime must be in HH:mm format (00:00–23:59)",
            400,
          ),
        );
      }
      if (
        timeSlot.price === undefined ||
        timeSlot.price === null ||
        Number(timeSlot.price) < 0
      ) {
        return next(
          new AppError("timeSlot.price is required and must be >= 0", 400),
        );
      }
      if (timeSlot.endTime && timeSlot.startTime >= timeSlot.endTime) {
        return next(
          new AppError("timeSlot.startTime must be before endTime", 400),
        );
      }
    }
  }

  // ─── Duplicate pending check ───
  const dupQuery = {
    astrologer: astrologerId,
    category,
    changeType,
    pricingMode,
    status: "Pending",
  };
  if (category === "pooja") dupQuery.pooja = pooja;
  if (category === "vastu") dupQuery.vastu = vastu;
  if (pricingMode === "timeBased") {
    dupQuery.requestType = requestType;
    dupQuery.slotIndex = slotIndex !== undefined ? Number(slotIndex) : null;
  }

  const existingPending = await ConsultPriceRequest.findOne(dupQuery);
  if (existingPending) {
    return next(
      new AppError(
        "A pending request already exists for this price type. Wait for admin review or delete previous request.",
        400,
      ),
    );
  }

  // ─── Resolve assign refs (pooja / vastu) ───
  let assignPoojaId = null;
  let assignVastuId = null;

  if (category === "pooja") {
    const assign = await AssignPoojaAstrologer.findOne({
      astrologer: astrologerId,
      pooja,
    });
    if (!assign) {
      return next(new AppError("This pooja is not assigned to you", 404));
    }
    assignPoojaId = assign._id;
  }

  if (category === "vastu") {
    const assign = await AssignVastuAstrologer.findOne({
      astrologer: astrologerId,
      vastu,
    });
    if (!assign) {
      return next(new AppError("This vastu is not assigned to you", 404));
    }
    assignVastuId = assign._id;
  }

  // ─── Time-based: cross-check against current Astrologer slots ───
  if (pricingMode === "timeBased") {
    const astrologerDoc =
      await Astrologer.findById(astrologerId).select("timeBasedPricing");
    if (!astrologerDoc) {
      return next(new AppError("Astrologer not found", 404));
    }

    const bucket = astrologerDoc.timeBasedPricing?.[changeType] || [];

    if (requestType === "updateSlot" || requestType === "removeSlot") {
      if (Number(slotIndex) >= bucket.length) {
        return next(
          new AppError(
            `slotIndex ${slotIndex} does not exist in timeBasedPricing.${changeType} (length: ${bucket.length})`,
            400,
          ),
        );
      }
    }

    if (requestType === "addSlot" || requestType === "updateSlot") {
      const candidate = {
        startTime: timeSlot.startTime,
        endTime: timeSlot.endTime || "23:59",
      };

      for (let i = 0; i < bucket.length; i++) {
        if (requestType === "updateSlot" && i === Number(slotIndex)) continue;

        const existing = bucket[i];
        const existingSlot = {
          startTime: existing.startTime,
          endTime: existing.endTime || "23:59",
        };

        if (slotsOverlap(candidate, existingSlot)) {
          return next(
            new AppError(
              `Time slot overlaps with existing slot at index ${i} (${existingSlot.startTime}–${existingSlot.endTime})`,
              400,
            ),
          );
        }
      }
    }
  }

  // ─── Build request doc ───
  const requestData = {
    astrologer: astrologerId,
    category,
    changeType,
    pricingMode,
    changeReason: changeReason || "",
    changePrice: Number(changePrice),
    currentPrice: Number(currentPrice),
    pooja: category === "pooja" ? pooja : null,
    vastu: category === "vastu" ? vastu : null,
    assignPoojaId,
    assignVastuId,
    status: "Pending",
  };

  if (pricingMode === "timeBased") {
    requestData.requestType = requestType;
    requestData.slotIndex =
      requestType === "addSlot" ? null : Number(slotIndex);
    requestData.timeSlot = {
      startTime: timeSlot.startTime,
      endTime: timeSlot.endTime || null,
      price: Number(timeSlot.price),
    };
  }

  const request = await ConsultPriceRequest.create(requestData);

  res.status(201).json({
    status: true,
    message: "Price change request created successfully",
    data: request,
  });
});

// ═══════════════════════════════════════════════════════════
// LIST (Astrologer self OR Admin with filters)
// ═══════════════════════════════════════════════════════════
exports.getAllPriceRequests = catchAsync(async (req, res) => {
  const {
    status,
    category,
    changeType,
    pricingMode,
    requestType,
    astrologer,
    page: currentPage = 1,
    limit: currentLimit = 10,
    lang = "en",
  } = req.query;

  const query = {};

  if (isAdminUser(req.user)) {
    if (astrologer) query.astrologer = astrologer;
  } else {
    query.astrologer = req.user._id;
  }

  if (status) query.status = status;
  if (category) query.category = category;
  if (changeType) query.changeType = changeType;
  if (pricingMode) query.pricingMode = pricingMode;
  if (requestType) query.requestType = requestType;

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ConsultPriceRequest,
    null,
    query,
  );

  const requests = await ConsultPriceRequest.find(query)
    .populate("astrologer", "name displayName email mobile profileImage")
    .populate("pooja", "name")
    .populate("vastu", "name")
    .populate("reviewedBy", "name email")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const data = requests.map((r) => {
    const obj = r.toObject();

    if (obj.astrologer) {
      obj.astrologer = {
        ...obj.astrologer,
        name: getLocalizedValue(r.astrologer?.name, preferredLang) || "",
        displayName:
          getLocalizedValue(r.astrologer?.displayName, preferredLang) || "",
      };
    }
    if (obj.pooja) {
      obj.pooja = {
        ...obj.pooja,
        name: getLocalizedValue(r.pooja?.name, preferredLang) || "",
      };
    }
    if (obj.vastu) {
      obj.vastu = {
        ...obj.vastu,
        name: getLocalizedValue(r.vastu?.name, preferredLang) || "",
      };
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    message: "Price change requests fetched successfully",
    data,
  });
});

// ═══════════════════════════════════════════════════════════
// GET ONE
// ═══════════════════════════════════════════════════════════
exports.getPriceRequest = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const request = await ConsultPriceRequest.findById(req.params.id)
    .populate("astrologer", "name displayName email mobile profileImage")
    .populate("pooja", "name")
    .populate("vastu", "name")
    .populate("reviewedBy", "name email");

  if (!request) {
    return next(new AppError("Price change request not found", 404));
  }

  if (
    !isAdminUser(req.user) &&
    String(request.astrologer._id) !== String(req.user._id)
  ) {
    return next(new AppError("Unauthorized", 403));
  }

  const obj = request.toObject();
  const preferredLang = lang || "en";

  if (obj.astrologer) {
    obj.astrologer = {
      ...obj.astrologer,
      name: getLocalizedValue(request.astrologer?.name, preferredLang) || "",
      displayName:
        getLocalizedValue(request.astrologer?.displayName, preferredLang) || "",
    };
  }

  res.status(200).json({
    status: true,
    message: "Price change request fetched successfully",
    data: obj,
  });
});

// ═══════════════════════════════════════════════════════════
// UPDATE / APPROVE / REJECT
// ═══════════════════════════════════════════════════════════
exports.updatePriceRequest = catchAsync(async (req, res, next) => {
  const { changeReason, changePrice, status, adminRemark } = req.body;
  const isAdmin = isAdminUser(req.user);

  const request = await ConsultPriceRequest.findById(req.params.id);
  if (!request) {
    return next(new AppError("Price change request not found", 404));
  }

  if (request.status !== "Pending") {
    return next(
      new AppError(
        "This price request has already been processed (Approved/Rejected)",
        403,
      ),
    );
  }

  if (!isAdmin && String(request.astrologer) !== String(req.user._id)) {
    return next(new AppError("Unauthorized", 403));
  }

  const allowedUpdates = {};

  if (changeReason !== undefined) allowedUpdates.changeReason = changeReason;
  if (changePrice !== undefined)
    allowedUpdates.changePrice = Number(changePrice);

  let newStatus = request.status;
  if (status && ["Approved", "Rejected"].includes(status)) {
    if (!isAdmin) {
      return next(new AppError("Only admin can approve/reject requests", 403));
    }
    newStatus = status;
    allowedUpdates.status = status;
    allowedUpdates.reviewedBy = req.user._id;
    allowedUpdates.reviewedAt = new Date();
    if (adminRemark !== undefined) allowedUpdates.adminRemark = adminRemark;
  }

  // ── Apply price on Approve ──
  if (newStatus === "Approved") {
    const finalPrice =
      allowedUpdates.changePrice !== undefined
        ? allowedUpdates.changePrice
        : request.changePrice;

    const appliedPath = await applyApprovedPrice(request, finalPrice);
    allowedUpdates.appliedFieldPath = appliedPath;
  }

  const updatedRequest = await ConsultPriceRequest.findByIdAndUpdate(
    req.params.id,
    allowedUpdates,
    { new: true, runValidators: true },
  )
    .populate("astrologer", "name displayName email mobile")
    .populate("pooja", "name")
    .populate("vastu", "name")
    .populate("reviewedBy", "name email");

  res.status(200).json({
    status: true,
    message:
      newStatus === "Approved"
        ? "Price request approved and applied successfully"
        : newStatus === "Rejected"
          ? "Price request rejected successfully"
          : "Price request updated successfully",
    data: updatedRequest,
  });
});

// ═══════════════════════════════════════════════════════════
// Dispatcher — hard separation between fixed and timeBased
// ═══════════════════════════════════════════════════════════
async function applyApprovedPrice(request, finalPrice) {
  const pricingMode = request.pricingMode || "fixed";

  if (pricingMode === "timeBased") {
    return applyTimeBasedPrice(request, finalPrice);
  }

  if (pricingMode === "fixed") {
    return applyFixedPrice(request, finalPrice);
  }

  throw new AppError(`Unknown pricingMode: ${pricingMode}`, 400);
}

// ═══════════════════════════════════════════════════════════
// TIME-BASED apply — NEVER touches pricing.* / sessionConsultPricing.*
// ═══════════════════════════════════════════════════════════
async function applyTimeBasedPrice(request, finalPrice) {
  const { category, changeType, astrologer, requestType, slotIndex, timeSlot } =
    request;

  if (category !== "consult") {
    throw new AppError(
      `Time-based pricing not supported for category "${category}"`,
      400,
    );
  }

  const astro = await Astrologer.findById(astrologer);
  if (!astro) throw new AppError("Astrologer not found", 404);

  if (!astro.timeBasedPricing) astro.timeBasedPricing = {};
  if (!Array.isArray(astro.timeBasedPricing[changeType])) {
    astro.timeBasedPricing[changeType] = [];
  }
  const bucket = astro.timeBasedPricing[changeType];

  // Approved price overrides the astrologer's requested price
  const effectiveSlot = {
    startTime: timeSlot?.startTime,
    endTime: timeSlot?.endTime || undefined,
    price: finalPrice,
  };

  if (requestType === "addSlot") {
    if (!effectiveSlot.startTime) {
      throw new AppError("Cannot add slot: startTime missing", 400);
    }

    const candidate = {
      startTime: effectiveSlot.startTime,
      endTime: effectiveSlot.endTime || "23:59",
    };
    for (let i = 0; i < bucket.length; i++) {
      const ex = bucket[i];
      const existingSlot = {
        startTime: ex.startTime,
        endTime: ex.endTime || "23:59",
      };
      if (slotsOverlap(candidate, existingSlot)) {
        throw new AppError(
          `Approved slot overlaps with existing slot at index ${i}`,
          400,
        );
      }
    }

    bucket.push(effectiveSlot);
    const newIdx = bucket.length - 1;
    astro.markModified("timeBasedPricing");
    await astro.save();
    return `timeBasedPricing.${changeType}[${newIdx}]`;
  }

  if (requestType === "updateSlot") {
    if (slotIndex === null || slotIndex === undefined || !bucket[slotIndex]) {
      throw new AppError(
        `Slot at index ${slotIndex} no longer exists in timeBasedPricing.${changeType}`,
        400,
      );
    }

    if (effectiveSlot.startTime) {
      const candidate = {
        startTime: effectiveSlot.startTime,
        endTime: effectiveSlot.endTime || "23:59",
      };
      for (let i = 0; i < bucket.length; i++) {
        if (i === Number(slotIndex)) continue;
        const ex = bucket[i];
        const existingSlot = {
          startTime: ex.startTime,
          endTime: ex.endTime || "23:59",
        };
        if (slotsOverlap(candidate, existingSlot)) {
          throw new AppError(
            `Approved update overlaps with existing slot at index ${i}`,
            400,
          );
        }
      }
    }

    const existingSlotObj =
      bucket[slotIndex]?.toObject?.() ?? bucket[slotIndex];
    bucket[slotIndex] = { ...existingSlotObj, ...effectiveSlot };
    astro.markModified("timeBasedPricing");
    await astro.save();
    return `timeBasedPricing.${changeType}[${slotIndex}]`;
  }

  if (requestType === "removeSlot") {
    if (slotIndex === null || slotIndex === undefined || !bucket[slotIndex]) {
      throw new AppError(
        `Slot at index ${slotIndex} no longer exists in timeBasedPricing.${changeType}`,
        400,
      );
    }
    const removed = bucket.splice(slotIndex, 1);
    astro.markModified("timeBasedPricing");
    await astro.save();
    return `timeBasedPricing.${changeType}[${slotIndex}] (removed: ${removed[0]?.startTime || "?"}–${removed[0]?.endTime || "?"})`;
  }

  throw new AppError(`Unsupported timeBased requestType: ${requestType}`, 400);
}

// ═══════════════════════════════════════════════════════════
// FIXED apply — ONLY touches pricing.*, sessionConsultPricing.*,
// writtenReportPricing, AssignPoojaAstrologer, AssignVastuAstrologer.
// NEVER touches timeBasedPricing.
// ═══════════════════════════════════════════════════════════
async function applyFixedPrice(request, finalPrice) {
  const { category, changeType, astrologer, pooja, vastu } = request;

  // Defensive guard: fixed path must never receive a timeBased request
  if (request.pricingMode && request.pricingMode !== "fixed") {
    throw new AppError(
      "applyFixedPrice called with non-fixed pricingMode",
      500,
    );
  }

  // 1) consult → pricing.*
  if (category === "consult") {
    const fieldMap = {
      chat: ["pricing.chat", "pricing.chatFix"],
      voice: ["pricing.voice", "pricing.voiceFix"],
      video: ["pricing.video", "pricing.videoFix"],
      whatsappChat: ["pricing.whatsappChat", "pricing.whatsappChatFix"],
    };
    const fields = fieldMap[changeType];
    if (!fields) {
      throw new AppError(`Invalid consult changeType: ${changeType}`, 400);
    }

    const $set = {};
    fields.forEach((f) => {
      $set[f] = finalPrice;
    });

    // Guard: no timeBasedPricing key may leak into $set
    Object.keys($set).forEach((k) => {
      if (k.startsWith("timeBasedPricing")) {
        throw new AppError(
          "BUG: fixed path attempted to modify timeBasedPricing",
          500,
        );
      }
    });

    await Astrologer.findByIdAndUpdate(astrologer, { $set });
    return fields[0];
  }

  // 2) sessionConsult → sessionConsultPricing.*
  if (category === "sessionConsult") {
    const fieldMap = {
      chat: ["sessionConsultPricing.chat", "sessionConsultPricing.chatFix"],
      voice: ["sessionConsultPricing.voice", "sessionConsultPricing.voiceFix"],
      video: ["sessionConsultPricing.video", "sessionConsultPricing.videoFix"],
    };
    const fields = fieldMap[changeType];
    if (!fields) {
      throw new AppError(
        `Invalid sessionConsult changeType: ${changeType}`,
        400,
      );
    }

    const $set = {};
    fields.forEach((f) => {
      $set[f] = finalPrice;
    });

    Object.keys($set).forEach((k) => {
      if (k.startsWith("timeBasedPricing")) {
        throw new AppError(
          "BUG: fixed path attempted to modify timeBasedPricing",
          500,
        );
      }
    });

    await Astrologer.findByIdAndUpdate(astrologer, { $set });
    return fields[0];
  }

  // 3) writtenReport
  if (category === "writtenReport") {
    await Astrologer.findByIdAndUpdate(astrologer, {
      $set: { writtenReportPricing: finalPrice },
    });
    return "writtenReportPricing";
  }

  // 4) pooja assign
  if (category === "pooja") {
    const allowed = ["requestOnlinePrice", "requestOfflinePrice"];
    if (!allowed.includes(changeType)) {
      throw new AppError(`Invalid pooja changeType: ${changeType}`, 400);
    }

    const updated = await AssignPoojaAstrologer.findOneAndUpdate(
      { astrologer, pooja },
      { $set: { [changeType]: finalPrice } },
      { new: true },
    );
    if (!updated) throw new AppError("AssignPoojaAstrologer not found", 404);
    return `assignPooja.${changeType}`;
  }

  // 5) vastu assign
  if (category === "vastu") {
    const allowed = ["requestOnlinePrice", "requestOfflinePrice"];
    if (!allowed.includes(changeType)) {
      throw new AppError(`Invalid vastu changeType: ${changeType}`, 400);
    }

    const updated = await AssignVastuAstrologer.findOneAndUpdate(
      { astrologer, vastu },
      { $set: { [changeType]: finalPrice } },
      { new: true },
    );
    if (!updated) throw new AppError("AssignVastuAstrologer not found", 404);
    return `assignVastu.${changeType}`;
  }

  throw new AppError(`Unsupported category: ${category}`, 400);
}
// ═══════════════════════════════════════════════════════════
// DELETE (only Pending)
// ═══════════════════════════════════════════════════════════
exports.deletePriceRequest = catchAsync(async (req, res, next) => {
  const request = await ConsultPriceRequest.findById(req.params.id);

  if (!request) {
    return next(new AppError("Price change request not found", 404));
  }

  const isAdmin = req.user?.role === "admin" || req.user?.role === "Admin";
  if (!isAdmin && String(request.astrologer) !== String(req.user._id)) {
    return next(new AppError("Unauthorized", 403));
  }

  if (request.status !== "Pending") {
    return next(new AppError("Can only delete Pending requests", 403));
  }

  await ConsultPriceRequest.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Price change request deleted successfully",
    data: null,
  });
});

// ====================== UPDATE ASTROLOGER SERVICES ======================

exports.updateOwnServices = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;

  const {
    // Service toggles
    chat,
    voice,
    video,
    whatsappConsult,

    // Role services
    isAstrologer,
    isVastuConsultant,
    isPurohit,

    // Pricing
    chatPrice,
    chatFixPrice,
    voicePrice,
    voiceFixPrice,
    videoPrice,
    videoFixPrice,
  } = req.body;

  const astrologer = await Astrologer.findById(astrologerId);

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  const updateData = {};

  // ─── Service Toggle ───
  if (chat !== undefined)
    updateData["services.chat"] = chat === true || chat === "true";

  if (voice !== undefined)
    updateData["services.voice"] = voice === true || voice === "true";

  if (video !== undefined)
    updateData["services.video"] = video === true || video === "true";

  if (whatsappConsult !== undefined)
    updateData["services.whatsappConsult"] =
      whatsappConsult === true || whatsappConsult === "true";

  // ─── Role Services Toggle ───
  if (isAstrologer !== undefined)
    updateData.isAstrologer = isAstrologer === true || isAstrologer === "true";

  if (isVastuConsultant !== undefined)
    updateData.isVastuConsultant =
      isVastuConsultant === true || isVastuConsultant === "true";

  if (isPurohit !== undefined)
    updateData.isPurohit = isPurohit === true || isPurohit === "true";

  // ─── Pricing ───
  const pricingFields = {
    chatPrice: "pricing.chat",
    chatFixPrice: "pricing.chatFix",
    voicePrice: "pricing.voice",
    voiceFixPrice: "pricing.voiceFix",
    videoPrice: "pricing.video",
    videoFixPrice: "pricing.videoFix",
  };

  for (const [key, dbField] of Object.entries(pricingFields)) {
    if (req.body[key] !== undefined) {
      const val = Number(req.body[key]);

      if (!Number.isFinite(val) || val < 0) {
        return next(new AppError(`Invalid ${key}`, 400));
      }

      updateData[dbField] = val;
    }
  }

  // ─── Empty Update Check ───
  if (Object.keys(updateData).length === 0) {
    return next(new AppError("No fields provided to update", 400));
  }

  const updated = await Astrologer.findByIdAndUpdate(
    astrologerId,
    { $set: updateData },
    { new: true, runValidators: true },
  ).select("name services pricing isAstrologer isVastuConsultant isPurohit");

  res.status(200).json({
    status: true,
    message: "Services and pricing updated successfully",
    data: {
      astrologerId: updated._id,
      services: updated.services,
      pricing: updated.pricing,
      isAstrologer: updated.isAstrologer,
      isVastuConsultant: updated.isVastuConsultant,
      isPurohit: updated.isPurohit,
    },
  });
});
