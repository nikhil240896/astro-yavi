const axios = require("axios");
const AppError = require("../../../../utils/AppError");
const catchAsync = require("../../../../utils/catchAsync");

exports.getLalKitabPlanetaryPositions = catchAsync(async (req, res, next) => {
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

  console.log("Received request for Lal Kitab Planetary Positions with data:", req.body);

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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/planetary-positions",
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
    message: "Lal Kitab Planetary Positions details fetched successfully",
    data: result,
  });
});


exports.getLalKitabHoroscopeChart = catchAsync(async (req, res, next) => {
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

  console.log("Received request for Lal Kitab Horoscope Chart with data:", req.body);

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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/horoscope-chart",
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
    message: "Lal Kitab Horoscope Chart details fetched successfully",
    data: result,
  });
});


exports.getLalKitabHousePosition = catchAsync(async (req, res, next) => {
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

  console.log("Received request for Lal Kitab House Position with data:", req.body);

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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/house-position",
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
    message: "Lal Kitab House Position details fetched successfully",
    data: result,
  });
});


exports.getLalKitabConjunctions = catchAsync(async (req, res, next) => {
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

  console.log("Received request for Lal Kitab Conjunctions with data:", req.body);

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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/conjunctions",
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
    message: "Lal Kitab Conjunctions details fetched successfully",
    data: result,
  });
});


exports.getLalKitabTeva = catchAsync(async (req, res, next) => {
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

  console.log("Received request for Lal Kitab Teva with data:", req.body);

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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/teva",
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
    message: "Lal Kitab Teva details fetched successfully",
    data: result,
  });
});


exports.getLalKitabPlanetAnalysis = catchAsync(async (req, res, next) => {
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
    "analysis_planet": "Sun",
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
    analysis_planet,
    lan = "en",
  } = req.body;

  console.log("Received request for Lal Kitab Planet Analysis with data:", req.body);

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
    !lon ||
    !analysis_planet
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, analysis_planet",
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
    analysis_planet,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/planet-analysis",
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
    message: "Lal Kitab Planet Analysis details fetched successfully",
    data: result,
  });
});


exports.getLalKitabDasha = catchAsync(async (req, res, next) => {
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

  console.log("Received request for Lal Kitab Dasha with data:", req.body);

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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/dasha",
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
    message: "Lal Kitab Dasha details fetched successfully",
    data: result,
  });
});


exports.getLalKitabPlanetTypes = catchAsync(async (req, res, next) => {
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

  console.log("Received request for Lal Kitab Planet Types with data:", req.body);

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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/planet-types",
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
    message: "Lal Kitab Planet Types details fetched successfully",
    data: result,
  });
});


exports.getLalKitabMahadashaContent = catchAsync(async (req, res, next) => {
  /*
  {
    "mahaDasha": "Sun",
    "lan": "en"
  }
  */
  const {
    mahaDasha: maha_dasha,
    lan = "en",
  } = req.body;

  console.log("Received request for Lal Kitab Mahadasha Content with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!maha_dasha) {
    return next(
      new AppError("Required field missing: maha_dasha", 400)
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
    maha_dasha,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/mahadasha-content",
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
    message: "Lal Kitab Mahadasha Content fetched successfully",
    data: result,
  });
});


exports.getLalKitabAntardashaContent = catchAsync(async (req, res, next) => {
  /*
  {
    "mahaDasha": "Sun",
    "antar_dasha": "Moon",
    "lan": "en"
  }
  */
  const {
    mahaDasha: maha_dasha,
    antar_dasha,
    lan = "en",
  } = req.body;

  console.log("Received request for Lal Kitab Antardasha Content with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!maha_dasha || !antar_dasha) {
    return next(
      new AppError("Required fields missing: maha_dasha, antar_dasha", 400)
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
    maha_dasha,
    antar_dasha,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/antardasha-content",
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
    message: "Lal Kitab Antardasha Content fetched successfully",
    data: result,
  });
});


exports.getLalKitabDebts = catchAsync(async (req, res, next) => {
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

  console.log("Received request for Lal Kitab Debts with data:", req.body);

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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/debts",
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
    message: "Lal Kitab Debts details fetched successfully",
    data: result,
  });
});


exports.getLalKitabHouseSignification = catchAsync(async (req, res, next) => {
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
    "house_no": "1",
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
    house_no,
    lan = "en",
  } = req.body;

  console.log("Received request for Lal Kitab House Signification with data:", req.body);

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
    !lon ||
    !house_no
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, house_no",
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
  const parsedHouseNo = Number(house_no);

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
  if (isNaN(parsedHouseNo) || parsedHouseNo < 1 || parsedHouseNo > 12) {
    return next(
      new AppError("Invalid house_no: must be between 1 and 12", 400)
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
    house_no: parsedHouseNo,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/lal-kitab/house-signification",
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
    message: "Lal Kitab House Signification details fetched successfully",
    data: result,
  });
});