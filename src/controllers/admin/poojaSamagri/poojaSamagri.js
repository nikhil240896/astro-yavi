const PoojaSamagri = require("../../../models/poojaSamagri");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createPoojaSamagri = catchAsync(async (req, res, next) => {
  const { name, status = true, lang = "en" } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Pooja Samagri name is required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const samagriData = {
    name: strToMap(name),
    status: Boolean(status),
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      samagriData.image = req.uploadedFiles.image[0].cdnUrl;
      cleanupPaths.image = samagriData.image;
    }

    const newSamagri = await PoojaSamagri.create(samagriData);

    const responseLang = lang || "en";
    const flat = newSamagri.toObject();
    flat.name = getLocalizedValue(newSamagri.name, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Pooja Samagri created successfully",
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
exports.updatePoojaSamagri = catchAsync(async (req, res, next) => {
  const { name, status, lang = "en" } = req.body;

  const samagriId = req.params.id;

  const samagri = await PoojaSamagri.findById(samagriId);
  if (!samagri) return next(new AppError("Pooja Samagri not found", 404));

  const samagriData = {};

  // Update Name (Translatable)
  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (trimmed) {
      samagriData.name = new Map(samagri.name || []);
      samagriData.name.set(lang, trimmed);
    }
  }

  if (status !== undefined) samagriData.status = Boolean(status);

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.image[0].cdnUrl;
      samagriData.image = newUrl;
      newImagePaths.image = newUrl;

      if (samagri.image) oldImagePaths.image = samagri.image;
    }

    const updatedSamagri = await PoojaSamagri.findByIdAndUpdate(
      samagriId,
      samagriData,
      { new: true, runValidators: true },
    );

    // Delete old image
    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );

    const responseLang = lang || "en";
    const flat = updatedSamagri.toObject();
    flat.name = getLocalizedValue(updatedSamagri.name, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "Pooja Samagri updated successfully",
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
exports.getAllPoojaSamagri = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
    status,
  } = req.query;

  let query = {};

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
    ];
  }

  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    PoojaSamagri,
    null,
    query,
  );

  const samagris = await PoojaSamagri.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = samagris.map((item) => {
    const obj = item.toObject();
    obj.name = getLocalizedValue(item.name, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Pooja Samagri fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getPoojaSamagri = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const samagri = await PoojaSamagri.findById(req.params.id);

  if (!samagri) return next(new AppError("Pooja Samagri not found", 404));

  const obj = samagri.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(samagri.name, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Pooja Samagri fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE ======================
exports.deletePoojaSamagri = catchAsync(async (req, res, next) => {
  const samagri = await PoojaSamagri.findById(req.params.id);

  if (!samagri) return next(new AppError("Pooja Samagri not found", 404));

  if (samagri.image) {
    await deleteOldFiles(samagri.image).catch(console.error);
  }

  await PoojaSamagri.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Pooja Samagri deleted successfully",
    data: null,
  });
});
