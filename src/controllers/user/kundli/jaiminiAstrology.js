const axios = require("axios");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");


exports.getJaiminiPlanetaryPositions = catchAsync(async (req, res, next) => {
  /*
  {
    "fullName": "Rahul Sharma",
    "day": 15,
    "month": 8,
    "year": 1995,
    "hour": 14,
    "min": 30,
    "sec": 0,
    "gender": "male",
    "place": "Delhi, India",
    "lat": 28.7041,
    "lon": 77.1025,
    "tzone": 5.5,
    "lan": "en",
    "node_type": "meannode"
  }
  */
  const {
    fullName: full_name,
    day,
    month,
    year,
    hour = 0,
    min = 0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    node_type = "meannode",
  } = req.body;

  console.log("Received request for Jaimini Planetary Positions with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (
    !full_name ||
    !day ||
    !month ||
    !year ||
    !gender ||
    !lat ||
    !lon
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedHour = Number(hour);
  const parsedMin = Number(min);
  const parsedSec = Number(sec);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);

  if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return next(new AppError("Invalid day: must be between 1 and 31", 400));
  }
  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }
  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
  }
  if (isNaN(parsedHour) || parsedHour < 0 || parsedHour > 23) {
    return next(new AppError("Invalid hour: must be between 0 and 23", 400));
  }
  if (isNaN(parsedMin) || parsedMin < 0 || parsedMin > 59) {
    return next(new AppError("Invalid minute: must be between 0 and 59", 400));
  }
  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid second: must be between 0 and 59", 400));
  }
  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }
  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(
      new AppError("Invalid longitude: must be between -180 and 180", 400)
    );
  }
  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(
      new AppError("Invalid timezone: must be between -12 and 14", 400)
    );
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(
      new AppError("Gender must be 'male', 'female', or 'other'", 400)
    );
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // Validate node_type
  const validNodeTypes = ["truenode", "meannode"];
  const finalNodeType = validNodeTypes.includes(node_type.toLowerCase())
    ? node_type.toLowerCase()
    : "meannode";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    hour: parsedHour,
    min: parsedMin,
    sec: parsedSec,
    gender: gender.toLowerCase(),
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    node_type: finalNodeType,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v2/jaimini-astrology/planetary-positions",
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
    message: "Jaimini Planetary Positions details fetched successfully",
    data: result,
  });
});


exports.getJaiminiPadas = catchAsync(async (req, res, next) => {
  /*
  {
    "fullName": "Rahul Sharma",
    "day": 15,
    "month": 8,
    "year": 1995,
    "hour": 14,
    "min": 30,
    "sec": 0,
    "gender": "male",
    "place": "Delhi, India",
    "lat": 28.7041,
    "lon": 77.1025,
    "tzone": 5.5,
    "lan": "en"
  }
  */
  const {
    fullName: full_name,
    day,
    month,
    year,
    hour = 0,
    min = 0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  console.log("Received request for Jaimini Padas with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (
    !full_name ||
    !day ||
    !month ||
    !year ||
    !gender ||
    !lat ||
    !lon
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedHour = Number(hour);
  const parsedMin = Number(min);
  const parsedSec = Number(sec);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);

  if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return next(new AppError("Invalid day: must be between 1 and 31", 400));
  }
  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }
  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
  }
  if (isNaN(parsedHour) || parsedHour < 0 || parsedHour > 23) {
    return next(new AppError("Invalid hour: must be between 0 and 23", 400));
  }
  if (isNaN(parsedMin) || parsedMin < 0 || parsedMin > 59) {
    return next(new AppError("Invalid minute: must be between 0 and 59", 400));
  }
  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid second: must be between 0 and 59", 400));
  }
  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }
  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(
      new AppError("Invalid longitude: must be between -180 and 180", 400)
    );
  }
  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(
      new AppError("Invalid timezone: must be between -12 and 14", 400)
    );
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(
      new AppError("Gender must be 'male', 'female', or 'other'", 400)
    );
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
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
    hour: parsedHour,
    min: parsedMin,
    sec: parsedSec,
    gender: gender.toLowerCase(),
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/jaimini-astrology/padas",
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
    message: "Jaimini Padas details fetched successfully",
    data: result,
  });
});


