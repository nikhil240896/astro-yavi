const ShubhMuhurat = require("../../../models/shubhMuhurat");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ===================== CREATE =====================
exports.createShubhMuhurat = catchAsync(async (req, res, next) => {
  const { date, slots, pooja, name } = req.body;
  const lang = req.body.lang || req.query.lang || "en";

  if (!date) {
    return next(new AppError("Date is required", 400));
  }

  if (!pooja) {
    return next(new AppError("Pooja is required", 400));
  }

  if (!slots || !Array.isArray(slots) || slots.length === 0) {
    return next(new AppError("At least one slot is required", 400));
  }

  // Check if already exists for this date + pooja
  const existing = await ShubhMuhurat.findOne({
    date: new Date(date),
    pooja,
    isDeleted: false,
  });

  if (existing) {
    return next(
      new AppError("Shubh Muhurat already exists for this date and pooja", 400),
    );
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const shubhMuhurat = await ShubhMuhurat.create({
    date: new Date(date),
    pooja,
    slots,
    name: strToMap(name),
  });

  await shubhMuhurat.populate("pooja", "name");

  const data = shubhMuhurat.toObject();
  data.name = getLocalizedValue(shubhMuhurat.name, lang) || "";

  if (data.pooja) {
    data.pooja.name = getLocalizedValue(data.pooja.name, lang) || "";
  }

  res.status(201).json({
    status: true,
    message: "Shubh Muhurat created successfully",
    data,
    usedLanguage: lang,
  });
});

// ===================== GET ALL =====================
exports.getAllShubhMuhurat = catchAsync(async (req, res) => {
  const {
    page: currentPage,
    limit: currentLimit,
    startDate,
    endDate,
    pooja,
    isDeleted,
    search,
    lang = "en",
  } = req.query;

  let query = {
    isDeleted: isDeleted !== undefined ? isDeleted === "true" : false,
  };

  if (pooja) {
    query.pooja = pooja;
  }

  if (startDate || endDate) {
    query.date = {};
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      query.date.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.date.$lte = end;
    }
  }

  // Search by localized name
  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { [`name.${lang}`]: regex },
      { "name.en": regex },
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ShubhMuhurat,
    null,
    query,
  );

  const docs = await ShubhMuhurat.find(query)
    .populate("pooja", "name")
    .sort({ date: 1 })
    .skip(skip)
    .limit(limit);

  const data = docs.map((doc) => {
    const obj = doc.toObject();
    obj.name = getLocalizedValue(doc.name, lang) || "";
    if (obj.pooja) {
      obj.pooja.name = getLocalizedValue(obj.pooja.name, lang) || "";
    }
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Shubh Muhurat fetched successfully",
    data,
    usedLanguage: lang,
  });
});

// ===================== GET BY ID =====================
exports.getShubhMuhurat = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const shubhMuhurat = await ShubhMuhurat.findOne({
    _id: req.params.id,
    isDeleted: false,
  }).populate("pooja", "name");

  if (!shubhMuhurat) {
    return next(new AppError("Shubh Muhurat not found", 404));
  }

  const data = shubhMuhurat.toObject();
  data.name = getLocalizedValue(shubhMuhurat.name, lang) || "";

  if (data.pooja) {
    data.pooja.name = getLocalizedValue(data.pooja.name, lang) || "";
  }

  res.status(200).json({
    status: true,
    message: "Shubh Muhurat fetched successfully",
    data,
    usedLanguage: lang,
  });
});

// ===================== GET BY DATE + POOJA =====================
exports.getShubhMuhuratByDate = catchAsync(async (req, res, next) => {
  const { date, pooja, lang = "en" } = req.query;

  if (!date) {
    return next(new AppError("date is required in query", 400));
  }

  if (!pooja) {
    return next(new AppError("pooja is required in query", 400));
  }

  const shubhMuhurat = await ShubhMuhurat.findOne({
    date: new Date(date),
    pooja,
    isDeleted: false,
  }).populate("pooja", "name");

  if (!shubhMuhurat) {
    return next(
      new AppError("No Shubh Muhurat found for this date and pooja", 404),
    );
  }

  const data = shubhMuhurat.toObject();
  data.name = getLocalizedValue(shubhMuhurat.name, lang) || "";

  if (data.pooja) {
    data.pooja.name = getLocalizedValue(data.pooja.name, lang) || "";
  }

  res.status(200).json({
    status: true,
    message: "Shubh Muhurat fetched successfully",
    data,
    usedLanguage: lang,
  });
});

// ===================== UPDATE =====================
exports.updateShubhMuhurat = catchAsync(async (req, res, next) => {
  const { date, slots, pooja, name } = req.body;
  const lang = req.body.lang || req.query.lang || "en";

  const shubhMuhurat = await ShubhMuhurat.findOne({
    _id: req.params.id,
    isDeleted: false,
  });

  if (!shubhMuhurat) {
    return next(new AppError("Shubh Muhurat not found", 404));
  }

  // Uniqueness check if date or pooja changing
  if (date || pooja) {
    const checkDate = date ? new Date(date) : shubhMuhurat.date;
    const checkPooja = pooja || shubhMuhurat.pooja;

    const existing = await ShubhMuhurat.findOne({
      date: checkDate,
      pooja: checkPooja,
      _id: { $ne: req.params.id },
      isDeleted: false,
    });

    if (existing) {
      return next(
        new AppError(
          "Shubh Muhurat already exists for this date and pooja",
          400,
        ),
      );
    }
  }

  if (date) shubhMuhurat.date = new Date(date);
  if (pooja) shubhMuhurat.pooja = pooja;

  // Localized name update
  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (trimmed) {
      const nameMap =
        shubhMuhurat.name instanceof Map
          ? new Map(shubhMuhurat.name)
          : new Map();
      nameMap.set(lang, trimmed);
      shubhMuhurat.name = nameMap;
    }
  }

  if (slots !== undefined) {
    if (!Array.isArray(slots) || slots.length === 0) {
      return next(new AppError("At least one slot is required", 400));
    }
    shubhMuhurat.slots = slots;
  }

  shubhMuhurat.updatedAt = Date.now();
  await shubhMuhurat.save();

  await shubhMuhurat.populate("pooja", "name");

  const data = shubhMuhurat.toObject();
  data.name = getLocalizedValue(shubhMuhurat.name, lang) || "";

  if (data.pooja) {
    data.pooja.name = getLocalizedValue(data.pooja.name, lang) || "";
  }

  res.status(200).json({
    status: true,
    message: "Shubh Muhurat updated successfully",
    data,
    usedLanguage: lang,
  });
});

// ===================== DELETE (Soft Delete) =====================
exports.deleteShubhMuhurat = catchAsync(async (req, res, next) => {
  const shubhMuhurat = await ShubhMuhurat.findById(req.params.id);

  if (!shubhMuhurat) {
    return next(new AppError("Shubh Muhurat not found", 404));
  }

  shubhMuhurat.isDeleted = true;
  await shubhMuhurat.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Shubh Muhurat deleted successfully",
  });
});