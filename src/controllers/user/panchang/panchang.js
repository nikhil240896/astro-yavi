const axios = require("axios");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");


exports.getSunAndMoonDetails = catchAsync(async (req, res, next) => {
  /*  
  {
  "day": 15,
  "month": 8,
  "year": 2025,
  "place": "Mumbai, Maharashtra",
  "lat": 19.0760,
  "lon": 72.8777,
  "tzone": 5.5,
  "lan": "en"
}
*/
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
  }

  // Validate language
  const validLanguages = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLanguages.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  const payload = {
    api_key: process.env.DEVINE_API_KEY,
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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


  try {
    const response = await axios.post(
      "https://astroapi-2.divineapi.com/indian-api/v2/find-sun-and-moon",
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

    // Optional: clean/flatten response if needed
    const result = response.data.data || {};

    return res.status(200).json({
      status: true,
      message: "Sun and Moon details fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Find Sun & Moon API error:", error.response?.data || error.message);

    let errorMessage = "Failed to fetch Sun and Moon details";
    let statusCode = 502;

    if (error.response?.status === 401 || error.response?.status === 403) {
      errorMessage = "Authentication failed – check API key / access token";
      statusCode = 401;
    } else if (error.response?.data?.message) {
      errorMessage = error.response.data.message;
    }

    return next(new AppError(errorMessage, statusCode));
  }
});


exports.getPanchangDetails = catchAsync(async (req, res, next) => {
  /* 
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en",
  "sign_lan": 0
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    sign_lan = 0,   // 0 = English, 1 = Sanskrit
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);
  const parsedSignLan = Number(sign_lan);

  if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return next(new AppError("Invalid day: must be between 1 and 31", 400));
  }

  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }

  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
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

  // Validate sign_lan (0 or 1 only)
  if (isNaN(parsedSignLan) || (parsedSignLan !== 0 && parsedSignLan !== 1)) {
    return next(new AppError("sign_lan must be 0 (English) or 1 (Sanskrit)", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    sign_lan: parsedSignLan,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  try {
    const response = await axios.post(
      "https://astroapi-1.divineapi.com/indian-api/v2/find-panchang",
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

    // Optional: clean/flatten response if needed
    const result = response.data.data || {};

    return res.status(200).json({
      status: true,
      message: "Panchang details fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Find Panchang API error:", error.response?.data || error.message);

    let errorMessage = "Failed to fetch Panchang details";
    let statusCode = 502;

    if (error.response?.status === 401 || error.response?.status === 403) {
      errorMessage = "Authentication failed – check API key / access token";
      statusCode = 401;
    } else if (error.response?.data?.message) {
      errorMessage = error.response.data.message;
    }

    return next(new AppError(errorMessage, statusCode));
  }
});


exports.getChandramasaDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en",
  "month_type": "amanta"
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    month_type = "amanta",   // amanta, purnimanta, or both
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
  }

  // Validate month_type
  const validMonthTypes = ["amanta", "purnimanta", "both"];
  const selectedMonthType = validMonthTypes.includes(month_type.toLowerCase())
    ? month_type.toLowerCase()
    : "amanta";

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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    month_type: selectedMonthType,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  try {
    const response = await axios.post(
      "https://astroapi-3.divineapi.com/indian-api/v2/chandramasa",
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

    // Optional: clean/flatten response if needed
    const result = response.data.data || {};

    return res.status(200).json({
      status: true,
      message: "Chandramasa details fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Find Chandramasa API error:", error.response?.data || error.message);

    let errorMessage = "Failed to fetch Chandramasa details";
    let statusCode = 502;

    if (error.response?.status === 401 || error.response?.status === 403) {
      errorMessage = "Authentication failed – check API key / access token";
      statusCode = 401;
    } else if (error.response?.data?.message) {
      errorMessage = error.response.data.message;
    }

    return next(new AppError(errorMessage, statusCode));
  }
});


exports.getSamvatDetails = catchAsync(async (req, res, next) => {
  /* 
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}
*/
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
  try {
    const response = await axios.post(
      "https://astroapi-2.divineapi.com/indian-api/v1/find-samvat",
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

    // Optional: clean/flatten response if needed
    const result = response.data.data || {};

    return res.status(200).json({
      status: true,
      message: "Samvat details fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Find Samvat API error:", error.response?.data || error.message);

    let errorMessage = "Failed to fetch Samvat details";
    let statusCode = 502;

    if (error.response?.status === 401 || error.response?.status === 403) {
      errorMessage = "Authentication failed – check API key / access token";
      statusCode = 401;
    } else if (error.response?.data?.message) {
      errorMessage = error.response.data.message;
    }

    return next(new AppError(errorMessage, statusCode));
  }
});


exports.getNakshatraDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}*/
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
  try {
    const response = await axios.post(
      "https://astroapi-1.divineapi.com/indian-api/v2/find-nakshatra",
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

    // Optional: clean/flatten response if needed
    const result = response.data.data || {};

    return res.status(200).json({
      status: true,
      message: "Nakshatra details fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("Find Nakshatra API error:", error.response?.data || error.message);

    let errorMessage = "Failed to fetch Nakshatra details";
    let statusCode = 502;

    if (error.response?.status === 401 || error.response?.status === 403) {
      errorMessage = "Authentication failed – check API key / access token";
      statusCode = 401;
    } else if (error.response?.data?.message) {
      errorMessage = error.response.data.message;
    }

    return next(new AppError(errorMessage, statusCode));
  }
});


exports.getSuryaNakshatraDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-1.divineapi.com/indian-api/v2/find-surya-nakshatra",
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
    message: "Surya Nakshatra details fetched successfully",
    data: result,
  });
});


