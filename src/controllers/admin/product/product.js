const mongoose = require("mongoose");
const Product = require("../../../models/product");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


// ====================== HELPER: parse ObjectId array from form-data ======================
// Handles all these cases:
//  - already array            -> ["id1", "id2"]
//  - JSON string              -> '["id1","id2"]'
//  - comma separated string   -> "id1,id2"
//  - single id string         -> "id1"
//  - repeated form-data keys  -> productAddons=id1 & productAddons=id2 (arrives as array)
//  - bracket keys             -> productAddons[]=id1 (arrives as array)
const parseIdArray = (value, fieldName) => {
  if (value === undefined || value === null || value === "") return [];

  let arr;

  if (Array.isArray(value)) {
    arr = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();

    if (trimmed.startsWith("[")) {
      // JSON string
      try {
        arr = JSON.parse(trimmed);
      } catch (err) {
        throw new AppError(`Invalid ${fieldName} format`, 400);
      }
    } else {
      // comma separated OR single id
      arr = trimmed.split(",");
    }
  } else {
    throw new AppError(`Invalid ${fieldName} format`, 400);
  }

  if (!Array.isArray(arr)) {
    throw new AppError(`Invalid ${fieldName} format`, 400);
  }

  // clean + dedupe
  const ids = [
    ...new Set(
      arr
        .map((id) => String(id).trim())
        .filter(Boolean)
    ),
  ];

  const invalid = ids.find((id) => !mongoose.isValidObjectId(id));
  if (invalid) {
    throw new AppError(`Invalid ${fieldName} id: ${invalid}`, 400);
  }

  return ids;
};


// ====================== CREATE PRODUCT ======================
// exports.createProduct = catchAsync(async (req, res, next) => {
//   const {
//     name,
//     benefits,
//     description,
//     specification, // Expecting object: { origin: "...", weight: "...", ... }
//     category,
//     subCategory,
//     priority,
//     status = true,
//     productVariant,
//     productAddons,
//     gst = 18,
//     shippingCharge = 0,
//     bagCharge = 0,
//     lang = "en",
//   } = req.body;

//   if (!name?.trim()) return next(new AppError("Product name is required", 400));
//   if (!category) return next(new AppError("Category is required", 400));
//   if (!subCategory) return next(new AppError("subCategory is required", 400));

//   const strToMap = (value) =>
//     value && String(value).trim() ? new Map([[lang, String(value).trim()]]) : new Map();

//   // Benefits - Array per language
//   let benefitsMap = new Map();
//   if (benefits) {
//     try {
//       const benefitsArray = Array.isArray(benefits) ? benefits : JSON.parse(benefits);
//       if (Array.isArray(benefitsArray)) {
//         benefitsMap.set(lang, benefitsArray);
//       }
//     } catch (err) {
//       return next(new AppError("Invalid benefits format", 400));
//     }
//   }

//   // Specification - Key-Value per language (Nested Map)
//   // ====================== CREATE PRODUCT ======================

// // Specification - Key-Value per language (Nested Map)
// let specificationMap = new Map();
// if (specification) {
//   try {
//     // ✅ Parse if it's a string (form-data), use as-is if already an object (JSON body)
//     const specObj =
//       typeof specification === "string" ? JSON.parse(specification) : specification;

//     if (typeof specObj === "object" && !Array.isArray(specObj)) {
//       specificationMap.set(lang, new Map(Object.entries(specObj)));
//     }
//   } catch (err) {
//     return next(new AppError("Invalid specification format", 400));
//   }
// }

//   // Product Variants
//   let variantIds = [];
//   if (productVariant) {
//     try {
//       variantIds = Array.isArray(productVariant)
//         ? productVariant
//         : JSON.parse(productVariant);
//       variantIds = variantIds.map((id) => id.toString());
//     } catch (err) {
//       return next(new AppError("Invalid productVariant format", 400));
//     }
//   }

//   const productData = {
//     name: strToMap(name),
//     benefits: benefitsMap,
//     description: strToMap(description),
//     specification: specificationMap,
//     category,
//     subCategory,
//     priority: Number(priority) || 1,
//     status: Boolean(status),
//     gst: Number(gst),
//     shippingCharge: Number(shippingCharge),
//     bagCharge: Number(bagCharge),
//     productVariant: variantIds,
//   };

