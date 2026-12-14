const Bot = require("../../../models/bot");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


exports.createBot = catchAsync(async (req, res, next) => {
  const {
    name,
    about,
    speciality,
    isNew = false,
    isLive = true,
    status = "online",
    isBusy = false,
    services,
    pricing,
    priority = 100,

    lang = "en", // language code for translatable fields
  } = req.body;

  // 1. Helper to create Map
  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  // 2. Prepare translatable Maps
  const nameMap = strToMap(name);
  const aboutMap = strToMap(about);

  if (!nameMap.size) {
    return next(new AppError("Name is required", 400));
  }

  // 3. Parse speciality
  let parsedSpeciality = [];
  if (speciality) {
    try {
      const val = JSON.parse(speciality);
      parsedSpeciality = Array.isArray(val) ? val : [];
    } catch (err) {
      return next(new AppError("Invalid speciality format", 400));
    }
  }

  // 4. Parse pricing
  const defaultPricing = {
    chat: 2,
    chatStrike: 30,
    voice: 2,
    voiceStrike: 30,
  };
  let parsedPricing = { ...defaultPricing };
  if (pricing) {
    try {
      const val = JSON.parse(pricing);
      if (val && typeof val === "object" && !Array.isArray(val)) {
        Object.assign(parsedPricing, val);
      }
    } catch (err) {
      return next(new AppError("Invalid pricing format", 400));
    }
  }

  // 5. Parse services
  const defaultServices = { chat: true, voice: true };
  let parsedServices = { ...defaultServices };
  if (services) {
    try {
      const val = JSON.parse(services);
      if (val && typeof val === "object" && !Array.isArray(val)) {
        Object.assign(parsedServices, val);
      }
    } catch (err) {
      return next(new AppError("Invalid services format", 400));
    }
  }

  // 6. Main document
  const botData = {
    name: nameMap,
    about: aboutMap,
    speciality: parsedSpeciality,
    isNew,
    isLive,
    status,
    isBusy,
    services: parsedServices,
    pricing: parsedPricing,
    priority: Number(priority),
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.profileImage?.[0]?.cdnUrl) {
      botData.profileImage = req.uploadedFiles.profileImage[0].cdnUrl;
      cleanupPaths.profileImage = botData.profileImage;
    }

    const newBot = await Bot.create(botData);

    // Flatten response
    const responseLang = lang || "en";
    const flat = newBot.toObject();

    flat.name = getLocalizedValue(newBot.name, responseLang) || "";
    flat.about = getLocalizedValue(newBot.about, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Bot created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(cleanupPaths)
        .flat()
        .map((p) =>
          deleteOldFiles(p).catch((e) => console.error("Cleanup failed:", e)),
        ),
    );
    return next(err);
  }
});


