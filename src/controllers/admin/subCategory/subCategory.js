const SubCategory = require("../../../models/subCategory"); // adjust path
const Category = require("../../../models/category");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


/*
category  68f1a2b3c4d5e6f7a8b9c0d1
name  singular-mukhi-hierarchy
title   Singular Mukhi Hierarchy
description   From Ek Mukhi Shiva Swaroop to Chaturdasha Mukhi
badge  1-14 MUKHI BEADS • 18 Varieties
tags  ["Ek Mukhi","Panchamukhi","Navamukhi"]
priority  1
status  true
lang  en
image  (select image)
*/

// ====================== CREATE ======================
// exports.createSubCategory = catchAsync(async (req, res, next) => {
//   const {
//     category,
//     name,
//     title,
//     description,
//     badge,
//     tags, // can be JSON string or array
//     priority,
//     status = true,
//     lang = "en",
//   } = req.body;

//   if (!category) {
//     return next(new AppError("Category is required", 400));
//   }

//   if (!name?.trim()) {
//     return next(new AppError("SubCategory name is required", 400));
//   }

//   // Check if parent category exists
//   const parentCategory = await Category.findById(category);
//   if (!parentCategory) {
//     return next(new AppError("Parent category not found", 404));
//   }

//   const strToMap = (value) =>
//     value && String(value).trim()
//       ? new Map([[lang, String(value).trim()]])
//       : new Map();

//   // Parse tags (support both stringified JSON and array)
//   let parsedTags = [];
//   if (tags) {
//     try {
//       const tagsArray = typeof tags === "string" ? JSON.parse(tags) : tags;
//       if (Array.isArray(tagsArray)) {
//         parsedTags = tagsArray
//           .filter((t) => t && (t.name || typeof t === "string"))
//           .map((t) => ({
//             name: strToMap(typeof t === "string" ? t : t.name),
//           }));
//       }
//     } catch (err) {
//       return next(new AppError("Invalid tags format", 400));
//     }
//   }

//   const subCategoryData = {
//     category,
//     name: strToMap(name),
//     title: strToMap(title),
//     description: strToMap(description),
//     badge: strToMap(badge),
//     tags: parsedTags,
//     priority: Number(priority) || 1,
//     status: Boolean(status),
//   };

//   const cleanupPaths = {};

//   try {
//     if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
//       subCategoryData.image = req.uploadedFiles.image[0].cdnUrl;
//       cleanupPaths.image = subCategoryData.image;
//     }

//     const newSubCategory = await SubCategory.create(subCategoryData);

//     // Flatten response
//     const responseLang = lang || "en";
//     const flat = newSubCategory.toObject();

//     flat.name = getLocalizedValue(newSubCategory.name, responseLang) || "";
//     flat.title = getLocalizedValue(newSubCategory.title, responseLang) || "";
//     flat.description =
//       getLocalizedValue(newSubCategory.description, responseLang) || "";
//     flat.badge = getLocalizedValue(newSubCategory.badge, responseLang) || "";

//     flat.tags = (newSubCategory.tags || []).map((tag) => ({
//       name: getLocalizedValue(tag.name, responseLang) || "",
//     }));

//     res.status(201).json({
//       status: true,
//       message: "SubCategory created successfully",
//       data: flat,
//       usedLanguage: responseLang,
//     });
//   } catch (err) {
//     await Promise.all(
//       Object.values(cleanupPaths)
//         .flat()
//         .map((p) => deleteOldFiles(p).catch(console.error))
//     );
//     return next(err);
//   }
// });