//   const cleanupPaths = {};

//   try {
//     if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
//       productData.thumbImage = req.uploadedFiles.thumbImage[0].cdnUrl;
//       cleanupPaths.thumbImage = productData.thumbImage;
//     } else {
//       return next(new AppError("Thumbnail image is required", 400));
//     }

//     if (req.uploadedFiles?.image?.length) {
//       productData.image = req.uploadedFiles.image.map((file) => file.cdnUrl);
//       cleanupPaths.image = [...productData.image];
//     }

//     const newProduct = await Product.create(productData);

//     const populated = await Product.findById(newProduct._id)
//       .populate("category")
//       .populate("productVariant");

//     const responseLang = lang || "en";
//     const flat = populated.toObject();

//     flat.name = getLocalizedValue(populated.name, responseLang) || "";
//     flat.benefits = populated.benefits?.get(responseLang) || [];
//     flat.description = getLocalizedValue(populated.description, responseLang) || "";

//     // Convert specification Map to clean object
//     flat.specification = {};
//     if (populated.specification && populated.specification.get(responseLang)) {
//       flat.specification = Object.fromEntries(populated.specification.get(responseLang));
//     }

//     res.status(201).json({
//       status: true,
//       message: "Product created successfully",
//       data: flat,
//       usedLanguage: responseLang,
//     });
//   } catch (err) {
//     await Promise.all(
//       Object.values(cleanupPaths).flat().map((p) => deleteOldFiles(p).catch(console.error))
//     );
//     return next(err);
//   }
// });

// ====================== CREATE PRODUCT ======================
exports.createProduct = catchAsync(async (req, res, next) => {
  const {
    name,
    benefits,
    description,
    specification, // Expecting object: { origin: "...", weight: "...", ... }
    category,
    subCategory,
    priority,
    status = true,
    productVariant,
    productAddons,
    gst = 18,
    shippingCharge = 0,
    bagCharge = 0,
    lang = "en",
  } = req.body;

  if (!name?.trim()) return next(new AppError("Product name is required", 400));
  if (!category) return next(new AppError("Category is required", 400));
  if (!subCategory) return next(new AppError("subCategory is required", 400));

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  // Benefits - Array per language
  let benefitsMap = new Map();
  if (benefits) {
    try {
      const benefitsArray = Array.isArray(benefits) ? benefits : JSON.parse(benefits);
      if (Array.isArray(benefitsArray)) {
        benefitsMap.set(lang, benefitsArray);
      }
    } catch (err) {
      return next(new AppError("Invalid benefits format", 400));
    }
  }

  // Specification - Key-Value per language (Nested Map)
  let specificationMap = new Map();
  if (specification) {
    try {
      // Parse if it's a string (form-data), use as-is if already an object (JSON body)
      const specObj =
        typeof specification === "string" ? JSON.parse(specification) : specification;

      if (typeof specObj === "object" && !Array.isArray(specObj)) {
        specificationMap.set(lang, new Map(Object.entries(specObj)));
      }
    } catch (err) {
      return next(new AppError("Invalid specification format", 400));
    }
  }

  // Product Variants + Product Addons (form-data safe)
  let variantIds = [];
  let addonIds = [];
  try {
    variantIds = parseIdArray(productVariant, "productVariant");
    addonIds = parseIdArray(productAddons, "productAddons");
  } catch (err) {
    return next(err);
  }

  const productData = {
    name: strToMap(name),
    benefits: benefitsMap,
    description: strToMap(description),
    specification: specificationMap,
    category,
    subCategory,
    priority: Number(priority) || 1,
    // form-data mein "false" string aata hai, Boolean("false") === true hota hai (bug)
    status: status === "true" || status === true,
    gst: Number(gst),
    shippingCharge: Number(shippingCharge),
    bagCharge: Number(bagCharge),
    productVariant: variantIds,
    productAddons: addonIds,
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      productData.thumbImage = req.uploadedFiles.thumbImage[0].cdnUrl;
      cleanupPaths.thumbImage = productData.thumbImage;
    } else {
      return next(new AppError("Thumbnail image is required", 400));
    }

    if (req.uploadedFiles?.image?.length) {
      productData.image = req.uploadedFiles.image.map((file) => file.cdnUrl);
      cleanupPaths.image = [...productData.image];
    }

    const newProduct = await Product.create(productData);

    const populated = await Product.findById(newProduct._id)
      .populate("category")
      .populate("productVariant")
      .populate("productAddons");

    const responseLang = lang || "en";
    const flat = populated.toObject();

    flat.name = getLocalizedValue(populated.name, responseLang) || "";
    flat.benefits = populated.benefits?.get(responseLang) || [];
    flat.description = getLocalizedValue(populated.description, responseLang) || "";

    // Convert specification Map to clean object
    flat.specification = {};
    if (populated.specification && populated.specification.get(responseLang)) {
      flat.specification = Object.fromEntries(populated.specification.get(responseLang));
    }

    // Flatten addons (name / description -> selected language)
    flat.productAddons = (populated.productAddons || []).map((addon) => {
      const a = addon.toObject();
      a.name = getLocalizedValue(addon.name, responseLang) || "";
      a.description = getLocalizedValue(addon.description, responseLang) || "";
      return a;
    });

    res.status(201).json({
      status: true,
      message: "Product created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(cleanupPaths).flat().map((p) => deleteOldFiles(p).catch(console.error))
    );
    return next(err);
  }
});


