const VirtualTempleCategory = require("../../../models/virtualTempleCategory");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");


// 🔥 Helpers (same pattern as FAQ)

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


// ✅ CREATE CATEGORY
exports.createVirtualTempleCategory = catchAsync(async (req, res, next) => {
  const {
    name,
    lang = "en",
  } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Name is required", 400));
  }

  const categoryData = {
    name: createMap(name, lang),
  };

  try {
    const newCategory = await VirtualTempleCategory.create(categoryData);

    const responseLang = lang || "en";
    const flat = newCategory.toObject();

    flat.name = getLocalizedValue(newCategory.name, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Category created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    return next(err);
  }
});


// ✅ GET ALL CATEGORIES
exports.getAllVirtualTempleCategories = catchAsync(async (req, res) => {
  const { search, isActive,  lang = "en" } = req.query;

  let query = {
    isActive: isActive !== undefined ? isActive === "true" : true,
  };

  // 🔍 search
  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };

    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
    ];
  }

  const categories = await VirtualTempleCategory.find(query)
    .sort({ priority: 1 });

  const preferredLang = lang || "en";

  const flattened = categories.map((cat) => {
    const obj = cat.toObject();

    obj.name = getLocalizedValue(cat.name, preferredLang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Categories fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});


// ✅ GET SINGLE CATEGORY
exports.getVirtualTempleCategory = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const category = await VirtualTempleCategory.findById(req.params.id);

  if (!category) {
    return next(new AppError("Category not found", 404));
  }

  const obj = category.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(category.name, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Category fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


// ✅ UPDATE CATEGORY
exports.updateVirtualTempleCategory = catchAsync(async (req, res, next) => {
  const {
    name,
    isActive,
    lang = "en",
  } = req.body;

  const category = await VirtualTempleCategory.findById(req.params.id);

  if (!category) {
    return next(new AppError("Category not found", 404));
  }

  const updateData = {};

  // 🔥 multilingual update (merge)
  if (name !== undefined) {
    updateData.name = updateMapField(category.name, name, lang);
  }

  if (isActive !== undefined) {
    updateData.isActive = isActive;
  }

  if (Object.keys(updateData).length === 0) {
    return res.status(200).json({
      status: true,
      message: "No changes provided",
      data: category,
    });
  }

  try {
    const updatedCategory = await VirtualTempleCategory.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    const responseLang = lang || "en";
    const flat = updatedCategory.toObject();

    flat.name = getLocalizedValue(updatedCategory.name, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "Category updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    return next(err);
  }
});


// ✅ DELETE CATEGORY
exports.deleteVirtualTempleCategory = catchAsync(async (req, res, next) => {
  const category = await VirtualTempleCategory.findById(req.params.id);

  if (!category) {
    return next(new AppError("Category not found", 404));
  }

  category.isActive = false;
  await category.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Category deleted successfully",
    data: null,
  });
});