exports.createSubCategory = catchAsync(async (req, res, next) => {
  const {
    category,
    name,
    title,
    description,
    badge,
    tags, // JSON string or array → ["Ek Mukhi", "Panchamukhi"]
    priority,
    status = true,
    lang = "en",
  } = req.body;

  if (!category) {
    return next(new AppError("Category is required", 400));
  }

  if (!name?.trim()) {
    return next(new AppError("SubCategory name is required", 400));
  }

  // Check if parent category exists
  const parentCategory = await Category.findById(category);
  if (!parentCategory) {
    return next(new AppError("Parent category not found", 404));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  // ─── Parse tags (new structure) ───
  let tagsMap = new Map();
  if (tags) {
    try {
      const tagsArray = typeof tags === "string" ? JSON.parse(tags) : tags;

      if (Array.isArray(tagsArray)) {
        const cleaned = tagsArray
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean);

        if (cleaned.length > 0) {
          tagsMap.set(lang, cleaned);
        }
      }
    } catch (err) {
      return next(new AppError("Invalid tags format. Send array of strings.", 400));
    }
  }

  const subCategoryData = {
    category,
    name: strToMap(name),
    title: strToMap(title),
    description: strToMap(description),
    badge: strToMap(badge),
    tags: tagsMap,
    priority: Number(priority) || 1,
    status: Boolean(status),
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      subCategoryData.image = req.uploadedFiles.image[0].cdnUrl;
      cleanupPaths.image = subCategoryData.image;
    }

    const newSubCategory = await SubCategory.create(subCategoryData);

    // Flatten response
    const responseLang = lang || "en";
    const flat = newSubCategory.toObject();

    flat.name = getLocalizedValue(newSubCategory.name, responseLang) || "";
    flat.title = getLocalizedValue(newSubCategory.title, responseLang) || "";
    flat.description =
      getLocalizedValue(newSubCategory.description, responseLang) || "";
    flat.badge = getLocalizedValue(newSubCategory.badge, responseLang) || "";

    // tags → simple array according to language
    flat.tags = newSubCategory.tags?.get(responseLang) || [];

    res.status(201).json({
      status: true,
      message: "SubCategory created successfully",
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
// exports.updateSubCategory = catchAsync(async (req, res, next) => {
//   const {
//     category,
//     name,
//     title,
//     description,
//     badge,
//     tags,
//     priority,
//     status,
//     lang = "en",
//   } = req.body;

//   const subCategoryId = req.params.id;
//   const subCategory = await SubCategory.findById(subCategoryId);

//   if (!subCategory) {
//     return next(new AppError("SubCategory not found", 404));
//   }

//   // If category is being changed, validate it
//   if (category) {
//     const parentCategory = await Category.findById(category);
//     if (!parentCategory) {
//       return next(new AppError("Parent category not found", 404));
//     }
//   }

//   const subCategoryData = {};

//   // Helper to update Map fields
//   const updateMapField = (fieldName, value) => {
//     if (value === undefined) return;
//     const trimmed = String(value).trim();
//     if (!trimmed) return;

//     subCategoryData[fieldName] = new Map(subCategory[fieldName] || []);
//     subCategoryData[fieldName].set(lang, trimmed);
//   };

//   updateMapField("name", name);
//   updateMapField("title", title);
//   updateMapField("description", description);
//   updateMapField("badge", badge);

//   if (category !== undefined) subCategoryData.category = category;
//   if (priority !== undefined) subCategoryData.priority = Number(priority);
//   if (status !== undefined)
//     subCategoryData.status = status === "true" || status === true;

//   // Handle tags (replace entire array if provided)
//   if (tags !== undefined) {
//     try {
//       const tagsArray = typeof tags === "string" ? JSON.parse(tags) : tags;
//       if (Array.isArray(tagsArray)) {
//         const strToMap = (value) =>
//           value && String(value).trim()
//             ? new Map([[lang, String(value).trim()]])
//             : new Map();

//         subCategoryData.tags = tagsArray
//           .filter((t) => t && (t.name || typeof t === "string"))
//           .map((t) => ({
//             name: strToMap(typeof t === "string" ? t : t.name),
//           }));
//       }
//     } catch (err) {
//       return next(new AppError("Invalid tags format", 400));
//     }
//   }

//   const newImagePaths = {};
//   const oldImagePaths = {};

//   try {
//     if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
//       const newUrl = req.uploadedFiles.image[0].cdnUrl;
//       subCategoryData.image = newUrl;
//       newImagePaths.image = newUrl;

//       if (subCategory.image) {
//         oldImagePaths.image = subCategory.image;
//       }
//     }

//     const updatedSubCategory = await SubCategory.findByIdAndUpdate(
//       subCategoryId,
//       subCategoryData,
//       { new: true, runValidators: true }
//     );

//     // Delete old image
//     await Promise.all(
//       Object.values(oldImagePaths)
//         .flat()
//         .map((p) => deleteOldFiles(p).catch(console.error))
//     );

//     // Flatten response
//     const responseLang = lang || "en";
//     const flat = updatedSubCategory.toObject();

//     flat.name = getLocalizedValue(updatedSubCategory.name, responseLang) || "";
//     flat.title =
//       getLocalizedValue(updatedSubCategory.title, responseLang) || "";
//     flat.description =
//       getLocalizedValue(updatedSubCategory.description, responseLang) || "";
//     flat.badge =
//       getLocalizedValue(updatedSubCategory.badge, responseLang) || "";

//     flat.tags = (updatedSubCategory.tags || []).map((tag) => ({
//       name: getLocalizedValue(tag.name, responseLang) || "",
//     }));

//     res.status(200).json({
//       status: true,
//       message: "SubCategory updated successfully",
//       data: flat,
//       usedLanguage: responseLang,
//     });
//   } catch (err) {
//     await Promise.all(
//       Object.values(newImagePaths)
//         .flat()
//         .map((p) => deleteOldFiles(p).catch(console.error))
//     );
//     return next(err);
//   }
// });

exports.updateSubCategory = catchAsync(async (req, res, next) => {
  const {
    category,
    name,
    title,
    description,
    badge,
    tags,
    priority,
    status,
    lang = "en",
  } = req.body;

  const subCategoryId = req.params.id;
  const subCategory = await SubCategory.findById(subCategoryId);

  if (!subCategory) {
    return next(new AppError("SubCategory not found", 404));
  }

  // If category is being changed, validate it
  if (category) {
    const parentCategory = await Category.findById(category);
    if (!parentCategory) {
      return next(new AppError("Parent category not found", 404));
    }
  }

  const subCategoryData = {};

  // Helper to update Map fields (name, title, description, badge)
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    subCategoryData[fieldName] = new Map(subCategory[fieldName] || []);
    subCategoryData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("title", title);
  updateMapField("description", description);
  updateMapField("badge", badge);

  if (category !== undefined) subCategoryData.category = category;
  if (priority !== undefined) subCategoryData.priority = Number(priority);
  if (status !== undefined)
    subCategoryData.status = status === "true" || status === true;

  // ─── Handle tags (new structure: Map of language → string[]) ───
  if (tags !== undefined) {
    try {
      const tagsArray = typeof tags === "string" ? JSON.parse(tags) : tags;

      if (Array.isArray(tagsArray)) {
        const cleaned = tagsArray
          .map((t) => (typeof t === "string" ? t.trim() : ""))
          .filter(Boolean);

        // Keep existing tags of other languages
        const existingTags = new Map(subCategory.tags || []);
        existingTags.set(lang, cleaned);

        subCategoryData.tags = existingTags;
      }
    } catch (err) {
      return next(new AppError("Invalid tags format. Send array of strings.", 400));
    }
  }

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.image[0].cdnUrl;
      subCategoryData.image = newUrl;
      newImagePaths.image = newUrl;

      if (subCategory.image) {
        oldImagePaths.image = subCategory.image;
      }
    }

    const updatedSubCategory = await SubCategory.findByIdAndUpdate(
      subCategoryId,
      subCategoryData,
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
    const flat = updatedSubCategory.toObject();

    flat.name = getLocalizedValue(updatedSubCategory.name, responseLang) || "";
    flat.title = getLocalizedValue(updatedSubCategory.title, responseLang) || "";
    flat.description =
      getLocalizedValue(updatedSubCategory.description, responseLang) || "";
    flat.badge = getLocalizedValue(updatedSubCategory.badge, responseLang) || "";

    // tags → simple array according to language
    flat.tags = updatedSubCategory.tags?.get(responseLang) || [];

    res.status(200).json({
      status: true,
      message: "SubCategory updated successfully",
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
exports.getAllSubCategories = catchAsync(async (req, res) => {
  const {
    search,
    category, // filter by parent category
    page: currentPage,
    limit: currentLimit,
    lang = "en",
    status,
  } = req.query;

  let query = {};

  if (category) {
    query.category = category;
  }

  if (status) {
    query.status = status === "true" ? true : false;
  }

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
      { "title.en": regex },
      { "title.hi": regex },
      { "badge.en": regex },
      { "badge.hi": regex },
      // Add more languages if needed
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    SubCategory,
    null,
    query
  );

  const subCategories = await SubCategory.find(query)
    .populate("category", "name title") // optional: populate parent
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = subCategories.map((item) => {
    const obj = item.toObject();

    obj.name = getLocalizedValue(item.name, preferredLang) || "";
    obj.title = getLocalizedValue(item.title, preferredLang) || "";
    obj.description = getLocalizedValue(item.description, preferredLang) || "";
    obj.badge = getLocalizedValue(item.badge, preferredLang) || "";

    // obj.tags = (item.tags || []).map((tag) => ({
    //   name: getLocalizedValue(tag.name, preferredLang) || "",
    // }));

    obj.tags = item.tags?.get(preferredLang) || [];

    // Also localize populated category if exists
    if (obj.category && typeof obj.category === "object") {
      obj.category.name =
        getLocalizedValue(obj.category.name, preferredLang) || "";
      obj.category.title =
        getLocalizedValue(obj.category.title, preferredLang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "SubCategories fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET BY CATEGORY (No Pagination) ======================
exports.getSubCategoriesByCategory = catchAsync(async (req, res, next) => {
  const { categoryId } = req.params;
  const { lang = "en", status } = req.query;

  if (!categoryId) {
    return next(new AppError("Category ID is required", 400));
  }

  // Check if category exists
  const categoryExists = await Category.findById(categoryId);
  if (!categoryExists) {
    return next(new AppError("Category not found", 404));
  }

  let query = { category: categoryId };

  if (status !== undefined) {
    query.status = status === "true" ? true : false;
  }

  const subCategories = await SubCategory.find(query)
    .populate("category", "name title")
    .sort({ priority: 1, createdAt: -1 });

  const preferredLang = lang || "en";

  const flattened = subCategories.map((item) => {
    const obj = item.toObject();

    obj.name = getLocalizedValue(item.name, preferredLang) || "";
    obj.title = getLocalizedValue(item.title, preferredLang) || "";
    obj.description = getLocalizedValue(item.description, preferredLang) || "";
    obj.badge = getLocalizedValue(item.badge, preferredLang) || "";

    obj.tags = item.tags?.get(preferredLang) || [];

    // Localize populated category
    if (obj.category && typeof obj.category === "object") {
      obj.category.name =
        getLocalizedValue(obj.category.name, preferredLang) || "";
      obj.category.title =
        getLocalizedValue(obj.category.title, preferredLang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "SubCategories fetched successfully",
    totalResult: flattened.length,
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getSubCategory = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const subCategory = await SubCategory.findById(req.params.id).populate(
    "category",
    "name title"
  );

  if (!subCategory) {
    return next(new AppError("SubCategory not found", 404));
  }

  const preferredLang = lang || "en";
  const obj = subCategory.toObject();

  obj.name = getLocalizedValue(subCategory.name, preferredLang) || "";
  obj.title = getLocalizedValue(subCategory.title, preferredLang) || "";
  obj.description =
    getLocalizedValue(subCategory.description, preferredLang) || "";
  obj.badge = getLocalizedValue(subCategory.badge, preferredLang) || "";

  obj.tags = subCategory.tags?.get(preferredLang) || [];

  if (obj.category && typeof obj.category === "object") {
    obj.category.name =
      getLocalizedValue(obj.category.name, preferredLang) || "";
    obj.category.title =
      getLocalizedValue(obj.category.title, preferredLang) || "";
  }

  res.status(200).json({
    status: true,
    message: "SubCategory fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE ======================
exports.deleteSubCategory = catchAsync(async (req, res, next) => {
  const subCategory = await SubCategory.findById(req.params.id);

  if (!subCategory) {
    return next(new AppError("SubCategory not found", 404));
  }

  if (subCategory.image) {
    await deleteOldFiles(subCategory.image).catch(console.error);
  }

  await SubCategory.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "SubCategory deleted successfully",
    data: null,
  });
});