// ====================== UPDATE PRODUCT ======================
// exports.updateProduct = catchAsync(async (req, res, next) => {
//   const {
//     name,
//     benefits,
//     description,
//     specification,
//     category,
//     subCategory,
//     priority,
//     status,
//     productVariant,
//     gst,
//     shippingCharge,
//     bagCharge,
//     lang = "en",
//   } = req.body;

//   const productId = req.params.id;

//   const product = await Product.findById(productId);
//   if (!product) return next(new AppError("Product not found", 404));

//   const productData = {};

//   const updateMapField = (fieldName, value) => {
//     if (value === undefined) return;
//     const trimmed = String(value).trim();
//     if (!trimmed) return;
//     productData[fieldName] = new Map(product[fieldName] || []);
//     productData[fieldName].set(lang, trimmed);
//   };

//   updateMapField("name", name);
//   updateMapField("description", description);

//   // Benefits (Array)
//   if (benefits !== undefined) {
//     try {
//       const benefitsArray = Array.isArray(benefits) ? benefits : JSON.parse(benefits);
//       if (Array.isArray(benefitsArray)) {
//         productData.benefits = new Map(product.benefits || []);
//         productData.benefits.set(lang, benefitsArray);
//       }
//     } catch (err) {
//       return next(new AppError("Invalid benefits format", 400));
//     }
//   }

//   // Specification - Key Value Object
//   // ====================== UPDATE PRODUCT ======================

// if (specification !== undefined) {
//   try {
//     // ✅ Same fix here
//     const specObj =
//       typeof specification === "string" ? JSON.parse(specification) : specification;

//     if (typeof specObj === "object" && !Array.isArray(specObj)) {
//       productData.specification = new Map(product.specification || []);
//       productData.specification.set(lang, new Map(Object.entries(specObj)));
//     }
//   } catch (err) {
//     return next(new AppError("Invalid specification format", 400));
//   }
// }

//   if (category) productData.category = category;
//   if (subCategory) productData.subCategory = subCategory;
//   if (priority !== undefined) productData.priority = Number(priority);
//   if (status !== undefined) productData.status = status;
//   if (gst !== undefined) productData.gst = Number(gst);
//   if (shippingCharge !== undefined) productData.shippingCharge = Number(shippingCharge);
//   if (bagCharge !== undefined) productData.bagCharge = Number(bagCharge);

//   // Update Variants
//   if (productVariant !== undefined) {
//     try {
//       const variantIds = Array.isArray(productVariant)
//         ? productVariant
//         : JSON.parse(productVariant);
//       productData.productVariant = variantIds.map((id) => id.toString());
//     } catch (err) {
//       return next(new AppError("Invalid productVariant format", 400));
//     }
//   }

//   const newImagePaths = {};
//   const oldImagePaths = {};

