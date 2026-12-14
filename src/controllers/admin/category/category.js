const Category = require("../../../models/category"); // adjust path as needed
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


// ====================== CREATE ======================
exports.createCategory = catchAsync(async (req, res, next) => {
  const {
    name,
    title,
    description,
    priority,
    status = true,
    lang = "en",
  } = req.body;

  // Required field
  if (!name?.trim()) {
    return next(new AppError("Category name is required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const categoryData = {
    name: strToMap(name),
    title: strToMap(title),
    description: strToMap(description),
    priority: Number(priority) || 1,
    status: Boolean(status),
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      categoryData.image = req.uploadedFiles.image[0].cdnUrl;
      cleanupPaths.image = categoryData.image;
    }

    const newCategory = await Category.create(categoryData);

    // Flatten response
    const responseLang = lang || "en";
    const flat = newCategory.toObject();

    flat.name = getLocalizedValue(newCategory.name, responseLang) || "";
    flat.title = getLocalizedValue(newCategory.title, responseLang) || "";
    flat.description = getLocalizedValue(newCategory.description, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Category created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(cleanupPaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error))
    );
    return next(err);
  }
});


// ====================== UPDATE ======================
exports.updateCategory = catchAsync(async (req, res, next) => {
  const {
    name,
    title,
    description,
    priority,
    status,
    lang = "en",
  } = req.body;

  const categoryId = req.params.id;
  const category = await Category.findById(categoryId);

  if (!category) return next(new AppError("Category not found", 404));

  const categoryData = {};

  // Helper to update Map fields
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    categoryData[fieldName] = new Map(category[fieldName] || []);
    categoryData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("title", title);
  updateMapField("description", description);

  if (priority !== undefined) categoryData.priority = Number(priority);
  if (status !== undefined) categoryData.status = status === "true" || status === true;

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.image[0].cdnUrl;
      categoryData.image = newUrl;
      newImagePaths.image = newUrl;

      if (category.image) {
        oldImagePaths.image = category.image;
      }
    }

    const updatedCategory = await Category.findByIdAndUpdate(
      categoryId,
      categoryData,
      { new: true, runValidators: true }
    );

    // Delete old image
    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error))
    );

    // Flatten response
    const responseLang = lang || "en";
    const flat = updatedCategory.toObject();

    flat.name = getLocalizedValue(updatedCategory.name, responseLang) || "";
    flat.title = getLocalizedValue(updatedCategory.title, responseLang) || "";
    flat.description = getLocalizedValue(updatedCategory.description, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "Category updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(newImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error))
    );
    return next(err);
  }
});


// ====================== GET ALL ======================
exports.getAllCategories = catchAsync(async (req, res) => {
  const { search, page: currentPage, limit: currentLimit, lang = "hi", status } = req.query;

  let query = { status: status !== undefined ? status === "true" : true};

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
      // Add more languages if needed
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Category,
    null,
    query
  );

  const categories = await Category.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = categories.map((cat) => {
    const obj = cat.toObject();
    obj.name = getLocalizedValue(cat.name, preferredLang) || "";
    obj.title = getLocalizedValue(cat.title, preferredLang) || "";
    obj.description = getLocalizedValue(cat.description, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Categories fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});


// ====================== GET ONE ======================
exports.getCategory = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;
  const category = await Category.findById(req.params.id);

  if (!category) return next(new AppError("Category not found", 404));

  const obj = category.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(category.name, preferredLang) || "";
  obj.title = getLocalizedValue(category.title, preferredLang) || "";
  obj.description = getLocalizedValue(category.description, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Category fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


// ====================== DELETE ======================
exports.deleteCategory = catchAsync(async (req, res, next) => {
  const category = await Category.findById(req.params.id);

  if (!category) return next(new AppError("Category not found", 404));

  if (category.image) {
    await deleteOldFiles(category.image).catch(console.error);
  }

  await Category.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Category deleted successfully",
    data: null,
  });
});