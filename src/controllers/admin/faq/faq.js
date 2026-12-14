const Faq = require("../../../models/faq");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// Helper to create or prepare Map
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

exports.createFaq = catchAsync(async (req, res, next) => {
  const {
    question,
    answer,
    type,           
    priority = 1,
    lang = "en",   
  } = req.body;

  if (!question?.trim()) {
    return next(new AppError("Question is required", 400));
  }
  if (!answer?.trim()) {
    return next(new AppError("Answer is required", 400));
  }

  const faqData = {
    question: createMap(question, lang),
    answer:   createMap(answer, lang),
    type,
    priority: Number(priority),
  };

  try {
    const newFaq = await Faq.create(faqData);

    // Flatten response
    const responseLang = lang || "en";
    const flat = newFaq.toObject();

    flat.question = getLocalizedValue(newFaq.question, responseLang) || "";
    flat.answer   = getLocalizedValue(newFaq.answer,   responseLang) || "";

    res.status(201).json({
      status: true,
      message: "FAQ created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    return next(err);
  }
});

exports.getAllFaqs = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit = 100,
    type,
    lang = "en",
  } = req.query;

  let query = {};

  if (type && ["user", "astrologer"].includes(type)) {
    query.type = type;
  }

  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "question.en": regex },
      { "question.hi": regex },
      // add more languages if needed: "question.pa", etc.
      { "answer.en": regex },
      { "answer.hi": regex },
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Faq,
    null,
    query
  );

  const faqs = await Faq.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = faqs.map(faq => {
    const obj = faq.toObject();

    obj.question = getLocalizedValue(faq.question, preferredLang) || "";
    obj.answer   = getLocalizedValue(faq.answer,   preferredLang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "FAQs fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

exports.getFaq = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const faq = await Faq.findById(req.params.id);

  if (!faq) {
    return next(new AppError("FAQ not found", 404));
  }

  const obj = faq.toObject();
  const preferredLang = lang || "en";

  obj.question = getLocalizedValue(faq.question, preferredLang) || "";
  obj.answer   = getLocalizedValue(faq.answer,   preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "FAQ fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

exports.updateFaq = catchAsync(async (req, res, next) => {
  const {
    question,
    answer,
    type,
    priority,
    lang = "en",
  } = req.body;

  const faq = await Faq.findById(req.params.id);
  if (!faq) {
    return next(new AppError("FAQ not found", 404));
  }

  const faqData = {};

  // Update translatable fields (only for requested language)
  if (question !== undefined) {
    faqData.question = updateMapField(faq.question, question, lang);
  }
  if (answer !== undefined) {
    faqData.answer = updateMapField(faq.answer, answer, lang);
  }

  if (type !== undefined && ["user", "astrologer"].includes(type)) {
    faqData.type = type;
  }
  if (priority !== undefined) {
    faqData.priority = Number(priority);
  }

  if (Object.keys(faqData).length === 0) {
    return res.status(200).json({
      status: true,
      message: "No changes provided",
      data: faq,
    });
  }

  try {
    const updatedFaq = await Faq.findByIdAndUpdate(
      req.params.id,
      faqData,
      { new: true, runValidators: true }
    );

    // Flatten response
    const responseLang = lang || "en";
    const flat = updatedFaq.toObject();

    flat.question = getLocalizedValue(updatedFaq.question, responseLang) || "";
    flat.answer   = getLocalizedValue(updatedFaq.answer,   responseLang) || "";

    res.status(200).json({
      status: true,
      message: "FAQ updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    return next(err);
  }
});

exports.deleteFaq = catchAsync(async (req, res, next) => {
  const faq = await Faq.findById(req.params.id);

  if (!faq) {
    return next(new AppError("FAQ not found", 404));
  }

  await Faq.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "FAQ deleted successfully",
    data: null,
  });
});