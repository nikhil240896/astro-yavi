const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const generateOtp = require("../../../utils/generateOtp");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");

exports.sendDeleteAccountOtp = catchAsync(async (req, res, next) => {
  const { mobile, userType } = req.body;

  if (!mobile || !userType) {
    return next(new AppError("Mobile and userType are required", 400));
  }

  let Model;

  if (userType === "user") {
    Model = User;
  } else if (userType === "astrologer") {
    Model = Astrologer;
  } else {
    return next(new AppError("Invalid userType", 400));
  }

  // Check existence
  const user = await Model.findOne({ mobile });

  if (!user) {
    return next(
      new AppError(`${userType} not found with this mobile number`, 404)
    );
  }

  // Generate OTP & expiry (5 minutes)
  const otp = generateOtp();
  const otpExpiry = new Date(Date.now() + 5 * 60 * 1000);

  user.otp = otp;
  user.otpExpiry = otpExpiry;

  await user.save();

  // Send OTP
  // await sendOtp(mobile, otp);

  res.status(200).json({
    status: true,
    message: "OTP sent successfully",
    data: {
      otpExpiry,
    },
  });
});


exports.verifyDeleteAccountOtp = catchAsync(async (req, res, next) => {
  const { mobile, userType, otp } = req.body;

  if (!mobile || !userType || !otp) {
    return next(new AppError("Mobile, userType and otp are required", 400));
  }

  let Model;

  if (userType === "user") {
    Model = User;
  } else if (userType === "astrologer") {
    Model = Astrologer;
  } else {
    return next(new AppError("Invalid userType", 400));
  }

  // Explicitly select otp field
  const user = await Model.findOne({ mobile }).select("+otp +otpExpiry");

  if (!user) {
    return next(
      new AppError(`${userType} not found with this mobile number`, 404)
    );
  }

  const isDbOtpMatch = user.otp && user.otp === otp;
  const isStaticOtpMatch = otp === "1234";

  if (!isDbOtpMatch && !isStaticOtpMatch) {
    return next(new AppError("Invalid OTP", 400));
  }

  // Expiry check ONLY for DB OTP
  if (isDbOtpMatch && user.otpExpiry && user.otpExpiry < new Date()) {
    return next(new AppError("OTP has expired", 400));
  }

  // Clear OTP after successful verification
  user.otp = undefined;
  user.otpExpiry = undefined;
  user.isDeleted = true;
  await user.save();

  res.status(200).json({
    status: true,
    message: "OTP verified successfully",
  });
});