exports.getTithiDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-1.divineapi.com/indian-api/v1/find-tithi",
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
    message: "Tithi details fetched successfully",
    data: result,
  });
});


exports.getYogaDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-1.divineapi.com/indian-api/v2/find-yoga",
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
    message: "Yoga details fetched successfully",
    data: result,
  });
});

exports.getKaranaDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-1.divineapi.com/indian-api/v1/find-karana",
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
    message: "Karana details fetched successfully",
    data: result,
  });
});

exports.getRituAndAyanaDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en",
  "sign_lan": 0
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    sign_lan = 0,   // 0 = English, 1 = Sanskrit
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);
  const parsedSignLan = Number(sign_lan);

  if (isNaN(parsedDay) || parsedDay < 1 || parsedDay > 31) {
    return next(new AppError("Invalid day: must be between 1 and 31", 400));
  }

  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }

  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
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

  // Validate sign_lan (0 or 1 only)
  if (isNaN(parsedSignLan) || (parsedSignLan !== 0 && parsedSignLan !== 1)) {
    return next(new AppError("sign_lan must be 0 (English) or 1 (Sanskrit)", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    sign_lan: parsedSignLan,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-2.divineapi.com/indian-api/v1/find-ritu-and-anaya",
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
    message: "Ritu and Ayana details fetched successfully",
    data: result,
  });
});

exports.getAuspiciousTimings = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}*/
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/auspicious-timings",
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
    message: "Auspicious timings fetched successfully",
    data: result,
  });
});

exports.getInauspiciousTimings = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-3.divineapi.com/indian-api/v1/inauspicious-timings",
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
    message: "Inauspicious timings fetched successfully",
    data: result,
  });
});

exports.getNivasAndShoolDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}*/
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-2.divineapi.com/indian-api/v1/find-nivas-and-shool",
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
    message: "Nivas and Shool details fetched successfully",
    data: result,
  });
});

exports.getOtherCalendarsAndEpoch = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-2.divineapi.com/indian-api/v2/find-other-calendars-and-epoch",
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
    message: "Other calendars and epoch details fetched successfully",
    data: result,
  });
});

exports.getChandrashtamaDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en",
  "sign_lan": 0
}
  */
  const {
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    sign_lan = 0,   // 0 = English, 1 = Sanskrit
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);
  const parsedSignLan = Number(sign_lan);

  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }

  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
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

  // Validate sign_lan (0 or 1 only)
  if (isNaN(parsedSignLan) || (parsedSignLan !== 0 && parsedSignLan !== 1)) {
    return next(new AppError("sign_lan must be 0 (English) or 1 (Sanskrit)", 400));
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
    month: parsedMonth,
    year: parsedYear,
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    sign_lan: parsedSignLan,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    "https://astroapi-3.divineapi.com/indian-api/v2/chandrashtama",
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
    message: "Chandrashtama details fetched successfully",
    data: result,
  });
});

