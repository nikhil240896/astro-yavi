const Pooja = require("../../../models/pooja");
const AppError = require("../../../utils/AppError");
const PoojaCustomization = require("../../../models/poojaCustomization");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");


const parseBoolean = (val, defaultVal = false) => {
  if (typeof val === "boolean") return val;
  if (typeof val === "string") {
    const lower = val.trim().toLowerCase();
    if (lower === "true") return true;
    if (lower === "false") return false;
  }
  return defaultVal;
};


// ====================== CREATE POOJA ======================
exports.createPooja = catchAsync(async (req, res, next) => {
  const {
    name,
    shortDescription,
    about,
    purpose,
    benefits,
    poojaCategory,
    isOnlinePooja = false,
    isOfflinePooja = false,
    isGroupPooja = false,
    isFaturedPooja = false,
    basePriceOnline = 0,
    basePriceOffline = 0,
    gstPercentage = 18,
    priority = 100,
    status = true,
    groupPoojaDate,
    groupPoojaStartTime,
    poojaDuration,
    lang = "en",
  } = req.body;

  if (!name?.trim()) return next(new AppError("Pooja name is required", 400));
  if (!poojaCategory)
    return next(new AppError("Pooja Category is required", 400));

  if (!poojaDuration || isNaN(Number(poojaDuration))) {
    return next(
      new AppError("Valid pooja duration (in minutes) is required", 400),
    );
  }

  const parsedIsGroupPooja = parseBoolean(isGroupPooja, false);

  const hasGroupDate =
    groupPoojaDate !== undefined &&
    groupPoojaDate !== null &&
    String(groupPoojaDate).trim() !== "";

  const hasGroupStartTime =
    groupPoojaStartTime !== undefined &&
    groupPoojaStartTime !== null &&
    String(groupPoojaStartTime).trim() !== "";

  // Compulsory check when isGroupPooja is true
  if (parsedIsGroupPooja) {
    if (!hasGroupDate) {
      return next(
        new AppError("groupPoojaDate is required for group pooja", 400),
      );
    }
    if (!hasGroupStartTime) {
      return next(
        new AppError("groupPoojaStartTime is required for group pooja", 400),
      );
    }
  }

  let parsedGroupPoojaDate;
  if (hasGroupDate) {
    const dateObj = new Date(groupPoojaDate);
    if (Number.isNaN(dateObj.getTime())) {
      return next(new AppError("Invalid groupPoojaDate format", 400));
    }
    parsedGroupPoojaDate = dateObj;
  }

  let parsedGroupPoojaStartTime;
  if (hasGroupStartTime) {
    parsedGroupPoojaStartTime = String(groupPoojaStartTime).trim();
  }

  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  // Benefits (Array per language)
  let benefitsMap = new Map();
  if (benefits) {
    try {
      const benefitsArray = Array.isArray(benefits)
        ? benefits
        : JSON.parse(benefits);
      if (Array.isArray(benefitsArray)) {
        benefitsMap.set(lang, benefitsArray);
      }
    } catch (err) {
      return next(new AppError("Invalid benefits format", 400));
    }
  }

  const poojaData = {
    name: strToMap(name),
    shortDescription: strToMap(shortDescription),
    about: strToMap(about),
    purpose: strToMap(purpose),
    benefits: benefitsMap,
    poojaCategory,
    isOnlinePooja: isOnlinePooja,
    isOfflinePooja: isOfflinePooja,
    isGroupPooja: isGroupPooja,
    isFaturedPooja: isFaturedPooja,
    basePriceOnline: Number(basePriceOnline) || 0,
    basePriceOffline: Number(basePriceOffline) || 0,
    gstPercentage: Number(gstPercentage) || 18,
    priority: Number(priority) || 100,
    status: Boolean(status),
    poojaDuration: String(poojaDuration),
  };

  if (parsedGroupPoojaDate) {
    poojaData.groupPoojaDate = parsedGroupPoojaDate;
  }
  if (parsedGroupPoojaStartTime !== undefined) {
    poojaData.groupPoojaStartTime = parsedGroupPoojaStartTime;
  }

  const cleanupPaths = {};

  try {
    // Thumbnail Image
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      poojaData.image = req.uploadedFiles.image[0].cdnUrl;
      cleanupPaths.image = poojaData.image;
    } else {
      return next(new AppError("Pooja image (thumbnail) is required", 400));
    }

    // Gallery Images
    if (req.uploadedFiles?.gallery?.length) {
      poojaData.gallery = req.uploadedFiles.gallery.map((file) => file.cdnUrl);
      cleanupPaths.gallery = [...poojaData.gallery];
    }

    const newPooja = await Pooja.create(poojaData);

    // Populate for response
    const populated = await Pooja.findById(newPooja._id).populate(
      "poojaCategory",
    );

    const responseLang = lang || "en";
    const flat = populated.toObject();

    flat.name = getLocalizedValue(populated.name, responseLang) || "";
    flat.shortDescription =
      getLocalizedValue(populated.shortDescription, responseLang) || "";
    flat.about = getLocalizedValue(populated.about, responseLang) || "";
    flat.purpose = getLocalizedValue(populated.purpose, responseLang) || "";
    flat.benefits = populated.benefits?.get(responseLang) || [];

    res.status(201).json({
      status: true,
      message: "Pooja created successfully",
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

// ====================== UPDATE POOJA ======================
// exports.updatePooja = catchAsync(async (req, res, next) => {
//   const {
//     name,
//     shortDescription,
//     about,
//     purpose,
//     benefits,
//     poojaCategory,
//     isOnlinePooja,
//     isOfflinePooja,
//     isGroupPooja,
//     isFaturedPooja,
//     basePriceOnline,
//     basePriceOffline,
//     gstPercentage,
//     priority,
//     status,
//     poojaDuration,
//     lang = "en",
//   } = req.body;

//   const poojaId = req.params.id;

//   const pooja = await Pooja.findById(poojaId);
//   if (!pooja) return next(new AppError("Pooja not found", 404));

//   const poojaData = {};

//   const updateMapField = (fieldName, value) => {
//     if (value === undefined) return;
//     const trimmed = String(value).trim();
//     if (!trimmed) return;
//     poojaData[fieldName] = new Map(pooja[fieldName] || []);
//     poojaData[fieldName].set(lang, trimmed);
//   };

//   updateMapField("name", name);
//   updateMapField("shortDescription", shortDescription);
//   updateMapField("about", about);
//   updateMapField("purpose", purpose);

//   // Benefits Update
//   if (benefits !== undefined) {
//     try {
//       const benefitsArray = Array.isArray(benefits)
//         ? benefits
//         : JSON.parse(benefits);
//       if (Array.isArray(benefitsArray)) {
//         poojaData.benefits = new Map(pooja.benefits || []);
//         poojaData.benefits.set(lang, benefitsArray);
//       }
//     } catch (err) {
//       return next(new AppError("Invalid benefits format", 400));
//     }
//   }

//   if (poojaCategory) poojaData.poojaCategory = poojaCategory;

//   if (isOnlinePooja !== undefined) poojaData.isOnlinePooja = isOnlinePooja;
//   if (isOfflinePooja !== undefined) poojaData.isOfflinePooja = isOfflinePooja;

//   if (isGroupPooja !== undefined) poojaData.isGroupPooja = isGroupPooja;
//   if (isFaturedPooja !== undefined) poojaData.isFaturedPooja = isFaturedPooja;

//   if (basePriceOnline !== undefined)
//     poojaData.basePriceOnline = Number(basePriceOnline);
//   if (basePriceOffline !== undefined)
//     poojaData.basePriceOffline = Number(basePriceOffline);

//   if (gstPercentage !== undefined)
//     poojaData.gstPercentage = Number(gstPercentage);
//   if (priority !== undefined) poojaData.priority = Number(priority);
//   if (status !== undefined) poojaData.status = Boolean(status);

//   if (poojaDuration !== undefined) {
//     const durationNum = Number(poojaDuration);
//     if (isNaN(durationNum))
//       return next(new AppError("Invalid pooja duration", 400));
//     poojaData.poojaDuration = String(poojaDuration);
//   }

//   const newImagePaths = {};
//   const oldImagePaths = {};

//   try {
//     // Thumbnail
//     if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
//       const newImg = req.uploadedFiles.image[0].cdnUrl;
//       poojaData.image = newImg;
//       newImagePaths.image = newImg;
//       if (pooja.image) oldImagePaths.image = pooja.image;
//     }

//     // Gallery
//     if (req.uploadedFiles?.gallery?.length) {
//       const newGallery = req.uploadedFiles.gallery.map((f) => f.cdnUrl);
//       poojaData.gallery = newGallery;
//       newImagePaths.gallery = newGallery;
//       if (pooja.gallery?.length) oldImagePaths.gallery = pooja.gallery;
//     }

//     const updatedPooja = await Pooja.findByIdAndUpdate(poojaId, poojaData, {
//       new: true,
//       runValidators: true,
//     });

//     await Promise.all(
//       Object.values(oldImagePaths)
//         .flat()
//         .map((p) => deleteOldFiles(p).catch(console.error)),
//     );

//     const populated = await Pooja.findById(updatedPooja._id).populate(
//       "poojaCategory",
//     );

//     const responseLang = lang || "en";
//     const flat = populated.toObject();

//     flat.name = getLocalizedValue(populated.name, responseLang) || "";
//     flat.shortDescription =
//       getLocalizedValue(populated.shortDescription, responseLang) || "";
//     flat.about = getLocalizedValue(populated.about, responseLang) || "";
//     flat.purpose = getLocalizedValue(populated.purpose, responseLang) || "";
//     flat.benefits = populated.benefits?.get(responseLang) || [];

//     res.status(200).json({
//       status: true,
//       message: "Pooja updated successfully",
//       data: flat,
//       usedLanguage: responseLang,
//     });
//   } catch (err) {
//     await Promise.all(
//       Object.values(newImagePaths)
//         .flat()
//         .map((p) => deleteOldFiles(p).catch(console.error)),
//     );
//     return next(err);
//   }
// });

exports.updatePooja = catchAsync(async (req, res, next) => {
  const {
    name,
    shortDescription,
    about,
    purpose,
    benefits,
    poojaCategory,
    isOnlinePooja,
    isOfflinePooja,
    isGroupPooja,
    isFaturedPooja,
    basePriceOnline,
    basePriceOffline,
    gstPercentage,
    priority,
    status,
    groupPoojaDate,
    groupPoojaStartTime,
    poojaDuration,
    lang = "en",
  } = req.body;

  const poojaId = req.params.id;

  const pooja = await Pooja.findById(poojaId);
  if (!pooja) return next(new AppError("Pooja not found", 404));

  const poojaData = {};
  const unsetData = {};

  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;
    poojaData[fieldName] = new Map(pooja[fieldName] || []);
    poojaData[fieldName].set(lang, trimmed);
  };

  updateMapField("name", name);
  updateMapField("shortDescription", shortDescription);
  updateMapField("about", about);
  updateMapField("purpose", purpose);

  // Benefits Update
  if (benefits !== undefined) {
    try {
      const benefitsArray = Array.isArray(benefits)
        ? benefits
        : JSON.parse(benefits);
      if (Array.isArray(benefitsArray)) {
        poojaData.benefits = new Map(pooja.benefits || []);
        poojaData.benefits.set(lang, benefitsArray);
      }
    } catch (err) {
      return next(new AppError("Invalid benefits format", 400));
    }
  }

  if (poojaCategory) poojaData.poojaCategory = poojaCategory;

  if (isOnlinePooja !== undefined)
    poojaData.isOnlinePooja = parseBoolean(isOnlinePooja, pooja.isOnlinePooja);
  if (isOfflinePooja !== undefined)
    poojaData.isOfflinePooja = parseBoolean(
      isOfflinePooja,
      pooja.isOfflinePooja,
    );

  if (isGroupPooja !== undefined)
    poojaData.isGroupPooja = parseBoolean(isGroupPooja, pooja.isGroupPooja);
  if (isFaturedPooja !== undefined)
    poojaData.isFaturedPooja = parseBoolean(
      isFaturedPooja,
      pooja.isFaturedPooja,
    );

  if (basePriceOnline !== undefined)
    poojaData.basePriceOnline = Number(basePriceOnline);
  if (basePriceOffline !== undefined)
    poojaData.basePriceOffline = Number(basePriceOffline);

  if (gstPercentage !== undefined)
    poojaData.gstPercentage = Number(gstPercentage);
  if (priority !== undefined) poojaData.priority = Number(priority);
  if (status !== undefined)
    poojaData.status = parseBoolean(status, pooja.status);

  if (poojaDuration !== undefined) {
    const durationNum = Number(poojaDuration);
    if (isNaN(durationNum))
      return next(new AppError("Invalid pooja duration", 400));
    poojaData.poojaDuration = String(poojaDuration);
  }

  // Handle groupPoojaDate update
  let finalGroupPoojaDate = pooja.groupPoojaDate;
  if (groupPoojaDate !== undefined) {
    if (groupPoojaDate === null || String(groupPoojaDate).trim() === "") {
      finalGroupPoojaDate = null;
      unsetData.groupPoojaDate = 1;
    } else {
      const dateObj = new Date(groupPoojaDate);
      if (Number.isNaN(dateObj.getTime())) {
        return next(new AppError("Invalid groupPoojaDate format", 400));
      }
      poojaData.groupPoojaDate = dateObj;
      finalGroupPoojaDate = dateObj;
    }
  }

  // Handle groupPoojaStartTime update
  let finalGroupPoojaStartTime = pooja.groupPoojaStartTime;
  if (groupPoojaStartTime !== undefined) {
    if (
      groupPoojaStartTime === null ||
      String(groupPoojaStartTime).trim() === ""
    ) {
      finalGroupPoojaStartTime = "";
      poojaData.groupPoojaStartTime = "";
    } else {
      const trimmedTime = String(groupPoojaStartTime).trim();
      poojaData.groupPoojaStartTime = trimmedTime;
      finalGroupPoojaStartTime = trimmedTime;
    }
  }

  // Compulsory check based on final isGroupPooja state
  const finalIsGroupPooja =
    poojaData.isGroupPooja !== undefined
      ? poojaData.isGroupPooja
      : pooja.isGroupPooja;

  if (finalIsGroupPooja) {
    if (!finalGroupPoojaDate) {
      return next(
        new AppError("groupPoojaDate is required for group pooja", 400),
      );
    }
    if (!finalGroupPoojaStartTime || !String(finalGroupPoojaStartTime).trim()) {
      return next(
        new AppError("groupPoojaStartTime is required for group pooja", 400),
      );
    }
  } else if (isGroupPooja !== undefined && finalIsGroupPooja === false) {
    // Clear group fields if group pooja is explicitly turned off
    delete poojaData.groupPoojaDate;
    unsetData.groupPoojaDate = 1;
    poojaData.groupPoojaStartTime = "120"; // schema default
  }

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    // Thumbnail
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const newImg = req.uploadedFiles.image[0].cdnUrl;
      poojaData.image = newImg;
      newImagePaths.image = newImg;
      if (pooja.image) oldImagePaths.image = pooja.image;
    }

    // Gallery
    if (req.uploadedFiles?.gallery?.length) {
      const newGallery = req.uploadedFiles.gallery.map((f) => f.cdnUrl);
      poojaData.gallery = newGallery;
      newImagePaths.gallery = newGallery;
      if (pooja.gallery?.length) oldImagePaths.gallery = pooja.gallery;
    }

    const updateQuery = { $set: poojaData };
    if (Object.keys(unsetData).length > 0) {
      updateQuery.$unset = unsetData;
    }

    const updatedPooja = await Pooja.findByIdAndUpdate(poojaId, updateQuery, {
      new: true,
      runValidators: true,
    });

    await Promise.all(
      Object.values(oldImagePaths)
        .flat()
        .map((p) => deleteOldFiles(p).catch(console.error)),
    );

    const populated = await Pooja.findById(updatedPooja._id).populate(
      "poojaCategory",
    );

    const responseLang = lang || "en";
    const flat = populated.toObject();

    flat.name = getLocalizedValue(populated.name, responseLang) || "";
    flat.shortDescription =
      getLocalizedValue(populated.shortDescription, responseLang) || "";
    flat.about = getLocalizedValue(populated.about, responseLang) || "";
    flat.purpose = getLocalizedValue(populated.purpose, responseLang) || "";
    flat.benefits = populated.benefits?.get(responseLang) || [];

    res.status(200).json({
      status: true,
      message: "Pooja updated successfully",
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

// ====================== GET ALL POOJAS ======================
// exports.getAllPoojas = catchAsync(async (req, res) => {
//   const {
//     search,
//     page: currentPage,
//     limit: currentLimit,
//     lang = "en",
//     poojaCategory,
//     status,
//     isOnlinePooja,
//     isOfflinePooja,
//   } = req.query;

//   let query = {};

//   if (search?.trim()) {
//     const regex = { $regex: search.trim(), $options: "i" };
//     query.$or = [
//       { "name.en": regex },
//       { "name.hi": regex },
//       { "shortDescription.en": regex },
//     ];
//   }

//   if (poojaCategory) query.poojaCategory = poojaCategory;
//   if (status !== undefined) query.status = status === "true";
//   if (isOnlinePooja !== undefined)
//     query.isOnlinePooja = isOnlinePooja === "true";
//   if (isOfflinePooja !== undefined)
//     query.isOfflinePooja = isOfflinePooja === "true";

//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     Pooja,
//     null,
//     query,
//   );

//   const poojas = await Pooja.find(query)
//     .populate("poojaCategory")
//     .sort({ priority: 1, createdAt: -1 })
//     .skip(skip)
//     .limit(limit);

//   const preferredLang = lang || "en";

//   const flattened = poojas.map((pooja) => {
//     const obj = pooja.toObject();

//     obj.name = getLocalizedValue(pooja.name, preferredLang) || "";
//     obj.shortDescription =
//       getLocalizedValue(pooja.shortDescription, preferredLang) || "";
//     obj.about = getLocalizedValue(pooja.about, preferredLang) || "";
//     obj.purpose = getLocalizedValue(pooja.purpose, preferredLang) || "";

//     if (pooja.benefits) {
//       if (typeof pooja.benefits.get === "function") {
//         obj.benefits =
//           pooja.benefits.get(preferredLang) || pooja.benefits.get("en") || [];
//       } else {
//         obj.benefits = pooja.benefits[preferredLang] || pooja.benefits.en || [];
//       }
//     } else {
//       obj.benefits = [];
//     }

//     if (obj.poojaCategory) {
//       const cat = pooja.poojaCategory;
//       obj.poojaCategory = {
//         _id: cat._id,
//         name: getLocalizedValue(cat.name, preferredLang) || "",
//         description: getLocalizedValue(cat.description, preferredLang) || "",
//         priority: cat.priority,
//         status: cat.status,
//         createdAt: cat.createdAt,
//       };
//     }

//     return obj;
//   });

//   res.status(200).json({
//     status: true,
//     totalResult,
//     totalPage,
//     message: "Poojas fetched successfully",
//     data: flattened,
//     usedLanguage: preferredLang,
//   });
// });

exports.getAllPoojas = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
    poojaCategory,
    status,
    isOnlinePooja,
    isOfflinePooja,
    isGroupPooja = "false",
  } = req.query;

  let query = {};

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "shortDescription.en": regex },
    ];
  }

  if (poojaCategory) query.poojaCategory = poojaCategory;
  if (status !== undefined) query.status = status === "true";
  if (isOnlinePooja !== undefined)
    query.isOnlinePooja = isOnlinePooja === "true";
  if (isOfflinePooja !== undefined)
    query.isOfflinePooja = isOfflinePooja === "true";

  // By default isGroupPooja = false lekar chalna
  query.isGroupPooja = String(isGroupPooja).toLowerCase() === "true";

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Pooja,
    null,
    query,
  );

  const poojas = await Pooja.find(query)
    .populate("poojaCategory")
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = poojas.map((pooja) => {
    const obj = pooja.toObject();

    obj.name = getLocalizedValue(pooja.name, preferredLang) || "";
    obj.shortDescription =
      getLocalizedValue(pooja.shortDescription, preferredLang) || "";
    obj.about = getLocalizedValue(pooja.about, preferredLang) || "";
    obj.purpose = getLocalizedValue(pooja.purpose, preferredLang) || "";

    if (pooja.benefits) {
      if (typeof pooja.benefits.get === "function") {
        obj.benefits =
          pooja.benefits.get(preferredLang) || pooja.benefits.get("en") || [];
      } else {
        obj.benefits = pooja.benefits[preferredLang] || pooja.benefits.en || [];
      }
    } else {
      obj.benefits = [];
    }

    if (obj.poojaCategory) {
      const cat = pooja.poojaCategory;
      obj.poojaCategory = {
        _id: cat._id,
        name: getLocalizedValue(cat.name, preferredLang) || "",
        description: getLocalizedValue(cat.description, preferredLang) || "",
        priority: cat.priority,
        status: cat.status,
        createdAt: cat.createdAt,
      };
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Poojas fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ====================== GET ONE POOJA ======================
exports.getPooja = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const pooja = await Pooja.findById(req.params.id).populate("poojaCategory");

  if (!pooja) return next(new AppError("Pooja not found", 404));

  const obj = pooja.toObject();
  const preferredLang = lang || "en";

  obj.name = getLocalizedValue(pooja.name, preferredLang) || "";
  obj.shortDescription =
    getLocalizedValue(pooja.shortDescription, preferredLang) || "";
  obj.about = getLocalizedValue(pooja.about, preferredLang) || "";
  obj.purpose = getLocalizedValue(pooja.purpose, preferredLang) || "";
  obj.benefits = pooja.benefits?.get(preferredLang) || [];

  if (obj.poojaCategory) {
    const cat = pooja.poojaCategory;
    obj.poojaCategory = {
      _id: cat._id,
      name: getLocalizedValue(cat.name, preferredLang) || "",
      description: getLocalizedValue(cat.description, preferredLang) || "",
      priority: cat.priority,
      status: cat.status,
      createdAt: cat.createdAt,
    };
  }

  res.status(200).json({
    status: true,
    message: "Pooja fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ====================== DELETE POOJA ======================
exports.deletePooja = catchAsync(async (req, res, next) => {
  const pooja = await Pooja.findById(req.params.id);

  if (!pooja) return next(new AppError("Pooja not found", 404));

  if (pooja.image) await deleteOldFiles(pooja.image).catch(console.error);
  if (pooja.gallery?.length) {
    await Promise.all(
      pooja.gallery.map((img) => deleteOldFiles(img).catch(console.error)),
    );
  }

  await Pooja.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Pooja deleted successfully",
    data: null,
  });
});

// ====================== GET CUSTOMIZATIONS OF A POOJA ======================
// GET /pooja/:id/customizations
exports.getPoojaCustomizations = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const pooja = await Pooja.findById(req.params.id).populate({
    path: "poojaCustomizations",
    match: { status: true }, // optional: only active
  });

  if (!pooja) return next(new AppError("Pooja not found", 404));

  const preferredLang = lang || "en";

  const customizations = (pooja.poojaCustomizations || []).map((item) => {
    const obj = item.toObject ? item.toObject() : item;
    return {
      ...obj,
      name: getLocalizedValue(item.name, preferredLang) || "",
      description: getLocalizedValue(item.description, preferredLang) || "",
    };
  });

  res.status(200).json({
    status: true,
    message: "Pooja customizations fetched successfully",
    total: customizations.length,
    data: customizations,
    usedLanguage: preferredLang,
  });
});

// ====================== ADD CUSTOMIZATIONS TO POOJA ======================
// POST /pooja/:id/customizations
// Body: { customizationIds: ["id1", "id2"] }
//    OR { customizationId: "id1" }
exports.addPoojaCustomizations = catchAsync(async (req, res, next) => {
  const { customizationIds, customizationId } = req.body;
  const poojaId = req.params.id;

  const pooja = await Pooja.findById(poojaId);
  if (!pooja) return next(new AppError("Pooja not found", 404));

  let ids = [];
  if (Array.isArray(customizationIds)) {
    ids = customizationIds.map(String).filter(Boolean);
  } else if (customizationId) {
    ids = [String(customizationId)];
  } else if (typeof customizationIds === "string") {
    try {
      const parsed = JSON.parse(customizationIds);
      ids = Array.isArray(parsed)
        ? parsed.map(String)
        : [String(customizationIds)];
    } catch {
      ids = customizationIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  if (!ids.length) {
    return next(new AppError("customizationIds is required", 400));
  }

  // Validate customizations exist
  const found = await PoojaCustomization.find({
    _id: { $in: ids },
    status: true,
  }).select("_id");

  const foundIds = found.map((f) => f._id.toString());
  const invalid = ids.filter((id) => !foundIds.includes(id));

  if (invalid.length) {
    return next(
      new AppError(
        `Invalid or inactive customization ids: ${invalid.join(", ")}`,
        400,
      ),
    );
  }

  // Add without duplicates
  const existing = (pooja.poojaCustomizations || []).map((id) => id.toString());
  const toAdd = foundIds.filter((id) => !existing.includes(id));

  if (toAdd.length) {
    pooja.poojaCustomizations = [
      ...(pooja.poojaCustomizations || []),
      ...toAdd,
    ];
    await pooja.save({ validateBeforeSave: false });
  }

  const updated = await Pooja.findById(poojaId).populate("poojaCustomizations");

  res.status(200).json({
    status: true,
    message: "Customizations added to pooja successfully",
    data: {
      added: toAdd,
      skipped: foundIds.filter((id) => existing.includes(id)),
      poojaCustomizations: updated.poojaCustomizations,
    },
  });
});

// ====================== REMOVE CUSTOMIZATIONS FROM POOJA ======================
// DELETE /pooja/:id/customizations
// Body: { customizationIds: ["id1"] } OR { customizationId: "id1" }
exports.removePoojaCustomizations = catchAsync(async (req, res, next) => {
  const { customizationIds, customizationId } = req.body;
  const poojaId = req.params.id;

  const pooja = await Pooja.findById(poojaId);
  if (!pooja) return next(new AppError("Pooja not found", 404));

  let ids = [];
  if (Array.isArray(customizationIds)) {
    ids = customizationIds.map(String).filter(Boolean);
  } else if (customizationId) {
    ids = [String(customizationId)];
  } else if (typeof customizationIds === "string") {
    try {
      const parsed = JSON.parse(customizationIds);
      ids = Array.isArray(parsed)
        ? parsed.map(String)
        : [String(customizationIds)];
    } catch {
      ids = customizationIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  if (!ids.length) {
    return next(new AppError("customizationIds is required", 400));
  }

  const before = (pooja.poojaCustomizations || []).map((id) => id.toString());
  pooja.poojaCustomizations = (pooja.poojaCustomizations || []).filter(
    (id) => !ids.includes(id.toString()),
  );
  await pooja.save({ validateBeforeSave: false });

  const removed = before.filter((id) => ids.includes(id));

  res.status(200).json({
    status: true,
    message: "Customizations removed from pooja successfully",
    data: {
      removed,
      poojaCustomizations: pooja.poojaCustomizations,
    },
  });
});

// ====================== SET / REPLACE ALL CUSTOMIZATIONS ======================
// PATCH /pooja/:id/customizations
// Body: { customizationIds: ["id1", "id2"] }  → full replace
exports.setPoojaCustomizations = catchAsync(async (req, res, next) => {
  const { customizationIds } = req.body;
  const poojaId = req.params.id;

  const pooja = await Pooja.findById(poojaId);
  if (!pooja) return next(new AppError("Pooja not found", 404));

  let ids = [];
  if (Array.isArray(customizationIds)) {
    ids = customizationIds.map(String).filter(Boolean);
  } else if (typeof customizationIds === "string") {
    try {
      const parsed = JSON.parse(customizationIds);
      ids = Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      ids = customizationIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  if (ids.length) {
    const found = await PoojaCustomization.find({
      _id: { $in: ids },
      status: true,
    }).select("_id");

    const foundIds = found.map((f) => f._id.toString());
    const invalid = ids.filter((id) => !foundIds.includes(id));
    if (invalid.length) {
      return next(
        new AppError(`Invalid customization ids: ${invalid.join(", ")}`, 400),
      );
    }
    pooja.poojaCustomizations = foundIds;
  } else {
    pooja.poojaCustomizations = [];
  }

  await pooja.save({ validateBeforeSave: false });

  const updated = await Pooja.findById(poojaId).populate("poojaCustomizations");

  res.status(200).json({
    status: true,
    message: "Pooja customizations updated successfully",
    data: updated.poojaCustomizations,
  });
});
