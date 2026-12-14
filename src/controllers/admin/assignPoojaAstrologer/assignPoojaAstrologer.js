const AssignPoojaAstrologer = require("../../../models/assignPoojaAstrologer");
const Astrologer = require("../../../models/asteroLogerSchema");
const Pooja = require("../../../models/pooja");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ====================== ASSIGN ASTROLOGER TO POOJA ======================
exports.assignAstrologerToPooja = catchAsync(async (req, res, next) => {
  const {
    poojaId,
    astrologerId,
    requestOnlinePrice = 0,
    requestOfflinePrice = 0,
    assignOnlinePrice = 0,
    assignOfflinePrice = 0,

    // Cancel charge fields
    cancelChargeType = "none",
    cancelFixedCharge = 0,
    cancelPercentage = 0,
    cancelSlabs = [],

    // Visibility
    status = true,
  } = req.body;

  if (!poojaId || !astrologerId) {
    return next(new AppError("Pooja ID and Astrologer ID are required", 400));
  }

  // Validate cancelChargeType
  const validCancelTypes = ["none", "fixed", "percentage", "both", "slab"];
  if (!validCancelTypes.includes(cancelChargeType)) {
    return next(
      new AppError(
        `Invalid cancelChargeType. Use: ${validCancelTypes.join(", ")}`,
        400,
      ),
    );
  }

  // Validate cancelSlabs if type is slab
  let parsedSlabs = [];
  if (cancelChargeType === "slab") {
    try {
      parsedSlabs = Array.isArray(cancelSlabs)
        ? cancelSlabs
        : typeof cancelSlabs === "string"
          ? JSON.parse(cancelSlabs)
          : [];
    } catch {
      return next(new AppError("Invalid cancelSlabs format. Send array of objects", 400));
    }

    // Validate each slab
    for (const slab of parsedSlabs) {
      if (slab.hoursBefore === undefined || isNaN(Number(slab.hoursBefore))) {
        return next(
          new AppError("Each cancelSlab must have a valid hoursBefore", 400),
        );
      }
    }

    // Sort slabs by hoursBefore DESC (tightest match pehle)
    parsedSlabs = parsedSlabs
      .map((s) => ({
        hoursBefore: Number(s.hoursBefore),
        fixedCharge: Number(s.fixedCharge) || 0,
        percentage: Number(s.percentage) || 0,
      }))
      .sort((a, b) => b.hoursBefore - a.hoursBefore);
  }

  // Check if already assigned
  const existing = await AssignPoojaAstrologer.findOne({
    pooja: poojaId,
    astrologer: astrologerId,
  });

  if (existing) {
    return next(
      new AppError("This Astrologer is already assigned to this Pooja", 400),
    );
  }

  const assignment = await AssignPoojaAstrologer.create({
    pooja: poojaId,
    astrologer: astrologerId,
    requestOnlinePrice: Number(requestOnlinePrice) || 0,
    requestOfflinePrice: Number(requestOfflinePrice) || 0,
    assignOnlinePrice: Number(assignOnlinePrice) || 0,
    assignOfflinePrice: Number(assignOfflinePrice) || 0,

    // Cancel charge
    cancelChargeType,
    cancelFixedCharge: Number(cancelFixedCharge) || 0,
    cancelPercentage: Number(cancelPercentage) || 0,
    cancelSlabs: cancelChargeType === "slab" ? parsedSlabs : [],

    // Visibility
    status: status === true || status === "true",
  });

  res.status(201).json({
    status: true,
    message: "Astrologer assigned to Pooja successfully",
    data: assignment,
  });
});
// ====================== ASSIGN MULTIPLE ASTROLOGERS TO POOJA ======================
// Body example:
// {
//   "poojaId": "...",
//   "astrologers": [
//     {
//       "astrologerId": "...",
//       "requestOnlinePrice": 3500,
//       "requestOfflinePrice": 4000,
//       "assignOnlinePrice": 3500,
//       "assignOfflinePrice": 4000
//     }
//   ]
// }
exports.assignMultipleAstrologersToPooja = catchAsync(async (req, res, next) => {
  const { poojaId, astrologers } = req.body;

  if (!poojaId || !Array.isArray(astrologers) || astrologers.length === 0) {
    return next(
      new AppError("Pooja ID and astrologers array are required", 400),
    );
  }

  console.log(astrologers,"dal")

  const astrologerIds = astrologers
    .map((a) => a.astrologerId || a.astrologer)
    .filter(Boolean);

  if (astrologerIds.length === 0) {
    return next(new AppError("No valid astrologer IDs provided", 400));
  }

  // Already assigned
  const existingAssignments = await AssignPoojaAstrologer.find({
    pooja: poojaId,
    astrologer: { $in: astrologerIds },
  }).select("astrologer");

  const alreadyAssignedIds = existingAssignments.map((a) =>
    a.astrologer.toString(),
  );

  // Prepare only new ones
  const newAssignments = [];

  for (const item of astrologers) {
    const astroId = item.astrologerId || item.astrologer;
    if (!astroId) continue;

    if (alreadyAssignedIds.includes(astroId.toString())) continue;

    newAssignments.push({
      pooja: poojaId,
      astrologer: astroId,
      requestOnlinePrice: Number(item.requestOnlinePrice) || 0,
      requestOfflinePrice: Number(item.requestOfflinePrice) || 0,
      assignOnlinePrice: Number(item.assignOnlinePrice) || 0,
      assignOfflinePrice: Number(item.assignOfflinePrice) || 0,
    });
  }

  let createdAssignments = [];
  if (newAssignments.length > 0) {
    createdAssignments = await AssignPoojaAstrologer.insertMany(newAssignments);
  }

  res.status(201).json({
    status: true,
    message: "Astrologers processed successfully",
    data: {
      newlyAssigned: createdAssignments,
      skipped: alreadyAssignedIds,
    },
  });
});

