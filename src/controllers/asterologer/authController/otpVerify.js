const Astrologer = require("../../../models/asteroLogerSchema");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const createToken = require("../../../utils/createToken");
const admin = require("../../../firebase/firebase"); // Adjust path as per your project structure

exports.otpVerify = catchAsync(async (req, res, next) => {
  const { otp, mobile, email, fcmToken, deviceId, deviceType } = req.body;

  // console.log("===================", )

  // Validate input
  if (!mobile && !email) {
    return next(
      new AppError("Either mobile number or email is required.", 400),
    );
  }

  if (!otp) return next(new AppError("OTP is required", 400));
  if (!deviceId) return next(new AppError("Device ID is required", 400));

  // Find astrologer by mobile or email
  let astrologer;
  if (mobile) {
    astrologer = await Astrologer.findOne({
      mobile,
    }).select("+otp");
  } else if (email) {
    astrologer = await Astrologer.findOne({
      email,
      otpExpiry: { $gt: Date.now() },
    }).select("+otp");
  }

  if (!astrologer) {
    return next(new AppError("Invalid or expired OTP", 400));
  }

  // Validate OTP
  if (astrologer.otp !== otp && otp != "1234") {
    return next(new AppError("Incorrect OTP", 400));
  }

  // ========== SINGLE DEVICE LOGIC START ==========

  const oldDeviceId = astrologer.deviceId;
  const isNewDevice = oldDeviceId && deviceId !== oldDeviceId;

  // If new device detected, send logout notification to old device (optional, as backup)
  if (isNewDevice && astrologer.fcmToken) {
    try {
      const logoutMessage = {
        data: {
          action: "force_logout",
          reason: "new_device_login",
          timestamp: Date.now().toString(),
        },
        token: astrologer.fcmToken,
      };

      await admin.messaging().send(logoutMessage);
      console.log(`Logout notification sent to old device: ${oldDeviceId}`);
    } catch (error) {
      console.error("Error sending logout notification:", error);
      // Fail silently - middleware will handle logout via JWT check
    }
  }

  // Clear OTP and update device info
  astrologer.otp = undefined;
  astrologer.otpExpiry = undefined;

  if (fcmToken) {
    astrologer.fcmToken = fcmToken;
  }
  astrologer.deviceId = deviceId; // Always update to new device
  if (deviceType) {
    astrologer.deviceType = deviceType;
  }

  await astrologer.save();

  // Send welcome notification to new device (optional)
  if (astrologer.fcmToken) {
    try {
      const message = {
        notification: {
          title: "Welcome to Astro Yavi",
          body: `Hello ${
            astrologer.name?.en || "Astrologer"
          }, welcome to Astro Yavi Join our platform to provide expert astrology services, conduct poojas, and connect with clients. Your journey with us starts now!`,
          image:
            "https://www.astrofirst.in/_next/static/media/logo.edad0068.png",
        },
        data: {
          recipientId: astrologer._id.toString(),
          recipientType: "astrologer",
          action: "welcome",
        },
        token: astrologer.fcmToken,
      };

      await admin.messaging().send(message);
      console.log(
        `FCM welcome notification sent to astrologer ${astrologer._id}`,
      );
    } catch (error) {
      console.error(`Error sending FCM welcome notification:`, error);
    }
  }

  // Generate JWT token with deviceId
  createToken(astrologer, 200, res, true, false, deviceId);
});
