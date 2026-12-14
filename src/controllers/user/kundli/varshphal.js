const axios = require("axios");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");


exports.getVarshphalVarshaPravesh = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
    "lan": "en",
    "weekday": "civil"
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
    varshphal_year,
    lan = "en",
    weekday = "civil",
  } = req.body;

  console.log("Received request for Varsha Pravesh with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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

  // Validate weekday (civil | vedic)
  const validWeekdays = ["civil", "vedic"];
  const finalWeekday = validWeekdays.includes(weekday.toLowerCase())
    ? weekday.toLowerCase()
    : "civil";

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
    varshphal_year: parsedVarshphalYear,
    lan: language,
    weekday: finalWeekday,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/varsha-pravesh",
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
    message: "Varsha Pravesh details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalBasicAstroDetails = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
    "lan": "en",
    "weekday": "civil"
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
    varshphal_year,
    lan = "en",
    weekday = "civil",
  } = req.body;

  console.log("Received request for Varshphal Basic Astro Details with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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

  // Validate weekday (civil | vedic)
  const validWeekdays = ["civil", "vedic"];
  const finalWeekday = validWeekdays.includes(weekday.toLowerCase())
    ? weekday.toLowerCase()
    : "civil";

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
    varshphal_year: parsedVarshphalYear,
    lan: language,
    weekday: finalWeekday,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/basic-astro-details",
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
    message: "Varshphal Basic Astro Details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalPlanetaryPositions = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Planetary Positions with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/planetary-positions",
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
    message: "Varshphal Planetary Positions details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalHoroscopeChart = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
    "chart_id": "D1",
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
    varshphal_year,
    chart_id = "D1",
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Horoscope Chart with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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

  // Validate chart_id
  const validChartIds = [
    "chalit",
    "SUN",
    "MOON",
    "D1",
    "D2",
    "D3",
    "D4",
    "D5",
    "D6",
    "D7",
    "D8",
    "D9",
    "D10",
    "D11",
    "D12",
    "D16",
    "D20",
    "D24",
    "D27",
    "D30",
    "D40",
    "D45",
    "D60",
    "cuspal",
  ];

  const finalChartId = validChartIds.includes(chart_id)
    ? chart_id
    : "D1";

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
    varshphal_year: parsedVarshphalYear,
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
    `https://astroapi-3.divineapi.com/indian-api/v1/varshphal/horoscope-chart/${finalChartId}`,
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
    message: `Varshphal Horoscope Chart (${finalChartId}) details fetched successfully`,
    data: result,
  });
});


exports.getVarshphalVarshphalTajikaAspect = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Tajika Aspect with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/tajika-aspect",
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
    message: "Varshphal Tajika Aspect details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalMuntha = catchAsync(async (req, res, next) => {
  /*
  {
    "full_name": "Rahul Sharma",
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Muntha with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/muntha",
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
    message: "Varshphal Muntha details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalPanchadhikari = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Panchadhikari with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/panchadhikari",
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
    message: "Varshphal Panchadhikari details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalTriPatakiChakra = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Tri-Pataki Chakra with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/tri-pataki-chakra",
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
    message: "Varshphal Tri-Pataki Chakra details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalMuddaDasha = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Mudda Dasha with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/mudda-dasha",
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
    message: "Varshphal Mudda Dasha details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalYoginiDasha = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Yogini Dasha with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/yogini-dasha",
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
    message: "Varshphal Yogini Dasha details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalPatyaniniDasha = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Patyanini Dasha with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/patyanini-dasha",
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
    message: "Varshphal Patyanini Dasha details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalPlanetaryStrengths = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Planetary Strengths with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/planetary-strengths",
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
    message: "Varshphal Planetary Strengths details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalSahams = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Sahams with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/sahams",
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
    message: "Varshphal Sahams details fetched successfully",
    data: result,
  });
});


exports.getVarshphalVarshphalYogas = catchAsync(async (req, res, next) => {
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
    "varshphal_year": 2024,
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
    varshphal_year,
    lan = "en",
  } = req.body;

  console.log("Received request for Varshphal Yogas with data:", req.body);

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
    !varshphal_year
  ) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, gender, lat, lon, varshphal_year",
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
  const parsedVarshphalYear = Number(varshphal_year);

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
  if (
    isNaN(parsedVarshphalYear) ||
    parsedVarshphalYear < 1900 ||
    parsedVarshphalYear > 2100
  ) {
    return next(
      new AppError(
        "Invalid varshphal_year: must be between 1900 and 2100",
        400
      )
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
    varshphal_year: parsedVarshphalYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/varshphal/yogas",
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
    message: "Varshphal Yogas details fetched successfully",
    data: result,
  });
});