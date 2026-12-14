const TermsAndConditions = require("../../../models/termsAndConditions");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ===================== HELPERS =====================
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

// ===================== CREATE =====================
exports.createTermsAndConditions = catchAsync(async (req, res, next) => {
  const { termsAndConditions, type, lang = "en" } = req.body;

  if (!termsAndConditions?.trim()) {
    return next(new AppError("Terms and conditions content is required", 400));
  }

  if (!["user", "astrologer"].includes(type)) {
    return next(new AppError("Invalid type", 400));
  }

  const data = {
    termsAndConditions: createMap(termsAndConditions, lang),
    type,
  };

  const newDoc = await TermsAndConditions.create(data);

  const flat = newDoc.toObject();
  flat.termsAndConditions =
    getLocalizedValue(newDoc.termsAndConditions, lang) || "";

  res.status(201).json({
    status: true,
    message: "Terms and conditions created successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ===================== GET ALL =====================
exports.getAllTermsAndConditions = catchAsync(async (req, res) => {
  const { type, lang = "en", search } = req.query;

  let query = {};

  if (type && ["user", "astrologer"].includes(type)) {
    query.type = type;
  }

  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "termsAndConditions.en": regex },
      { "termsAndConditions.hi": regex },
    ];
  }

  const docs = await TermsAndConditions.find(query)
    .sort({ createdAt: -1 });

  const flattened = docs.map(doc => {
    const obj = doc.toObject();
    obj.termsAndConditions =
      getLocalizedValue(doc.termsAndConditions, lang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Terms and conditions fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ===================== GET SINGLE =====================
exports.getTermsAndConditions = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const doc = await TermsAndConditions.findById(req.params.id);
  if (!doc) {
    return next(new AppError("Terms and conditions not found", 404));
  }

  const obj = doc.toObject();
  obj.termsAndConditions =
    getLocalizedValue(doc.termsAndConditions, lang) || "";

  res.status(200).json({
    status: true,
    message: "Terms and conditions fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ===================== UPDATE =====================
exports.updateTermsAndConditions = catchAsync(async (req, res, next) => {
  const { termsAndConditions, type, lang = "en" } = req.body;

  const doc = await TermsAndConditions.findById(req.params.id);
  if (!doc) {
    return next(new AppError("Terms and conditions not found", 404));
  }

  const updateData = {};

  if (termsAndConditions !== undefined) {
    updateData.termsAndConditions = updateMapField(
      doc.termsAndConditions,
      termsAndConditions,
      lang
    );
  }

  if (type && ["user", "astrologer"].includes(type)) {
    updateData.type = type;
  }

  if (Object.keys(updateData).length === 0) {
    return res.status(200).json({
      status: true,
      message: "No changes provided",
      data: doc,
    });
  }

  const updatedDoc = await TermsAndConditions.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true }
  );

  const flat = updatedDoc.toObject();
  flat.termsAndConditions =
    getLocalizedValue(updatedDoc.termsAndConditions, lang) || "";

  res.status(200).json({
    status: true,
    message: "Terms and conditions updated successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ===================== DELETE =====================
exports.deleteTermsAndConditions = catchAsync(async (req, res, next) => {
  const doc = await TermsAndConditions.findById(req.params.id);

  if (!doc) {
    return next(new AppError("Terms and conditions not found", 404));
  }

  await TermsAndConditions.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Terms and conditions deleted successfully",
    data: null,
  });
});