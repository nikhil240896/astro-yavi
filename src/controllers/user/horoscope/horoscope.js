const axios = require("axios");
const moment = require("moment-timezone");
const HoroscopePlan = require("../../../models/horoscopePlan");
const HoroscopeTransaction = require("../../../models/horoscopeTransaction");
const ZodiacImage = require("../../../models/zodiacImage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getZodiacSignFromDOB = require("../../../utils/getZodiacSignFromDOB");
const {
  normalizeHoroscopePrediction,
} = require("../../../utils/normalizeHoroscope");
const sendWhatsappMessage = require("../../../utils/whatsappService");

// const DIVINE_API_BASE_URL = "https://astroapi-5-translator.divineapi.com/api/v5";
const DIVINE_API_BASE_URL = "https://astroapi-5.divineapi.com/api/v5";

// exports.getpersonalisedHoroscope = catchAsync(async (req, res, next) => {

//   const { language = "en", day = "today" } = req.body;

//   // Get authenticated user from middleware
//   const user = req.user;
//   const userId = user._id;

//   // Get current Indian time
//   const nowIST = new Date(
//     new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
//   );

//   // Check if user has any active horoscope plan
//   const activeHoroscopePlan = await HoroscopeTransaction.findOne({
//     user: userId,
//     status: "success",
//     expiryDate: { $gt: nowIST },
//   });

//   const isHoroscopePlanActive = !!activeHoroscopePlan;

//   // Get DOB from user document
//   const dob = user.dob;
//   if (!dob) {
//     return next(new AppError("Your date of birth is not set in profile", 400));
//   }

//   // Calculate zodiac sign using helper
//   const zodiacSign = getZodiacSignFromDOB(dob);

//   if (!zodiacSign) {
//     return next(new AppError("Could not determine zodiac sign from DOB", 400));
//   }

//   // Even though we have single sign, we keep array format as per your requirement
//   const zodiacNames = [zodiacSign];

//   if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
//     return next(new AppError("zodiacNames must be a non-empty array", 400));
//   }

//   const validZodiacSigns = [
//     "aries",
//     "taurus",
//     "gemini",
//     "cancer",
//     "leo",
//     "virgo",
//     "libra",
//     "scorpio",
//     "sagittarius",
//     "capricorn",
//     "aquarius",
//     "pisces",
//   ];

//   // Validate day parameter
//   const validDays = ["yesterday", "today", "tomorrow"];
//   const hDay = validDays.includes(day.toLowerCase()) ? day.toLowerCase() : "today";

//   const apiKey = process.env.DEVINE_API_KEY;
//   const accessToken = process.env.DEVINE_ACCESS_TOKEN;

//   if (!apiKey || !accessToken) {
//     return next(new AppError("Divine API credentials are missing in environment variables", 500));
//   }

//   const headers = {
//     Authorization: `Bearer ${accessToken}`,
//     "Content-Type": "application/json",
//   };

//   const results = [];

//   for (const zodiacInput of zodiacNames) {
//     const sign = zodiacInput.toLowerCase().trim();

//     if (!validZodiacSigns.includes(sign)) {
//       results.push({
//         zodiacName: zodiacInput,
//         error: "Invalid zodiac sign",
//       });
//       continue;
//     }

//     try {
//       const response = await axios.post(
//         `${DIVINE_API_BASE_URL}/daily-horoscope`,
//         {
//           api_key: apiKey,
//           sign: sign,
//           h_day: hDay,
//           tzone: 5.5,           // IST – change if needed or make dynamic
//           lan: language,
//         },
//         { headers }
//       );

//       if (response.data?.success === 1) {
//         results.push({
//           zodiacName: sign,
//           prediction: response.data.data,
//         });
//       } else {
//         results.push({
//           zodiacName: sign,
//           error: "API returned unsuccessful response",
//           details: response.data,
//         });
//       }
//     } catch (error) {
//       let errorMsg = error.message;
//       if (error.response?.data) {
//         errorMsg = error.response.data.message || JSON.stringify(error.response.data);
//       }

//       results.push({
//         zodiacName: sign,
//         error: errorMsg,
//       });
//     }
//   }

//   res.status(200).json({
//     status: true,
//     message: "Daily horoscopes fetched successfully",
//     isHoroscopePlanActive,
//     day: hDay,
//     language,
//     data: results,
//   });
// });

exports.getpersonalisedHoroscope = catchAsync(async (req, res, next) => {
  const { language = "en", day = "today" } = req.body;

  // Get authenticated user from middleware
  const user = req.user;
  const userId = user._id;

  // Get current Indian time
  const nowIST = new Date(
    new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }),
  );

  // Check if user has any active horoscope plan
  const activeHoroscopePlan = await HoroscopeTransaction.findOne({
    user: userId,
    status: "success",
    expiryDate: { $gt: nowIST },
  });
  const isHoroscopePlanActive = !!activeHoroscopePlan;

  // Get DOB from user document
  const dob = user.dob;
  if (!dob) {
    return next(new AppError("Your date of birth is not set in profile", 400));
  }

  // Calculate zodiac sign using helper
  const zodiacSign = getZodiacSignFromDOB(dob);
  if (!zodiacSign) {
    return next(new AppError("Could not determine zodiac sign from DOB", 400));
  }

  // Even though we have single sign, we keep array format as per your requirement
  const zodiacNames = [zodiacSign];
  if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
    return next(new AppError("zodiacNames must be a non-empty array", 400));
  }

  const validZodiacSigns = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];

  // Validate day parameter
  const validDays = ["yesterday", "today", "tomorrow"];
  const hDay = validDays.includes(day.toLowerCase())
    ? day.toLowerCase()
    : "today";

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(
      new AppError(
        "Divine API credentials are missing in environment variables",
        500,
      ),
    );
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const results = [];

  for (const zodiacInput of zodiacNames) {
    const sign = zodiacInput.toLowerCase().trim();

    if (!validZodiacSigns.includes(sign)) {
      results.push({
        zodiacName: zodiacInput,
        error: "Invalid zodiac sign",
      });
      continue;
    }

    try {
      const response = await axios.post(
        `${DIVINE_API_BASE_URL}/daily-horoscope`,
        {
          api_key: apiKey,
          sign: sign,
          h_day: hDay,
          tzone: 5.5, // IST – change if needed or make dynamic
          lan: language,
        },
        { headers },
      );

      if (response.data?.success === 1) {
        results.push({
          zodiacName: sign,
          prediction: normalizeHoroscopePrediction(response.data.data), // <-- normalized here
        });
      } else {
        results.push({
          zodiacName: sign,
          error: "API returned unsuccessful response",
          details: response.data,
        });
      }
    } catch (error) {
      let errorMsg = error.message;
      if (error.response?.data) {
        errorMsg =
          error.response.data.message || JSON.stringify(error.response.data);
      }
      results.push({
        zodiacName: sign,
        error: errorMsg,
      });
    }
  }

  res.status(200).json({
    status: true,
    message: "Daily horoscopes fetched successfully",
    isHoroscopePlanActive,
    day: hDay,
    language,
    data: results,
  });
});

exports.getDailyHoroscope = catchAsync(async (req, res, next) => {
  const { zodiacNames, language = "en", day = "today" } = req.body;

  if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
    return next(new AppError("zodiacNames must be a non-empty array", 400));
  }

  const validZodiacSigns = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];

  // Validate day parameter
  const validDays = ["yesterday", "today", "tomorrow"];
  const hDay = validDays.includes(day.toLowerCase())
    ? day.toLowerCase()
    : "today";

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(
      new AppError(
        "Divine API credentials are missing in environment variables",
        500,
      ),
    );
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const results = [];

  for (const zodiacInput of zodiacNames) {
    const sign = zodiacInput.toLowerCase().trim();

    if (!validZodiacSigns.includes(sign)) {
      results.push({
        zodiacName: zodiacInput,
        error: "Invalid zodiac sign",
      });
      continue;
    }

    try {
      const response = await axios.post(
        `${DIVINE_API_BASE_URL}/daily-horoscope`,
        {
          api_key: apiKey,
          sign: sign,
          h_day: hDay,
          tzone: 5.5, // IST – change if needed or make dynamic
          lan: language,
        },
        { headers },
      );

      if (response.data?.success === 1) {
        results.push({
          zodiacName: sign,
          prediction: response.data.data,
        });
      } else {
        results.push({
          zodiacName: sign,
          error: "API returned unsuccessful response",
          details: response.data,
        });
      }
    } catch (error) {
      let errorMsg = error.message;
      if (error.response?.data) {
        errorMsg =
          error.response.data.message || JSON.stringify(error.response.data);
      }

      results.push({
        zodiacName: sign,
        error: errorMsg,
      });
    }
  }

  res.status(200).json({
    status: true,
    message: "Daily horoscopes fetched successfully",
    day: hDay,
    language,
    data: results,
  });
});

