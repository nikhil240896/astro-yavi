const LiveSessionTag = require("../../../models/liveSessionTags");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");


// ─── CREATE TAG ─────────────────────────────────────────
exports.createTag = catchAsync(async (req, res, next) => {
  const { tag, status = "pending", lang = "en" } = req.body;

  const astrologerId = req.user._id;

  if (!tag) {
    return next(new AppError("Tag is required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const tagData = {
    tag: strToMap(tag),
    status,
  };

  // astrologer is optional now
  if (astrologerId) {
    tagData.astrologer = astrologerId;
  }

  const newTag = await LiveSessionTag.create(tagData);

  const preferredLang = lang || "en";
  const obj = newTag.toObject();

  obj.tag = getLocalizedValue(newTag.tag, preferredLang) || "";

  res.status(201).json({
    status: true,
    message: "Tag created successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


// ─── GET ALL TAGS ───────────────────────────────────────
exports.getAllTags = catchAsync(async (req, res) => {
  const { search, lang = "en" } = req.query;

  const astrologerId = req.user._id;

  let query = {
    $or: [
      { status: "approved" }, // all approved tags
      {
        status: "pending",
        astrologer: astrologerId, // only own pending tags
      },
    ],
  };

  // 🔍 Search filter
  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };

    query.$and = [
      {
        $or: [
          { "tag.en": regex },
          { "tag.hi": regex },
        ],
      },
    ];
  }

  const tags = await LiveSessionTag.find(query).sort({ createdAt: -1 });

  const preferredLang = lang || "en";

  const flattened = tags.map((item) => {
    const obj = item.toObject();
    obj.tag = getLocalizedValue(item.tag, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Tags fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});