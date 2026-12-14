
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

exports.shiprocketAuthenticate = catchAsync(async (req, res, next) => {
  const apiKey = req.headers["x-api-key"];

  // Check API Key
  if (!apiKey) {
    return next(new AppError("API key is missing.", 401));
  }

  // Compare API Key with ENV
  if (apiKey !== process.env.SHIPROCKET_WEBHOOK_KEY) {
    return next(new AppError("Invalid API key.", 401));
  }

  // API Key verified
  next();
});