exports.getGrahGocharDetails = catchAsync(async (req, res, next) => {
  /*
  POST http://localhost:9856/api/user/grahGochar/sun

  Body:
  {
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en",
  "sign_lan": 0
}
  */
  const {
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    sign_lan = 0,   // 0 = English, 1 = Sanskrit
  } = req.body;

  const planet = req.params.planet

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!planet || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: planet, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);
  const parsedSignLan = Number(sign_lan);

  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }

  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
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

  // Validate sign_lan (0 or 1 only)
  if (isNaN(parsedSignLan) || (parsedSignLan !== 0 && parsedSignLan !== 1)) {
    return next(new AppError("sign_lan must be 0 (English) or 1 (Sanskrit)", 400));
  }

  // Validate planet
  const validPlanets = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
  const selectedPlanet = validPlanets.includes(planet.toLowerCase())
    ? planet.toLowerCase()
    : null;

  if (!selectedPlanet) {
    return next(new AppError("Invalid planet: must be one of " + validPlanets.join(", "), 400));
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
    month: parsedMonth,
    year: parsedYear,
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    sign_lan: parsedSignLan,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    `https://astroapi-3.divineapi.com/indian-api/v2/grah-gochar/${selectedPlanet}`,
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
    message: "Grah Gochar details fetched successfully",
    data: result,
  });
});

exports.getPlanetNakshatraTransit = catchAsync(async (req, res, next) => {
  /*
  Example request:
  POST http://localhost:9856/api/user/planetNakshatraTransit/sun

  Body:
  {
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en",
  "pada_transit": 1,
  "sign_lan": 0
}
  */

  const {
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    pada_transit = 0,   // 0 = whole Nakshatra, 1 = Pada (quarter) transit
    sign_lan = 0,       // 0 = English, 1 = Sanskrit
  } = req.body;

  const planet = req.params.planet;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!planet || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: planet, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);
  const parsedPadaTransit = Number(pada_transit);
  const parsedSignLan = Number(sign_lan);

  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }

  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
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

  // Validate pada_transit (0 or 1 only)
  if (isNaN(parsedPadaTransit) || (parsedPadaTransit !== 0 && parsedPadaTransit !== 1)) {
    return next(new AppError("pada_transit must be 0 (whole Nakshatra) or 1 (Pada transit)", 400));
  }

  // Validate sign_lan (0 or 1 only)
  if (isNaN(parsedSignLan) || (parsedSignLan !== 0 && parsedSignLan !== 1)) {
    return next(new AppError("sign_lan must be 0 (English) or 1 (Sanskrit)", 400));
  }

  // Validate planet
  const validPlanets = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
  const selectedPlanet = validPlanets.includes(planet.toLowerCase())
    ? planet.toLowerCase()
    : null;

  if (!selectedPlanet) {
    return next(new AppError("Invalid planet: must be one of " + validPlanets.join(", "), 400));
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
    month: parsedMonth,
    year: parsedYear,
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    pada_transit: parsedPadaTransit,
    sign_lan: parsedSignLan,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    `https://astroapi-3.divineapi.com/indian-api/v2/planet-nakshatra-transit/${selectedPlanet}`,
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
    message: "Planet Nakshatra transit details fetched successfully",
    data: result,
  });
});

exports.getPlanetRetrogradeTransit = catchAsync(async (req, res, next) => {
  /*
  Example request:
  POST http://localhost:9856/api/user/planetRetrogradeTransit/mercury

  Body:
  {
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en",
  "sign_lan": 0
}
  */

  const {
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    sign_lan = 0,   // 0 = English, 1 = Sanskrit
  } = req.body;

  const planet = req.params.planet;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!planet || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: planet, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);
  const parsedSignLan = Number(sign_lan);

  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }

  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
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

  // Validate sign_lan (0 or 1 only)
  if (isNaN(parsedSignLan) || (parsedSignLan !== 0 && parsedSignLan !== 1)) {
    return next(new AppError("sign_lan must be 0 (English) or 1 (Sanskrit)", 400));
  }

  // Validate planet
  const validPlanets = ["mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
  const selectedPlanet = validPlanets.includes(planet.toLowerCase())
    ? planet.toLowerCase()
    : null;

  if (!selectedPlanet) {
    return next(new AppError("Invalid planet: must be one of " + validPlanets.join(", "), 400));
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
    month: parsedMonth,
    year: parsedYear,
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    sign_lan: parsedSignLan,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    `https://astroapi-3.divineapi.com/indian-api/v2/planet-retrograde-transit/${selectedPlanet}`,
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
    message: "Planet retrograde transit details fetched successfully",
    data: result,
  });
});

