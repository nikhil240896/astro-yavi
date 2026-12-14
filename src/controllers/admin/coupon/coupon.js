const mongoose = require("mongoose");
const moment = require("moment-timezone");
const Coupon = require("../../../models/coupon");
const CouponUsage = require("../../../models/couponUsage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");

// ============================================
// CREATE COUPON
// ============================================
exports.createCoupon = catchAsync(async (req, res, next) => {
  const {
    user, // null or omit → global plan
    minRechargeAmount,
    offerType = "fixed",
    offerValue,
    startDate,
    endDate,
  } = req.body;

  if (
    minRechargeAmount === undefined ||
    offerValue === undefined ||
    !startDate ||
    !endDate
  ) {
    return next(
      new AppError(
        "minRechargeAmount, offerValue, startDate and endDate are required",
        400
      )
    );
  }

  if (user && !mongoose.isValidObjectId(user)) {
    return next(new AppError("Invalid user ID", 400));
  }

  if (!["fixed", "percentage"].includes(offerType)) {
    return next(new AppError("offerType must be fixed or percentage", 400));
  }

  const minAmount = Number(minRechargeAmount);
  const value = Number(offerValue);

  if (!Number.isFinite(minAmount) || minAmount < 0) {
    return next(new AppError("minRechargeAmount must be a non-negative number", 400));
  }

  if (!Number.isFinite(value) || value <= 0) {
    return next(new AppError("offerValue must be a positive number", 400));
  }

  if (offerType === "percentage" && value > 100) {
    return next(new AppError("Percentage offer cannot exceed 100", 400));
  }

  const start = moment.tz(startDate, "Asia/Kolkata").startOf("day");
  const end = moment.tz(endDate, "Asia/Kolkata").endOf("day");

  if (!start.isValid() || !end.isValid()) {
    return next(new AppError("Invalid startDate or endDate", 400));
  }

  if (start.isAfter(end)) {
    return next(new AppError("startDate cannot be after endDate", 400));
  }

  const coupon = await Coupon.create({
    user: user || null,
    minRechargeAmount: minAmount,
    offerType,
    offerValue: value,
    startDate: start.toDate(),
    endDate: end.toDate(),
  });

  res.status(201).json({
    status: true,
    message: "Coupon created successfully",
    data: coupon,
  });
});

// ============================================
// GET ALL COUPONS (Admin) - with search + pagination
// ============================================
exports.getAllCoupons = catchAsync(async (req, res, next) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    user,
    isActive,
  } = req.query;

  const query = {};

  // Filter by user (null for global)
  if (user !== undefined) {
    if (user === "null" || user === "") {
      query.user = null;
    } else if (mongoose.isValidObjectId(user)) {
      query.user = user;
    } else {
      return next(new AppError("Invalid user ID", 400));
    }
  }

  if (isActive !== undefined) {
    if (!["true", "false"].includes(isActive)) {
      return next(new AppError("isActive must be true or false", 400));
    }
    query.isActive = isActive === "true";
  }

  if (search) {
    const searchRegex = { $regex: search, $options: "i" };
    query.$or = [
      { offerType: searchRegex },
    ];

    if (!Number.isNaN(Number(search)) && search.trim() !== "") {
      query.$or.push(
        { minRechargeAmount: Number(search) },
        { offerValue: Number(search) }
      );
    }
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Coupon,
    null,
    query
  );

  const coupons = await Coupon.find(query)
    .populate("user", "name email phone")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Coupons fetched successfully",
    data: coupons,
  });
});

// ============================================
// GET SINGLE COUPON
// ============================================
exports.getCoupon = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(new AppError("Invalid coupon ID", 400));
  }

  const coupon = await Coupon.findById(req.params.id).populate(
    "user",
    "name email phone"
  );

  if (!coupon) {
    return next(new AppError("Coupon not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Coupon fetched successfully",
    data: coupon,
  });
});

