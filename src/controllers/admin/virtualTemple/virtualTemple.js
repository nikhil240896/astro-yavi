const VirtualTemple = require("../../../models/virtualTemple");
const VirtualTempleCategory = require("../../../models/virtualTempleCategory");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const deleteOldFiles = require("../../../utils/deleteOldFiles");

// 🔥 Helpers
const createMap = (value, lang = "en") => {
  if (!value || typeof value !== "string" || !value.trim()) return new Map();
  return new Map([[lang, value.trim()]]);
};

const updateMapField = (existing, value, lang) => {
  if (!value || typeof value !== "string" || !value.trim()) return existing;
  const map = new Map(existing || []);
  map.set(lang, value.trim());
  return map;
};

// ✅ CREATE
exports.createVirtualTemple = catchAsync(async (req, res, next) => {
  const {
    name,
    description,
    city,
    categories,
    liveUrl,
    lang = "en",
    isPopular = false,
  } = req.body;

  const virtualTempleCategories = categories ? JSON.parse(categories) : [];

  if (!name?.trim()) {
    return next(new AppError("Name is required", 400));
  }

  if (
    !Array.isArray(virtualTempleCategories) ||
    virtualTempleCategories.length === 0
  ) {
    return next(new AppError("At least one category is required", 400));
  }

  if (!req.uploadedFiles?.image?.[0]?.cdnUrl) {
    return next(new AppError("Image is required", 400));
  }

  // ✅ validate categories
  const validCategories = await VirtualTempleCategory.find({
    _id: { $in: virtualTempleCategories },
  });

  if (validCategories.length !== virtualTempleCategories.length) {
    return next(new AppError("Invalid categories provided", 400));
  }

  const image = req.uploadedFiles.image[0].cdnUrl;
  let imagePath = image;

  try {
    const temple = await VirtualTemple.create({
      name: createMap(name, lang),
      description: createMap(description, lang),
      city: city.trim(),
      image,
      virtualTempleCategories,
      liveUrl,
      isPopular,
    });

    const flat = temple.toObject();
    flat.name = getLocalizedValue(temple.name, lang);
    flat.description = getLocalizedValue(temple.description, lang);

    res.status(201).json({
      status: true,
      message: "Temple created successfully",
      data: flat,
      usedLanguage: lang,
    });
  } catch (err) {
    if (imagePath) {
      await deleteOldFiles(imagePath).catch(console.error);
    }
    return next(err);
  }
});

// ✅ GET ALL
exports.getAllVirtualTemples = catchAsync(async (req, res) => {
  const {
    search,
    category,
    city,
    isActive,
    page: currentPage,
    limit: currentLimit = 100,
    lang = "en",
    isPopular,
  } = req.query;

  let query = { isActive: isActive !== undefined ? isActive === "true" : true };

  if (
    category &&
    category.trim() !== "" &&
    category.trim() !== "6a71c3197fac221517725d7b"
  ) {
    console.log("Filtering by category:", category);
    query.virtualTempleCategories = category.trim();
  }

  if (isPopular !== undefined && isPopular !== "") {
    query.isPopular = isPopular === "true" ? true : false;
  }

  if (city !== undefined) {
    query.city = city.trim();
  }

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "description.en": regex },
      { "description.hi": regex },
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    VirtualTemple,
    null,
    query,
  );

  const temples = await VirtualTemple.find(query)
    .populate("virtualTempleCategories")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const data = temples.map((t) => {
    const obj = t.toObject();

    obj.name = getLocalizedValue(t.name, lang);
    obj.description = getLocalizedValue(t.description, lang);

    obj.virtualTempleCategories = t.virtualTempleCategories.map((cat) => ({
      ...cat.toObject(),
      name: getLocalizedValue(cat.name, lang),
    }));

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Temples fetched successfully",
    data,
    usedLanguage: lang,
  });
});

// ✅ GET SINGLE
exports.getVirtualTemple = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const temple = await VirtualTemple.findById(req.params.id).populate(
    "virtualTempleCategories",
  );

  if (!temple) {
    return next(new AppError("Temple not found", 404));
  }

  const obj = temple.toObject();

  obj.name = getLocalizedValue(temple.name, lang);
  obj.description = getLocalizedValue(temple.description, lang);

  obj.virtualTempleCategories = temple.virtualTempleCategories.map((cat) => ({
    ...cat.toObject(),
    name: getLocalizedValue(cat.name, lang),
  }));

  res.status(200).json({
    status: true,
    message: "Temple fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ✅ UPDATE
exports.updateVirtualTemple = catchAsync(async (req, res, next) => {
  const {
    name,
    city,
    description,
    virtualTempleCategories,
    liveUrl,
    isActive,
    lang = "en",
    isPopular,
  } = req.body;

  const temple = await VirtualTemple.findById(req.params.id);

  if (!temple) {
    return next(new AppError("Temple not found", 404));
  }

  const updateData = {};
  let newImage = null;

  if (name !== undefined) {
    updateData.name = updateMapField(temple.name, name, lang);
  }

  if (city !== undefined) {
    updateData.city = city.trim();
  }

  if (description !== undefined) {
    updateData.description = updateMapField(
      temple.description,
      description,
      lang,
    );
  }

  if (virtualTempleCategories) {
    const valid = await VirtualTempleCategory.find({
      _id: { $in: virtualTempleCategories },
    });

    if (valid.length !== virtualTempleCategories.length) {
      return next(new AppError("Invalid categories", 400));
    }

    updateData.virtualTempleCategories = virtualTempleCategories;
  }

  if (liveUrl !== undefined) updateData.liveUrl = liveUrl;
  if (isActive !== undefined) updateData.isActive = isActive;

  if (isPopular !== undefined) {
    updateData.isPopular = isPopular === "true" ? true : false;
  }

  try {
    // 🔥 Image update
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      newImage = req.uploadedFiles.image[0].cdnUrl;
      updateData.image = newImage;

      if (temple.image) {
        await deleteOldFiles(temple.image).catch(console.error);
      }
    }

    const updated = await VirtualTemple.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true },
    ).populate("virtualTempleCategories");

    const obj = updated.toObject();

    obj.name = getLocalizedValue(updated.name, lang);
    obj.description = getLocalizedValue(updated.description, lang);

    obj.virtualTempleCategories = updated.virtualTempleCategories.map(
      (cat) => ({
        ...cat.toObject(),
        name: getLocalizedValue(cat.name, lang),
      }),
    );

    res.status(200).json({
      status: true,
      message: "Temple updated successfully",
      data: obj,
      usedLanguage: lang,
    });
  } catch (err) {
    if (newImage) {
      await deleteOldFiles(newImage).catch(console.error);
    }
    return next(err);
  }
});

// ✅ DELETE
exports.deleteVirtualTemple = catchAsync(async (req, res, next) => {
  const temple = await VirtualTemple.findById(req.params.id);

  if (!temple) {
    return next(new AppError("Temple not found", 404));
  }

  // if (temple.image) {
  //   await deleteOldFiles(temple.image).catch(console.error);
  // }

  // await VirtualTemple.findByIdAndDelete(req.params.id);

  temple.isActive = false;
  await temple.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Temple deleted successfully",
    data: null,
  });
});
