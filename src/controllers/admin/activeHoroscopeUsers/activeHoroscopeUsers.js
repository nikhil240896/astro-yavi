const axios = require("axios");
const moment = require("moment-timezone");
const HoroscopeTransaction = require("../../../models/horoscopeTransaction");
const ZodiacImage = require("../../../models/zodiacImage");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getZodiacSignFromDOB = require("../../../utils/getZodiacSignFromDOB");


const DIVINE_API_BASE_URL = "https://astroapi-5.divineapi.com/api/v5";


exports.getActiveUsersHoroscopes = catchAsync(async (req, res, next) => {
  // Pagination
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 20;
  const skip = (page - 1) * limit;

  // Current Indian time (start of day)
  const nowIST = moment().tz("Asia/Kolkata").startOf('day').toDate();

  // Total count
  const totalActive = await HoroscopeTransaction.countDocuments({
    status: "success",
    expiryDate: { $gt: nowIST },
  });

  // Get paginated active transactions
  const activeTransactions = await HoroscopeTransaction.find({
    status: "success",
    expiryDate: { $gt: nowIST },
  })
    .populate("user", "mobile countryCode dob")   // Added countryCode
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
    "aries", "taurus", "gemini", "cancer", "leo", "virgo",
    "libra", "scorpio", "sagittarius", "capricorn", "aquarius", "pisces",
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
              { headers }
            );

            if (response.data?.success === 1) {
              const imageUrl = zodiacImageMap.get(sign) || null;

              horoscopeData = {
                zodiacName: sign,
                zodiacImage: imageUrl,           // ← Added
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
      mobile: formattedMobile,        // ← Fixed with country code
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