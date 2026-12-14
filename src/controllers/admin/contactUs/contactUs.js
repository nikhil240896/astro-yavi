const ContactUs = require("../../../models/contactUs");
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

exports.createContactUs = catchAsync(async (req, res, next) => {
  const { contactUs, type, lang = "en" } = req.body;

  if (!contactUs?.trim()) {
    return next(
      new AppError("Contact us content is required", 400)
    );
  }

  if (!["user", "astrologer"].includes(type)) {
    return next(new AppError("Invalid type", 400));
  }

  const data = {
    contactUs: createMap(contactUs, lang),
    type,
  };

  const newDoc = await ContactUs.create(data);

  const flat = newDoc.toObject();

  flat.contactUs =
    getLocalizedValue(newDoc.contactUs, lang) || "";

  res.status(201).json({
    status: true,
    message: "Contact us created successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ===================== GET ALL =====================

exports.getAllContactUs = catchAsync(async (req, res) => {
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
      { "contactUs.en": regex },
      { "contactUs.hi": regex },
    ];
  }

  const docs = await ContactUs.find(query)
    .sort({ createdAt: -1 });

  const flattened = docs.map((doc) => {
    const obj = doc.toObject();

    obj.contactUs =
      getLocalizedValue(doc.contactUs, lang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Contact us fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ===================== GET SINGLE =====================

exports.getContactUs = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const doc = await ContactUs.findById(req.params.id);

  if (!doc) {
    return next(new AppError("Contact us not found", 404));
  }

  const obj = doc.toObject();

  obj.contactUs =
    getLocalizedValue(doc.contactUs, lang) || "";

  res.status(200).json({
    status: true,
    message: "Contact us fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ===================== UPDATE =====================

exports.updateContactUs = catchAsync(async (req, res, next) => {
  const { contactUs, type, lang = "en" } = req.body;

  const doc = await ContactUs.findById(req.params.id);

  if (!doc) {
    return next(new AppError("Contact us not found", 404));
  }

  const updateData = {};

  if (contactUs !== undefined) {
    updateData.contactUs = updateMapField(
      doc.contactUs,
      contactUs,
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

  const updatedDoc = await ContactUs.findByIdAndUpdate(
    req.params.id,
    updateData,
    {
      new: true,
      runValidators: true,
    }
  );

  const flat = updatedDoc.toObject();

  flat.contactUs =
    getLocalizedValue(updatedDoc.contactUs, lang) || "";

  res.status(200).json({
    status: true,
    message: "Contact us updated successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ===================== DELETE =====================

exports.deleteContactUs = catchAsync(async (req, res, next) => {
  const doc = await ContactUs.findById(req.params.id);

  if (!doc) {
    return next(new AppError("Contact us not found", 404));
  }

  await ContactUs.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Contact us deleted successfully",
    data: null,
  });
});