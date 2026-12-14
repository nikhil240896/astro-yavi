const AssignPoojaSamagri = require("../../../models/assignPoojaSamagri");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

// ====================== ASSIGN SAMAGRI TO POOJA ======================
exports.assignSamagriToPooja = catchAsync(async (req, res, next) => {
  const { poojaId, poojaSamagriId } = req.body;

  if (!poojaId || !poojaSamagriId) {
    return next(new AppError("Pooja ID and PoojaSamagri ID are required", 400));
  }

  // Check if already assigned
  const existing = await AssignPoojaSamagri.findOne({
    pooja: poojaId,
    poojaSamagri: poojaSamagriId,
  });

  if (existing) {
    return next(new AppError("This Samagri is already assigned to this Pooja", 400));
  }

  const assignment = await AssignPoojaSamagri.create({
    pooja: poojaId,
    poojaSamagri: poojaSamagriId,
  });

  res.status(201).json({
    status: true,
    message: "Samagri assigned to Pooja successfully",
    data: assignment,
  });
});

exports.assignMultipleSamagriToPooja = catchAsync(async (req, res, next) => {
  const { poojaId, poojaSamagriIds } = req.body;

  if (
    !poojaId ||
    !Array.isArray(poojaSamagriIds) ||
    poojaSamagriIds.length === 0
  ) {
    return next(
      new AppError(
        "Pooja ID and poojaSamagriIds array are required",
        400
      )
    );
  }

  // Step 1: Find already assigned samagri for THIS pooja
  const existingAssignments = await AssignPoojaSamagri.find({
    pooja: poojaId,
    poojaSamagri: { $in: poojaSamagriIds },
  }).select("poojaSamagri");

  const alreadyAssignedIds = existingAssignments.map((item) =>
    item.poojaSamagri.toString()
  );

  // Step 2: Filter new samagri
  const newSamagriIds = poojaSamagriIds.filter(
    (id) => !alreadyAssignedIds.includes(id)
  );

  // Step 3: Prepare bulk insert
  const newAssignments = newSamagriIds.map((samagriId) => ({
    pooja: poojaId,
    poojaSamagri: samagriId,
  }));

  // Step 4: Insert only new ones
  let createdAssignments = [];
  if (newAssignments.length > 0) {
    createdAssignments = await AssignPoojaSamagri.insertMany(
      newAssignments
    );
  }

  res.status(201).json({
    status: true,
    message: "Samagri processed successfully",
    data: {
      newlyAssigned: createdAssignments,
      skipped: alreadyAssignedIds,
    },
  });
}
);

// ====================== REMOVE SAMAGRI FROM POOJA ======================
exports.removeSamagriFromPooja = catchAsync(async (req, res, next) => {
  const { poojaId, poojaSamagriId } = req.body;

  if (!poojaId || !poojaSamagriId) {
    return next(new AppError("Pooja ID and PoojaSamagri ID are required", 400));
  }

  const deleted = await AssignPoojaSamagri.findOneAndDelete({
    pooja: poojaId,
    poojaSamagri: poojaSamagriId,
  });

  if (!deleted) {
    return next(new AppError("Assignment not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Samagri removed from Pooja successfully",
    data: null,
  });
});

// ====================== GET ALL SAMAGRI OF A POOJA ======================
exports.getSamagriByPooja = catchAsync(async (req, res, next) => {
  const { poojaId } = req.params;

  if (!poojaId) {
    return next(new AppError("Pooja ID is required", 400));
  }

  const samagris = await AssignPoojaSamagri.find({ pooja: poojaId })
    .populate({
      path: "poojaSamagri",
      select: "name image status",
    })
    .sort({ createdAt: -1 });

  res.status(200).json({
    status: true,
    message: "Pooja Samagri fetched successfully",
    total: samagris.length,
    data: samagris,
  });
});

