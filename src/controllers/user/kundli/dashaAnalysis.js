const axios = require("axios");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");


exports.getMahaDashaAnalysis = catchAsync(async (req, res, next) => {
  /*
  {
    "maha_dasha": "rahu",
    "lan": "en"
  }
  */
  const {
    maha_dasha,
    lan = "en",
  } = req.body;

  console.log("Received request for Maha Dasha Analysis with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!maha_dasha) {
    return next(
      new AppError("Required field missing: maha_dasha", 400)
    );
  }

  // Validate maha_dasha
  const validMahaDashas = [
    "sun",
    "moon",
    "mars",
    "mercury",
    "venus",
    "saturn",
    "jupiter",
    "ketu",
    "rahu",
  ];
  if (!validMahaDashas.includes(maha_dasha.toLowerCase())) {
    return next(
      new AppError(
        "Invalid maha_dasha. Allowed values: sun, moon, mars, mercury, venus, saturn, jupiter, ketu, rahu",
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
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    maha_dasha: maha_dasha.toLowerCase(),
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
    "https://astroapi-3.divineapi.com/indian-api/v1/maha-dasha-analysis",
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
    message: "Maha Dasha analysis fetched successfully",
    data: result,
  });
});



exports.getAntarDashaAnalysis = catchAsync(async (req, res, next) => {
  /*
  {
    "maha_dasha": "rahu",
    "antar_dasha": "moon",
    "lan": "en"
  }
  */
  const {
    maha_dasha,
    antar_dasha,
    lan = "en",
  } = req.body;

  console.log("Received request for Antar Dasha Analysis with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!maha_dasha || !antar_dasha) {
    return next(
      new AppError("Required fields missing: maha_dasha, antar_dasha", 400)
    );
  }

  // Validate maha_dasha & antar_dasha
  const validPlanets = [
    "sun",
    "moon",
    "mars",
    "mercury",
    "venus",
    "saturn",
    "jupiter",
    "ketu",
    "rahu",
  ];

  if (!validPlanets.includes(maha_dasha.toLowerCase())) {
    return next(
      new AppError(
        "Invalid maha_dasha. Allowed values: sun, moon, mars, mercury, venus, saturn, jupiter, ketu, rahu",
        400
      )
    );
  }

  if (!validPlanets.includes(antar_dasha.toLowerCase())) {
    return next(
      new AppError(
        "Invalid antar_dasha. Allowed values: sun, moon, mars, mercury, venus, saturn, jupiter, ketu, rahu",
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
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    maha_dasha: maha_dasha.toLowerCase(),
    antar_dasha: antar_dasha.toLowerCase(),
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
    "https://astroapi-3.divineapi.com/indian-api/v1/antar-dasha-analysis",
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
    message: "Antar Dasha analysis fetched successfully",
    data: result,
  });
});


exports.getPratyantarDashaAnalysis = catchAsync(async (req, res, next) => {
  /*
  {
    "maha_dasha": "rahu",
    "antar_dasha": "moon",
    "pratyantar_dasha": "mars",
    "lan": "en"
  }
  */
  const {
    maha_dasha,
    antar_dasha,
    pratyantar_dasha,
    lan = "en",
  } = req.body;

  console.log("Received request for Pratyantar Dasha Analysis with data:", req.body);

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!maha_dasha || !antar_dasha || !pratyantar_dasha) {
    return next(
      new AppError(
        "Required fields missing: maha_dasha, antar_dasha, pratyantar_dasha",
        400
      )
    );
  }

  // Validate planets
  const validPlanets = [
    "sun",
    "moon",
    "mars",
    "mercury",
    "venus",
    "saturn",
    "jupiter",
    "ketu",
    "rahu",
  ];

  if (!validPlanets.includes(maha_dasha.toLowerCase())) {
    return next(
      new AppError(
        "Invalid maha_dasha. Allowed values: sun, moon, mars, mercury, venus, saturn, jupiter, ketu, rahu",
        400
      )
    );
  }

  if (!validPlanets.includes(antar_dasha.toLowerCase())) {
    return next(
      new AppError(
        "Invalid antar_dasha. Allowed values: sun, moon, mars, mercury, venus, saturn, jupiter, ketu, rahu",
        400
      )
    );
  }

  if (!validPlanets.includes(pratyantar_dasha.toLowerCase())) {
    return next(
      new AppError(
        "Invalid pratyantar_dasha. Allowed values: sun, moon, mars, mercury, venus, saturn, jupiter, ketu, rahu",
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
  //               Prepare payload
  // ────────────────────────────────────────────────
  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    maha_dasha: maha_dasha.toLowerCase(),
    antar_dasha: antar_dasha.toLowerCase(),
    pratyantar_dasha: pratyantar_dasha.toLowerCase(),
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
    "https://astroapi-3.divineapi.com/indian-api/v1/pratyantar-dasha-analysis",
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
    message: "Pratyantar Dasha analysis fetched successfully",
    data: result,
  });
});