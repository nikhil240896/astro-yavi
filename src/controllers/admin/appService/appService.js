const AppService = require("../../../models/appService"); // path adjust
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createAppService = catchAsync(async (req, res, next) => {
  const {
    name,
    slug,
    backgroundColourDark,
    backgroundColourLight,
    borderColourDark,
    borderColourLight,
    textColorDark,
    textColorLight,
    order,
    status = true,
    lang = "en",
  } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Service name is required", 400));
  }
  if (!slug?.trim()) {
    return next(new AppError("Slug is required", 400));
  }

  const existing = await AppService.findOne({ slug: String(slug).trim() });
  if (existing) {
    return next(new AppError("Slug already exists", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const serviceData = {
    name: strToMap(name),
    slug: String(slug).trim(),
    backgroundColourDark: backgroundColourDark
      ? String(backgroundColourDark).trim()
      : undefined,
    backgroundColourLight: backgroundColourLight
      ? String(backgroundColourLight).trim()
      : undefined,
    borderColourDark: borderColourDark
      ? String(borderColourDark).trim()
      : undefined,
    borderColourLight: borderColourLight
      ? String(borderColourLight).trim()
      : undefined,
    textColorDark: textColorDark ? String(textColorDark).trim() : undefined,
    textColorLight: textColorLight ? String(textColorLight).trim() : undefined,
    order: order !== undefined && order !== "" ? Number(order) : undefined,
    status: status === "false" || status === false ? false : true,
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      serviceData.image = req.uploadedFiles.image[0].cdnUrl;
      cleanupPaths.image = serviceData.image;
    }

    const newService = await AppService.create(serviceData);

    const responseLang = lang || "en";
    const flat = newService.toObject();
    flat.name = getLocalizedValue(newService.name, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "App service created successfully",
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
exports.updateAppService = catchAsync(async (req, res, next) => {
  const {
    name,
    slug,
    backgroundColourDark,
    backgroundColourLight,
    borderColourDark,
    borderColourLight,
    textColorDark,
    textColorLight,
    order,
    status,
    lang = "en",
  } = req.body;

  const serviceId = req.params.id;
  const service = await AppService.findById(serviceId);
  if (!service) return next(new AppError("App service not found", 404));

  const serviceData = {};

  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (trimmed) {
      serviceData.name = new Map(service.name || []);
      serviceData.name.set(lang, trimmed);
    }
  }

  if (slug !== undefined) {
    const newSlug = String(slug).trim();
    if (!newSlug) return next(new AppError("Slug cannot be empty", 400));
    const slugTaken = await AppService.findOne({
      slug: newSlug,
      _id: { $ne: serviceId },
    });
    if (slugTaken) return next(new AppError("Slug already exists", 400));
    serviceData.slug = newSlug;
  }

  if (backgroundColourDark !== undefined) {
    serviceData.backgroundColourDark = String(backgroundColourDark).trim();
  }
  if (backgroundColourLight !== undefined) {
    serviceData.backgroundColourLight = String(backgroundColourLight).trim();
  }
  if (borderColourDark !== undefined) {
    serviceData.borderColourDark = String(borderColourDark).trim();
  }
  if (borderColourLight !== undefined) {
    serviceData.borderColourLight = String(borderColourLight).trim();
  }
  if (textColorDark !== undefined) {
    serviceData.textColorDark = String(textColorDark).trim();
  }
  if (textColorLight !== undefined) {
    serviceData.textColorLight = String(textColorLight).trim();
  }
  if (order !== undefined && order !== "") {
    serviceData.order = Number(order);
  }
  if (status !== undefined) {
    serviceData.status = status === "false" || status === false ? false : true;
  }

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.image[0].cdnUrl;
      serviceData.image = newUrl;
      newImagePaths.image = newUrl;
      if (service.image) oldImagePaths.image = service.image;
    }

    const updated = await AppService.findByIdAndUpdate(serviceId, serviceData, {
      new: true,
      runValidators: true,
    });

    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );

    const responseLang = lang || "en";
    const flat = updated.toObject();
    flat.name = getLocalizedValue(updated.name, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "App service updated successfully",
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
exports.getAllAppServices = catchAsync(async (req, res) => {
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
      { slug: regex },
    ];
  }

  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    AppService,
    null,
    query,
  );

  const services = await AppService.find(query)
    .sort({ order: 1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = services.map((service) => {
    const obj = service.toObject();
    obj.name = getLocalizedValue(service.name, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "App services fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getAppService = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const service = await AppService.findById(req.params.id);
  if (!service) return next(new AppError("App service not found", 404));

  const preferredLang = lang || "en";
  const obj = service.toObject();
  obj.name = getLocalizedValue(service.name, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "App service fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE (soft) ======================
exports.deleteAppService = catchAsync(async (req, res, next) => {
  const service = await AppService.findById(req.params.id);
  if (!service) return next(new AppError("App service not found", 404));

  // soft delete — image mat hatao if you may restore
  await AppService.findByIdAndUpdate(req.params.id, { status: false });

  // hard delete chahiye ho to:
  // if (service.image) await deleteOldFiles(service.image).catch(console.error);
  // await AppService.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "App service deleted successfully",
    data: null,
  });
});
