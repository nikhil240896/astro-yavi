const Service = require("../../../models/service");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE ======================
exports.createService = catchAsync(async (req, res, next) => {
  const { name, colorCode, slug, status = true, lang = "en" } = req.body;

  if (!name?.trim()) {
    return next(new AppError("Service name is required", 400));
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const serviceData = {
    name: strToMap(name),
    colorCode: colorCode ? String(colorCode).trim() : undefined,
    status: Boolean(status),
    slug,
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      serviceData.image = req.uploadedFiles.image[0].cdnUrl;
      cleanupPaths.image = serviceData.image;
    }

    const newService = await Service.create(serviceData);

    const responseLang = lang || "en";
    const flat = newService.toObject();

    flat.name = getLocalizedValue(newService.name, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Service created successfully",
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
exports.updateService = catchAsync(async (req, res, next) => {
  const { name, colorCode, slug, status, lang = "en" } = req.body;

  const serviceId = req.params.id;

  const service = await Service.findById(serviceId);
  if (!service) return next(new AppError("Service not found", 404));

  const serviceData = {};

  // Update translatable name
  if (name !== undefined) {
    const trimmed = String(name).trim();
    if (trimmed) {
      serviceData.name = new Map(service.name || []);
      serviceData.name.set(lang, trimmed);
    }
  }

  if (colorCode !== undefined) serviceData.colorCode = String(colorCode).trim();
  if (status !== undefined) serviceData.status = Boolean(status);
  if (slug !== undefined) serviceData.slug = slug;

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.image[0].cdnUrl;
      serviceData.image = newUrl;
      newImagePaths.image = newUrl;

      if (service.image) oldImagePaths.image = service.image;
    }

    const updatedService = await Service.findByIdAndUpdate(
      serviceId,
      serviceData,
      { new: true, runValidators: true },
    );

    // Delete old image
    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );

    const responseLang = lang || "en";
    const flat = updatedService.toObject();
    flat.name = getLocalizedValue(updatedService.name, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "Service updated successfully",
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
exports.getAllServices = catchAsync(async (req, res) => {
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
    Service,
    null,
    query,
  );

  const services = await Service.find(query)
    .sort({ createdAt: -1 })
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
    message: "Services fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE ======================
exports.getService = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const service = await Service.findById(req.params.id);

  if (!service) return next(new AppError("Service not found", 404));

  const obj = service.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(service.name, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Service fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE ======================
exports.deleteService = catchAsync(async (req, res, next) => {
  const service = await Service.findById(req.params.id);

  if (!service) return next(new AppError("Service not found", 404));

  if (service.image) {
    await deleteOldFiles(service.image).catch(console.error);
  }

  await Service.findByIdAndUpdate(req.params.id, { status: false });

  res.status(200).json({
    status: true,
    message: "Service deleted successfully",
    data: null,
  });
});