exports.getPlanetCombustionTransit = catchAsync(async (req, res, next) => {
  /*
  Example request:
  POST http://localhost:9856/api/user/planetCombustionTransit/mercury

  Body:
  {
  "month": 11,
  "year": 2025,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en",
  "sign_lan": 0
}
  */

  const {
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
    sign_lan = 0,   // 0 = English, 1 = Sanskrit
  } = req.body;

  const planet = req.params.planet;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!planet || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: planet, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
  const parsedLat = Number(lat);
  const parsedLon = Number(lon);
  const parsedTzone = Number(tzone);
  const parsedSignLan = Number(sign_lan);

  if (isNaN(parsedMonth) || parsedMonth < 1 || parsedMonth > 12) {
    return next(new AppError("Invalid month: must be between 1 and 12", 400));
  }

  if (isNaN(parsedYear) || parsedYear < 1900 || parsedYear > 2100) {
    return next(new AppError("Invalid year: must be between 1900 and 2100", 400));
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

  // Validate sign_lan (0 or 1 only)
  if (isNaN(parsedSignLan) || (parsedSignLan !== 0 && parsedSignLan !== 1)) {
    return next(new AppError("sign_lan must be 0 (English) or 1 (Sanskrit)", 400));
  }

  // Validate planet
  const validPlanets = ["mercury", "venus", "mars", "jupiter", "saturn", "uranus", "neptune", "pluto"];
  const selectedPlanet = validPlanets.includes(planet.toLowerCase())
    ? planet.toLowerCase()
    : null;

  if (!selectedPlanet) {
    return next(new AppError("Invalid planet: must be one of " + validPlanets.join(", "), 400));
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
    month: parsedMonth,
    year: parsedYear,
    place,
    lat: parsedLat,
    lon: parsedLon,
    tzone: parsedTzone,
    lan: language,
    sign_lan: parsedSignLan,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Call Divine API
  // ────────────────────────────────────────────────
  const response = await axios.post(
    `https://astroapi-3.divineapi.com/indian-api/v2/planet-combustion-transit/${selectedPlanet}`,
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
    message: "Planet combustion transit details fetched successfully",
    data: result,
  });
});

exports.getChoghadiyaDetails = catchAsync(async (req, res, next) => {
  /*
  {
  "day": 25,
  "month": 2,
  "year": 2026,
  "place": "Delhi, India",
  "lat": 28.7041,
  "lon": 77.1025,
  "tzone": 5.5,
  "lan": "en"
}
  */
  const {
    day,
    month,
    year,
    place = "Unknown",
    lat,
    lon,
    tzone = 5.5,
    lan = "en",
  } = req.body;

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  if (!day || !month || !year || !lat || !lon) {
    return next(
      new AppError(
        "Required fields missing: day, month, year, lat, lon",
        400
      )
    );
  }

  // Validate numbers and ranges
  const parsedDay = Number(day);
  const parsedMonth = Number(month);
  const parsedYear = Number(year);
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

  if (isNaN(parsedLat) || parsedLat < -90 || parsedLat > 90) {
    return next(new AppError("Invalid latitude: must be between -90 and 90", 400));
  }

  if (isNaN(parsedLon) || parsedLon < -180 || parsedLon > 180) {
    return next(new AppError("Invalid longitude: must be between -180 and 180", 400));
  }

  if (isNaN(parsedTzone) || parsedTzone < -12 || parsedTzone > 14) {
    return next(new AppError("Invalid timezone: must be between -12 and 14", 400));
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
    day: parsedDay,
    month: parsedMonth,
    year: parsedYear,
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
    "https://astroapi-2.divineapi.com/indian-api/v1/find-choghadiya",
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
    message: "Choghadiya details fetched successfully",
    data: result,
  });
});