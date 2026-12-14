const jwt = require("jsonwebtoken");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const User = require("../../../models/user");

exports.userAuthenticate = catchAsync(async (req, res, next) => {
  const publicPaths = [
    "/activeUsersHoroscopes",
    "/mesageSentByUser",
    "/knowlarityWebhook",
    "/shipping/tracking-updates",
  ];
  if (publicPaths.includes(req.path)) return next();

  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization?.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  } else if (req.cookies?.sfvbexamstons) {
    token = req.cookies?.sfvbexamstons;
  }

  // // ✅ If no token → Guest Login
  // if (!token) {
  //   req.user = {
  //     name: "Guest",
  //     email: "guest@gmail.com",
  //     dob: "2012-11-03T00:00:00.000Z", //Scorpio
  //     preferredLanguage: "en",
  //     isGuest: true, // optional flag future use ke liye
  //     // _id:"6a34d2bfd382aced84431005"
  //   };
  //   return next();
  // }

  if (!token) {
    const user = await User.findById("6b0681de22bb9511d6049712");
    req.user = user;
    return next();
  }

  // ✅ Token verify
  const decoded = jwt.verify(token, process.env.JWT_TOKEN_SECRET);

  // ✅ Check user exists
  const user = await User.findById(decoded.id);

  if (!user) {
    return next(new AppError("User not exist.", 404));
  }

  if (user.isDeleted) {
    return next(new AppError("User account has been deleted.", 403));
  }

  if (user.status === false) {
    return next(new AppError("User account is deactivated.", 403));
  }

  // ────────────────────────────────────────────────
  //          DEVICE / SESSION SECURITY CHECKS
  // ────────────────────────────────────────────────

  // A. Device ID check — only if token contains deviceId (new logins)
  //    → more strict than before, but still allows old tokens without deviceId
  if (decoded.deviceId && user.deviceId && decoded.deviceId !== user.deviceId) {
    return next(
      new AppError(
        "Session invalid (device changed). Please login again.",
        401,
      ),
    );
  }

  // B. Optional: require fcmToken (helps detect very old / uncleared sessions)
  //    → you can remove or comment this if you want to be more lenient for users
  // if (!user.fcmToken) {
  //   return next(new AppError("Session invalid. Please login again.", 401));
  // }

  // if (!user.fcmToken) {
  //   return next(new AppError("Please login again.", 401));
  // }

  req.user = user;
  next();
});
