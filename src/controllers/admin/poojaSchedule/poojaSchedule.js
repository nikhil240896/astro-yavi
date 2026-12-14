const PoojaSchedule = require("../../../models/poojaSchedule");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createPoojaSchedule = catchAsync(async (req, res, next) => {
  const { poojaId, poojaDate, poojaTime, status = true } = req.body;

  if (!poojaId || !poojaDate || !poojaTime) {
    return next(new AppError("Pooja ID, Date and Time are required", 400));
  }

  const scheduleData = {
    pooja: poojaId,
    poojaDate: new Date(poojaDate),
    poojaTime: String(poojaTime).trim(),
    status: Boolean(status),
  };

  const newSchedule = await PoojaSchedule.create(scheduleData);

  res.status(201).json({
    status: true,
    message: "Pooja Schedule created successfully",
    data: newSchedule,
  });
});

// ====================== UPDATE ======================
exports.updatePoojaSchedule = catchAsync(async (req, res, next) => {
  const { poojaDate, poojaTime, status } = req.body;
  const scheduleId = req.params.id;

  const schedule = await PoojaSchedule.findById(scheduleId);
  if (!schedule) return next(new AppError("Pooja Schedule not found", 404));

  const updateData = {};
  if (poojaDate) updateData.poojaDate = new Date(poojaDate);
  if (poojaTime) updateData.poojaTime = String(poojaTime).trim();
  if (status !== undefined) updateData.status = Boolean(status);

  const updatedSchedule = await PoojaSchedule.findByIdAndUpdate(
    scheduleId,
    updateData,
    { new: true, runValidators: true }
  );

  res.status(200).json({
    status: true,
    message: "Pooja Schedule updated successfully",
    data: updatedSchedule,
  });
});

// ====================== GET ALL SCHEDULES (With Pagination) ======================
exports.getAllPoojaSchedules = catchAsync(async (req, res, next) => {
  const { 
    status, 
    page: currentPage, 
    limit: currentLimit,
    startDate,
    endDate,
  } = req.query;

  let query = {};

  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  // Date Filter
  if (startDate || endDate) {
    query.poojaDate = {};
    if (startDate) query.poojaDate.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.poojaDate.$lte = end;
    }
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    PoojaSchedule,
    null,
    query
  );

  const schedules = await PoojaSchedule.find(query)
    .populate("pooja", "name title")
    .sort({ poojaDate: 1, poojaTime: 1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    status: true,
    message: "All Pooja Schedules fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    data: schedules,
  });
});

// ====================== GET SCHEDULES BY POOJA ======================
exports.getSchedulesByPooja = catchAsync(async (req, res, next) => {
  const { poojaId } = req.params;

  if (!poojaId) return next(new AppError("Pooja ID is required", 400));

  const schedules = await PoojaSchedule.find({ pooja: poojaId })
    .sort({ poojaDate: 1, poojaTime: 1 });

  res.status(200).json({
    status: true,
    message: "Pooja Schedules fetched successfully",
    total: schedules.length,
    data: schedules,
  });
});

// ====================== GET ONE ======================
exports.getPoojaSchedule = catchAsync(async (req, res, next) => {
  const schedule = await PoojaSchedule.findById(req.params.id).populate("pooja", "name");

  if (!schedule) return next(new AppError("Pooja Schedule not found", 404));

  res.status(200).json({
    status: true,
    message: "Pooja Schedule fetched successfully",
    data: schedule,
  });
});

// ====================== DELETE ======================
exports.deletePoojaSchedule = catchAsync(async (req, res, next) => {
  const schedule = await PoojaSchedule.findById(req.params.id);
  if (!schedule) return next(new AppError("Pooja Schedule not found", 404));

  await PoojaSchedule.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Pooja Schedule deleted successfully",
    data: null,
  });
});