exports.getTomorrowHoroscope = catchAsync(async (req, res, next) => {
  const { zodiacNames, language = "en", day = "tomorrow" } = req.body;

  if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
    return next(new AppError("zodiacNames must be a non-empty array", 400));
  }

  const validZodiacSigns = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];

  // Validate day parameter
  const validDays = ["yesterday", "today", "tomorrow"];
  const hDay = validDays.includes(day.toLowerCase())
    ? day.toLowerCase()
    : "today";

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(
      new AppError(
        "Divine API credentials are missing in environment variables",
        500,
      ),
    );
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const results = [];

  for (const zodiacInput of zodiacNames) {
    const sign = zodiacInput.toLowerCase().trim();

    if (!validZodiacSigns.includes(sign)) {
      results.push({
        zodiacName: zodiacInput,
        error: "Invalid zodiac sign",
      });
      continue;
    }

    try {
      const response = await axios.post(
        `${DIVINE_API_BASE_URL}/daily-horoscope`,
        {
          api_key: apiKey,
          sign: sign,
          h_day: hDay,
          tzone: 5.5, // IST – change if needed or make dynamic
          lan: language,
        },
        { headers },
      );

      if (response.data?.success === 1) {
        results.push({
          zodiacName: sign,
          prediction: response.data.data,
        });
      } else {
        results.push({
          zodiacName: sign,
          error: "API returned unsuccessful response",
          details: response.data,
        });
      }
    } catch (error) {
      let errorMsg = error.message;
      if (error.response?.data) {
        errorMsg =
          error.response.data.message || JSON.stringify(error.response.data);
      }

      results.push({
        zodiacName: sign,
        error: errorMsg,
      });
    }
  }

  res.status(200).json({
    status: true,
    message: "Daily horoscopes fetched successfully",
    day: hDay,
    language,
    data: results,
  });
});
exports.getYesterdayHoroscope = catchAsync(async (req, res, next) => {
  const { zodiacNames, language = "en", day = "yesterday" } = req.body;

  if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
    return next(new AppError("zodiacNames must be a non-empty array", 400));
  }

  const validZodiacSigns = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];

  // Validate day parameter
  const validDays = ["yesterday", "today", "tomorrow"];
  const hDay = validDays.includes(day.toLowerCase())
    ? day.toLowerCase()
    : "today";

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(
      new AppError(
        "Divine API credentials are missing in environment variables",
        500,
      ),
    );
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const results = [];

  for (const zodiacInput of zodiacNames) {
    const sign = zodiacInput.toLowerCase().trim();

    if (!validZodiacSigns.includes(sign)) {
      results.push({
        zodiacName: zodiacInput,
        error: "Invalid zodiac sign",
      });
      continue;
    }

    try {
      const response = await axios.post(
        `${DIVINE_API_BASE_URL}/daily-horoscope`,
        {
          api_key: apiKey,
          sign: sign,
          h_day: hDay,
          tzone: 5.5, // IST – change if needed or make dynamic
          lan: language,
        },
        { headers },
      );

      if (response.data?.success === 1) {
        results.push({
          zodiacName: sign,
          prediction: response.data.data,
        });
      } else {
        results.push({
          zodiacName: sign,
          error: "API returned unsuccessful response",
          details: response.data,
        });
      }
    } catch (error) {
      let errorMsg = error.message;
      if (error.response?.data) {
        errorMsg =
          error.response.data.message || JSON.stringify(error.response.data);
      }

      results.push({
        zodiacName: sign,
        error: errorMsg,
      });
    }
  }

  res.status(200).json({
    status: true,
    message: "Daily horoscopes fetched successfully",
    day: hDay,
    language,
    data: results,
  });
});
exports.getMonthlyHoroscope = catchAsync(async (req, res, next) => {
  const { zodiacNames, language = "en", month = "current" } = req.body;

  if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
    return next(new AppError("zodiacNames must be a non-empty array", 400));
  }

  const validZodiacSigns = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];

  // Validate month parameter
  const validMonths = ["current", "prev", "next"];
  const selectedMonth = validMonths.includes(month.toLowerCase())
    ? month.toLowerCase()
    : "current";

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(
      new AppError(
        "Divine API credentials are missing in environment variables",
        500,
      ),
    );
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const results = [];

  for (const zodiacInput of zodiacNames) {
    const sign = zodiacInput.toLowerCase().trim();

    if (!validZodiacSigns.includes(sign)) {
      results.push({
        zodiacName: zodiacInput,
        error: "Invalid zodiac sign",
      });
      continue;
    }

    try {
      const response = await axios.post(
        `${DIVINE_API_BASE_URL}/monthly-horoscope`,
        {
          api_key: apiKey,
          sign: sign,
          month: selectedMonth,
          tzone: 5.5, // IST – you can make this dynamic later via req.body.tzone
          lan: language,
        },
        { headers },
      );

      if (response.data?.success === 1) {
        results.push({
          zodiacName: sign,
          prediction: response.data.data, // contains sign, month, monthly_horoscope {personal, health, ...}
        });
      } else {
        results.push({
          zodiacName: sign,
          error: "API returned unsuccessful response",
          details: response.data,
        });
      }
    } catch (error) {
      let errorMsg = error.message;
      if (error.response?.data) {
        errorMsg =
          error.response.data.message || JSON.stringify(error.response.data);
      }

      results.push({
        zodiacName: sign,
        error: errorMsg,
      });
    }
  }

  res.status(200).json({
    status: true,
    message: "Monthly horoscopes fetched successfully",
    month: selectedMonth,
    language,
    data: results,
  });
});
exports.getYearlyHoroscope = catchAsync(async (req, res, next) => {
  const { zodiacNames, language = "en", year = "current" } = req.body;

  if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
    return next(new AppError("zodiacNames must be a non-empty array", 400));
  }

  const validZodiacSigns = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];

  // Validate year parameter
  const validYears = ["current", "prev", "next"];
  const selectedYear = validYears.includes(year.toLowerCase())
    ? year.toLowerCase()
    : "current";

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(
      new AppError(
        "Divine API credentials are missing in environment variables",
        500,
      ),
    );
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const results = [];

  for (const zodiacInput of zodiacNames) {
    const sign = zodiacInput.toLowerCase().trim();

    if (!validZodiacSigns.includes(sign)) {
      results.push({
        zodiacName: zodiacInput,
        error: "Invalid zodiac sign",
      });
      continue;
    }

    try {
      const response = await axios.post(
        `${DIVINE_API_BASE_URL}/yearly-horoscope`,
        {
          api_key: apiKey,
          sign: sign,
          year: selectedYear,
          tzone: 5.5, // IST – you can make this dynamic later via req.body.tzone
          lan: language,
        },
        { headers },
      );

      if (response.data?.success === 1) {
        results.push({
          zodiacName: sign,
          prediction: response.data.data, // contains sign, year, yearly_horoscope {personal, career, love, ...}
        });
      } else {
        results.push({
          zodiacName: sign,
          error: "API returned unsuccessful response",
          details: response.data,
        });
      }
    } catch (error) {
      let errorMsg = error.message;
      if (error.response?.data) {
        errorMsg =
          error.response.data.message || JSON.stringify(error.response.data);
      }

      results.push({
        zodiacName: sign,
        error: errorMsg,
      });
    }
  }

  res.status(200).json({
    status: true,
    message: "Yearly horoscopes fetched successfully",
    year: selectedYear,
    language,
    data: results,
  });
});
exports.getWeeklyHoroscope = catchAsync(async (req, res, next) => {
  const { zodiacNames, language = "en", week = "current" } = req.body;

  if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
    return next(new AppError("zodiacNames must be a non-empty array", 400));
  }

  const validZodiacSigns = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];

  // Validate week parameter
  const validWeeks = ["current", "prev", "next"];
  const selectedWeek = validWeeks.includes(week.toLowerCase())
    ? week.toLowerCase()
    : "current";

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(
      new AppError(
        "Divine API credentials are missing in environment variables",
        500,
      ),
    );
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const results = [];

  for (const zodiacInput of zodiacNames) {
    const sign = zodiacInput.toLowerCase().trim();

    if (!validZodiacSigns.includes(sign)) {
      results.push({
        zodiacName: zodiacInput,
        error: "Invalid zodiac sign",
      });
      continue;
    }

    try {
      const response = await axios.post(
        `${DIVINE_API_BASE_URL}/weekly-horoscope`,
        {
          api_key: apiKey,
          sign: sign,
          week: selectedWeek,
          tzone: 5.5, // IST – change to dynamic later if needed (req.body.tzone ?? 5.5)
          lan: language,
        },
        { headers },
      );

      if (response.data?.success === 1) {
        results.push({
          zodiacName: sign,
          prediction: response.data.data, // contains sign, week (date range), weekly_horoscope {personal, health, ...}, lucky_color_codes, horoscope_percentage, etc.
        });
      } else {
        results.push({
          zodiacName: sign,
          error: "API returned unsuccessful response",
          details: response.data,
        });
      }
    } catch (error) {
      let errorMsg = error.message;
      if (error.response?.data) {
        errorMsg =
          error.response.data.message || JSON.stringify(error.response.data);
      }

      results.push({
        zodiacName: sign,
        error: errorMsg,
      });
    }
  }

  res.status(200).json({
    status: true,
    message: "Weekly horoscopes fetched successfully",
    week: selectedWeek,
    language,
    data: results,
  });
});

// exports.getActiveUsersHoroscopes = catchAsync(async (req, res, next) => {
//   // Pagination
//   const page = parseInt(req.query.page, 10) || 1;
//   const limit = parseInt(req.query.limit, 10) || 20;
//   const skip = (page - 1) * limit;

//   // Current Indian time (start of day)
//   const nowIST = moment().tz("Asia/Kolkata").startOf('day').toDate();

//   // Total count
//   const totalActive = await HoroscopeTransaction.countDocuments({
//     status: "success",
//     expiryDate: { $gt: nowIST },
//   });

//   // Get paginated active transactions
//   const activeTransactions = await HoroscopeTransaction.find({
//     status: "success",
//     expiryDate: { $gt: nowIST },
//   })
//     .populate("user", "mobile countryCode dob")   // Added countryCode
//     .skip(skip)
//     .limit(limit)
//     .sort({ createdAt: -1 });

//   // Pre-load all Zodiac Images for fast lookup
//   const zodiacImages = await ZodiacImage.find({});
//   const zodiacImageMap = new Map();

//   zodiacImages.forEach((z) => {
//     const key = z.zodiacSign.toLowerCase().trim();
//     zodiacImageMap.set(key, z.imageUrl);
//   });

//   const results = [];

//   const apiKey = process.env.DEVINE_API_KEY;
//   const accessToken = process.env.DEVINE_ACCESS_TOKEN;

//   if (!apiKey || !accessToken) {
//     return next(new AppError("Divine API credentials are missing", 500));
//   }

//   const headers = {
//     Authorization: `Bearer ${accessToken}`,
//     "Content-Type": "application/json",
//   };

//   const validZodiacSigns = [
//     "aries", "taurus", "gemini", "cancer", "leo", "virgo",
//     "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
//   ];

//   const language = "en";
//   const day = "today";
//   const hDay = day.toLowerCase();

//   for (const transaction of activeTransactions) {
//     const user = transaction.user;

//     if (!user?.mobile) {
//       continue;
//     }

//     let horoscopeData = null;
//     let error = null;

//     // Format Mobile with Country Code (e.g., 919632580741)
//     const countryCodeClean = user.countryCode
//       ? user.countryCode.replace("+", "").trim()
//       : "91";

//     const formattedMobile = `${countryCodeClean}${user.mobile}`;

//     if (!user.dob) {
//       error = "Date of birth not set";
//     } else {
//       const zodiacSign = getZodiacSignFromDOB(user.dob);

//       if (!zodiacSign) {
//         error = "Could not determine zodiac sign";
//       } else {
//         const sign = zodiacSign.toLowerCase().trim();

//         if (!validZodiacSigns.includes(sign)) {
//           error = "Invalid zodiac sign";
//         } else {
//           try {
//             const response = await axios.post(
//               `${DIVINE_API_BASE_URL}/daily-horoscope`,
//               {
//                 api_key: apiKey,
//                 sign: sign,
//                 h_day: hDay,
//                 tzone: 5.5,
//                 lan: language,
//               },
//               { headers }
//             );

//             if (response.data?.success === 1) {
//               const imageUrl = zodiacImageMap.get(sign) || null;

//               horoscopeData = {
//                 zodiacName: sign,
//                 zodiacImage: imageUrl,           // ← Added
//                 prediction: response.data.data,
//                 day: hDay,
//                 language,
//               };
//             } else {
//               error = "API returned unsuccessful response";
//             }
//           } catch (err) {
//             error = err.response?.data?.message || err.message;
//           }
//         }
//       }
//     }

//     results.push({
//       mobile: formattedMobile,        // ← Fixed with country code
//       horoscope: horoscopeData,
//       error,
//     });
//   }

//   const totalPages = Math.ceil(totalActive / limit);

//   res.status(200).json({
//     status: true,
//     message: "Active users horoscopes fetched successfully",
//     pagination: {
//       totalUsers: totalActive,
//       totalPages,
//       currentPage: page,
//       limit,
//       hasNext: page < totalPages,
//       hasPrev: page > 1,
//     },
//     data: results,
//   });
// });

