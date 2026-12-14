const axios = require("axios");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

exports.getCoreNumbers = catchAsync(async (req, res, next) => {
  /*
  {
    "fullName": "Rahul Kumar",
    "day": 24,
    "month": 5,
    "year": 2023,
    "gender": "male",
    "method": "general"
  }
  */
  const {
    fullName: full_name,
    day,
    month,
    year,
    gender,
    method = "general",
  } = req.body;

  console.log("Received request for Core Numbers with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!full_name || !day || !month || !year || !gender || !method) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, method",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);

  if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return next(new AppError("Invalid day: must be between 1 and 31", 400));
  }
  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }
  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(
      new AppError("Gender must be 'male', 'female', or 'other'", 400)
    );
  }

  // Validate method
  const validMethods = ["general", "chaldean", "pythagorean"];
  if (!validMethods.includes(method.toLowerCase())) {
    return next(
      new AppError(
        "Invalid method. Allowed values: general, chaldean, pythagorean",
        400
      )
    );
  }

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    gender: gender.toLowerCase(),
    method: method.toLowerCase(),
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-4.divineapi.com/numerology/v1/core-numbers",
    payload,
    { headers }
  );

  if (response.data?.success !== 1) {
    return next(
      new AppError(
        response.data?.message || "API returned unsuccessful response",
        502
      )
    );
  }

  const result = response.data.data || {};

  return res.status(200).json({
    status: true,
    message: "Core Numbers details fetched successfully",
    data: result,
  });
});