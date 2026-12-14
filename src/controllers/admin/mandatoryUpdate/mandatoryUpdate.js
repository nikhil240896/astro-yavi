const MandatoryUpdate = require("../../../models/mandatoryUpdate");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

exports.updateMandatoryUpdate = catchAsync(async (req, res, next) => {
  const {
    type,
    isSkipable,
    androidVersion,
    androidCode,
    iosVersion,
    iosCode,
    playstoreURL,
    iosURL,
    releaseMessage,
  } = req.body;

  if (!type || !["user", "astrologer"].includes(type)) {
    return next(new AppError("Invalid type. Type must be user or astrologer.", 400));
  }

  const mandatoryUpdate = await MandatoryUpdate.findOneAndUpdate(
    { type },
    {
      type,
      isSkipable,
      androidVersion,
      androidCode,
      iosVersion,
      iosCode,
      playstoreURL,
      iosURL,
      releaseMessage,
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
    }
  );

  res.status(200).json({
    status: true,
    message: "Mandatory update settings updated successfully.",
    data: mandatoryUpdate,
  });
});

exports.getMandatoryUpdate = catchAsync(async (req, res, next) => {
  const { type } = req.params;
  const { versionName } = req.query;

  if (!["user", "astrologer"].includes(type)) {
    return next(new AppError("Invalid type. Type must be user or astrologer.", 400));
  }

  const mandatoryUpdate = await MandatoryUpdate.findOne({ type });

  if (!mandatoryUpdate) {
    return next(new AppError("Mandatory update settings not found.", 404));
  }

  res.status(200).json({
    status: true,
    message: "Mandatory update fetched successfully.",
    data: mandatoryUpdate,
  });
});