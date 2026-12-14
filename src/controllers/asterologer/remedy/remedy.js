const Pooja = require("../../../models/pooja");
const VhirguVastu = require("../../../models/bhirguVastu");
const ReikiHealing = require("../../../models/reikiHealing");
const Product = require("../../../models/product");

const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// exports.getRemedyByType11 = catchAsync(async (req, res, next) => {
//   const {
//     type,
//     category,
//     search,
//     page: currentPage,
//     limit: currentLimit,
//     lang = "en",
//   } = req.query;

//   // ─────────────────────────────
//   // Validate type
//   // ─────────────────────────────
//   if (!type) {
//     return next(new AppError("Type is required", 400));
//   }

//   const normalizedType = type.toLowerCase();

//   let Model;
//   let query = {};

//   // ─────────────────────────────
//   // Select model based on type
//   // ─────────────────────────────
//   switch (normalizedType) {
//     case "pooja":
//       Model = Pooja;
//       break;

//     case "vhirguvastu":
//       Model = VhirguVastu;
//       break;

//     case "reikihealing":
//       Model = ReikiHealing;
//       break;

//     case "product":
//       Model = Product;

//       // Apply category filter only if category is provided
//       if (category) {
//         query.category = category;
//       }

//       break;

//     default:
//       return next(new AppError("Invalid type provided", 400));
//   }

//   // ─────────────────────────────
//   // Search by name
//   // ─────────────────────────────
//   if (search && search.trim()) {
//     const regex = {
//       $regex: search.trim(),
//       $options: "i",
//     };

//     query.$or = [
//       { "name.en": regex },
//       { "name.hi": regex },
//     ];
//   }

//   // ─────────────────────────────
//   // Pagination
//   // ─────────────────────────────
//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     Model,
//     null,
//     query
//   );

//   // ─────────────────────────────
//   // Fetch data
//   // ─────────────────────────────
//   let dataQuery = Model.find(query)
//     .sort({ createdAt: -1 })
//     .skip(skip)
//     .limit(limit);

//   // Populate category for products
//   if (normalizedType === "product") {
//     dataQuery = dataQuery.populate("category");
//   }

//   const results = await dataQuery;

//   // ─────────────────────────────
//   // Normalize localized fields
//   // ─────────────────────────────
//   const preferredLang = lang || "en";

//   const flattened = results.map((item) => {
//     const obj = item.toObject();

//     // Normalize name
//     obj.name = getLocalizedValue(item.name, preferredLang) || "";

//     // Normalize description
//     if (item.description) {
//       obj.description =
//         getLocalizedValue(item.description, preferredLang) || "";
//     }

//     // Normalize shortDescription
//     if (item.shortDescription) {
//       obj.shortDescription =
//         getLocalizedValue(item.shortDescription, preferredLang) || "";
//     }

//     // Normalize category name for products
//     if (normalizedType === "product" && item.category) {
//       obj.category = {
//         ...item.category.toObject(),
//         name:
//           getLocalizedValue(item.category.name, preferredLang) || "",
//       };
//     }

//     return obj;
//   });

//   // ─────────────────────────────
//   // Response
//   // ─────────────────────────────
//   res.status(200).json({
//     status: true,
//     totalResult,
//     totalPage,
//     usedLanguage: preferredLang,
//     message: `${normalizedType} fetched successfully`,
//     data: flattened,
//   });
// });




exports.getRemedyByType = catchAsync(async (req, res, next) => {
  const {
    type,
    category,
    search,
    page: currentPage,
    limit: currentLimit,
  } = req.query;

  const preferredLang = req.user.preferredLanguage || "en";

  // ─────────────────────────────
  // Validate type
  // ─────────────────────────────
  if (!type) {
    return next(new AppError("Type is required", 400));
  }

  const normalizedType = type.toLowerCase();

  let Model;
  let query = {};

  // ─────────────────────────────
  // Select model based on type
  // ─────────────────────────────
  switch (normalizedType) {
    case "pooja":
      Model = Pooja;
      break;

    case "vhirguvastu":
      Model = VhirguVastu;
      break;

    case "reikihealing":
      Model = ReikiHealing;
      break;

    case "product":
      Model = Product;

      // Optional category filter
      if (category) {
        query.category = category;
      }

      break;

    default:
      return next(new AppError("Invalid type provided", 400));
  }

  // ─────────────────────────────
  // Search by name
  // ─────────────────────────────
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

  // ─────────────────────────────
  // Pagination
  // ─────────────────────────────
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Model,
    null,
    query
  );

  // ─────────────────────────────
  // Fetch data
  // ─────────────────────────────
  let dataQuery = Model.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const results = await dataQuery;

  // ─────────────────────────────
  // Final response formatting
  // ─────────────────────────────
  const flattened = results.map((item) => {
    let formattedData = {
      _id: item._id,
      name: getLocalizedValue(item.name, preferredLang) || "",
      image: "",
      description: "",
    };

    // Pooja
    if (normalizedType === "pooja") {
      formattedData.image = item.image || "";

      formattedData.description =
        getLocalizedValue(item.shortDescription, preferredLang) || "";
    }

    // Product
    if (normalizedType === "product") {
      formattedData.image = item.thumbImage || "";

      formattedData.description =
        getLocalizedValue(item.description, preferredLang) || "";
    }

    // Reiki Healing
    if (normalizedType === "reikihealing") {
      formattedData.image = item.thumbImage || "";

      formattedData.description =
        getLocalizedValue(item.description, preferredLang) || "";
    }

    // Vhirgu Vastu
    if (normalizedType === "vhirguvastu") {
      formattedData.image = item.thumbImage || "";

      formattedData.description =
        getLocalizedValue(item.description, preferredLang) || "";
    }

    return formattedData;
  });

  // ─────────────────────────────
  // Response
  // ─────────────────────────────
  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    usedLanguage: preferredLang,
    message: `${normalizedType} fetched successfully`,
    data: flattened,
  });
});