exports.getActiveUsersHoroscopes = catchAsync(async (req, res, next) => {
  // Pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;
  const skip = (page - 1) * limit;

  // Current Indian time (start of day)
  const nowIST = moment().tz("Asia/Kolkata").startOf("day").toDate();

  // ── Get only WhatsApp type plan IDs first ──
  const whatsappPlans = await HoroscopePlan.find(
    { notifyType: "whatsapp" },
    { _id: 1 },
  );
  const whatsappPlanIds = whatsappPlans.map((p) => p._id);

  const baseFilter = {
    status: "success",
    expiryDate: { $gt: nowIST },
    horoscopePlan: { $in: whatsappPlanIds },
  };

  // Total count
  const totalActive = await HoroscopeTransaction.countDocuments(baseFilter);

  // Get paginated active transactions
  const activeTransactions = await HoroscopeTransaction.find(baseFilter)
    .populate("user", "mobile countryCode dob") // Added countryCode
    .skip(skip)
    .limit(limit)
    .sort({ createdAt: -1 });

  // Pre-load all Zodiac Images for fast lookup
  const zodiacImages = await ZodiacImage.find({});
  const zodiacImageMap = new Map();

  zodiacImages.forEach((z) => {
    const key = z.zodiacSign.toLowerCase().trim();
    zodiacImageMap.set(key, z.imageUrl);
  });

  const results = [];

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(new AppError("Divine API credentials are missing", 500));
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const validZodiacSigns = [
    "aries",
    "taurus",
    "gemini",
    "cancer",
    "leo",
    "virgo",
    "libra",
    "scorpio",
    "sagittarius",
    "capricorn",
    "aquarius",
    "pisces",
  ];

  const language = "en";
  const day = "today";
  const hDay = day.toLowerCase();

  for (const transaction of activeTransactions) {
    const user = transaction.user;

    if (!user?.mobile) {
      continue;
    }

    let horoscopeData = null;
    let error = null;

    // Format Mobile with Country Code (e.g., 919632580741)
    const countryCodeClean = user.countryCode
      ? user.countryCode.replace("+", "").trim()
      : "91";

    const formattedMobile = `${countryCodeClean}${user.mobile}`;

    if (!user.dob) {
      error = "Date of birth not set";
    } else {
      const zodiacSign = getZodiacSignFromDOB(user.dob);

      if (!zodiacSign) {
        error = "Could not determine zodiac sign";
      } else {
        const sign = zodiacSign.toLowerCase().trim();

        if (!validZodiacSigns.includes(sign)) {
          error = "Invalid zodiac sign";
        } else {
          try {
            const response = await axios.post(
              `${DIVINE_API_BASE_URL}/daily-horoscope`,
              {
                api_key: apiKey,
                sign: sign,
                h_day: hDay,
                tzone: 5.5,
                lan: language,
              },
              { headers },
            );

            if (response.data?.success === 1) {
              const imageUrl = zodiacImageMap.get(sign) || null;

              horoscopeData = {
                zodiacName: sign,
                zodiacImage: imageUrl, // ← Added
                prediction: response.data.data,
                day: hDay,
                language,
              };
            } else {
              error = "API returned unsuccessful response";
            }
          } catch (err) {
            error = err.response?.data?.message || err.message;
          }
        }
      }
    }

    results.push({
      mobile: formattedMobile, // ← Fixed with country code
      horoscope: horoscopeData,
      error,
    });
  }

  const totalPages = Math.ceil(totalActive / limit);

  res.status(200).json({
    status: true,
    message: "Active users horoscopes fetched successfully",
    pagination: {
      totalUsers: totalActive,
      totalPages,
      currentPage: page,
      limit,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
    data: results,
  });
});

const ASTROLOGY_API_BASE_URL = "https://json.astrologyapi.com/v1";

// exports.getMonthlyHoroscope = catchAsync(async (req, res, next) => {
//   const { zodiacNames, language = "en" } = req.body;

//   if (!Array.isArray(zodiacNames) || zodiacNames.length === 0) {
//     return next(new AppError("zodiacNames must be a non-empty array", 400));
//   }

//   const validZodiacNames = [
//     "aries",
//     "taurus",
//     "gemini",
//     "cancer",
//     "leo",
//     "virgo",
//     "libra",
//     "scorpio",
//     "sagittarius",
//     "capricorn",
//     "aquarius",
//     "pisces",
//   ];

//   const authString = Buffer.from(
//     `${process.env.ASTROLOGY_API_USER_ID_HORO}:${process.env.ASTROLOGY_API_KEY_HORO}`
//   ).toString("base64");

//   const headers = {
//     Authorization: `Basic ${authString}`,
//     "Content-Type": "application/json",
//     "Accept-Language": language,
//   };

//   const requestData = { timezone: 5.5 };

//   const results = [];

//   for (const zodiacName of zodiacNames) {
//     const normalizedZodiacName = zodiacName.toLowerCase();

//     if (!validZodiacNames.includes(normalizedZodiacName)) {
//       results.push({
//         zodiacName,
//         error: "Invalid zodiac name",
//       });
//       continue;
//     }

//     try {
//       const response = await axios.post(
//         `${ASTROLOGY_API_BASE_URL}/horoscope_prediction/monthly/${normalizedZodiacName}`,
//         requestData,
//         { headers }
//       );

//       if (response.status === 200) {
//         results.push({
//           zodiacName: normalizedZodiacName,
//           prediction: response.data,
//         });
//       } else {
//         results.push({
//           zodiacName: normalizedZodiacName,
//           error: `API error: ${response.status}`,
//         });
//       }
//     } catch (error) {
//       results.push({
//         zodiacName: normalizedZodiacName,
//         error: error.message,
//       });
//     }
//   }

//   res.status(200).json({
//     status: true,
//     message: "Daily horoscopes fetched",
//     data: results,
//   });
// });

exports.getKundliDetails = catchAsync(async (req, res, next) => {
  const {
    name,
    dob, // YYYY-MM-DD
    tob, // HH:MM (24-hour)
    place,
    latitude,
    longitude,
    timezone = 5.5,
    gender,
    language = "en",
    varshaphal_year = new Date().getFullYear(),
    sections = [],
    chartTypes = ["D1", "D9"],
  } = req.body;

  console.log(req.body, "Request Body");

  // ================== INPUT VALIDATIONS ==================
  if (!name || !dob || !tob || !place || !latitude || !longitude || !gender) {
    return next(
      new AppError(
        "Required fields missing: name, dob, tob, place, latitude, longitude, gender",
        400,
      ),
    );
  }

  const dobRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dobRegex.test(dob))
    return next(new AppError("Invalid DOB format. Use YYYY-MM-DD", 400));

  const tobRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!tobRegex.test(tob))
    return next(new AppError("Invalid TOB format. Use HH:MM (24-hour)", 400));

  const validGenders = ["male", "female", "other"];
  if (!validGenders.includes(gender.toLowerCase()))
    return next(new AppError("Gender must be male, female, or other", 400));

  const lat = parseFloat(latitude);
  const lon = parseFloat(longitude);
  const tz = parseFloat(timezone);

  if (isNaN(lat) || lat < -90 || lat > 90)
    return next(new AppError("Latitude must be between -90 and 90", 400));
  if (isNaN(lon) || lon < -180 || lon > 180)
    return next(new AppError("Longitude must be between -180 and 180", 400));
  if (isNaN(tz) || tz < -12 || tz > 14)
    return next(new AppError("Timezone must be between -12 and 14", 400));

  const validLanguages = ["en", "hi"];
  if (!validLanguages.includes(language.toLowerCase()))
    return next(new AppError("Language must be 'en' or 'hi'", 400));

  const year = parseInt(varshaphal_year);
  if (isNaN(year) || year < 1900 || year > 2100)
    return next(new AppError("Invalid varshaphal year", 400));

  const validChartTypes = [
    "chalit",
    "SUN",
    "MOON",
    "D1",
    "D2",
    "D3",
    "D4",
    "D5",
    "D7",
    "D8",
    "D9",
    "D10",
    "D12",
    "D16",
    "D20",
    "D24",
    "D27",
    "D30",
    "D40",
    "D45",
    "D60",
  ];
  if (chartTypes.some((chart) => !validChartTypes.includes(chart)))
    return next(new AppError("Invalid chart type", 400));

  // ================== PARSE DATE & TIME ==================
  const [dobYear, month, day] = dob.split("-").map(Number);
  const [hour, minute] = tob.split(":").map(Number);

  // ================== REQUEST DATA ==================
  const requestData = {
    day,
    month,
    year: dobYear,
    hour,
    min: minute,
    lat,
    lon,
    tzone: tz,
    language: language.toLowerCase(),
    planetColor: "#ff0000",
    signColor: "#00ff00",
    lineColor: "#0000ff",
    chartType: "north",
  };

  const varshaphalRequestData = { ...requestData, varshaphal_year: year };

  // ================== AUTH HEADERS ==================
  const authString = Buffer.from(
    `${process.env.ASTROLOGY_API_USER_ID}:${process.env.ASTROLOGY_API_KEY}`,
  ).toString("base64");
  const headers = {
    Authorization: `Basic ${authString}`,
    "Content-Type": "application/json",
  };

  const planets = [
    "sun",
    "moon",
    "mars",
    "mercury",
    "jupiter",
    "venus",
    "saturn",
  ];

  // ================== ALL SECTIONS ==================
  const allSections = [
    "basicDetails",
    "astroDetails",
    "planetaryPositions",
    "lalkitab",
    "varshaphal",
    "kpSystem",
    "panchang",
    "ashtakvarga",
    "dosha",
    "remedies",
    "suggestions",
    "numero",
    "nakshatra",
    "dasha",
    "reports",
    "charts",
    "ghatChakra",
    "mahaVimshottariDasha",
    "antardasha",
    "nakshatraNandi",
  ];

  const sectionsToFetch = sections.length > 0 ? sections : allSections;

  // ================== INITIALIZE kundliDetails ==================
  const kundliDetails = {};
  sectionsToFetch.forEach((section) => {
    switch (section) {
      case "basicDetails":
        kundliDetails.basicDetails = {};
        break;
      case "astroDetails":
        kundliDetails.astroDetails = {};
        break;
      case "planetaryPositions":
        kundliDetails.planetaryPositions = [];
        break;
      case "lalkitab":
        kundliDetails.lalkitab = {
          horoscope: {},
          debts: {},
          houses: {},
          planets: {},
          remedies: {},
        };
        break;
      case "varshaphal":
        kundliDetails.varshaphal = {
          details: {},
          planets: {},
          muntha: {},
          muddaDasha: {},
          panchavargeeya: {},
          harshaBala: {},
          sahamPoints: {},
          yoga: {},
          yearChart: {},
          monthChart: {},
        };
        break;
      case "kpSystem":
        kundliDetails.kpSystem = {
          planets: {},
          houseCusps: {},
          birthChart: {},
          houseSignificator: {},
          planetSignificator: {},
        };
        break;
      case "panchang":
        kundliDetails.panchang = {};
        break;
      case "ashtakvarga":
        kundliDetails.ashtakvarga = { planetAshtak: {}, sarvashtak: {} };
        break;
      case "dosha":
        kundliDetails.dosha = {
          kalsarpa: {},
          manglik: {},
          sadhesati: {},
          pitraDosha: {},
        };
        break;
      case "remedies":
        kundliDetails.remedies = { lalkitab: {} };
        break;
      case "suggestions":
        kundliDetails.suggestions = { gem: {}, rudraksha: {} };
        break;
      case "numero":
        kundliDetails.numero = {};
        break;
      case "nakshatra":
        kundliDetails.nakshatra = {};
        break;
      case "dasha":
        kundliDetails.dasha = { vimshottari: {}, char: {}, yogini: {} };
        break;
      case "reports":
        kundliDetails.reports = {
          ascendant: {},
          house: {},
          planet: {},
          natalChartInterpretation: {},
        };
        break;
      case "charts":
        kundliDetails.charts = {};
        break;
      case "ghatChakra":
        kundliDetails.ghatChakra = {};
        break;
      case "mahaVimshottariDasha":
        kundliDetails.mahaVimshottariDasha = {};
        break;
      case "antardasha":
        kundliDetails.antardasha = {};
        break;
      case "nakshatraNandi":
        kundliDetails.nakshatraNandi = {};
        break;
      default:
        break;
    }
  });

  try {
    const requests = [];

    // ================== API REQUESTS ==================
    if (sectionsToFetch.includes("basicDetails")) {
      requests.push({
        name: "birth_details",
        url: `${ASTROLOGY_API_BASE_URL}/birth_details`,
        data: requestData,
      });
      requests.push({
        name: "ayanamsha",
        url: `${ASTROLOGY_API_BASE_URL}/ayanamsha`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("astroDetails")) {
      requests.push({
        name: "astro_details",
        url: `${ASTROLOGY_API_BASE_URL}/astro_details`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("planetaryPositions")) {
      requests.push({
        name: "planets",
        url: `${ASTROLOGY_API_BASE_URL}/planets/extended`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("lalkitab")) {
      requests.push({
        name: "lalkitab_horoscope",
        url: `${ASTROLOGY_API_BASE_URL}/lalkitab_horoscope`,
        data: requestData,
      });
      requests.push({
        name: "lalkitab_debts",
        url: `${ASTROLOGY_API_BASE_URL}/lalkitab_debts`,
        data: requestData,
      });
      requests.push({
        name: "lalkitab_houses",
        url: `${ASTROLOGY_API_BASE_URL}/lalkitab_houses`,
        data: requestData,
      });
      requests.push({
        name: "lalkitab_planets",
        url: `${ASTROLOGY_API_BASE_URL}/lalkitab_planets`,
        data: requestData,
      });
      planets.forEach((p) =>
        requests.push({
          name: `lalkitab_remedies_${p}`,
          url: `${ASTROLOGY_API_BASE_URL}/lalkitab_remedies/${p}`,
          data: requestData,
        }),
      );
    }

    if (sectionsToFetch.includes("varshaphal")) {
      const endpoints = [
        "details",
        "planets",
        "muntha",
        "mudda_dasha",
        "panchavargeeya_bala",
        "harsha_bala",
        "saham_points",
        "yoga",
        "year_chart",
        "month_chart",
      ];
      endpoints.forEach((ep) =>
        requests.push({
          name: `varshaphal_${ep}`,
          url: `${ASTROLOGY_API_BASE_URL}/varshaphal_${ep}`,
          data: varshaphalRequestData,
        }),
      );
    }

    if (
      sectionsToFetch.includes("kpSystem") ||
      sectionsToFetch.includes("nakshatraNandi")
    ) {
      // Always call kp_planet_significator if either kpSystem or nakshatraNandi is requested
      requests.push({
        name: "kp_planets",
        url: `${ASTROLOGY_API_BASE_URL}/kp_planets`,
        data: requestData,
      });
      requests.push({
        name: "kp_house_cusps",
        url: `${ASTROLOGY_API_BASE_URL}/kp_house_cusps`,
        data: requestData,
      });
      requests.push({
        name: "kp_birth_chart",
        url: `${ASTROLOGY_API_BASE_URL}/kp_birth_chart`,
        data: requestData,
      });
      requests.push({
        name: "kp_house_significator",
        url: `${ASTROLOGY_API_BASE_URL}/kp_house_significator`,
        data: requestData,
      });
      requests.push({
        name: "kp_planet_significator",
        url: `${ASTROLOGY_API_BASE_URL}/kp_planet_significator`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("panchang")) {
      requests.push({
        name: "basic_panchang",
        url: `${ASTROLOGY_API_BASE_URL}/basic_panchang`,
        data: requestData,
      });
      requests.push({
        name: "advanced_panchang",
        url: `${ASTROLOGY_API_BASE_URL}/advanced_panchang`,
        data: requestData,
      });
      requests.push({
        name: "hora_muhurta",
        url: `${ASTROLOGY_API_BASE_URL}/hora_muhurta`,
        data: requestData,
      });
      requests.push({
        name: "chaughadiya_muhurta",
        url: `${ASTROLOGY_API_BASE_URL}/chaughadiya_muhurta`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("ashtakvarga")) {
      planets.forEach((p) =>
        requests.push({
          name: `planet_ashtak_${p}`,
          url: `${ASTROLOGY_API_BASE_URL}/planet_ashtak/${p}`,
          data: requestData,
        }),
      );
      requests.push({
        name: "sarvashtak",
        url: `${ASTROLOGY_API_BASE_URL}/sarvashtak`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("dosha")) {
      requests.push({
        name: "kalsarpa_details",
        url: `${ASTROLOGY_API_BASE_URL}/kalsarpa_details`,
        data: requestData,
      });
      requests.push({
        name: "manglik",
        url: `${ASTROLOGY_API_BASE_URL}/manglik`,
        data: requestData,
      });
      requests.push({
        name: "sadhesati_current_status",
        url: `${ASTROLOGY_API_BASE_URL}/sadhesati_current_status`,
        data: requestData,
      });
      requests.push({
        name: "sadhesati_life_details",
        url: `${ASTROLOGY_API_BASE_URL}/sadhesati_life_details`,
        data: requestData,
      });
      requests.push({
        name: "pitra_dosha_report",
        url: `${ASTROLOGY_API_BASE_URL}/pitra_dosha_report`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("remedies")) {
      planets.forEach((p) =>
        requests.push({
          name: `lalkitab_remedies_${p}`,
          url: `${ASTROLOGY_API_BASE_URL}/lalkitab_remedies/${p}`,
          data: requestData,
        }),
      );
    }

    if (sectionsToFetch.includes("suggestions")) {
      requests.push({
        name: "basic_gem_suggestion",
        url: `${ASTROLOGY_API_BASE_URL}/basic_gem_suggestion`,
        data: requestData,
      });
      requests.push({
        name: "rudraksha_suggestion",
        url: `${ASTROLOGY_API_BASE_URL}/rudraksha_suggestion`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("numero")) {
      requests.push({
        name: "numero_table",
        url: `${ASTROLOGY_API_BASE_URL}/numero_table`,
        data: requestData,
      });
      requests.push({
        name: "numero_report",
        url: `${ASTROLOGY_API_BASE_URL}/numero_report`,
        data: requestData,
      });
      requests.push({
        name: "numero_prediction_daily",
        url: `${ASTROLOGY_API_BASE_URL}/numero_prediction/daily`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("nakshatra")) {
      requests.push({
        name: "daily_nakshatra_prediction",
        url: `${ASTROLOGY_API_BASE_URL}/daily_nakshatra_prediction`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("dasha")) {
      requests.push({
        name: "current_vdasha",
        url: `${ASTROLOGY_API_BASE_URL}/current_vdasha`,
        data: requestData,
      });
      requests.push({
        name: "current_chardasha",
        url: `${ASTROLOGY_API_BASE_URL}/current_chardasha`,
        data: requestData,
      });
      requests.push({
        name: "current_yogini_dasha",
        url: `${ASTROLOGY_API_BASE_URL}/current_yogini_dasha`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("reports")) {
      requests.push({
        name: "general_ascendant_report",
        url: `${ASTROLOGY_API_BASE_URL}/general_ascendant_report`,
        data: requestData,
      });
      planets.forEach((p) =>
        requests.push({
          name: `general_house_${p}`,
          url: `${ASTROLOGY_API_BASE_URL}/general_house_report/${p}`,
          data: requestData,
        }),
      );
    }

    // ================== CHARTS REQUESTS ==================
    if (sectionsToFetch.includes("charts")) {
      chartTypes.forEach((chartId) => {
        requests.push({
          name: `horo_chart_${chartId.toLowerCase()}`,
          url: `${ASTROLOGY_API_BASE_URL}/horo_chart/${chartId}`,
          data: requestData,
        });
        requests.push({
          name: `horo_chart_image_${chartId.toLowerCase()}`,
          url: `${ASTROLOGY_API_BASE_URL}/horo_chart_image/${chartId}`,
          data: requestData,
        });
      });
    }

    if (sectionsToFetch.includes("ghatChakra")) {
      requests.push({
        name: "ghat_chakra",
        url: `${ASTROLOGY_API_BASE_URL}/ghat_chakra`,
        data: requestData,
      });
    }

    // ================== NEW SECTIONS ==================
    if (sectionsToFetch.includes("mahaVimshottariDasha")) {
      requests.push({
        name: "major_vdasha",
        url: `${ASTROLOGY_API_BASE_URL}/major_vdasha`,
        data: requestData,
      });
    }

    if (sectionsToFetch.includes("antardasha")) {
      requests.push({
        name: "current_vdasha_all",
        url: `${ASTROLOGY_API_BASE_URL}/current_vdasha_all`,
        data: requestData,
      });
    }

    // ================== EXECUTE ALL REQUESTS ==================
    const responses = await Promise.all(
      requests.map(async ({ name, url, data }) => {
        try {
          const response = await axios.post(url, data, { headers });
          return { name, data: response.data };
        } catch (error) {
          console.error(
            `Error in ${name}:`,
            error.response?.data || error.message,
          );
          return {
            name,
            data: null,
            error: error.response?.data || error.message,
          };
        }
      }),
    );

    const failedResponses = responses.filter((r) => r.error);

    // ================== MAP RESPONSES ==================
    responses.forEach(({ name, data }) => {
      if (!data) return;

      if (name === "birth_details" && kundliDetails.basicDetails)
        kundliDetails.basicDetails = { ...kundliDetails.basicDetails, ...data };
      if (name === "ayanamsha" && kundliDetails.basicDetails)
        kundliDetails.basicDetails.ayanamsha = data;
      if (name === "astro_details" && kundliDetails.astroDetails)
        kundliDetails.astroDetails = data;
      if (name === "planets" && kundliDetails.planetaryPositions !== undefined)
        kundliDetails.planetaryPositions = data;

      // Lalkitab
      if (name.startsWith("lalkitab_") && kundliDetails.lalkitab) {
        if (name === "lalkitab_horoscope")
          kundliDetails.lalkitab.horoscope = data;
        if (name === "lalkitab_debts") kundliDetails.lalkitab.debts = data;
        if (name === "lalkitab_houses") kundliDetails.lalkitab.houses = data;
        if (name === "lalkitab_planets") kundliDetails.lalkitab.planets = data;
        if (name.startsWith("lalkitab_remedies_")) {
          const planet = name.replace("lalkitab_remedies_", "");
          kundliDetails.lalkitab.remedies[planet] = data;
        }
      }

      // Varshaphal
      if (name.startsWith("varshaphal_") && kundliDetails.varshaphal) {
        const key = name.replace("varshaphal_", "");
        const map = {
          details: "details",
          planets: "planets",
          muntha: "muntha",
          mudda_dasha: "muddaDasha",
          panchavargeeya_bala: "panchavargeeya",
          harsha_bala: "harshaBala",
          saham_points: "sahamPoints",
          yoga: "yoga",
          year_chart: "yearChart",
          month_chart: "monthChart",
        };
        kundliDetails.varshaphal[map[key]] = data;
      }

      // KP System
      if (sectionsToFetch.includes("kpSystem") && kundliDetails.kpSystem) {
        if (name === "kp_planets") kundliDetails.kpSystem.planets = data;
        if (name === "kp_house_cusps") kundliDetails.kpSystem.houseCusps = data;
        if (name === "kp_birth_chart") kundliDetails.kpSystem.birthChart = data;
        if (name === "kp_house_significator")
          kundliDetails.kpSystem.houseSignificator = data;
        if (name === "kp_planet_significator")
          kundliDetails.kpSystem.planetSignificator = data;
      }

      // Nakshatra Nandi (uses same endpoint as kp_planet_significator)
      if (
        name === "kp_planet_significator" &&
        sectionsToFetch.includes("nakshatraNandi")
      ) {
        kundliDetails.nakshatraNandi = data;
      }

      // Charts
      if (name.startsWith("horo_chart_") && kundliDetails.charts) {
        const chartId = name.replace("horo_chart_", "").toUpperCase();
        kundliDetails.charts[chartId.toLowerCase()] = data;
      }
      if (name.startsWith("horo_chart_image_") && kundliDetails.charts) {
        const chartId = name.replace("horo_chart_image_", "").toUpperCase();
        kundliDetails.charts[`${chartId.toLowerCase()}Image`] = data;
      }

      // New sections
      if (name === "major_vdasha" && kundliDetails.mahaVimshottariDasha)
        kundliDetails.mahaVimshottariDasha = data;
      if (name === "current_vdasha_all" && kundliDetails.antardasha)
        kundliDetails.antardasha = data;

      // Other sections (panchang, dosha, etc.) can be added similarly if needed
    });

    // ================== FINALIZE basicDetails ==================
    if (
      sectionsToFetch.includes("basicDetails") &&
      kundliDetails.basicDetails
    ) {
      kundliDetails.basicDetails = {
        name,
        dob,
        tob,
        place,
        latitude: lat,
        longitude: lon,
        timezone: tz,
        gender: gender.toLowerCase(),
        ascendant:
          kundliDetails.basicDetails.ascendant ||
          kundliDetails.planetaryPositions?.find((p) => p.name === "Ascendant")
            ?.sign ||
          "Unknown",
        moonSign:
          kundliDetails.basicDetails.moon_sign ||
          kundliDetails.planetaryPositions?.find((p) => p.name === "Moon")
            ?.sign ||
          "Unknown",
        sunSign:
          kundliDetails.basicDetails.sun_sign ||
          kundliDetails.planetaryPositions?.find((p) => p.name === "Sun")
            ?.sign ||
          "Unknown",
        sunrise: kundliDetails.basicDetails.sunrise || "Unknown",
        sunset: kundliDetails.basicDetails.sunset || "Unknown",
        ayanamsha: kundliDetails.basicDetails.ayanamsha || "Unknown",
        ...kundliDetails.basicDetails,
      };
    }

    // ================== RESPONSE ==================
    if (failedResponses.length > 0) {
      return res.status(200).json({
        status: true,
        message: "Kundli details fetched with some partial failures",
        errors: failedResponses.map((r) => ({
          endpoint: r.name,
          error: r.error,
        })),
        data: kundliDetails,
      });
    }

    res.status(200).json({
      status: true,
      message: "Kundli details fetched successfully",
      data: kundliDetails,
    });
  } catch (error) {
    console.error("Unexpected error:", error);
    return next(
      new AppError(`Failed to fetch Kundli details: ${error.message}`, 500),
    );
  }
});
// exports.matchKundli = catchAsync(async (req, res, next) => {
//   const {
//     maleDetails,
//     femaleDetails,
//     language = "en", // Default to English
//   } = req.body;

//   // Validate input structure
//   if (!maleDetails || !femaleDetails) {
//     return next(
//       new AppError("Male and female birth details are required", 400),
//       { status: false }
//     );
//   }

//   // Validate individual details
//   const requiredFields = [
//     "name",
//     "dob",
//     "tob",
//     "place",
//     "latitude",
//     "longitude",
//     "gender",
//   ];
//   for (const details of [maleDetails, femaleDetails]) {
//     for (const field of requiredFields) {
//       if (!details[field]) {
//         return next(
//           new AppError(
//             `Missing ${field} in ${
//               details === maleDetails ? "male" : "female"
//             } details`,
//             400
//           ),
//           { status: false }
//         );
//       }
//     }
//   }

//   // Validate gender
//   if (
//     maleDetails.gender.toLowerCase() !== "male" ||
//     femaleDetails.gender.toLowerCase() !== "female"
//   ) {
//     return next(
//       new AppError(
//         'Male gender must be "male" and female gender must be "female"',
//         400
//       ),
//       { status: false }
//     );
//   }

//   // Validate DOB format (YYYY-MM-DD)
//   const dobRegex = /^\d{4}-\d{2}-\d{2}$/;
//   for (const details of [maleDetails, femaleDetails]) {
//     if (!dobRegex.test(details.dob)) {
//       return next(
//         new AppError(
//           `Invalid DOB format for ${details.name}. Use YYYY-MM-DD`,
//           400
//         ),
//         { status: false }
//       );
//     }
//   }

//   // Validate TOB format (HH:MM)
//   const tobRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
//   for (const details of [maleDetails, femaleDetails]) {
//     if (!tobRegex.test(details.tob)) {
//       return next(
//         new AppError(
//           `Invalid TOB format for ${details.name}. Use HH:MM (24-hour)`,
//           400
//         ),
//         { status: false }
//       );
//     }
//   }

//   // Validate latitude (-90 to 90) and longitude (-180 to 180)
//   for (const details of [maleDetails, femaleDetails]) {
//     const lat = parseFloat(details.latitude);
//     const lon = parseFloat(details.longitude);
//     if (isNaN(lat) || lat < -90 || lat > 90) {
//       return next(
//         new AppError(
//           `Invalid latitude for ${details.name}. Must be between -90 and 90`,
//           400
//         ),
//         { status: false }
//       );
//     }
//     if (isNaN(lon) || lon < -180 || lon > 180) {
//       return next(
//         new AppError(
//           `Invalid longitude for ${details.name}. Must be between -180 and 180`,
//           400
//         ),
//         { status: false }
//       );
//     }
//   }

//   // Validate language
//   const validLanguages = ["en", "hi"];
//   if (!validLanguages.includes(language.toLowerCase())) {
//     return next(new AppError("Invalid language. Use en or hi", 400), {
//       status: false,
//     });
//   }

//   // Extract and validate birth details
//   const prepareBirthData = (details) => {
//     const [year, month, day] = details.dob.split("-").map(Number);
//     const [hour, minute] = details.tob.split(":").map(Number);
//     const latitude = parseFloat(details.latitude);
//     const longitude = parseFloat(details.longitude);
//     const timezone = parseFloat(details.timezone || 5.5); // Default to IST

//     // Validate numeric values
//     if (
//       !Number.isInteger(day) ||
//       day < 1 ||
//       day > 31 ||
//       !Number.isInteger(month) ||
//       month < 1 ||
//       month > 12 ||
//       !Number.isInteger(year) ||
//       year < 1900 ||
//       year > 2100 ||
//       !Number.isInteger(hour) ||
//       hour < 0 ||
//       hour > 23 ||
//       !Number.isInteger(minute) ||
//       minute < 0 ||
//       minute > 59 ||
//       isNaN(timezone) ||
//       timezone < -12 ||
//       timezone > 14
//     ) {
//       return next(
//         new AppError(`Invalid birth details for ${details.name}`, 400),
//         { status: false }
//       );
//     }

//     return {
//       day,
//       month,
//       year,
//       hour,
//       min: minute,
//       lat: latitude,
//       lon: longitude,
//       tzone: timezone,
//       language: language.toLowerCase(),
//     };
//   };

//   const maleData = prepareBirthData(maleDetails);
//   const femaleData = prepareBirthData(femaleDetails);

//   // Prepare authorization header
//   const authString = Buffer.from(
//     `${process.env.ASTROLOGY_API_USER_ID}:${process.env.ASTROLOGY_API_KEY}`
//   ).toString("base64");
//   const headers = {
//     Authorization: `Basic ${authString}`,
//     "Content-Type": "application/json",
//   };

//   try {
//     // Initialize match result
//     const matchResult = {
//       gunaMilan: {
//         score: 0,
//         maxScore: 36,
//         minimumRequired: 18,
//         details: {
//           varna: {
//             points: 0,
//             max: 1,
//             description: "",
//             maleAttribute: "",
//             femaleAttribute: "",
//           },
//           vashya: {
//             points: 0,
//             max: 2,
//             description: "",
//             maleAttribute: "",
//             femaleAttribute: "",
//           },
//           tara: {
//             points: 0,
//             max: 3,
//             description: "",
//             maleAttribute: "",
//             femaleAttribute: "",
//           },
//           yoni: {
//             points: 0,
//             max: 4,
//             description: "",
//             maleAttribute: "",
//             femaleAttribute: "",
//           },
//           maitri: {
//             points: 0,
//             max: 5,
//             description: "",
//             maleAttribute: "",
//             femaleAttribute: "",
//           },
//           gan: {
//             points: 0,
//             max: 6,
//             description: "",
//             maleAttribute: "",
//             femaleAttribute: "",
//           },
//           bhakut: {
//             points: 0,
//             max: 7,
//             description: "",
//             maleAttribute: "",
//             femaleAttribute: "",
//           },
//           nadi: {
//             points: 0,
//             max: 8,
//             description: "",
//             maleAttribute: "",
//             femaleAttribute: "",
//           },
//         },
//         conclusion: "",
//       },
//       doshaAnalysis: {
//         manglik: { malePercentage: 0, femalePercentage: 0, compatibility: "" },
//         nadi: { present: false, impact: "", remedy: "" },
//         bhakut: { present: false, impact: "", remedy: "" },
//         rajju: { present: false, impact: "", remedy: "" },
//         vedha: { present: false, impact: "", remedy: "" },
//       },
//       compatibility: {
//         mental: "",
//         emotional: "",
//         financial: "",
//         physical: "",
//         overall: "",
//       },
//       remedies: [],
//       charts: {
//         male: { d1: null, d1Image: null },
//         female: { d1: null, d1Image: null },
//       },
//       overallConclusion: "",
//     };

//     // Define API requests
//     const requests = [
//       {
//         name: "match_making_detailed",
//         method: "post",
//         url: `${ASTROLOGY_API_BASE_URL}/match_making_detailed_report`,
//         data: {
//           m_day: maleData.day,
//           m_month: maleData.month,
//           m_year: maleData.year,
//           m_hour: maleData.hour,
//           m_min: maleData.min,
//           m_lat: maleData.lat,
//           m_lon: maleData.lon,
//           m_tzone: maleData.tzone,
//           f_day: femaleData.day,
//           f_month: femaleData.month,
//           f_year: femaleData.year,
//           f_hour: femaleData.hour,
//           f_min: femaleData.min,
//           f_lat: femaleData.lat,
//           f_lon: femaleData.lon,
//           f_tzone: femaleData.tzone,
//           language: maleData.language,
//         },
//       },
//       {
//         name: "male_astro_details",
//         method: "post",
//         url: `${ASTROLOGY_API_BASE_URL}/astro_details`,
//         data: maleData,
//       },
//       {
//         name: "female_astro_details",
//         method: "post",
//         url: `${ASTROLOGY_API_BASE_URL}/astro_details`,
//         data: femaleData,
//       },
//       {
//         name: "male_chart_d1",
//         method: "post",
//         url: `${ASTROLOGY_API_BASE_URL}/horo_chart/D1`,
//         data: maleData,
//       },
//       {
//         name: "male_chart_image_d1",
//         method: "post",
//         url: `${ASTROLOGY_API_BASE_URL}/horo_chart_image/D1`,
//         data: {
//           ...maleData,
//           planetColor: "#ff0000",
//           signColor: "#00ff00",
//           lineColor: "#0000ff",
//           chartType: "north",
//         },
//       },
//       {
//         name: "female_chart_d1",
//         method: "post",
//         url: `${ASTROLOGY_API_BASE_URL}/horo_chart/D1`,
//         data: femaleData,
//       },
//       {
//         name: "female_chart_image_d1",
//         method: "post",
//         url: `${ASTROLOGY_API_BASE_URL}/horo_chart_image/D1`,
//         data: {
//           ...femaleData,
//           planetColor: "#ff0000",
//           signColor: "#00ff00",
//           lineColor: "#0000ff",
//           chartType: "north",
//         },
//       },
//     ];

//     // Execute API requests
//     const responses = await Promise.all(
//       requests.map(async ({ name, method, url, data }) => {
//         try {
//           console.log(
//             `Sending POST request to ${url} with data:`,
//             JSON.stringify(data, null, 2)
//           );
//           const response = await axios.post(url, data, { headers });
//           console.log(`Success for ${name} (${url}):`, response.status);
//           console.log(
//             `Response for ${name}:`,
//             JSON.stringify(response.data, null, 2)
//           ); // Log response for debugging
//           return { name, data: response.data };
//         } catch (error) {
//           console.error(
//             `Error for ${name} (${url}):`,
//             error.response?.status,
//             error.response?.data?.msg || error.message,
//             error.response?.data
//           );
//           return {
//             name,
//             data: null,
//             error: error.response?.data || error.message,
//           };
//         }
//       })
//     );

//     // Log failed requests
//     const failedResponses = responses.filter((r) => r.error);
//     if (failedResponses.length > 0) {
//       console.warn(
//         "Failed requests:",
//         failedResponses.map((r) => `${r.name}: ${JSON.stringify(r.error)}`)
//       );
//     }

//     // Initialize Rashi variables
//     let maleRashi = "Unknown";
//     let femaleRashi = "Unknown";

//     // Map responses to matchResult and extract Rashi
//     responses.forEach(({ name, data }) => {
//       if (!data) return; // Skip failed requests
//       if (name === "match_making_detailed") {
//         // Ashtakoota Guna Milan
//         const ashtakoota = data.ashtakoota || {};
//         matchResult.gunaMilan.score = ashtakoota.total?.received_points || 0;
//         matchResult.gunaMilan.details = {
//           varna: {
//             points: ashtakoota.varna?.received_points || 0,
//             max: ashtakoota.varna?.total_points || 1,
//             description: ashtakoota.varna?.description || "",
//             maleAttribute: ashtakoota.varna?.male_koot_attribute || "",
//             femaleAttribute: ashtakoota.varna?.female_koot_attribute || "",
//           },
//           vashya: {
//             points: ashtakoota.vashya?.received_points || 0,
//             max: ashtakoota.vashya?.total_points || 2,
//             description: ashtakoota.vashya?.description || "",
//             maleAttribute: ashtakoota.vashya?.male_koot_attribute || "",
//             femaleAttribute: ashtakoota.vashya?.female_koot_attribute || "",
//           },
//           tara: {
//             points: ashtakoota.tara?.received_points || 0,
//             max: ashtakoota.tara?.total_points || 3,
//             description: ashtakoota.tara?.description || "",
//             maleAttribute: ashtakoota.tara?.male_koot_attribute || "",
//             femaleAttribute: ashtakoota.tara?.female_koot_attribute || "",
//           },
//           yoni: {
//             points: ashtakoota.yoni?.received_points || 0,
//             max: ashtakoota.yoni?.total_points || 4,
//             description: ashtakoota.yoni?.description || "",
//             maleAttribute: ashtakoota.yoni?.male_koot_attribute || "",
//             femaleAttribute: ashtakoota.yoni?.female_koot_attribute || "",
//           },
//           maitri: {
//             points: ashtakoota.maitri?.received_points || 0,
//             max: ashtakoota.maitri?.total_points || 5,
//             description: ashtakoota.maitri?.description || "",
//             maleAttribute: ashtakoota.maitri?.male_koot_attribute || "",
//             femaleAttribute: ashtakoota.maitri?.female_koot_attribute || "",
//           },
//           gan: {
//             points: ashtakoota.gan?.received_points || 0,
//             max: ashtakoota.gan?.total_points || 6,
//             description: ashtakoota.gan?.description || "",
//             maleAttribute: ashtakoota.gan?.male_koot_attribute || "",
//             femaleAttribute: ashtakoota.gan?.female_koot_attribute || "",
//           },
//           bhakut: {
//             points: ashtakoota.bhakut?.received_points || 0,
//             max: ashtakoota.bhakut?.total_points || 7,
//             description: ashtakoota.bhakut?.description || "",
//             maleAttribute: ashtakoota.bhakut?.male_koot_attribute || "",
//             femaleAttribute: ashtakoota.bhakut?.female_koot_attribute || "",
//           },
//           nadi: {
//             points: ashtakoota.nadi?.received_points || 0,
//             max: ashtakoota.nadi?.total_points || 8,
//             description: ashtakoota.nadi?.description || "",
//             maleAttribute: ashtakoota.nadi?.male_koot_attribute || "",
//             femaleAttribute: ashtakoota.nadi?.female_koot_attribute || "",
//           },
//         };
//         matchResult.gunaMilan.conclusion = ashtakoota.conclusion?.report || "";

//         // Dosha Analysis
//         matchResult.doshaAnalysis.manglik = {
//           malePercentage: data.manglik?.male_percentage || 0,
//           femalePercentage: data.manglik?.female_percentage || 0,
//           compatibility: data.manglik?.status
//             ? "Manglik influence present; compatibility depends on remedies."
//             : "No significant Manglik influence.",
//         };
//         matchResult.doshaAnalysis.nadi = {
//           present: ashtakoota.nadi?.received_points === 0,
//           impact:
//             ashtakoota.nadi?.received_points === 0
//               ? "Potential health or fertility issues"
//               : "No significant impact",
//           remedy:
//             ashtakoota.nadi?.received_points === 0
//               ? "Perform Nadi Nivarana Puja or consult an astrologer."
//               : "",
//         };
//         matchResult.doshaAnalysis.bhakut = {
//           present: ashtakoota.bhakut?.received_points === 0,
//           impact:
//             ashtakoota.bhakut?.received_points === 0
//               ? "Possible emotional or financial discord"
//               : "No significant impact",
//           remedy:
//             ashtakoota.bhakut?.received_points === 0
//               ? "Perform Bhakoot Shanti Puja or seek astrological guidance."
//               : "",
//         };
//         matchResult.doshaAnalysis.rajju = {
//           present: data.rajju_dosha?.status || false,
//           impact: data.rajju_dosha?.status
//             ? "May affect longevity or marital stability"
//             : "No significant impact",
//           remedy: data.rajju_dosha?.status
//             ? "Consult an astrologer for Rajju Dosha remedies."
//             : "",
//         };
//         matchResult.doshaAnalysis.vedha = {
//           present: data.vedha_dosha?.status || false,
//           impact: data.vedha_dosha?.status
//             ? "Possible obstacles in relationship"
//             : "No significant impact",
//           remedy: data.vedha_dosha?.status
//             ? "Perform Vedha Dosha remedies or seek astrological guidance."
//             : "",
//         };

//         // Compatibility Insights
//         matchResult.compatibility = {
//           mental:
//             ashtakoota.maitri?.received_points >= 4
//               ? "High mental compatibility"
//               : "Moderate to low mental compatibility",
//           emotional:
//             ashtakoota.bhakut?.received_points >= 5
//               ? "Strong emotional bond"
//               : "Potential emotional challenges",
//           financial:
//             ashtakoota.bhakut?.received_points >= 5
//               ? "Good financial harmony"
//               : "Possible financial disagreements",
//           physical:
//             ashtakoota.yoni?.received_points >= 3
//               ? "Good physical compatibility"
//               : "Moderate physical compatibility",
//           overall:
//             ashtakoota.total?.received_points >= 18
//               ? "Favorable match"
//               : "Consult astrologer for remedies",
//         };

//         // Remedies
//         if (
//           ashtakoota.total?.received_points < 18 ||
//           ashtakoota.nadi?.received_points === 0 ||
//           ashtakoota.bhakut?.received_points === 0 ||
//           data.rajju_dosha?.status ||
//           data.vedha_dosha?.status ||
//           data.manglik?.status
//         ) {
//           matchResult.remedies.push(
//             "Consult an astrologer for detailed remedies, such as puja, gemstone recommendations, or specific rituals."
//           );
//         }
//         if (data.manglik?.status) {
//           matchResult.remedies.push(
//             "Perform Manglik Dosha remedies (e.g., Kumbh Vivah or Mars puja) for affected partner(s)."
//           );
//         }

//         // Overall Conclusion
//         matchResult.overallConclusion = data.conclusion?.match_report || "";
//       }
//       if (name === "male_astro_details") {
//         maleRashi = data.moon_sign || data.sign || "Unknown";
//       }
//       if (name === "female_astro_details") {
//         femaleRashi = data.moon_sign || data.sign || "Unknown";
//       }
//       if (name === "male_chart_d1") {
//         matchResult.charts.male.d1 = data;
//       }
//       if (name === "male_chart_image_d1") {
//         matchResult.charts.male.d1Image = data;
//       }
//       if (name === "female_chart_d1") {
//         matchResult.charts.female.d1 = data;
//       }
//       if (name === "female_chart_image_d1") {
//         matchResult.charts.female.d1Image = data;
//       }
//     });

//     // Send response
//     if (failedResponses.length > 0) {
//       res.status(200).json({
//         status: true,
//         message: "Kundli matching completed with some errors",
//         errors: failedResponses.map((r) => ({
//           endpoint: r.name,
//           error: r.error,
//         })),
//         data: {
//           maleDetails: {
//             name: maleDetails.name,
//             ...maleData,
//             rashi: maleRashi,
//           },
//           femaleDetails: {
//             name: femaleDetails.name,
//             ...femaleData,
//             rashi: femaleRashi,
//           },
//           matchResult,
//         },
//       });
//     } else {
//       res.status(200).json({
//         status: true,
//         message: "Kundli matching completed successfully",
//         data: {
//           maleDetails: {
//             name: maleDetails.name,
//             ...maleData,
//             rashi: maleRashi,
//           },
//           femaleDetails: {
//             name: femaleDetails.name,
//             ...femaleData,
//             rashi: femaleRashi,
//           },
//           matchResult,
//         },
//       });
//     }
//   } catch (error) {
//     console.error("Kundli Matching API error:", error.message, error.stack);
//     return next(
//       new AppError(
//         `Failed to perform Kundli matching: ${error.message}`,
//         error.response?.status || 500
//       ),
//       { status: false }
//     );
//   }
// });

// exports.matchKundliNew = catchAsync(async (req, res, next) => {
//   const {
//     // Person 1 (usually groom/male)
//     p1_full_name,
//     p1_day,
//     p1_month,
//     p1_year,
//     p1_hour,
//     p1_min,
//     p1_sec = 0,
//     p1_gender = 'male',
//     p1_place,
//     p1_lat,
//     p1_lon,
//     p1_tzone = 5.5,

//     // Person 2 (usually bride/female)
//     p2_full_name,
//     p2_day,
//     p2_month,
//     p2_year,
//     p2_hour,
//     p2_min,
//     p2_sec = 0,
//     p2_gender = 'female',
//     p2_place,
//     p2_lat,
//     p2_lon,
//     p2_tzone = 5.5,

//     language = 'en',
//     chartTypes = ['D1', 'D9'],
//     chart_type = 'north',  // Added: 'north' or 'south'
//     sections = [],         // which parts to fetch
//   } = req.body;

//   // ────────────────────────────────────────────────
//   //               Required fields validation
//   // ────────────────────────────────────────────────
//   const required = [
//     'p1_full_name','p1_day','p1_month','p1_year','p1_hour','p1_min','p1_gender','p1_place','p1_lat','p1_lon',
//     'p2_full_name','p2_day','p2_month','p2_year','p2_hour','p2_min','p2_gender','p2_place','p2_lat','p2_lon'
//   ];

//   for (const field of required) {
//     if (!req.body[field] && req.body[field] !== 0) {
//       return next(new AppError(`Missing required field: ${field}`, 400));
//     }
//   }

//   const validGenders = ['male', 'female'];
//   if (!validGenders.includes(p1_gender.toLowerCase()) || !validGenders.includes(p2_gender.toLowerCase())) {
//     return next(new AppError("Gender must be 'male' or 'female'", 400));
//   }

//   // Optional: enforce convention p1 = male, p2 = female
//   if (p1_gender.toLowerCase() !== 'male' || p2_gender.toLowerCase() !== 'female') {
//     // You can remove this check if your app allows flexibility
//     return next(new AppError("Convention: p1 should be male, p2 should be female", 400));
//   }

//   // Basic numeric/range validation
//   const parseAndValidate = (val, name, min, max) => {
//     const num = Number(val);
//     if (isNaN(num) || num < min || num > max) {
//       throw new AppError(`Invalid ${name}: must be between ${min} and ${max}`, 400);
//     }
//     return num;
//   };

//   const p1 = {
//     full_name: p1_full_name,
//     day: parseAndValidate(p1_day, 'p1_day', 1, 31),
//     month: parseAndValidate(p1_month, 'p1_month', 1, 12),
//     year: parseAndValidate(p1_year, 'p1_year', 1900, 2100),
//     hour: parseAndValidate(p1_hour, 'p1_hour', 0, 23),
//     min: parseAndValidate(p1_min, 'p1_min', 0, 59),
//     sec: parseAndValidate(p1_sec, 'p1_sec', 0, 59),
//     gender: p1_gender.toLowerCase(),
//     place: p1_place,
//     lat: parseAndValidate(p1_lat, 'p1_lat', -90, 90),
//     lon: parseAndValidate(p1_lon, 'p1_lon', -180, 180),
//     tzone: parseAndValidate(p1_tzone, 'p1_tzone', -12, 14),
//   };

//   const p2 = { ...p1, ...{
//     full_name: p2_full_name,
//     day: parseAndValidate(p2_day, 'p2_day', 1, 31),
//     month: parseAndValidate(p2_month, 'p2_month', 1, 12),
//     year: parseAndValidate(p2_year, 'p2_year', 1900, 2100),
//     hour: parseAndValidate(p2_hour, 'p2_hour', 0, 23),
//     min: parseAndValidate(p2_min, 'p2_min', 0, 59),
//     sec: parseAndValidate(p2_sec, 'p2_sec', 0, 59),
//     gender: p2_gender.toLowerCase(),
//     place: p2_place,
//     lat: parseAndValidate(p2_lat, 'p2_lat', -90, 90),
//     lon: parseAndValidate(p2_lon, 'p2_lon', -180, 180),
//     tzone: parseAndValidate(p2_tzone, 'p2_tzone', -12, 14),
//   }};

//   const validLang = ['en', 'hi', 'bn', 'ma', 'tm', 'tl', 'ml', 'kn'];  // From supported languages
//   const lan = validLang.includes(language.toLowerCase()) ? language.toLowerCase() : 'en';

//   const validChartLayouts = ['north', 'south'];
//   const selectedChartType = validChartLayouts.includes(chart_type.toLowerCase()) ? chart_type.toLowerCase() : 'north';

//   // ────────────────────────────────────────────────
//   //               Prepare base payload
//   // ────────────────────────────────────────────────
//   const basePayload = {
//     api_key: process.env.DEVINE_API_KEY,
//     p1_full_name: p1.full_name, p1_day: p1.day, p1_month: p1.month, p1_year: p1.year,
//     p1_hour: p1.hour, p1_min: p1.min, p1_sec: p1.sec, p1_gender: p1.gender,
//     p1_place: p1.place, p1_lat: p1.lat, p1_lon: p1.lon, p1_tzone: p1.tzone,

//     p2_full_name: p2.full_name, p2_day: p2.day, p2_month: p2.month, p2_year: p2.year,
//     p2_hour: p2.hour, p2_min: p2.min, p2_sec: p2.sec, p2_gender: p2.gender,
//     p2_place: p2.place, p2_lat: p2.lat, p2_lon: p2.lon, p2_tzone: p2.tzone,

//     lan,
//   };

//   const headers = {
//     Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
//     'Content-Type': 'application/json',
//   };

//   // ────────────────────────────────────────────────
//   //               Define all supported sections
//   // ────────────────────────────────────────────────
//   const allSections = [
//     'ashtakoot',
//     'dashakoot',
//     'navPanchamYoga',
//     'basicAstro',
//     'planetaryPositions',
//     'vimshottariDasha',
//     'manglikDosha',
//     'charts',
//   ];

//   const sectionsToFetch = sections.length > 0 ? sections : allSections;

//   // Initialize result structure
//   const matchResult = {};

//   sectionsToFetch.forEach(sec => {
//     switch (sec) {
//       case 'ashtakoot':          matchResult.ashtakoot = {}; break;
//       case 'dashakoot':          matchResult.dashakoot = {}; break;
//       case 'navPanchamYoga':     matchResult.navPanchamYoga = {}; break;
//       case 'basicAstro':         matchResult.basicAstro = {}; break;
//       case 'planetaryPositions': matchResult.planetaryPositions = {}; break;
//       case 'vimshottariDasha':   matchResult.vimshottariDasha = {}; break;
//       case 'manglikDosha':       matchResult.manglikDosha = {}; break;
//       case 'charts':             matchResult.charts = {}; break;
//       default: break;
//     }
//   });

//   // ────────────────────────────────────────────────
//   //               Build list of API calls
//   // ────────────────────────────────────────────────
//   const apiCalls = [];

//   const BASE_URL = 'https://astroapi-3.divineapi.com/indian-api';

//   if (sectionsToFetch.includes('ashtakoot')) {
//     apiCalls.push({
//       section: 'ashtakoot',
//       name: 'ashtakoot_milan',
//       url: `${BASE_URL}/v2/ashtakoot-milan`,
//       data: { ...basePayload },
//     });
//   }

//   if (sectionsToFetch.includes('dashakoot')) {
//     apiCalls.push({
//       section: 'dashakoot',
//       name: 'dashakoot_milan',
//       url: `${BASE_URL}/v2/dashakoot-milan`,
//       data: { ...basePayload },
//     });
//   }

//   if (sectionsToFetch.includes('navPanchamYoga')) {
//     apiCalls.push({
//       section: 'navPanchamYoga',
//       name: 'nav_pancham_yoga',
//       url: `${BASE_URL}/v1/nav-pancham-yoga`,
//       data: { ...basePayload },
//     });
//   }

//   if (sectionsToFetch.includes('basicAstro')) {
//     apiCalls.push({
//       section: 'basicAstro',
//       name: 'basic_astro_details',
//       url: `${BASE_URL}/v3/matching/basic-astro-details`,
//       data: { ...basePayload },
//     });
//   }

//   if (sectionsToFetch.includes('planetaryPositions')) {
//     apiCalls.push({
//       section: 'planetaryPositions',
//       name: 'planetary_positions',
//       url: `${BASE_URL}/v2/matching/planetary-positions`,
//       data: { ...basePayload },
//     });
//   }

//   if (sectionsToFetch.includes('vimshottariDasha')) {
//     apiCalls.push({
//       section: 'vimshottariDasha',
//       name: 'vimshottari_dasha',
//       url: `${BASE_URL}/v1/matching/vimshottari-dasha`,
//       data: { ...basePayload },
//     });
//   }

//   if (sectionsToFetch.includes('manglikDosha')) {
//     apiCalls.push({
//       section: 'manglikDosha',
//       name: 'manglik_dosha',
//       url: `${BASE_URL}/v2/matching/manglik-dosha`,
//       data: { ...basePayload },
//     });
//   }

//   if (sectionsToFetch.includes('charts')) {
//     const validCharts = [
//       'chalit', 'SUN', 'MOON', 'D1', 'D2', 'D3', 'D4', 'D5', 'D7', 'D8', 'D9', 'D10', 'D12', 'D16', 'D20', 'D24', 'D27', 'D30', 'D40', 'D45', 'D60', 'cuspal'
//     ];  // Expanded based on doc and common ones
//     for (const ct of chartTypes) {
//       const upperCt = ct.toUpperCase();
//       if (!validCharts.includes(upperCt)) {
//         console.warn(`Invalid chart type skipped: ${ct}`);
//         continue;
//       }
//       apiCalls.push({
//         section: 'charts',
//         name: `chart_${upperCt.toLowerCase()}`,
//         url: `${BASE_URL}/v1/matching/horoscope-chart/${upperCt}`,
//         data: { ...basePayload, chart_type: selectedChartType },
//       });
//     }
//   }

//   // ────────────────────────────────────────────────
//   //               Execute all requests in parallel
//   // ────────────────────────────────────────────────
//   const responses = await Promise.all(
//     apiCalls.map(async ({ name, url, data, section }) => {
//       try {
//         const resp = await axios.post(url, data, { headers });
//         return { name, section, data: resp.data, success: resp.data?.success === 1 };
//       } catch (err) {
//         console.error(`Error in ${name}:`, err.response?.data || err.message);
//         return {
//           name,
//           section,
//           data: null,
//           success: false,
//           error: err.response?.data?.message || err.message,
//         };
//       }
//     })
//   );

//   const failed = responses.filter(r => !r.success);

//   // ────────────────────────────────────────────────
//   //               Map responses to structured object
//   // ────────────────────────────────────────────────
//   responses.forEach(r => {
//     if (!r.success || !r.data) return;

//     let d = r.data.data;  // Standard nesting

//     // For charts, extra nested "data"
//     if (r.section === 'charts') {
//       d = d?.data || d;
//     }

//     switch (r.section) {
//       case 'ashtakoot':
//         matchResult.ashtakoot = {
//           total: {
//             obtained: d.ashtakoot_milan_result?.points_obtained,
//             max: d.ashtakoot_milan_result?.max_ponits,
//             isCompatible: d.ashtakoot_milan_result?.is_compatible === 'true',
//             summary: d.ashtakoot_milan_result?.content,
//           },
//           kootas: d.ashtakoot_milan,
//           doshas: {
//             nadi: d.nadi_dosha === 'true',
//             bhakoot: d.bhakoot_dosha === 'true',
//             manglik: d.manglik_dosha,
//           },
//           raw: d,
//         };
//         break;

//       case 'dashakoot':
//         matchResult.dashakoot = d; // Adjust if needed based on response structure
//         break;

//       case 'navPanchamYoga':
//         matchResult.navPanchamYoga = d.nav_pancham_yoga || d;
//         break;

//       case 'basicAstro':
//         matchResult.basicAstro = d;
//         break;

//       case 'planetaryPositions':
//         matchResult.planetaryPositions = d;
//         break;

//       case 'vimshottariDasha':
//         matchResult.vimshottariDasha = d;
//         break;

//       case 'manglikDosha':
//         matchResult.manglikDosha = d;
//         break;

//       case 'charts':
//         let chartKey = r.name.replace(/^chart_/, '');
//         chartKey = chartKey.toUpperCase();
//         if (chartKey) {
//           matchResult.charts[chartKey] = d;
//         } else {
//           console.warn(`Could not determine chart key from name: ${r.name}`);
//         }
//         break;

//       default:
//         break;
//     }
//   });

//   // Add input metadata
//   matchResult.meta = {
//     p1: { name: p1.full_name, gender: p1.gender, dob: `${p1.year}-${p1.month.toString().padStart(2, '0')}-${p1.day.toString().padStart(2, '0')}` },
//     p2: { name: p2.full_name, gender: p2.gender, dob: `${p2.year}-${p2.month.toString().padStart(2, '0')}-${p2.day.toString().padStart(2, '0')}` },
//     language: lan,
//     chart_type: selectedChartType,
//   };

//   // ────────────────────────────────────────────────
//   //               Final response
//   // ────────────────────────────────────────────────
//   if (failed.length > 0) {
//     return res.status(200).json({
//       status: true,
//       message: 'Match details fetched with some errors',
//       errors: failed.map(f => ({ endpoint: f.name, error: f.error })),
//       data: matchResult,
//     });
//   }

//   res.status(200).json({
//     status: true,
//     message: 'Match compatibility details fetched successfully',
//     data: matchResult,
//   });
// });

exports.matchKundli = catchAsync(async (req, res, next) => {
  const {
    user1 = {}, // Person 1 (usually groom/male)
    user2 = {}, // Person 2 (usually bride/female)
    lan = "en",
    chartTypes = ["D1", "D9"],
    chart_type = "north",
    sections = [],
  } = req.body;

  console.log(user1, "user 1+++++++++++++++++++++++++++++++");
  console.log(user2, "user 2+++++++++++++++++++++++++++++++");

  // ────────────────────────────────────────────────
  //               Required fields validation
  // ────────────────────────────────────────────────
  const requiredUserFields = [
    "fullName",
    "day",
    "month",
    "year",
    "hour",
    "min",
    "gender",
    "place",
    "lat",
    "lon",
  ];

  // Check user1
  for (const field of requiredUserFields) {
    if (!user1[field] && user1[field] !== 0) {
      return next(new AppError(`user1.${field} is required`, 400));
    }
  }

  // Check user2
  for (const field of requiredUserFields) {
    if (!user2[field] && user2[field] !== 0) {
      return next(new AppError(`user2.${field} is required`, 400));
    }
  }

  const validGenders = ["male", "female"];
  if (
    !validGenders.includes(user1.gender?.toLowerCase()) ||
    !validGenders.includes(user2.gender?.toLowerCase())
  ) {
    return next(
      new AppError("Gender must be 'male' or 'female' for both users", 400),
    );
  }

  // ────────────────────────────────────────────────
  //               Parse & Validate Numbers
  // ────────────────────────────────────────────────
  const parseAndValidate = (val, fieldName, min, max) => {
    const num = Number(val);
    if (isNaN(num) || num < min || num > max) {
      throw new AppError(
        `Invalid ${fieldName}: must be between ${min} and ${max}`,
        400,
      );
    }
    return num;
  };

  const prepareUser = (user, prefix) => ({
    // full_name: user.full_name,
    fullName: user.fullName,
    day: parseAndValidate(user.day, `${prefix}.day`, 1, 31),
    month: parseAndValidate(user.month, `${prefix}.month`, 1, 12),
    year: parseAndValidate(user.year, `${prefix}.year`, 1900, 2100),
    hour: parseAndValidate(user.hour, `${prefix}.hour`, 0, 23),
    min: parseAndValidate(user.min, `${prefix}.min`, 0, 59),
    sec: parseAndValidate(user.sec ?? 0, `${prefix}.sec`, 0, 59),
    gender: user.gender.toLowerCase(),
    place: user.place,
    lat: parseAndValidate(user.lat, `${prefix}.lat`, -90, 90),
    lon: parseAndValidate(user.lon, `${prefix}.lon`, -180, 180),
    tzone: parseAndValidate(user.tzone ?? 5.5, `${prefix}.tzone`, -12, 14),
  });

  const p1 = prepareUser(user1, "user1");
  const p2 = prepareUser(user2, "user2");

  // ────────────────────────────────────────────────
  //               Language & Chart Type
  // ────────────────────────────────────────────────
  const validLang = ["en", "hi", "bn", "ma", "tm", "tl", "ml", "kn"];
  const language = validLang.includes(lan.toLowerCase())
    ? lan.toLowerCase()
    : "en";

  const validChartLayouts = ["north", "south"];
  const selectedChartType = validChartLayouts.includes(chart_type.toLowerCase())
    ? chart_type.toLowerCase()
    : "north";

  const basePayload = {
    api_key: process.env.DEVINE_API_KEY,
    p1_full_name: p1.fullName,
    p1_day: p1.day,
    p1_month: p1.month,
    p1_year: p1.year,
    p1_hour: p1.hour,
    p1_min: p1.min,
    p1_sec: p1.sec,
    p1_gender: p1.gender,
    p1_place: p1.place,
    p1_lat: p1.lat,
    p1_lon: p1.lon,
    p1_tzone: p1.tzone,

    p2_full_name: p2.fullName,
    p2_day: p2.day,
    p2_month: p2.month,
    p2_year: p2.year,
    p2_hour: p2.hour,
    p2_min: p2.min,
    p2_sec: p2.sec,
    p2_gender: p2.gender,
    p2_place: p2.place,
    p2_lat: p2.lat,
    p2_lon: p2.lon,
    p2_tzone: p2.tzone,

    lan: language,
  };

  const headers = {
    Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
    "Content-Type": "application/json",
  };

  // ────────────────────────────────────────────────
  //               Sections
  // ────────────────────────────────────────────────
  const allSections = [
    "ashtakoot",
    "dashakoot",
    "navPanchamYoga",
    "basicAstro",
    "planetaryPositions",
    "vimshottariDasha",
    "manglikDosha",
    "charts",
  ];

  const sectionsToFetch = sections.length > 0 ? sections : allSections;

  const matchResult = {};
  sectionsToFetch.forEach((sec) => {
    matchResult[sec] = sec === "charts" ? {} : {};
  });

  // ────────────────────────────────────────────────
  //               API Calls
  // ────────────────────────────────────────────────
  const apiCalls = [];
  const BASE_URL = "https://astroapi-3.divineapi.com/indian-api";

  if (sectionsToFetch.includes("ashtakoot")) {
    apiCalls.push({
      section: "ashtakoot",
      name: "ashtakoot",
      url: `${BASE_URL}/v2/ashtakoot-milan`,
      data: { ...basePayload },
    });
  }

  if (sectionsToFetch.includes("dashakoot")) {
    apiCalls.push({
      section: "dashakoot",
      name: "dashakoot",
      url: `${BASE_URL}/v2/dashakoot-milan`,
      data: { ...basePayload },
    });
  }

  if (sectionsToFetch.includes("navPanchamYoga")) {
    apiCalls.push({
      section: "navPanchamYoga",
      name: "nav_pancham",
      url: `${BASE_URL}/v1/nav-pancham-yoga`,
      data: { ...basePayload },
    });
  }

  if (sectionsToFetch.includes("basicAstro")) {
    apiCalls.push({
      section: "basicAstro",
      name: "basic_astro",
      url: `${BASE_URL}/v3/matching/basic-astro-details`,
      data: { ...basePayload },
    });
  }

  if (sectionsToFetch.includes("planetaryPositions")) {
    apiCalls.push({
      section: "planetaryPositions",
      name: "positions",
      url: `${BASE_URL}/v2/matching/planetary-positions`,
      data: { ...basePayload },
    });
  }

  if (sectionsToFetch.includes("vimshottariDasha")) {
    apiCalls.push({
      section: "vimshottariDasha",
      name: "vimshottari",
      url: `${BASE_URL}/v1/matching/vimshottari-dasha`,
      data: { ...basePayload },
    });
  }

  if (sectionsToFetch.includes("manglikDosha")) {
    apiCalls.push({
      section: "manglikDosha",
      name: "manglik",
      url: `${BASE_URL}/v2/matching/manglik-dosha`,
      data: { ...basePayload },
    });
  }

  if (sectionsToFetch.includes("charts")) {
    const validCharts = [
      "chalit",
      "SUN",
      "MOON",
      "D1",
      "D2",
      "D3",
      "D4",
      "D7",
      "D8",
      "D9",
      "D10",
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
    for (const ct of chartTypes) {
      const chartId = ct.toUpperCase();
      if (!validCharts.includes(chartId)) {
        console.warn(`Invalid chart type skipped: ${ct}`);
        continue;
      }
      apiCalls.push({
        section: "charts",
        name: `chart_${chartId.toLowerCase()}`,
        url: `${BASE_URL}/v1/matching/horoscope-chart/${chartId}`,
        data: { ...basePayload, chart_type: selectedChartType },
      });
    }
  }

  // ────────────────────────────────────────────────
  //               Execute Requests
  // ────────────────────────────────────────────────
  const responses = await Promise.all(
    apiCalls.map(async ({ name, url, data, section }) => {
      try {
        const resp = await axios.post(url, data, { headers });
        return {
          name,
          section,
          data: resp.data,
          success: resp.data?.success === 1,
        };
      } catch (err) {
        console.error(`Error in ${name}:`, err.response?.data || err.message);
        return {
          name,
          section,
          data: null,
          success: false,
          error: err.response?.data?.message || err.message,
        };
      }
    }),
  );

  const failed = responses.filter((r) => !r.success);

  // ────────────────────────────────────────────────
  //               Map Responses
  // ────────────────────────────────────────────────
  responses.forEach((r) => {
    if (!r.success || !r.data) return;
    let d = r.data.data || {};

    if (r.section === "charts") {
      d = d.data || d;
    }

    switch (r.section) {
      case "ashtakoot":
        matchResult.ashtakoot = {
          total: {
            obtained: d.ashtakoot_milan_result?.points_obtained,
            max: d.ashtakoot_milan_result?.max_ponits,
            isCompatible: d.ashtakoot_milan_result?.is_compatible === "true",
            summary: d.ashtakoot_milan_result?.content,
          },
          kootas: d.ashtakoot_milan || {},
          doshas: {
            nadi: d.nadi_dosha === "true",
            bhakoot: d.bhakoot_dosha === "true",
            manglik: d.manglik_dosha || {},
          },
          raw: d,
        };
        break;

      case "charts":
        let chartKey = r.name.replace(/^chart_/, "").toUpperCase();
        if (chartKey) {
          matchResult.charts[chartKey] = d;
        }
        break;

      default:
        matchResult[r.section] = d;
        break;
    }
  });

  // Metadata
  matchResult.meta = {
    user1: {
      name: user1.full_name,
      gender: p1.gender,
      dob: `${p1.year}-${p1.month.toString().padStart(2, "0")}-${p1.day.toString().padStart(2, "0")}`,
    },
    user2: {
      name: user2.full_name,
      gender: p2.gender,
      dob: `${p2.year}-${p2.month.toString().padStart(2, "0")}-${p2.day.toString().padStart(2, "0")}`,
    },
    language,
    chart_type: selectedChartType,
  };

  // ────────────────────────────────────────────────
  //               Response
  // ────────────────────────────────────────────────
  if (failed.length > 0) {
    return res.status(200).json({
      status: true,
      message: "Match details fetched with some errors",
      errors: failed.map((f) => ({ endpoint: f.name, error: f.error })),
      data: matchResult,
    });
  }

  res.status(200).json({
    status: true,
    message: "Match compatibility details fetched successfully",
    data: matchResult,
  });
});

exports.getPanchangDetails = catchAsync(async (req, res, next) => {
  // Default to current date and time (June 30, 2025, 04:17 PM IST)
  const now = new Date();
  const defaultDate = now.toISOString().split("T")[0]; // YYYY-MM-DD (2025-06-30)
  const defaultHour = now.getHours(); // 16 (04:17 PM IST)
  const defaultMin = now.getMinutes(); // 17

  const {
    date = defaultDate, // Default to current date
    hour = defaultHour, // Default to current hour
    min = defaultMin, // Default to current minute
    latitude = 25.7464, // Default to Jaunpur, UP (from documentation)
    longitude = 82.6837, // Default to Jaunpur, UP
    timezone = 5.5, // Default to IST
    language = "en", // Default to English
  } = req.body;

  console.log(req.body, "body");

  // Validate date format (YYYY-MM-DD)
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(date)) {
    return next(new AppError("Invalid date format. Use YYYY-MM-DD", 400), {
      status: false,
    });
  }

  // Validate hour (0-23)
  const parsedHour = parseInt(hour);
  if (isNaN(parsedHour) || parsedHour < 0 || parsedHour > 23) {
    return next(new AppError("Invalid hour. Must be between 0 and 23", 400), {
      status: false,
    });
  }

  // Validate minute (0-59)
  const parsedMin = parseInt(min);
  if (isNaN(parsedMin) || parsedMin < 0 || parsedMin > 59) {
    return next(new AppError("Invalid minute. Must be between 0 and 59", 400), {
      status: false,
    });
  }

  // Validate latitude if provided
  if (latitude !== undefined) {
    const lat = parseFloat(latitude);
    if (isNaN(lat) || lat < -90 || lat > 90) {
      return next(
        new AppError("Invalid latitude. Must be between -90 and 90", 400),
        { status: false },
      );
    }
  }

  // Validate longitude if provided
  if (longitude !== undefined) {
    const lon = parseFloat(longitude);
    if (isNaN(lon) || lon < -180 || lon > 180) {
      return next(
        new AppError("Invalid longitude. Must be between -180 and 180", 400),
        { status: false },
      );
    }
  }

  // Validate timezone if provided
  if (timezone !== undefined) {
    const tz = parseFloat(timezone);
    if (isNaN(tz) || tz < -12 || tz > 14) {
      return next(
        new AppError("Invalid timezone. Must be between -12 and 14", 400),
        { status: false },
      );
    }
  }

  // Validate language
  const validLanguages = ["en", "hi"];
  if (!validLanguages.includes(language.toLowerCase())) {
    return next(new AppError("Invalid language. Use en or hi", 400), {
      status: false,
    });
  }

  // Extract date components
  const [year, month, day] = date.split("-").map(Number);
  if (
    !Number.isInteger(day) ||
    !Number.isInteger(month) ||
    !Number.isInteger(year) ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return next(
      new AppError("Invalid date components. Ensure YYYY-MM-DD format.", 400),
      { status: false },
    );
  }

  // Prepare API request data
  const requestData = {
    day,
    month,
    year,
    hour: parsedHour,
    min: parsedMin,
    lat: parseFloat(latitude),
    lon: parseFloat(longitude),
    tzone: parseFloat(timezone),
    language: language.toLowerCase(),
  };

  // Validate requestData
  if (
    isNaN(requestData.day) ||
    isNaN(requestData.month) ||
    isNaN(requestData.year) ||
    isNaN(requestData.hour) ||
    isNaN(requestData.min) ||
    isNaN(requestData.lat) ||
    isNaN(requestData.lon) ||
    isNaN(requestData.tzone)
  ) {
    return next(
      new AppError(
        "Invalid request data: day, month, year, hour, min, lat, lon, or tzone is not a number",
        400,
      ),
      { status: false },
    );
  }

  // Prepare authorization header
  const authString = Buffer.from(
    `${process.env.ASTROLOGY_API_USER_ID}:${process.env.ASTROLOGY_API_KEY}`,
  ).toString("base64");
  const headers = {
    Authorization: `Basic ${authString}`,
    "Content-Type": "application/json",
  };

  // Initialize panchangDetails for advancedPanchang
  const panchangDetails = {
    advancedPanchang: {},
  };

  console.log(
    "Initialized panchangDetails:",
    JSON.stringify(panchangDetails, null, 2),
  );

  try {
    // Define API request for advanced_panchang
    const request = {
      name: "advanced_panchang",
      method: "post",
      url: `${ASTROLOGY_API_BASE_URL}/advanced_panchang`,
      data: requestData,
    };

    // Execute API request
    console.log(
      `Sending ${request.method.toUpperCase()} request to ${
        request.url
      } with data:`,
      JSON.stringify(request.data, null, 2),
    );
    const response = await axios.post(request.url, request.data, { headers });
    console.log(
      `Success for ${request.name} (${request.url}):`,
      response.status,
    );

    // Map response to panchangDetails
    const data = response.data;
    panchangDetails.advancedPanchang = {
      day: data.day || "Unknown",
      tithi: data.tithi
        ? {
            details: {
              tithi_number: data.tithi.details?.tithi_number || "Unknown",
              tithi_name: data.tithi.details?.tithi_name || "Unknown",
              special: data.tithi.details?.special || "Unknown",
              summary: data.tithi.details?.summary || "Unknown",
              deity: data.tithi.details?.deity || "Unknown",
            },
            end_time: {
              hour: data.tithi.end_time?.hour || "Unknown",
              minute: data.tithi.end_time?.minute || "Unknown",
              second: data.tithi.end_time?.second || "Unknown",
            },
            end_time_ms: data.tithi.end_time_ms || "Unknown",
          }
        : "Unknown",
      nakshatra: data.nakshatra
        ? {
            details: {
              nak_number: data.nakshatra.details?.nak_number || "Unknown",
              nak_name: data.nakshatra.details?.nak_name || "Unknown",
              ruler: data.nakshatra.details?.ruler || "Unknown",
              deity: data.nakshatra.details?.deity || "Unknown",
              special: data.nakshatra.details?.special || "Unknown",
              summary: data.nakshatra.details?.summary || "Unknown",
            },
            end_time: {
              hour: data.nakshatra.end_time?.hour || "Unknown",
              minute: data.nakshatra.end_time?.minute || "Unknown",
              second: data.nakshatra.end_time?.second || "Unknown",
            },
            end_time_ms: data.nakshatra.end_time_ms || "Unknown",
          }
        : "Unknown",
      karana: data.karan
        ? {
            details: {
              karan_number: data.karan.details?.karan_number || "Unknown",
              karan_name: data.karan.details?.karan_name || "Unknown",
              special: data.karan.details?.special || "Unknown",
              deity: data.karan.details?.deity || "Unknown",
            },
            end_time: {
              hour: data.karan.end_time?.hour || "Unknown",
              minute: data.karan.end_time?.minute || "Unknown",
              second: data.karan.end_time?.second || "Unknown",
            },
            end_time_ms: data.karan.end_time_ms || "Unknown",
          }
        : "Unknown",
      yoga: data.yog
        ? {
            details: {
              yog_number: data.yog.details?.yog_number || "Unknown",
              yog_name: data.yog.details?.yog_name || "Unknown",
              special: data.yog.details?.special || "Unknown",
              meaning: data.yog.details?.meaning || "Unknown",
            },
            end_time: {
              hour: data.yog.end_time?.hour || "Unknown",
              minute: data.yog.end_time?.minute || "Unknown",
              second: data.yog.end_time?.second || "Unknown",
            },
            end_time_ms: data.yog.end_time_ms || "Unknown",
          }
        : "Unknown",
      sunrise: data.sunrise || "Unknown",
      sunset: data.sunset || "Unknown",
      moonrise: data.moonrise || "Unknown",
      moonset: data.moonset || "Unknown",
      vedic_sunrise: data.vedic_sunrise || "Unknown",
      vedic_sunset: data.vedic_sunset || "Unknown",
      hindu_maah: data.hindu_maah
        ? {
            adhik_status: data.hindu_maah.adhik_status || false,
            purnimanta: data.hindu_maah.purnimanta || "Unknown",
            amanta: data.hindu_maah.amanta || "Unknown",
            amanta_id: data.hindu_maah.amanta_id || "Unknown",
            purnimanta_id: data.hindu_maah.purnimanta_id || "Unknown",
          }
        : "Unknown",
      paksha: data.paksha || "Unknown",
      ayana: data.ayana || "Unknown",
      ritu: data.ritu || "Unknown",
      sun_sign: data.sun_sign || "Unknown",
      moon_sign: data.moon_sign || "Unknown",
      panchang_yog: data.panchang_yog || "Unknown",
      vikram_samvat: data.vikram_samvat || "Unknown",
      shaka_samvat: data.shaka_samvat || "Unknown",
      vikram_samvat_name: data.vkram_samvat_name || "Unknown",
      shaka_samvat_name: data.shaka_samvat_name || "Unknown",
      disha_shool: data.disha_shool || "Unknown",
      disha_shool_remedies: data.disha_shool_remedies || "Unknown",
      nak_shool: data.nak_shool
        ? {
            direction: data.nak_shool.direction || "Unknown",
            remedies: data.nak_shool.remedies || "Unknown",
          }
        : "Unknown",
      moon_nivas: data.moon_nivas || "Unknown",
      abhijit_muhurta: data.abhijit_muhurta
        ? {
            start: data.abhijit_muhurta.start || "Unknown",
            end: data.abhijit_muhurta.end || "Unknown",
          }
        : "Unknown",
      rahukaal: data.rahukaal
        ? {
            start: data.rahukaal.start || "Unknown",
            end: data.rahukaal.end || "Unknown",
          }
        : "Unknown",
      guliKaal: data.guliKaal
        ? {
            start: data.guliKaal.start || "Unknown",
            end: data.guliKaal.end || "Unknown",
          }
        : "Unknown",
      yamghant_kaal: data.yamghant_kaal
        ? {
            start: data.yamghant_kaal.start || "Unknown",
            end: data.yamghant_kaal.end || "Unknown",
          }
        : "Unknown",
      planets: data.planets
        ? data.planets.map((planet) => ({
            name: planet.name || "Unknown",
            nakshatra: planet.nakshatra || "N/A",
            nakshatra_lord: planet.nakshatra_lord || "N/A",
            sign: planet.sign || "N/A",
            degree: planet.fullDegree || "",
            house: planet.house || "",
            isRetro: planet.isRetro || "false",
          }))
        : [
            {
              name: "Unknown",
              nakshatra: "N/A",
              nakshatra_lord: "N/A",
              sign: "N/A",
              degree: "",
              house: "",
              isRetro: "false",
            },
          ],
    };

    // Return successful response
    res.status(200).json({
      status: true,
      message: "Advanced Panchang details fetched successfully",
      data: panchangDetails,
    });
  } catch (error) {
    console.error("AstrologyAPI error:", error.message, error.stack);
    return next(
      new AppError(
        `Failed to fetch Advanced Panchang details: ${
          error.response?.data?.msg || error.message
        }`,
        error.response?.status || 500,
      ),
      { status: false },
    );
  }
});

exports.getHoroscopeByDOB = catchAsync(async (req, res, next) => {
  const { dob, language = "en", day = "today" } = req.body;

  // Validation
  if (!dob) {
    return next(new AppError("Date of birth (dob) is required in body", 400));
  }

  // Calculate zodiac sign
  const zodiacSign = getZodiacSignFromDOB(dob);

  if (!zodiacSign) {
    return next(
      new AppError("Could not determine zodiac sign from provided DOB", 400),
    );
  }

  const zodiacNames = [zodiacSign];

  // Validate day
  const validDays = ["yesterday", "today", "tomorrow"];
  const hDay = validDays.includes(day.toLowerCase())
    ? day.toLowerCase()
    : "today";

  const apiKey = process.env.DEVINE_API_KEY;
  const accessToken = process.env.DEVINE_ACCESS_TOKEN;

  if (!apiKey || !accessToken) {
    return next(new AppError("Divine API credentials are missing", 500));
  }

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json",
  };

  const results = [];

  for (const zodiacInput of zodiacNames) {
    const sign = zodiacInput.toLowerCase().trim();

    const validZodiacSigns = [
      "aries",
      "taurus",
      "gemini",
      "cancer",
      "leo",
      "virgo",
      "libra",
      "scorpio",
      "sagittarius",
      "capricorn",
      "aquarius",
      "pisces",
    ];

    if (!validZodiacSigns.includes(sign)) {
      results.push({
        zodiacName: zodiacInput,
        error: "Invalid zodiac sign",
      });
      continue;
    }

    try {
      const response = await axios.post(
        `${DIVINE_API_BASE_URL}/daily-horoscope`,
        {
          api_key: apiKey,
          sign: sign,
          h_day: hDay,
          tzone: 5.5,
          lan: language,
        },
        { headers },
      );

      if (response.data?.success === 1) {
        results.push({
          zodiacName: sign,
          prediction: response.data.data,
        });
      } else {
        results.push({
          zodiacName: sign,
          error: "API returned unsuccessful response",
          details: response.data,
        });
      }
    } catch (error) {
      let errorMsg = error.message;
      if (error.response?.data) {
        errorMsg =
          error.response.data.message || JSON.stringify(error.response.data);
      }

      results.push({
        zodiacName: sign,
        error: errorMsg,
      });
    }
  }

  res.status(200).json({
    status: true,
    message: "Horoscope fetched successfully",
    day: hDay,
    language,
    zodiacSign: zodiacSign,
    data: results,
  });
});