//   try {
//     if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
//       const newThumb = req.uploadedFiles.thumbImage[0].cdnUrl;
//       productData.thumbImage = newThumb;
//       newImagePaths.thumbImage = newThumb;
//       if (product.thumbImage) oldImagePaths.thumbImage = product.thumbImage;
//     }

//     if (req.uploadedFiles?.image?.length) {
//       const newImages = req.uploadedFiles.image.map((f) => f.cdnUrl);
//       productData.image = newImages;
//       newImagePaths.image = newImages;
//       if (product.image?.length) oldImagePaths.image = product.image;
//     }

//     const updatedProduct = await Product.findByIdAndUpdate(
//       productId,
//       productData,
//       { new: true, runValidators: true }
//     );

//     await Promise.all(
//       Object.values(oldImagePaths).flat().map((p) => deleteOldFiles(p).catch(console.error))
//     );

//     const populated = await Product.findById(updatedProduct._id)
//       .populate("category")
//       .populate("productVariant");

//     const responseLang = lang || "en";
//     const flat = populated.toObject();

//     flat.name = getLocalizedValue(populated.name, responseLang) || "";
//     flat.benefits = populated.benefits?.get(responseLang) || [];
//     flat.description = getLocalizedValue(populated.description, responseLang) || "";

//     // Convert specification to clean object for frontend
//     flat.specification = {};
//     if (populated.specification && populated.specification.get(responseLang)) {
//       flat.specification = Object.fromEntries(populated.specification.get(responseLang));
//     }

//     res.status(200).json({
//       status: true,
//       message: "Product updated successfully",
//       data: flat,
//       usedLanguage: responseLang,
//     });
//   } catch (err) {
//     await Promise.all(
//       Object.values(newImagePaths).flat().map((p) => deleteOldFiles(p).catch(console.error))
//     );
//     return next(err);
//   }
// });

// NOTE: `parseIdArray` helper (createProduct.js wala) isi file mein upar hona chahiye
// ya kisi utils file mein daal ke yahan import kar lo. Dono controllers same helper use karte hain.