// ====================== UPDATE ASSIGNMENT PRICES ======================
exports.updatePoojaAssignmentPrices = catchAsync(async (req, res, next) => {
  const {
    poojaId,
    astrologerId,
    requestOnlinePrice,
    requestOfflinePrice,
    assignOnlinePrice,
    assignOfflinePrice,
  } = req.body;

  if (!poojaId || !astrologerId) {
    return next(new AppError("Pooja ID and Astrologer ID are required", 400));
  }

  const updateData = {};

  if (requestOnlinePrice !== undefined)
    updateData.requestOnlinePrice = Number(requestOnlinePrice) || 0;
  if (requestOfflinePrice !== undefined)
    updateData.requestOfflinePrice = Number(requestOfflinePrice) || 0;
  if (assignOnlinePrice !== undefined)
    updateData.assignOnlinePrice = Number(assignOnlinePrice) || 0;
  if (assignOfflinePrice !== undefined)
    updateData.assignOfflinePrice = Number(assignOfflinePrice) || 0;

  if (Object.keys(updateData).length === 0) {
    return next(new AppError("No price fields provided to update", 400));
  }

  const updated = await AssignPoojaAstrologer.findOneAndUpdate(
    { pooja: poojaId, astrologer: astrologerId },
    { $set: updateData },
    { new: true },
  );

  if (!updated) {
    return next(new AppError("Assignment not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Assignment prices updated successfully",
    data: updated,
  });
});

// ====================== REMOVE ASTROLOGER FROM POOJA ======================
exports.removeAstrologerFromPooja = catchAsync(async (req, res, next) => {
  const { poojaId, astrologerId } = req.body;

  if (!poojaId || !astrologerId) {
    return next(new AppError("Pooja ID and Astrologer ID are required", 400));
  }

  const deleted = await AssignPoojaAstrologer.findOneAndDelete({
    pooja: poojaId,
    astrologer: astrologerId,
  });

  if (!deleted) {
    return next(new AppError("Assignment not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Astrologer removed from Pooja successfully",
    data: null,
  });
});

// ====================== GET ALL ASTROLOGERS OF A POOJA ======================
exports.getAstrologersByPooja = catchAsync(async (req, res, next) => {
  const { poojaId } = req.params;
  const { lang = "en" } = req.query;

  if (!poojaId) {
    return next(new AppError("Pooja ID is required", 400));
  }

  const assignments = await AssignPoojaAstrologer.find({ pooja: poojaId })
    .populate({
      path: "astrologer",
      select:
        "name displayName profileImage priority experience speciality isPurohit isAstrologer isVastuConsultant email mobile city state address",
    })
    .populate({
      path: "pooja",
      select:
        "name basePriceOnline basePriceOffline isOnlinePooja isOfflinePooja",
    })
    .sort({ createdAt: -1 });

  const preferredLang = lang || "en";

  const data = assignments.map((item) => {
    const obj = item.toObject();

    // Flatten astrologer translatable fields
    if (obj.astrologer) {
      obj.astrologer = {
        ...obj.astrologer,
        name: getLocalizedValue(obj.astrologer.name, preferredLang) || "",
        displayName:
          getLocalizedValue(obj.astrologer.displayName, preferredLang) || "",
        city: getLocalizedValue(obj.astrologer.city, preferredLang) || "",
        state: getLocalizedValue(obj.astrologer.state, preferredLang) || "",
        address: getLocalizedValue(obj.astrologer.address, preferredLang) || "",
      };
    }

    // Flatten pooja name
    if (obj.pooja) {
      obj.pooja = {
        ...obj.pooja,
        name: getLocalizedValue(obj.pooja.name, preferredLang) || "",
      };
    }

    // UI helpers
    obj.onlinePrice = obj.assignOnlinePrice || obj.requestOnlinePrice || 0;
    obj.offlinePrice = obj.assignOfflinePrice || obj.requestOfflinePrice || 0;

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Pooja Astrologers fetched successfully",
    total: data.length,
    data,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ALL POOJAS OF AN ASTROLOGER ======================
exports.getPoojasByAstrologer = catchAsync(async (req, res, next) => {
  const { astrologerId } = req.params;
  const { lang = "en" } = req.query;

  if (!astrologerId) {
    return next(new AppError("Astrologer ID is required", 400));
  }

  const assignments = await AssignPoojaAstrologer.find({
    astrologer: astrologerId,
  })
    .populate({
      path: "pooja",
      select:
        "name shortDescription image basePriceOnline basePriceOffline isOnlinePooja isOfflinePooja poojaDuration priority status",
    })
    .sort({ createdAt: -1 });

  const preferredLang = lang || "en";

  const data = assignments.map((item) => {
    const obj = item.toObject();

    if (obj.pooja) {
      obj.pooja = {
        ...obj.pooja,
        name: getLocalizedValue(obj.pooja.name, preferredLang) || "",
        shortDescription:
          getLocalizedValue(obj.pooja.shortDescription, preferredLang) || "",
      };
    }

    obj.onlinePrice = obj.assignOnlinePrice || obj.requestOnlinePrice || 0;
    obj.offlinePrice = obj.assignOfflinePrice || obj.requestOfflinePrice || 0;

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Astrologer Poojas fetched successfully",
    total: data.length,
    data,
    usedLanguage: preferredLang,
  });
});


// ====================== CREATE / UPDATE ASSIGN POOJA ASTROLOGER ======================
exports.assignOrUpdatePoojaAstrologer = catchAsync(async (req, res, next) => {
  const {
    pooja,
    astrologer,
    requestOnlinePrice,
    requestOfflinePrice,
    assignOnlinePrice,
    assignOfflinePrice,

    // Cancel charge fields
    cancelChargeType = "none",
    cancelFixedCharge = 0,
    cancelPercentage = 0,
    cancelSlabs = [],
    status = true,
  } = req.body;

  // ---------- Validation ----------
  if (!pooja || !astrologer) {
    return next(new AppError("Pooja ID and Astrologer ID are required", 400));
  }

  const poojaExists = await Pooja.findById(pooja);
  if (!poojaExists) {
    return next(new AppError("Pooja not found", 404));
  }

  const astrologerExists = await Astrologer.findById(astrologer);
  if (!astrologerExists) {
    return next(new AppError("Astrologer not found", 404));
  }

  // Validate cancelChargeType
  const validTypes = ["none", "fixed", "percentage", "both", "slab"];
  if (!validTypes.includes(cancelChargeType)) {
    return next(
      new AppError(
        `Invalid cancelChargeType. Allowed: ${validTypes.join(", ")}`,
        400
      )
    );
  }

  // Validate cancelSlabs
  if (cancelChargeType === "slab") {
    if (!Array.isArray(cancelSlabs) || cancelSlabs.length === 0) {
      return next(
        new AppError(
          "cancelSlabs is required when cancelChargeType is 'slab'",
          400
        )
      );
    }

    for (const slab of cancelSlabs) {
      if (typeof slab.hoursBefore !== "number" || slab.hoursBefore < 0) {
        return next(
          new AppError("Each slab must have a valid hoursBefore (>= 0)", 400)
        );
      }
    }

    // Sort descending → tightest match first
    cancelSlabs.sort((a, b) => b.hoursBefore - a.hoursBefore);
  }

  // ---------- Find existing ----------
  let assignment = await AssignPoojaAstrologer.findOne({ pooja, astrologer });
  const isUpdate = !!assignment;

  const updateData = {
    // Prices – only update if sent
    ...(requestOnlinePrice !== undefined && { requestOnlinePrice }),
    ...(requestOfflinePrice !== undefined && { requestOfflinePrice }),
    ...(assignOnlinePrice !== undefined && { assignOnlinePrice }),
    ...(assignOfflinePrice !== undefined && { assignOfflinePrice }),

    // Cancel charge
    cancelChargeType,
    cancelFixedCharge: cancelFixedCharge ?? 0,
    cancelPercentage: cancelPercentage ?? 0,
    cancelSlabs: cancelChargeType === "slab" ? cancelSlabs : [],
    status,
    updatedAt: Date.now(),
  };

  if (isUpdate) {
    // ---------- UPDATE ----------
    assignment = await AssignPoojaAstrologer.findByIdAndUpdate(
      assignment._id,
      updateData,
      { new: true, runValidators: true }
    );
  } else {
    // ---------- CREATE ----------
    assignment = await AssignPoojaAstrologer.create({
      pooja,
      astrologer,
      requestOnlinePrice: requestOnlinePrice ?? 0,
      requestOfflinePrice: requestOfflinePrice ?? 0,
      assignOnlinePrice: assignOnlinePrice ?? 0,
      assignOfflinePrice: assignOfflinePrice ?? 0,
      cancelChargeType,
      cancelFixedCharge: cancelFixedCharge ?? 0,
      cancelPercentage: cancelPercentage ?? 0,
      cancelSlabs: cancelChargeType === "slab" ? cancelSlabs : [],
      status,
    });
  }

  res.status(200).json({
    status: true,
    message: isUpdate
      ? "Pooja-Astrologer assignment updated successfully"
      : "Pooja-Astrologer assigned successfully",
    data: assignment,
  });
});