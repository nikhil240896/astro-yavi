
const Tag = require("../../../models/tag");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ─── CREATE TAG ────────────────────────────────────────────────
exports.createTagText = catchAsync(async (req, res, next) => {
  const {
    name,
    status = true,
    lang = "en",
  } = req.body;

  if (!name || !String(name).trim()) {
    return next(new AppError("Tag name is required", 400));
  }

  let logoPath = null;

  try {
    // Logo (required)
    if (!req.uploadedFiles?.logo?.[0]?.cdnUrl) {
      return next(new AppError("Tag logo is required", 400));
    }

    logoPath = req.uploadedFiles.logo[0].cdnUrl;

    // Check duplicate tag name
    const existing = await Tag.findOne({
      [`name.${lang}`]: String(name).trim(),
    });

    if (existing) {
      await deleteOldFiles(logoPath).catch((e) =>
        console.error("Cleanup logo failed:", e),
      );

      return next(
        new AppError("A tag with this name already exists", 400),
      );
    }

    const tagData = {
      name: new Map([[lang, String(name).trim()]]),
      logo: logoPath,
      status: status === "false" || status === false ? false : true,
    };

    const newTag = await Tag.create(tagData);

    // Flatten response
    const flat = newTag.toObject();

    flat.name = getLocalizedValue(newTag.name, lang) || "";

    res.status(201).json({
      status: true,
      message: "Tag created successfully",
      data: flat,
      usedLanguage: lang,
    });

  } catch (err) {
    if (logoPath) {
      await deleteOldFiles(logoPath).catch((e) =>
        console.error("Cleanup logo failed:", e),
      );
    }

    return next(err);
  }
});


// ─── GET ALL TAGS ───────────────────────────────────────────────
exports.getAllTagsText = catchAsync(async (req, res) => {
  const {
    search,
    status,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
  } = req.query;

  let query = {};

  // Status filter
  if (status !== undefined) {
    query.status = status === "true";
  }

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


// ─── UPDATE TAG ────────────────────────────────────────────────
exports.updateTagText = catchAsync(async (req, res, next) => {
  const {
    name,
    status,
    lang = "en",
  } = req.body;

  const tag = await Tag.findById(req.params.id);

  if (!tag) {
    return next(new AppError("Tag not found", 404));
  }

  // Check duplicate name
  if (name && String(name).trim()) {
    const existing = await Tag.findOne({
      [`name.${lang}`]: String(name).trim(),
      _id: { $ne: req.params.id },
    });

    if (existing) {
      return next(
        new AppError("A tag with this name already exists", 400),
      );
    }
  }

  let newLogoPath = null;
  const oldLogoPath = tag.logo;

  try {
    // Update name in selected language
    if (name !== undefined && String(name).trim()) {
      tag.name.set(lang, String(name).trim());
    }

    // Update status
    if (status !== undefined) {
      tag.status = status === "true" || status === true;
    }

    // Update logo if uploaded
    if (req.uploadedFiles?.logo?.[0]?.cdnUrl) {
      newLogoPath = req.uploadedFiles.logo[0].cdnUrl;
      tag.logo = newLogoPath;
    }

    const updatedTag = await tag.save();

    // Delete old logo after successful update
    if (newLogoPath && oldLogoPath) {
      await deleteOldFiles(oldLogoPath).catch((e) =>
        console.error("Delete old logo failed:", e),
      );
    }

    // Flatten response
    const flat = updatedTag.toObject();

    flat.name = getLocalizedValue(updatedTag.name, lang) || "";

    res.status(200).json({
      status: true,
      message: "Tag updated successfully",
      data: flat,
      usedLanguage: lang,
    });

  } catch (err) {
    // Rollback new uploaded logo
    if (newLogoPath) {
      await deleteOldFiles(newLogoPath).catch((e) =>
        console.error("Rollback logo failed:", e),
      );
    }

    return next(err);
  }
});


// ─── DELETE TAG ────────────────────────────────────────────────
exports.deleteTagText = catchAsync(async (req, res, next) => {
  const tag = await Tag.findById(req.params.id);

  if (!tag) {
    return next(new AppError("Tag not found", 404));
  }

  // Delete associated logo
  if (tag.logo) {
    await deleteOldFiles(tag.logo).catch((err) => {
      console.error("Failed to delete tag logo:", err);
    });
  }

  await Tag.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Tag deleted successfully",
    data: null,
  });
});
