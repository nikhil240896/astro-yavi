const axios = require("axios");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");


exports.getNameCorrection = catchAsync(async (req, res, next) => {
  /*
  {
    "fullName": "Rahul Kumar",
    "day": 24,
    "month": 5,
    "year": 2023,
    "lan": "en"
  }
  */
  const {
    fullName: full_name,
    day,
    month,
    year,
    lan = "en",
  } = req.body;

  // console.log("Received request for Name Correction with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!full_name || !day || !month || !year) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // console.log("====================", headers, payload)

  console.log("====================", process.env.DEVINE_API_KEY, process.env.DEVINE_ACCESS_TOKEN)

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/name-correction",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Name Correction details fetched successfully",
    data: result,
  });
});


exports.getLoshuGrid = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Loshu Grid with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/loshu-grid",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Loshu Grid details fetched successfully",
    data: result,
  });
});


exports.getZodiacPlanetNumber = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Zodiac Planet Number with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/zodiac-planet-number",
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
    message: "Zodiac Planet Number details fetched successfully",
    data: result,
  });
});


exports.getLuckNumerology = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Luck Numerology with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/luck-numerology",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Luck Numerology details fetched successfully",
    data: result,
  });
});


exports.getNameNumber = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Name Number with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/name-number",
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
    message: "Name Number details fetched successfully",
    data: result,
  });
});


exports.getBirthdayNumber = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Birthday Number with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/birthday-number",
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
    message: "Birthday Number details fetched successfully",
    data: result,
  });
});


exports.getMissingNumbers = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Missing Numbers with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/missing-numbers",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Missing Numbers details fetched successfully",
    data: result,
  });
});


exports.getDriverAndConductorNumbers = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Driver and Conductor Numbers with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/driver-and-conductor-numbers",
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
    message: "Driver and Conductor Numbers details fetched successfully",
    data: result,
  });
});


exports.getTwoNumbersArrows = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Two Numbers Arrows with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/two-numbers-arrows",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Two Numbers Arrows details fetched successfully",
    data: result,
  });
});


exports.getThreeNumbersArrows = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Three Numbers Arrows with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/three-numbers-arrows",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Three Numbers Arrows details fetched successfully",
    data: result,
  });
});


exports.getRepeatingNumbers = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Repeating Numbers with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/repeating-numbers",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Repeating Numbers details fetched successfully",
    data: result,
  });
});


exports.getYearlyPrediction = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Yearly Prediction with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/yearly-prediction",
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
    message: "Yearly Prediction details fetched successfully",
    data: result,
  });
});


exports.getNumerologyGemstones = catchAsync(async (req, res, next) => {
  /*
  {
    "day": 24,
    "month": 5,
    "year": 2023,
    "fname": "Rahul",
    "lname": "Kumar",
    "lan": "en"
  }
  */
  const {
    day,
    month,
    year,
    fname,
    lname = "",
    lan = "en",
  } = req.body;

  console.log("Received request for Numerology Gemstones with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !fname) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, fname",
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

  // Validate language (only en / hi for this API)
  const validLanguages = ["en", "hi"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    fname,
    lname,
    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/gemstones",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Numerology Gemstones details fetched successfully",
    data: result,
  });
});


exports.getBusinessNameCorrection = catchAsync(async (req, res, next) => {
  /*
  {
    "fullName": "Rahul Kumar",
    "day": 24,
    "month": 8,
    "year": 1990,
    "business_name": "abc.com"
  }
  */
  const {
    fullName: full_name,
    day,
    month,
    year,
    business_name,
  } = req.body;

  console.log("Received request for Business Name Correction with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!full_name || !day || !month || !year || !business_name) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, business_name",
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
    full_name,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    business_name,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-7.divineapi.com/numerology/v1/business-name-correction",
    payload,
    { headers }
  );

  if (response.data?.status !== "success") {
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
    message: "Business Name Correction details fetched successfully",
    data: result,
  });
});