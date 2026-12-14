const ChatSession = require("../../../models/chatSession");
const Platform = require("../../../models/platformSetting");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

exports.getPlatformSetting = catchAsync(async (req, res, next) => {
  const platformSetting = await Platform.findOne();

  if (!platformSetting) {
    return next(new AppError("Platform setting not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Platform setting fetched successfully",
    data: platformSetting,
  });
});

exports.createPlatformSetting = catchAsync(async (req, res, next) => {
  const { freeChatMinute, isCommission } = req.body;

  const platformData = {
    freeChatMinute,
    isCommission,
  };

  // Remove undefined fields to prevent overriding defaults
  Object.keys(platformData).forEach(
    (key) => platformData[key] === undefined && delete platformData[key],
  );

  try {
    const newPlatformSetting = await Platform.create(platformData);

    res.status(201).json({
      status: true,
      message: "Platform setting created successfully",
      data: newPlatformSetting,
    });
  } catch (error) {
    return next(error);
  }
});

exports.updatePlatformSetting = catchAsync(async (req, res, next) => {
  const { freeChatMinute, isCommission } = req.body;

  const platformSetting = await Platform.findById(req.params.id);

  if (!platformSetting) {
    return next(new AppError("Platform setting not found", 404));
  }

  const platformData = {};

  if (freeChatMinute !== undefined)
    platformData.freeChatMinute = freeChatMinute;
  if (isCommission !== undefined) platformData.isCommission = isCommission;

  try {
    const updatedPlatformSetting = await Platform.findByIdAndUpdate(
      req.params.id,
      platformData,
      { new: true, runValidators: true },
    );

    res.status(200).json({
      status: true,
      message: "Platform setting updated successfully",
      data: updatedPlatformSetting,
    });
  } catch (error) {
    return next(error);
  }
});

exports.deletePlatformSetting = catchAsync(async (req, res, next) => {
  const platformSetting = await Platform.findById(req.params.id);

  if (!platformSetting) {
    return next(new AppError("Platform setting not found", 404));
  }

  await Platform.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Platform setting deleted successfully",
    data: null,
  });
});

exports.checkFreeChatEligibility = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  if (!userId) {
    return next(new AppError("User ID is required", 400));
  }

  const platform = await Platform.findOne();

  if (!platform) {
    return next(new AppError("Platform settings not found", 500));
  }

  const existingSessionsCount = await ChatSession.countDocuments({
    user: userId,
  });

  const isFirstSession = existingSessionsCount === 0;
  const freeServiceEnabled = platform.isFreeService == true;
  // const isWalletBalance = req.user?.wallet?.balance == 0;

  const shouldBeFree = isFirstSession && freeServiceEnabled;

  const freeMinutes = shouldBeFree ? platform.freeChatMinute || 2 : 0;

  const responseData = {
    userId,
    isFirstSession,
    freeServiceEnabledOnPlatform: freeServiceEnabled,
    shouldBeFree,
    freeMinutes,
    // You can add more platform fields if frontend needs them
    isCommission: platform.isCommission,
    freeChatMinute: platform.freeChatMinute,
  };

  res.status(200).json({
    status: true,
    message: "Free chat eligibility checked successfully",
    data: responseData,
  });
});
