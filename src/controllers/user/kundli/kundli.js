const axios = require("axios");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");


exports.getBasicAstroDetails = catchAsync(async (req, res, next) => {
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
    fullName:full_name,
    day,
    month,
    year,
    hour=0,
    min=0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;
  console.log("Received request for basic astro details with data:", req.body); 

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!full_name || !day || !month || !year   || !gender || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: full_name, day, month, year, hour, min, gender, lat, lon",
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
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Gender must be 'male', 'female', or 'other'", 400));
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
    "https://astroapi-3.divineapi.com/indian-api/v3/basic-astro-details",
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
    message: "Basic astrological details fetched successfully",
    data: result,
  });
});


exports.getPlanetaryPositions = catchAsync(async (req, res, next) => {
  /*
  Updated example request body (camelCase):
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
    "nodeType": "meannode"
  }
  */

  const {
    fullName,
    day,
    month,
    year,
    hour=0,
    min=0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    nodeType = "meannode",  // truenode or meannode
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year   || !gender || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon",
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
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Invalid gender: must be male, female, or other", 400));
  }

  // Validate nodeType
  const validNodeTypes = ["truenode", "meannode"];
  const selectedNodeType = validNodeTypes.includes(nodeType.toLowerCase())
    ? nodeType.toLowerCase()
    : "meannode";

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload (API still expects snake_case)
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name: fullName,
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
    node_type: selectedNodeType,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v2/planetary-positions",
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
    message: "Planetary positions fetched successfully",
    data: result,
  });
});


exports.getPlanetAnalysis = catchAsync(async (req, res, next) => {
  /*
  Expected Request Body:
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
    "analysisPlanet": "moon",     // Required
    "nodeType": "meannode"        // Optional
  }
  */

  const {
    fullName,
    day,
    month,
    year,
    hour=0,
    min=0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    analysisPlanet,           // Required
    nodeType = "meannode",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year || !gender || !lat || !lon || !analysisPlanet) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon, analysisPlanet",
        400
      )
    );
  }

  // Parse numbers
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedHour = Number(hour);
  const parsedMin = Number(min);
  const parsedSec = Number(sec);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);

  // ────────────────────────────────────────────────
  //               Validation
  // ────────────────────────────────────────────────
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
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }
  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
  }

  // Gender validation
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Gender must be 'male', 'female', or 'other'", 400));
  }

  // Planet validation (common planets)
  const validPlanets = [
    "sun", "moon", "mars", "mercury", "jupiter", 
    "venus", "saturn", "rahu", "ketu"
  ];
  const analysis_planet = analysisPlanet.toLowerCase().trim();
  
  if (!validPlanets.includes(analysis_planet)) {
    return next(new AppError(`Invalid analysisPlanet. Allowed: ${validPlanets.join(", ")}`, 400));
  }

  // Node type validation
  const validNodeTypes = ["truenode", "meannode"];
  const node_type = validNodeTypes.includes(nodeType.toLowerCase())
    ? nodeType.toLowerCase()
    : "meannode";

  // Language validation
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload for Divine API
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name: fullName,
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
    analysis_planet,
    node_type,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v2/planet-analysis",
    payload,
    { headers }
  );

  if (response.data?.success !== 1) {
    return next(
      new AppError(
        response.data?.message || "Failed to fetch planet analysis",
        502
      )
    );
  }

  return res.status(200).json({
    status: true,
    message: "Planet analysis fetched successfully",
    planet: analysis_planet,
    data: response.data.data || {},
  });
});