exports.updateBot = catchAsync(async (req, res, next) => {
  const {
    name,
    about,
    speciality,
    isNew,
    isLive,
    status,
    isBusy,
    services,
    pricing,
    priority,
    lang = "en",
  } = req.body;

  const updatedBy = req.user._id;
  const botId = req.params.id;

  const bot = await Bot.findById(botId);
  if (!bot) return next(new AppError("Bot not found", 404));

  const botData = {};

  // Helper to update Map
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    botData[fieldName] = new Map(bot[fieldName] || []);
    botData[fieldName].set(lang, trimmed);
  };

  // Translatable
  updateMapField("name", name);
  updateMapField("about", about);

  // Regular fields
  if (isNew !== undefined) botData.isNew = isNew;
  if (isLive !== undefined) botData.isLive = isLive;
  if (status !== undefined) botData.status = status;
  if (isBusy !== undefined) botData.isBusy = isBusy;
  if (priority !== undefined) botData.priority = Number(priority);
  
  // JSON parsed
  if (speciality !== undefined) {
    try {
      const val = JSON.parse(speciality);
      botData.speciality = Array.isArray(val) ? val : [];
    } catch {
      return next(new AppError("Invalid speciality format", 400));
    }
  }

  if (pricing !== undefined) {
    try {
      const val = JSON.parse(pricing);
      if (val && typeof val === "object" && !Array.isArray(val)) {
        botData.pricing = { ...bot.pricing, ...val };
      }
    } catch {
      return next(new AppError("Invalid pricing format", 400));
    }
  }

  if (services !== undefined) {
    try {
      const val = JSON.parse(services);
      if (val && typeof val === "object" && !Array.isArray(val)) {
        botData.services = { ...bot.services, ...val };
      }
    } catch {
      return next(new AppError("Invalid services format", 400));
    }
  }

  botData.updatedBy = updatedBy;
  botData.updatedAt = Date.now();

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles?.profileImage?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.profileImage[0].cdnUrl;
      botData.profileImage = newUrl;
      newImagePaths.profileImage = newUrl;

      if (bot.profileImage) {
        oldImagePaths.profileImage = bot.profileImage;
      }
    }

    const updatedBot = await Bot.findByIdAndUpdate(botId, botData, {
      new: true,
      runValidators: false,
    });

    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) =>
          deleteOldFiles(p).catch((e) =>
            console.error("Delete old failed:", e),
          ),
        ),
    );

    const responseLang = lang || "en";
    const flat = updatedBot.toObject();

    flat.name = getLocalizedValue(updatedBot.name, responseLang) || "";
    flat.about = getLocalizedValue(updatedBot.about, responseLang) || "";

    return res.status(200).json({
      status: true,
      message: "Bot updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    await Promise.all(
      Object.values(newImagePaths)
        .flat()
        .map((p) =>
          deleteOldFiles(p).catch((e) => console.error("Rollback failed:", e)),
        ),
    );
    return next(err);
  }
});


exports.getAllBots = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    isDeleted,
    speciality,
    startDate,
    endDate,
    lang = "en",
  } = req.query;

  let query = { isDeleted: isDeleted !== undefined ? isDeleted === "true" : false };

  if (search && search.trim()) {
    query[`name.${lang}`] = { $regex: search.trim(), $options: "i" };
  }

  // ─── Date filter ───
  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      query.createdAt.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  // ─── Other filters ───
  if (speciality)
    query.speciality = { $in: speciality.split(",").map((id) => id.trim()) };

  // ─── Pagination ───
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Bot,
    null,
    query,
  );

  // ─── Fetch data ───
  const bots = await Bot.find(query)
    .populate("speciality")
    .sort({ priority: 1 })
    .skip(skip)
    .limit(limit);

  // ─── Flatten translatable fields in response ───
  const preferredLang = lang || "en";

  const flattenedBots = bots.map((bot) => {
    const obj = bot.toObject();

    obj.name = getLocalizedValue(bot.name, preferredLang);
    obj.about = getLocalizedValue(bot.about, preferredLang);

    if (obj.speciality && Array.isArray(obj.speciality)) {
      obj.speciality = obj.speciality.map((spec) => ({
        ...spec,
        name:
          getLocalizedValue(spec.name, preferredLang) ||
          spec.name?.get("en") ||
          "",
      }));
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Bots fetched successfully",
    data: flattenedBots,
    usedLanguage: preferredLang,
  });
});


exports.getBot = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;
  const bot = await Bot.findById(req.params.id).populate("speciality");

  if (!bot) {
    return next(new AppError("Bot not found", 404));
  }

  const obj = bot.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(bot.name, preferredLang) || "";
  obj.about = getLocalizedValue(bot.about, preferredLang) || "";

  if (obj.speciality && Array.isArray(obj.speciality)) {
    obj.speciality = obj.speciality.map((spec) => {
      const specObj = spec.toObject ? spec.toObject() : spec;
      specObj.name =
        getLocalizedValue(spec.name, preferredLang) ||
        spec.name?.get("en") ||
        spec.name ||
        "";
      return specObj;
    });
  }

  res.status(200).json({
    status: true,
    message: "Bot fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});


exports.deleteBot = catchAsync(async (req, res, next) => {
  const bot = await Bot.findById(req.params.id);

  if (!bot) {
    return next(new AppError("Bot not found", 404));
  }

  bot.isDeleted = true;
  await bot.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Bot deleted successfully",
  });
});