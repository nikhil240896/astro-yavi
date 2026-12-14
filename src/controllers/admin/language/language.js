const Language = require("../../../models/language");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ─── Helper to create Map from value ───────────────────────────────────────
const createLangMap = (value, langCode = "en") => {
  if (!value || typeof value !== "string" || !value.trim()) {
    throw new Error("Language name is required");
  }
  return new Map([[langCode, value.trim()]]);
};

exports.createLanguage = catchAsync(async (req, res, next) => {
  const { language, lang = "en" } = req.body;

  if (!language || typeof language !== "string" || !language.trim()) {
    return next(new AppError("Language name is required", 400));
  }

  const existing = await Language.findOne({
    "language.en": { $regex: new RegExp(`^${language.trim()}$`, "i") },
  });

  if (existing) {
    return next(new AppError("This language name already exists", 400));
  }

  const languageData = {
    language: createLangMap(language, lang),
  };

  const newLanguage = await Language.create(languageData);

  // Flatten for response
  const flat = newLanguage.toObject();
  flat.language = getLocalizedValue(newLanguage.language, lang) || "";

  res.status(201).json({
    status: true,
    message: "Language created successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// exports.getAllLanguages = catchAsync(async (req, res) => {
//   const {
//     search,
//     page: currentPage,
//     limit: currentLimit,
//     lang = "en",
//   } = req.query;

//   let query = {};

//   if (search && search.trim()) {
//     const regex = { $regex: search.trim(), $options: "i" };
//     query.$or = [
//       { "language.en": regex },
//       { "language.hi": regex },
//       // add more languages if you support them: "language.pa", etc.
//     ];
//   }

//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     Language,
//     null,
//     query,
//   );

//   const languages = await Language.find(query)
//     .sort({ createdAt: -1 })
//     .skip(skip)
//     .limit(limit);

//   const preferredLang = lang || "en";

//   const flattened = languages.map((doc) => {
//     const obj = doc.toObject();
//     obj.language = getLocalizedValue(doc.language, preferredLang) || "";
//     return obj;
//   });

//   res.status(200).json({
//     status: true,
//     totalResult,
//     totalPage,
//     message: "Languages fetched successfully",
//     data: flattened,
//     usedLanguage: preferredLang,
//   });
// });


exports.getAllLanguages = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
  } = req.query;

  let query = {};

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "language.en": regex },
      { "language.hi": regex },
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Language,
    null,
    query
  );

  const languages = await Language.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Languages fetched successfully",
    data: languages,
    usedLanguage: preferredLang,
  });
});

exports.getAllLanguagesExcel = catchAsync(async (req, res) => {
  const { search, lang = "en" } = req.query;

  let query = {};

  // ─── Search Filter ───
  if (search?.trim()) {
    const regex = {
      $regex: search.trim(),
      $options: "i",
    };

    query.$or = [
      { "language.en": regex },
      { "language.hi": regex },
    ];
  }

  // ─── Fetch All Languages (No Pagination) ───
  const languages = await Language.find(query).sort({
    createdAt: -1,
  });

  const preferredLang = lang || "en";

  res.status(200).json({
    status: true,
    totalResult: languages.length,
    message: "Languages fetched successfully",
    data: languages,
    usedLanguage: preferredLang,
  });
});


exports.getLanguage = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const languageDoc = await Language.findById(req.params.id);

  if (!languageDoc) {
    return next(new AppError("Language not found", 404));
  }

  const obj = languageDoc.toObject();
  const preferredLang = lang || "en";

  obj.language = getLocalizedValue(languageDoc.language, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Language fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

exports.updateLanguage = catchAsync(async (req, res, next) => {
  const { language, lang = "en" } = req.body;

  const existingDoc = await Language.findById(req.params.id);
  if (!existingDoc) {
    return next(new AppError("Language not found", 404));
  }

  const updateData = {};

  if (language !== undefined && language.trim()) {
    const duplicate = await Language.findOne({
      [`language.${lang}`]: { $regex: new RegExp(`^${language.trim()}$`, "i") },
      _id: { $ne: req.params.id },
    });

    if (duplicate) {
      return next(new AppError("This language name already exists", 400));
    }

    updateData.language = new Map(existingDoc.language || []);
    updateData.language.set(lang, language.trim());
  }

  if (Object.keys(updateData).length === 0) {
    return res.status(200).json({
      status: true,
      message: "No changes provided",
      data: existingDoc,
    });
  }

  const updated = await Language.findByIdAndUpdate(req.params.id, updateData, {
    new: true,
    runValidators: true,
  });

  const flat = updated.toObject();
  const responseLang = lang || "en";
  flat.language = getLocalizedValue(updated.language, responseLang) || "";

  res.status(200).json({
    status: true,
    message: "Language updated successfully",
    data: flat,
    usedLanguage: responseLang,
  });
});

// ─── DELETE ────────────────────────────────────────────────────────────────
exports.deleteLanguage = catchAsync(async (req, res, next) => {
  const doc = await Language.findById(req.params.id);

  if (!doc) {
    return next(new AppError("Language not found", 404));
  }

  await Language.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Language deleted successfully",
    data: null,
  });
});
