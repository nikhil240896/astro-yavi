const Tag = require("../../../models/tag"); 
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


// ─── GET ALL TAGS ───────────────────────────────────────────────
exports.getAllTagsText = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
  } = req.query;

  let query = { status: true };

  // Search across languages
  if (search && search.trim()) {
    const regex = {
      $regex: search.trim(),
      $options: "i",
    };

    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
    ];
  }

  const {
    limit,
    skip,
    totalResult,
    totalPage,
  } = await pagination(
    currentPage,
    currentLimit,
    Tag,
    null,
    query,
  );

  const tags = await Tag.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = tags.map((tag) => {
    const obj = tag.toObject();

    obj.name = getLocalizedValue(tag.name, preferredLang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Tags fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});


// ─── GET SINGLE TAG ─────────────────────────────────────────────
exports.getTagText = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const tag = await Tag.findById(req.params.id);

  if (!tag) {
    return next(new AppError("Tag not found", 404));
  }

  const obj = tag.toObject();

  obj.name = getLocalizedValue(tag.name, lang) || "";

  res.status(200).json({
    status: true,
    message: "Tag fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});