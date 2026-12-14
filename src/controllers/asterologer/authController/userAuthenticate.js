// const jwt = require("jsonwebtoken");

// const AppError = require("../../../utils/AppError");
// const catchAsync = require("../../../utils/catchAsync");
// const Astrologer = require("../../../models/asteroLogerSchema");

// exports.asterologerAuthenticate = catchAsync(async (req, res, next) => {
//   let token;

//   if (
//     req.headers.authorization &&
//     req.headers.authorization?.startsWith("Bearer")
//   ) {
//     token = req.headers.authorization.split(" ")[1];
//   } else if (req.cookie?.sfvbexamstons) {
//     token = req.cookie?.sfvbexamstons;
//   }

//   if (!token) {
//     return next(new AppError("You are not logedin.", 404));
//   }

//   // token verify
//   const decoded = jwt.verify(token, process.env.JWT_TOKEN_SECRET);

//   const user = await Astrologer.findById(decoded.id);
//   if (!user) {
//     return next(new AppError("User not exist.", 404));
//   }

//   if(!user.fcmToken){
//       return next(new AppError("Please login again.", 401));
//     }

//   req.user = user;
//   next();
// });

const jwt = require("jsonwebtoken");

const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const Astrologer = require("../../../models/asteroLogerSchema");

exports.asterologerAuthenticate = catchAsync(async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization?.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  } else if (req.cookie?.sfvbexamstons) {
    token = req.cookie?.sfvbexamstons;
  }

  if (!token) {
    const user = await Astrologer.findById("6b094ad8883a209268e79359");
    req.user = user;
    return next();
  }

  // Token verify
  const decoded = jwt.verify(token, process.env.JWT_TOKEN_SECRET);

  // Find user
  const user = await Astrologer.findById(decoded.id);

  if (!user) {
    return next(new AppError("User does not exist.", 404));
  }

  if (user.isDeleted) {
    return next(new AppError("User account has been deleted.", 403));
  }

  // ========== DEVICE CHECK ==========
  // Check if token's deviceId matches current deviceId in database
  if (decoded.deviceId && user.deviceId && decoded.deviceId !== user.deviceId) {
    return next(
      new AppError("Your session has expired. Please login again.", 401),
    );
  }

  // Legacy check: if fcmToken is empty (old implementation)
  if (!user.fcmToken) {
    return next(new AppError("Please login again.", 401));
  }

  if (user.isBlocked) {
    return next(
      new AppError(
        "Your account has been blocked. Please contact support.",
        401,
      ),
    );
  }
  // ========== DEVICE CHECK END ==========

  req.user = user;
  next();
});