// ====================== UPDATE PRODUCT ======================
exports.updateProduct = catchAsync(async (req, res, next) => {
  const {
    name,
    benefits,
    description,
    specification,
    category,
    subCategory,
    priority,
    status,
    productVariant,
    productAddons,
    gst,
    shippingCharge,
    bagCharge,
    lang = "en",
  } = req.body;

  const productId = req.params.id;

  const product = await Product.findById(productId);
  if (!product) return next(new AppError("Product not found", 404));

  const productData = {};

  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;
    productData[fieldName] = new Map(product[fieldName] || []);
    productData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("description", description);

  // Benefits (Array)
  if (benefits !== undefined) {
    try {
      const benefitsArray = Array.isArray(benefits) ? benefits : JSON.parse(benefits);
      if (Array.isArray(benefitsArray)) {
        productData.benefits = new Map(product.benefits || []);
        productData.benefits.set(lang, benefitsArray);
      }
    } catch (err) {
      return next(new AppError("Invalid benefits format", 400));
    }
  }

  // Specification - Key Value Object
  if (specification !== undefined) {
    try {
      // Parse if it's a string (form-data), use as-is if already an object (JSON body)
      const specObj =
        typeof specification === "string" ? JSON.parse(specification) : specification;

      if (typeof specObj === "object" && !Array.isArray(specObj)) {
        productData.specification = new Map(product.specification || []);
        productData.specification.set(lang, new Map(Object.entries(specObj)));
      }
    } catch (err) {
      return next(new AppError("Invalid specification format", 400));
    }
  }

  if (category) productData.category = category;
  if (subCategory) productData.subCategory = subCategory;
  if (priority !== undefined) productData.priority = Number(priority);
  // form-data mein "false" string aata hai, isliye proper boolean conversion
  if (status !== undefined) productData.status = status === "true" || status === true;
  if (gst !== undefined) productData.gst = Number(gst);
  if (shippingCharge !== undefined) productData.shippingCharge = Number(shippingCharge);
  if (bagCharge !== undefined) productData.bagCharge = Number(bagCharge);

  // Update Variants + Addons (form-data safe)
  // - field bheja hi nahi (undefined)  -> purana data waisa hi rahega
  // - field bheja but empty ("" / [])  -> list clear ho jayegi
  // - field bheja with ids             -> list replace ho jayegi
  try {
    if (productVariant !== undefined) {
      productData.productVariant = parseIdArray(productVariant, "productVariant");
    }
    if (productAddons !== undefined) {
      productData.productAddons = parseIdArray(productAddons, "productAddons");
    }
  } catch (err) {
    return next(err);
  }

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      const newThumb = req.uploadedFiles.thumbImage[0].cdnUrl;
      productData.thumbImage = newThumb;
      newImagePaths.thumbImage = newThumb;
      if (product.thumbImage) oldImagePaths.thumbImage = product.thumbImage;
    }

    if (req.uploadedFiles?.image?.length) {
      const newImages = req.uploadedFiles.image.map((f) => f.cdnUrl);
      productData.image = newImages;
      newImagePaths.image = newImages;
      if (product.image?.length) oldImagePaths.image = product.image;
    }

    const updatedProduct = await Product.findByIdAndUpdate(
      productId,
      productData,
      { new: true, runValidators: true }
    );

    await Promise.all(
      Object.values(oldImagePaths).flat().map((p) => deleteOldFiles(p).catch(console.error))
    );

    const populated = await Product.findById(updatedProduct._id)
      .populate("category")
      .populate("productVariant")
      .populate("productAddons");

    const responseLang = lang || "en";
    const flat = populated.toObject();

    flat.name = getLocalizedValue(populated.name, responseLang) || "";
    flat.benefits = populated.benefits?.get(responseLang) || [];
    flat.description = getLocalizedValue(populated.description, responseLang) || "";

    // Convert specification to clean object for frontend
    flat.specification = {};
    if (populated.specification && populated.specification.get(responseLang)) {
      flat.specification = Object.fromEntries(populated.specification.get(responseLang));
    }

    // Flatten addons (name / description -> selected language)
    flat.productAddons = (populated.productAddons || []).map((addon) => {
      const a = addon.toObject();
      a.name = getLocalizedValue(addon.name, responseLang) || "";
      a.description = getLocalizedValue(addon.description, responseLang) || "";
      return a;
    });

    res.status(200).json({
      status: true,
      message: "Product updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(newImagePaths).flat().map((p) => deleteOldFiles(p).catch(console.error))
    );
    return next(err);
  }
});