exports.getHoroscopeChart = catchAsync(async (req, res, next) => {
  /*
  Example request body:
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
    "chartId": "D1",
    "showPlanetDegree": 0,
    "showPlanetRetro": 0,
    "showModernPlanets": 1,
    "planetColor": "#333333",
    "signColor": "#333333",
    "lineColor": "#333333",
    "chartColor": "#ffffff",
    "chartType": "north"
  }
  */

  const {
    fullName,
    day,
    month,
    year,
    hour=0,
    min=0,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    chartId,
    showPlanetDegree = 1,
    showPlanetRetro = 1,
    showModernPlanets = 1,
    planetColor = "#333333",
    signColor = "#333333",
    lineColor = "#333333",
    chartColor = "#ffffff",
    chartType = "north",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year   || !gender || !lat || !lon || !chartId) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon, chartId",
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
  const parsedShowPlanetDegree = Number(showPlanetDegree);
  const parsedShowPlanetRetro = Number(showPlanetRetro);
  const parsedShowModernPlanets = Number(showModernPlanets);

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
    return next(new AppError("Invalid min: must be between 0 and 59", 400));
  }

  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid sec: must be between 0 and 59", 400));
  }

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid lat: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid lon: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid tzone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Invalid gender: must be male, female, or other", 400));
  }

  // Validate chartId
  const validChartIds = [
    "chalit", "SUN", "MOON", "D1", "D2", "D3", "D4", "D5", "D6", "D7","D8", "D9", "D10", "D11",
    "D12", "D16", "D20", "D24", "D27", "D30", "D40", "D45", "D60", "cuspal"
  ];
  const selectedChartId = validChartIds.includes(chartId)
    ? chartId
    : null;

  if (!selectedChartId) {
    return next(new AppError("Invalid chartId: must be one of " + validChartIds.join(", "), 400));
  }

  // Validate showPlanetDegree, showPlanetRetro, showModernPlanets (0 or 1)
  if (![0, 1].includes(parsedShowPlanetDegree)) {
    return next(new AppError("showPlanetDegree must be 0 or 1", 400));
  }
  if (![0, 1].includes(parsedShowPlanetRetro)) {
    return next(new AppError("showPlanetRetro must be 0 or 1", 400));
  }
  if (![0, 1].includes(parsedShowModernPlanets)) {
    return next(new AppError("showModernPlanets must be 0 or 1", 400));
  }

  // Validate chartType
  const validChartTypes = ["north", "south"];
  const selectedChartType = validChartTypes.includes(chartType.toLowerCase())
    ? chartType.toLowerCase()
    : "north";

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const selectedLanguage = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload (snake_case for API)
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name: fullName,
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
    lan: selectedLanguage,
    show_planet_degree: parsedShowPlanetDegree,
    show_planet_retro: parsedShowPlanetRetro,
    show_modern_planets: parsedShowModernPlanets,
    planet_color: planetColor,
    sign_color: signColor,
    line_color: lineColor,
    chart_color: chartColor,
    chart_type: selectedChartType,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    `https://astroapi-3.divineapi.com/indian-api/v1/horoscope-chart/${selectedChartId}`,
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
    message: "Horoscope chart fetched successfully",
    chartId: selectedChartId,
    data: result,
  });
});


exports.getVimshottariDasha = catchAsync(async (req, res, next) => {
  /*
  Example request body (camelCase only where needed):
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
    "dashaType": "maha-dasha"
  }
  */

  const {
    fullName,
    day,
    month,
    year,
    hour,
    min,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    dashaType,
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year || !hour || !min || !gender || !lat || !lon || !dashaType) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon, dashaType",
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
    return next(new AppError("Invalid min: must be between 0 and 59", 400));
  }

  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid sec: must be between 0 and 59", 400));
  }

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid lat: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid lon: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid tzone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Invalid gender: must be male, female, or other", 400));
  }

  // Validate dashaType
  const validDashaTypes = ["maha-dasha", "antar-dasha", "pratyantar-dasha", "sookshma-dasha"];
  const selectedDashaType = validDashaTypes.includes(dashaType.toLowerCase())
    ? dashaType.toLowerCase()
    : null;

  if (!selectedDashaType) {
    return next(
      new AppError(
        "Invalid dashaType: must be one of " + validDashaTypes.join(", "),
        400
      )
    );
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload (snake_case for API)
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name: fullName,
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
    dasha_type: selectedDashaType,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v1/vimshottari-dasha",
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
    message: "Vimshottari Dasha details fetched successfully",
    data: result,
  });
});


exports.getKaalSarpaDosha = catchAsync(async (req, res, next) => {
  /*
  Example request body:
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
    "nodeType": "meannode"
  }
  */

  const {
    fullName,
    day,
    month,
    year,
    hour,
    min,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    nodeType = "meannode",  // truenode or meannode
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year || !hour || !min || !gender || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon",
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
    return next(new AppError("Invalid min: must be between 0 and 59", 400));
  }

  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid sec: must be between 0 and 59", 400));
  }

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid lat: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid lon: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid tzone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Invalid gender: must be male, female, or other", 400));
  }

  // Validate nodeType
  const validNodeTypes = ["truenode", "meannode"];
  const selectedNodeType = validNodeTypes.includes(nodeType.toLowerCase())
    ? nodeType.toLowerCase()
    : "meannode";

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload (snake_case for API)
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name: fullName,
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
    node_type: selectedNodeType,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v1/kaal-sarpa-yoga",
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
    message: "Kaal Sarpa Dosha details fetched successfully",
    data: result,
  });
});


