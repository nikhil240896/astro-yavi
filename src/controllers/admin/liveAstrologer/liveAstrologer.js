const LiveSession = require("../../../models/liveSession");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");


exports.getSessions = catchAsync(async (req, res) => {
  const {
    status,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
  } = req.query;

  let query = {};

  // Filter by live session status
  if (status) {
    query.status = status; // scheduled | live | ended
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    LiveSession,
    null,
    query
  );

  const sessions = await LiveSession.find(query)
    .populate({
      path: "astrologer",
      select: "name profileImage",
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const formattedData = sessions
    .filter((session) => session.astrologer)
    .map((session) => {
      const obj = session.toObject();

      obj.astrologer = {
        ...obj.astrologer,
        name: getLocalizedValue(session.astrologer.name, preferredLang) || "",
      };

      return obj;
    });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Astrologers fetched successfully",
    data: formattedData,
    usedLanguage: preferredLang,
  });
});