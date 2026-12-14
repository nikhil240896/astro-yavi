const Tarrot = require("../../../models/tarrot"); // adjust path
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createTarrot = catchAsync(async (req, res, next) => {
  const {
    name,
    tarrotCategory,
    apiUrl,
    priority,
    status = true,
    lang = "en",
  } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Tarrot name is required", 400));
  }

  if (!apiUrl) {
    return next(new AppError("apiUrl is required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const tarrotData = {
    name: strToMap(name),
    tarrotCategory,
    apiUrl,
    priority: Number(priority) || 1,
    status: Boolean(status),
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      tarrotData.thumbImage = req.uploadedFiles.thumbImage[0].cdnUrl;
      cleanupPaths.thumbImage = tarrotData.thumbImage;
    } else {
      return next(new AppError("thumbImage is required", 400));
    }

    const newTarrot = await Tarrot.create(tarrotData);

    const responseLang = lang || "en";
    const flat = newTarrot.toObject();

    flat.name = getLocalizedValue(newTarrot.name, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Tarrot created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(cleanupPaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );
    return next(err);
  }
});

// ====================== UPDATE ======================
exports.updateTarrot = catchAsync(async (req, res, next) => {
  const {
    name,
    tarrotCategory,
    apiUrl,
    priority,
    status,
    lang = "en",
  } = req.body;

  const tarrot = await Tarrot.findById(req.params.id);

  if (!tarrot) return next(new AppError("Tarrot not found", 404));

  const tarrotData = {};

  const updateMapField = (fieldName, value) => {
    if (!value) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    tarrotData[fieldName] = new Map(tarrot[fieldName] || []);
    tarrotData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);

  if (tarrotCategory !== undefined) tarrotData.tarrotCategory = tarrotCategory;
  if (apiUrl !== undefined) tarrotData.apiUrl = apiUrl;
  if (priority !== undefined) tarrotData.priority = Number(priority);
  if (status !== undefined) tarrotData.status = Boolean(status);

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.thumbImage[0].cdnUrl;
      tarrotData.thumbImage = newUrl;
      newImagePaths.thumbImage = newUrl;

      if (tarrot.thumbImage) {
        oldImagePaths.thumbImage = tarrot.thumbImage;
      }
    }

    const updatedTarrot = await Tarrot.findByIdAndUpdate(
      req.params.id,
      tarrotData,
      { new: true, runValidators: true },
    );

    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );

    const responseLang = lang || "en";
    const flat = updatedTarrot.toObject();

    flat.name = getLocalizedValue(updatedTarrot.name, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "Tarrot updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(newImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );
    return next(err);
  }
});

// ====================== GET ALL ======================
exports.getAllTarrots = catchAsync(async (req, res) => {
  const {
    search,
    page,
    limit,
    lang = "en",
    status,
    tarrotCategory,
  } = req.query;

  let query = {};

  if (tarrotCategory) {
    query.tarrotCategory = tarrotCategory;
  }

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.bn": regex },
    ];
  }

  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  const {
    limit: l,
    skip,
    totalResult,
    totalPage,
  } = await pagination(page, limit, Tarrot, null, query);

  const tarrots = await Tarrot.find(query)
    .populate("tarrotCategory")
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(l);

  const flattened = tarrots.map((item) => {
    const obj = item.toObject();
    obj.name = getLocalizedValue(item.name, lang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Tarrots fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ====================== GET ONE ======================
exports.getTarrot = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const tarrot = await Tarrot.findById(req.params.id).populate(
    "tarrotCategory",
  );

  if (!tarrot) return next(new AppError("Tarrot not found", 404));

  const obj = tarrot.toObject();
  obj.name = getLocalizedValue(tarrot.name, lang) || "";

  res.status(200).json({
    status: true,
    message: "Tarrot fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ====================== DELETE ======================
exports.deleteTarrot = catchAsync(async (req, res, next) => {
  const tarrot = await Tarrot.findById(req.params.id);

  if (!tarrot) return next(new AppError("Tarrot not found", 404));

  if (tarrot.thumbImage) {
    await deleteOldFiles(tarrot.thumbImage).catch(console.error);
  }

  await Tarrot.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Tarrot deleted successfully",
    data: null,
  });
});
