const LiveSessionTag = require("../../../models/liveSessionTags");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");


// ─── CREATE TAG ─────────────────────────────────────────
exports.createTag = catchAsync(async (req, res, next) => {
  const { tag, astrologer, status = "approved", lang = "en" } = req.body;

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
  if (astrologer) {
    tagData.astrologer = astrologer;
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
  const { search, status, lang = "en" } = req.query;

  let query = {};
  if (status) query.status = status;

  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "tag.en": regex },
      { "tag.hi": regex },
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


// ─── GET SINGLE TAG ─────────────────────────────────────
exports.getTag = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const tag = await LiveSessionTag.findById(req.params.id);

  if (!tag) {
    return next(new AppError("Tag not found", 404));
  }

  const obj = tag.toObject();
  const preferredLang = lang || "en";

  obj.tag = getLocalizedValue(tag.tag, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Tag fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


// ─── UPDATE TAG ─────────────────────────────────────────
exports.updateTag = catchAsync(async (req, res, next) => {
  const { tag, status, astrologer, lang = "en" } = req.body;

  const existingTag = await LiveSessionTag.findById(req.params.id);

  if (!existingTag) {
    return next(new AppError("Tag not found", 404));
  }

  const updateData = {};

  // Update multilingual tag
  if (tag !== undefined) {
    const trimmed = String(tag).trim();
    if (trimmed) {
      const tagMap = new Map(existingTag.tag || []);
      tagMap.set(lang, trimmed);
      updateData.tag = tagMap;
    }
  }

  if (status !== undefined) updateData.status = status;

  if (astrologer !== undefined) {
    updateData.astrologer = astrologer;
  }

  const updatedTag = await LiveSessionTag.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true }
  );

  const preferredLang = lang || "en";
  const obj = updatedTag.toObject();

  obj.tag = getLocalizedValue(updatedTag.tag, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Tag updated successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


// ─── DELETE TAG ─────────────────────────────────────────
exports.deleteTag = catchAsync(async (req, res, next) => {
  const tag = await LiveSessionTag.findById(req.params.id);

  if (!tag) {
    return next(new AppError("Tag not found", 404));
  }

  await LiveSessionTag.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Tag deleted successfully",
    data: null,
  });
});