exports.getJaiminiKarakamshaLagna = catchAsync(async (req, res, next) => {
  /*
  {
    "fullName": "Rahul Sharma",
    "day": 15,
    "month": 8,
    "year": 1995,
    "hour": 14,
    "min": 30,
    "sec": 0,
    "gender": "male",
    "place": "Delhi, India",
    "lat": 28.7041,
    "lon": 77.1025,
    "tzone": 5.5,
    "lan": "en",
    "node_type": "meannode"
  }
  */
  const {
    fullName: full_name,
    day,
    month,
    year,
    hour = 0,
    min = 0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    node_type = "meannode",
  } = req.body;

  console.log("Received request for Jaimini Karakamsha Lagna with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (
    !full_name ||
    !day ||
    !month ||
    !year ||
    !gender ||
    !lat ||
    !lon
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedHour = Number(hour);
  const parsedMin = Number(min);
  const parsedSec = Number(sec);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);

  if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return next(new AppError("Invalid day: must be between 1 and 31", 400));
  }
  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }
  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
  }
  if (isNaN(parsedHour) || parsedHour < 0 || parsedHour > 23) {
    return next(new AppError("Invalid hour: must be between 0 and 23", 400));
  }
  if (isNaN(parsedMin) || parsedMin < 0 || parsedMin > 59) {
    return next(new AppError("Invalid minute: must be between 0 and 59", 400));
  }
  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid second: must be between 0 and 59", 400));
  }
  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }
  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(
      new AppError("Invalid longitude: must be between -180 and 180", 400)
    );
  }
  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(
      new AppError("Invalid timezone: must be between -12 and 14", 400)
    );
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(
      new AppError("Gender must be 'male', 'female', or 'other'", 400)
    );
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // Validate node_type
  const validNodeTypes = ["truenode", "meannode"];
  const finalNodeType = validNodeTypes.includes(node_type.toLowerCase())
    ? node_type.toLowerCase()
    : "meannode";

  // ────────────────────────────────────────────────
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    hour: parsedHour,
    min: parsedMin,
    sec: parsedSec,
    gender: gender.toLowerCase(),
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    node_type: finalNodeType,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v1/jaimini-astrology/karakamsha-lagna",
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
    message: "Jaimini Karakamsha Lagna details fetched successfully",
    data: result,
  });
});


exports.getJaiminiCharaDasha = catchAsync(async (req, res, next) => {
  /*
  {
    "fullName": "Rahul Sharma",
    "day": 15,
    "month": 8,
    "year": 1995,
    "hour": 14,
    "min": 30,
    "sec": 0,
    "gender": "male",
    "place": "Delhi, India",
    "lat": 28.7041,
    "lon": 77.1025,
    "tzone": 5.5,
    "lan": "en"
  }
  */
  const {
    fullName: full_name,
    day,
    month,
    year,
    hour = 0,
    min = 0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  console.log("Received request for Jaimini Chara Dasha with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (
    !full_name ||
    !day ||
    !month ||
    !year ||
    !gender ||
    !lat ||
    !lon
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedHour = Number(hour);
  const parsedMin = Number(min);
  const parsedSec = Number(sec);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);

  if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return next(new AppError("Invalid day: must be between 1 and 31", 400));
  }
  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }
  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
  }
  if (isNaN(parsedHour) || parsedHour < 0 || parsedHour > 23) {
    return next(new AppError("Invalid hour: must be between 0 and 23", 400));
  }
  if (isNaN(parsedMin) || parsedMin < 0 || parsedMin > 59) {
    return next(new AppError("Invalid minute: must be between 0 and 59", 400));
  }
  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid second: must be between 0 and 59", 400));
  }
  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }
  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(
      new AppError("Invalid longitude: must be between -180 and 180", 400)
    );
  }
  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(
      new AppError("Invalid timezone: must be between -12 and 14", 400)
    );
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(
      new AppError("Gender must be 'male', 'female', or 'other'", 400)
    );
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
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
    hour: parsedHour,
    min: parsedMin,
    sec: parsedSec,
    gender: gender.toLowerCase(),
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/jaimini-astrology/chara-dasha",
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
    message: "Jaimini Chara Dasha details fetched successfully",
    data: result,
  });
});


exports.getSwamsaChart = catchAsync(async (req, res, next) => {
  /*
  {
    "fullName": "Rahul Sharma",
    "day": 15,
    "month": 8,
    "year": 1995,
    "hour": 14,
    "min": 30,
    "sec": 0,
    "gender": "male",
    "place": "Delhi, India",
    "lat": 28.7041,
    "lon": 77.1025,
    "tzone": 5.5,
    "lan": "en"
  }
  */
  const {
    fullName: full_name,
    day,
    month,
    year,
    hour = 0,
    min = 0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  console.log("Received request for Swamsa Chart with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (
    !full_name ||
    !day ||
    !month ||
    !year ||
    !gender ||
    !lat ||
    !lon
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedHour = Number(hour);
  const parsedMin = Number(min);
  const parsedSec = Number(sec);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);

  if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return next(new AppError("Invalid day: must be between 1 and 31", 400));
  }
  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }
  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
  }
  if (isNaN(parsedHour) || parsedHour < 0 || parsedHour > 23) {
    return next(new AppError("Invalid hour: must be between 0 and 23", 400));
  }
  if (isNaN(parsedMin) || parsedMin < 0 || parsedMin > 59) {
    return next(new AppError("Invalid minute: must be between 0 and 59", 400));
  }
  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid second: must be between 0 and 59", 400));
  }
  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }
  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(
      new AppError("Invalid longitude: must be between -180 and 180", 400)
    );
  }
  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(
      new AppError("Invalid timezone: must be between -12 and 14", 400)
    );
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(
      new AppError("Gender must be 'male', 'female', or 'other'", 400)
    );
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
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
    hour: parsedHour,
    min: parsedMin,
    sec: parsedSec,
    gender: gender.toLowerCase(),
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/swamsa-chart",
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
    message: "Swamsa Chart details fetched successfully",
    data: result,
  });
});