// ============================================
// UPDATE COUPON
// ============================================
exports.updateCoupon = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError("Invalid coupon ID", 400));
  }

  const coupon = await Coupon.findById(id);
  if (!coupon) {
    return next(new AppError("Coupon not found", 404));
  }

  const {
    user,
    minRechargeAmount,
    offerType,
    offerValue,
    startDate,
    endDate,
    isActive,
  } = req.body;

  const updateData = {};

  if (user !== undefined) {
    if (user === null || user === "null" || user === "") {
      updateData.user = null;
    } else if (mongoose.isValidObjectId(user)) {
      updateData.user = user;
    } else {
      return next(new AppError("Invalid user ID", 400));
    }
  }

  if (minRechargeAmount !== undefined) {
    const minAmount = Number(minRechargeAmount);
    if (!Number.isFinite(minAmount) || minAmount < 0) {
      return next(new AppError("minRechargeAmount must be a non-negative number", 400));
    }
    updateData.minRechargeAmount = minAmount;
  }

  if (offerType !== undefined) {
    if (!["fixed", "percentage"].includes(offerType)) {
      return next(new AppError("offerType must be fixed or percentage", 400));
    }
    updateData.offerType = offerType;
  }

  if (offerValue !== undefined) {
    const value = Number(offerValue);
    if (!Number.isFinite(value) || value <= 0) {
      return next(new AppError("offerValue must be a positive number", 400));
    }
    updateData.offerValue = value;
  }

  // Percentage validation
  const finalOfferType = updateData.offerType || coupon.offerType;
  const finalOfferValue = updateData.offerValue ?? coupon.offerValue;

  if (finalOfferType === "percentage" && finalOfferValue > 100) {
    return next(new AppError("Percentage offer cannot exceed 100", 400));
  }

  if (startDate !== undefined) {
    const start = moment.tz(startDate, "Asia/Kolkata").startOf("day");
    if (!start.isValid()) {
      return next(new AppError("Invalid startDate", 400));
    }
    updateData.startDate = start.toDate();
  }

  if (endDate !== undefined) {
    const end = moment.tz(endDate, "Asia/Kolkata").endOf("day");
    if (!end.isValid()) {
      return next(new AppError("Invalid endDate", 400));
    }
    updateData.endDate = end.toDate();
  }

  // Date range validation
  const finalStart = updateData.startDate || coupon.startDate;
  const finalEnd = updateData.endDate || coupon.endDate;

  if (moment(finalStart).isAfter(moment(finalEnd))) {
    return next(new AppError("startDate cannot be after endDate", 400));
  }

  if (isActive !== undefined) {
    if (typeof isActive !== "boolean") {
      return next(new AppError("isActive must be a boolean", 400));
    }
    updateData.isActive = isActive;
  }

  const updatedCoupon = await Coupon.findByIdAndUpdate(id, updateData, {
    new: true,
    runValidators: true,
  }).populate("user", "name email phone");

  res.status(200).json({
    status: true,
    message: "Coupon updated successfully",
    data: updatedCoupon,
  });
});

// ============================================
// DELETE COUPON (Hard Delete)
// ============================================
exports.deleteCoupon = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(new AppError("Invalid coupon ID", 400));
  }

  const coupon = await Coupon.findById(req.params.id);
  if (!coupon) {
    return next(new AppError("Coupon not found", 404));
  }

  // Optional: Also delete related usage records
  await CouponUsage.deleteMany({ coupon: req.params.id });

  await Coupon.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Coupon deleted successfully",
    data: null,
  });
});

// ============================================
// SOFT DELETE / DEACTIVATE
// ============================================
exports.deactivateCoupon = catchAsync(async (req, res, next) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return next(new AppError("Invalid coupon ID", 400));
  }

  const coupon = await Coupon.findByIdAndUpdate(
    req.params.id,
    { isActive: false },
    { new: true }
  );

  if (!coupon) {
    return next(new AppError("Coupon not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Coupon deactivated successfully",
    data: coupon,
  });
});