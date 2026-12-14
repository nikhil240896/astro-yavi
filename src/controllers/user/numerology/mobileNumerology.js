const axios = require("axios");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");


exports.getNewMobileNumber = catchAsync(async (req, res, next) => {
  /*
  {
    "fname": "Abhishek",
    "lname": "Pandey",
    "day": 24,
    "month": 5,
    "year": 2023
  }
  */
  const {
    fname,
    lname,
    day,
    month,
    year,
  } = req.body;

  console.log("Received request for New Mobile Number with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fname || !lname || !day || !month || !year) {
    return next(
      new AppError(
        "Required fields missing: fname, lname, day, month, year",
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

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    fname,
    lname,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/new-mobile-number",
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
    message: "New Mobile Number details fetched successfully",
    data: result,
  });
});


exports.analyzeMobileNumber = catchAsync(async (req, res, next) => {
  /*
  {
    "fname": "Abhishek",
    "lname": "Pandey",
    "day": 24,
    "month": 5,
    "year": 2023,
    "mobileNumber": "6290346241"
  }
  */
  const {
    fname,
    lname,
    day,
    month,
    year,
    mobileNumber: mobile_number,
  } = req.body;

  console.log("Received request for New Mobile Number with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fname || !lname || !day || !month || !year || !mobile_number) {
    return next(
      new AppError(
        "Required fields missing: fname, lname, day, month, year, mobile_number",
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

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    fname,
    lname,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    mobile_number,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/new-mobile-number",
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
    message: "New Mobile Number details fetched successfully",
    data: result,
  });
});