exports.getManglikDosha = catchAsync(async (req, res, next) => {
  /*
  Example request body:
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
    fullName,
    day,
    month,
    year,
    hour,
    min,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year || !hour || !min || !gender || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon",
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
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Invalid gender: must be male, female, or other", 400));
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
    full_name: fullName,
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
    "https://astroapi-3.divineapi.com/indian-api/v2/manglik-dosha",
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
    message: "Manglik Dosha details fetched successfully",
    data: result,
  });
});


exports.getAscendantReport = catchAsync(async (req, res, next) => {
  /*
  Example request body:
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
    fullName,
    day,
    month,
    year,
    hour,
    min,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year || !hour || !min || !gender || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon",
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
    return next(new AppError("Invalid min: must be between 0 and 59", 400));
  }

  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid sec: must be between 0 and 59", 400));
  }

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid lat: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid lon: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid tzone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Invalid gender: must be male, female, or other", 400));
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload (snake_case for API)
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name: fullName,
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
    "https://astroapi-3.divineapi.com/indian-api/v2/ascendant-report",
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
    message: "Ascendant report fetched successfully",
    data: result,
  });
});


exports.getCompositeFriendship = catchAsync(async (req, res, next) => {
  /*
  Example request body:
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
    fullName,
    day,
    month,
    year,
    hour,
    min,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year || !hour || !min || !gender || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon",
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
    return next(new AppError("Invalid min: must be between 0 and 59", 400));
  }

  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid sec: must be between 0 and 59", 400));
  }

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid lat: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid lon: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid tzone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Invalid gender: must be male, female, or other", 400));
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload (snake_case for API)
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name: fullName,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/composite-friendship",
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
    message: "Composite friendship (planetary) details fetched successfully",
    data: result,
  });
});


exports.getBhavaKundli = catchAsync(async (req, res, next) => {
  /*
  Example request body:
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
    "chartId": "1",
    "planetColor": "#333333",
    "signColor": "#333333",
    "lineColor": "#333333",
    "chartColor": "#ffffff",
    "chartType": "north"
  }
  */

  const {
    fullName,
    day,
    month,
    year,
    hour,
    min,
    sec = 0,
    gender,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    chartId,
    planetColor = "#333333",
    signColor = "#333333",
    lineColor = "#333333",
    chartColor = "#ffffff",
    chartType = "north",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!fullName || !day || !month || !year || !hour || !min || !gender || !lat || !lon || !chartId) {
    return next(
      new AppError(
        "Required fields missing: fullName, day, month, year, hour, min, gender, lat, lon, chartId",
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
    return next(new AppError("Invalid min: must be between 0 and 59", 400));
  }

  if (isNaN(parsedSec) || parsedSec < 0 || parsedSec > 59) {
    return next(new AppError("Invalid sec: must be between 0 and 59", 400));
  }

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid lat: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid lon: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid tzone: must be between -12 and 14", 400));
  }

  // Validate gender
  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase())) {
    return next(new AppError("Invalid gender: must be male, female, or other", 400));
  }

  // Validate chartId (1 to 12)
  const parsedChartId = Number(chartId);
  if (isNaN(parsedChartId) || parsedChartId < 1 || parsedChartId > 12) {
    return next(new AppError("Invalid chartId: must be between 1 and 12", 400));
  }

  // Validate chartType
  const validChartTypes = ["north", "south"];
  const selectedChartType = validChartTypes.includes(chartType.toLowerCase())
    ? chartType.toLowerCase()
    : "north";

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  // ────────────────────────────────────────────────
  //               Prepare payload (snake_case for API)
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    full_name: fullName,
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
    planet_color: planetColor,
    sign_color: signColor,
    line_color: lineColor,
    chart_color: chartColor,
    chart_type: selectedChartType,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    `https://astroapi-3.divineapi.com/indian-api/v1/bhava-kundli/${parsedChartId}`,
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
    message: "Bhava Kundli chart fetched successfully",
    chartId: parsedChartId,
    data: result,
  });
});
