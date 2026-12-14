const AboutUs = require("../../../models/aboutUs");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ===================== HELPERS =====================

const createMap = (value, lang = "en") => {
  if (!value || typeof value !== "string" || !value.trim()) {
    return new Map();
  }

  return new Map([[lang, value.trim()]]);
};

const updateMapField = (existing, value, lang) => {
  if (!value || typeof value !== "string" || !value.trim()) {
    return existing;
  }

  const map = new Map(existing || []);

  map.set(lang, value.trim());

  return map;
};

// ===================== CREATE =====================

exports.createAboutUs = catchAsync(async (req, res, next) => {
  const { aboutUs, type, lang = "en" } = req.body;

  if (!aboutUs?.trim()) {
    return next(new AppError("About us content is required", 400));
  }

  if (!["user", "astrologer"].includes(type)) {
    return next(new AppError("Invalid type", 400));
  }

  const data = {
    aboutUs: createMap(aboutUs, lang),
    type,
  };

  const newDoc = await AboutUs.create(data);

  const flat = newDoc.toObject();

  flat.aboutUs =
    getLocalizedValue(newDoc.aboutUs, lang) || "";

  res.status(201).json({
    status: true,
    message: "About us created successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ===================== GET ALL =====================

exports.getAllAboutUs = catchAsync(async (req, res) => {
  const { type, lang = "en", search } = req.query;

  let query = {};

  if (type && ["user", "astrologer"].includes(type)) {
    query.type = type;
  }

  if (search && search.trim()) {
    const regex = {
      $regex: search.trim(),
      $options: "i",
    };

    query.$or = [
      { "aboutUs.en": regex },
      { "aboutUs.hi": regex },
    ];
  }

  const docs = await AboutUs.find(query)
    .sort({ createdAt: -1 });

  const flattened = docs.map((doc) => {
    const obj = doc.toObject();

    obj.aboutUs =
      getLocalizedValue(doc.aboutUs, lang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "About us fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ===================== GET SINGLE =====================

exports.getAboutUs = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const doc = await AboutUs.findById(req.params.id);

  if (!doc) {
    return next(new AppError("About us not found", 404));
  }

  const obj = doc.toObject();

  obj.aboutUs =
    getLocalizedValue(doc.aboutUs, lang) || "";

  res.status(200).json({
    status: true,
    message: "About us fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ===================== UPDATE =====================

exports.updateAboutUs = catchAsync(async (req, res, next) => {
  const { aboutUs, type, lang = "en" } = req.body;

  const doc = await AboutUs.findById(req.params.id);

  if (!doc) {
    return next(new AppError("About us not found", 404));
  }

  const updateData = {};

  if (aboutUs !== undefined) {
    updateData.aboutUs = updateMapField(
      doc.aboutUs,
      aboutUs,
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

  const updatedDoc = await AboutUs.findByIdAndUpdate(
    req.params.id,
    updateData,
    {
      new: true,
      runValidators: true,
    }
  );

  const flat = updatedDoc.toObject();

  flat.aboutUs =
    getLocalizedValue(updatedDoc.aboutUs, lang) || "";

  res.status(200).json({
    status: true,
    message: "About us updated successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ===================== DELETE =====================

exports.deleteAboutUs = catchAsync(async (req, res, next) => {
  const doc = await AboutUs.findById(req.params.id);

  if (!doc) {
    return next(new AppError("About us not found", 404));
  }

  await AboutUs.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "About us deleted successfully",
    data: null,
  });
});