// ====================== GET ALL PRODUCTS ======================
exports.getAllProducts = catchAsync(async (req, res) => {
  const { search, page: currentPage, limit: currentLimit, lang = "en", categoryId, status } = req.query;

  let query = { status: status !== undefined ? status === "true" : true };

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "benefits.en": regex },
    ];
  }

  if (categoryId) query.category = categoryId;
  if (status !== undefined) query.status = status === "true";

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Product,
    null,
    query
  );

  const products = await Product.find(query)
    .populate("category")
    .populate("productVariant")
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = products.map((product) => {
    const obj = product.toObject();

    obj.name = getLocalizedValue(product.name, preferredLang) || "";
    obj.benefits = product.benefits?.get(preferredLang) || [];
    obj.description = getLocalizedValue(product.description, preferredLang) || "";

    // Specification as Key-Value Object
    obj.specification = {};
    if (product.specification && product.specification.get(preferredLang)) {
      obj.specification = Object.fromEntries(product.specification.get(preferredLang));
    }

    if (obj.category) {
      obj.category.name = getLocalizedValue(product.category?.name, preferredLang) || "";
      obj.category.title = getLocalizedValue(product.category?.title, preferredLang) || "";
    }

    if (obj.productVariant && Array.isArray(obj.productVariant)) {
      obj.productVariant = obj.productVariant.map((variant) => {
        const v = variant.toObject ? variant.toObject() : variant;
        v.name = getLocalizedValue(variant.name, preferredLang) || "";
        v.description = getLocalizedValue(variant.description, preferredLang) || "";
        return v;
      });
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Products fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});


exports.getAllProductsExcel = catchAsync(async (req, res) => {
  const {
    search,
    lang = "en",
    categoryId,
    status,
  } = req.query;

  let query = {
    status: status !== undefined ? status === "true" : true,
  };

  // ─── Search Filter ───
  if (search?.trim()) {
    const regex = {
      $regex: search.trim(),
      $options: "i",
    };

    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "benefits.en": regex },
    ];
  }

  // ─── Category Filter ───
  if (categoryId) {
    query.category = categoryId;
  }

  // ─── Status Filter ───
  if (status !== undefined) {
    query.status = status === "true";
  }

  // ─── Fetch All Products (No Pagination) ───
  const products = await Product.find(query)
    .populate("category")
    .populate("productVariant")
    .sort({ priority: 1, createdAt: -1 });

  const preferredLang = lang || "en";

  // ─── Localization ───
  const flattened = products.map((product) => {
    const obj = product.toObject();

    obj.name = getLocalizedValue(product.name, preferredLang) || "";
    obj.benefits = product.benefits?.get(preferredLang) || [];
    obj.description =
      getLocalizedValue(product.description, preferredLang) || "";

    // ─── Specification as Key-Value Object ───
    obj.specification = {};

    if (product.specification?.get(preferredLang)) {
      obj.specification = Object.fromEntries(
        product.specification.get(preferredLang)
      );
    }

    // ─── Category Localization ───
    if (obj.category) {
      obj.category.name =
        getLocalizedValue(product.category?.name, preferredLang) || "";

      obj.category.title =
        getLocalizedValue(product.category?.title, preferredLang) || "";
    }

    // ─── Product Variant Localization ───
    if (obj.productVariant && Array.isArray(obj.productVariant)) {
      obj.productVariant = obj.productVariant.map((variant) => {
        const v = variant.toObject
          ? variant.toObject()
          : { ...variant };

        v.name = getLocalizedValue(variant.name, preferredLang) || "";
        v.description =
          getLocalizedValue(variant.description, preferredLang) || "";

        return v;
      });
    }

    return obj;
  });

  // ─── Response ───
  res.status(200).json({
    status: true,
    totalResult: flattened.length,
    message: "Products fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});


// ====================== GET ONE PRODUCT ======================
exports.getProduct = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const product = await Product.findById(req.params.id)
    .populate("category")
    .populate("productVariant");

  if (!product) return next(new AppError("Product not found", 404));

  const obj = product.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(product.name, preferredLang) || "";
  obj.benefits = product.benefits?.get(preferredLang) || [];
  obj.description = getLocalizedValue(product.description, preferredLang) || "";

  // Specification as Key-Value
  obj.specification = {};
  if (product.specification && product.specification.get(preferredLang)) {
    obj.specification = Object.fromEntries(product.specification.get(preferredLang));
  }

  if (obj.category) {
    obj.category.name = getLocalizedValue(product.category?.name, preferredLang) || "";
    obj.category.title = getLocalizedValue(product.category?.title, preferredLang) || "";
  }

  if (obj.productVariant && Array.isArray(obj.productVariant)) {
    obj.productVariant = obj.productVariant.map((variant) => {
      const v = variant.toObject ? variant.toObject() : variant;
      v.name = getLocalizedValue(variant.name, preferredLang) || "";
      v.description = getLocalizedValue(variant.description, preferredLang) || "";
      return v;
    });
  }

  res.status(200).json({
    status: true,
    message: "Product fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE PRODUCT ======================
// exports.deleteProduct = catchAsync(async (req, res, next) => {
//   const product = await Product.findById(req.params.id);

//   if (!product) return next(new AppError("Product not found", 404));

//   if (product.thumbImage) await deleteOldFiles(product.thumbImage).catch(console.error);
//   if (product.image?.length) {
//     await Promise.all(product.image.map((img) => deleteOldFiles(img).catch(console.error)));
//   }

//   await Product.findByIdAndDelete(req.params.id);

//   res.status(200).json({
//     status: true,
//     message: "Product deleted successfully",
//     data: null,
//   });
// });


exports.deleteProduct = catchAsync(async (req, res, next) => {
  const product = await Product.findById(req.params.id);

  if (!product) return next(new AppError("Product not found", 404));

  await Product.findByIdAndUpdate(
    req.params.id,
    { status: false },
    { new: true, runValidators: false }
  );

  res.status(200).json({
    status: true,
    message: "Product deleted successfully",
    data: null,
  });
});