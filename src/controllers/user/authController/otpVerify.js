const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const createToken = require("../../../utils/createToken");
const admin = require("../../../firebase/firebase");

exports.otpVerify = catchAsync(async (req, res, next) => {
  const { otp, mobile, email, fcmToken, deviceId, deviceType } = req.body;

  console.log(req.body, "req.body in user otpVerify");

  // Validate input
  if (!mobile && !email) {
    return next(
      new AppError("Either mobile number or email is required.", 400)
    );
  }

  if (!otp) return next(new AppError("OTP is required", 400));

  // Find user by mobile or email
  let user;
  if (mobile) {
    user = await User.findOne({ mobile }).select("+otp");
  } else if (email) {
    user = await User.findOne({
      email,
      otpExpiry: { $gt: Date.now() },
    }).select("+otp");
  }

  if (!user) {
    return next(new AppError("expired OTP", 400));
  }

  // Validate OTP (with test bypass)
  if (user.otp !== otp && otp != "1234") {
    return next(new AppError("Incorrect OTP", 400));
  }

  // ========== SINGLE DEVICE LOGIC (optional enforcement for users) ==========

  const oldDeviceId = user.deviceId;
  const isNewDevice = oldDeviceId && deviceId && deviceId !== oldDeviceId;

  // If new device is provided AND it's different → notify old device (if we have FCM)
  if (isNewDevice && user.fcmToken) {
    try {
      const logoutMessage = {
        data: {
          action: "force_logout",
          reason: "new_device_login",
          timestamp: Date.now().toString(),
        },
        token: user.fcmToken,
      };

      await admin.messaging().send(logoutMessage);
      console.log(`Logout notification sent to old device: ${oldDeviceId}`);
    } catch (error) {
      console.error("Error sending logout notification to old device:", error);
      // silent fail — we don't block login
    }
  }

  // ========== Update device & FCM info (only if provided) ==========

  user.otp = undefined;
  user.otpExpiry = undefined;

  if (fcmToken) {
    user.fcmToken = fcmToken;
  }

  // deviceId & deviceType are OPTIONAL → only update if sent in request
  if (deviceId) {
    user.deviceId = deviceId;
  }

  if (deviceType) {
    user.deviceType = deviceType;
  }

  await user.save();

  // ========== Send welcome notification (to current FCM token) ==========
  if (user.fcmToken) {
    try {
      const message = {
        notification: {
          title: "Welcome to Astro Yavi!",
          body: `Hello ${
            user.name?.en || "User"
          }, welcome to Astro Yavi! Explore our platform for personalized astrology services, pooja bookings, and more. Your cosmic journey begins here!`,
          image:
            "https://www.astrorfirst/_next/static/media/logo.edad0068.png",
        },
        data: {
          recipientId: user._id.toString(),
          recipientType: "user",
          action: "welcome",
        },
        token: user.fcmToken,
      };

      await admin.messaging().send(message);
      console.log(`FCM welcome notification sent to user ${user._id}`);
    } catch (error) {
      console.error(`Error sending FCM welcome notification:`, error);
      // silent fail
    }
  }

  // Generate token — pass deviceId only if it exists now
  const finalDeviceId = user.deviceId || null; // or undefined — depends on your createToken logic

  createToken(user, 200, res, true, true, finalDeviceId);
  // ↑ If your createToken doesn't expect deviceId as 5th/6th param → remove last argument
});
