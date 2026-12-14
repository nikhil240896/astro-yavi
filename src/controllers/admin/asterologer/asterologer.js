const Astrologer = require("../../../models/asteroLogerSchema"); // adjust path if needed
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const generateReferralCode = require("../../../utils/generateReferralCode");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

exports.createAstrologer = catchAsync(async (req, res, next) => {
  const {
    name,
    displayName,
    about,
    city,
    state,
    address,
    qualification,
    gender,
    language,
    email,
    pincode,
    dob,
    mobile,
    preferredLanguage = "en",
    status = "offline",
    isBusy = false,
    experience = 0,
    speciality,
    commission = 0,
    poojaCommission = 0,
    giftCommission = 0,
    freeChatPrice = 0,
    priority = 100,
    pricing,
    consultPricing,
    services,
    timeBasedPricing,
    performPooja = false,
    isBlock = false,
    fcmToken = "",
    bankName,
    ifscCode,
    accountNumber,
    accountType = "saving",
    gstNumber,
    isExpert = false,
    isVerify = false,
    maxWaitingTime = "",
    referralCommission = 0,
    gif = "",
    isLive = false,
    deviceId = "",
    deviceType = "android",
    panNumber,
    adharNumber,
    availability,
    chatMinDuration,
    voiceMinDuration,
    videoMinDuration,
    availabilityStartTime,
    availabilityEndTime,
    tags,
    cities,
    upiId,
    accountHolderName,

    lang = "en", // language code for translatable fields
  } = req.body;

  // 1. Required fields
  if (!mobile) {
    return next(new AppError("Mobile number is required", 400));
  }

  // 2. Uniqueness checks
  if (email) {
    const existing = await Astrologer.findOne({
      email: { $regex: new RegExp(`^${email}$`, "i") },
    });
    if (existing) return next(new AppError("Email already in use", 400));
  }

  const mobileExists = await Astrologer.findOne({ mobile });
  if (mobileExists)
    return next(new AppError("Mobile number already exists", 400));

  // 3. Helper to create Map
  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  // 4. Prepare translatable Maps
  const nameMap = strToMap(name);
  const displayNameMap = strToMap(displayName);
  const aboutMap = strToMap(about);
  const cityMap = strToMap(city);
  const stateMap = strToMap(state);
  const addressMap = strToMap(address);
  const qualMap = strToMap(qualification);
  const genderMap = strToMap(gender);

  // Language Map
  const languageMap = new Map();
  if (language) {
    let langs = [];

    if (Array.isArray(language)) {
      langs = language.map(String).filter(Boolean);
    } else if (typeof language === "string") {
      // JSON array string handle karo e.g. '["English","Hindi"]'
      if (language.trim().startsWith("[") && language.trim().endsWith("]")) {
        try {
          const parsed = JSON.parse(language);
          if (Array.isArray(parsed)) {
            langs = parsed.map(String).filter(Boolean);
          }
        } catch {
          return next(new AppError("Invalid language format", 400));
        }
      }
      // Normal comma/semicolon separated
      if (langs.length === 0) {
        langs = language
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }

    if (langs.length > 0) {
      languageMap.set(lang, langs);
    }
  }

  // 5. Parse complex fields
  let parsedSpeciality = [];
  if (speciality) {
    try {
      const val = JSON.parse(speciality);
      parsedSpeciality = Array.isArray(val) ? val : [];
    } catch (err) {
      return next(new AppError("Invalid speciality format", 400));
    }
  }

  // 👇 ADD: tags
  let parsedTags = [];
  if (tags) {
    try {
      const val = typeof tags === "string" ? JSON.parse(tags) : tags;
      parsedTags = Array.isArray(val) ? val : [];
    } catch (err) {
      return next(new AppError("Invalid tags format", 400));
    }
  }

  let parsedCities = [];
  if (cities) {
    try {
      const val = typeof cities === "string" ? JSON.parse(cities) : cities;
      parsedCities = Array.isArray(val) ? val : [];
    } catch (err) {
      return next(new AppError("Invalid cities format", 400));
    }
  }

  // ─── consultPricing ───
  const defaultConsultPricing = {
    chat: 10,
    chatFix: 50,
    voice: 15,
    voiceFix: 50,
    video: 20,
    videoFix: 50,
  };
  let parsedConsultPricing = { ...defaultConsultPricing };
  if (consultPricing) {
    try {
      const val =
        typeof consultPricing === "string"
          ? JSON.parse(consultPricing)
          : consultPricing;
      if (val && typeof val === "object" && !Array.isArray(val)) {
        Object.assign(parsedConsultPricing, val);
      }
    } catch (err) {
      return next(new AppError("Invalid consultPricing format", 400));
    }
  }

  // const defaultPricing = {
  //   chat: 10,
  //   chatFix: 50,
  //   voice: 15,
  //   voiceFix: 50,
  //   video: 20,
  //   videoFix: 50,
  // };
  // let parsedPricing = { ...defaultPricing };
  // if (pricing) {
  //   try {
  //     const val = JSON.parse(pricing);
  //     if (val && typeof val === "object" && !Array.isArray(val)) {
  //       Object.assign(parsedPricing, val);
  //     }
  //   } catch (err) {
  //     return next(new AppError("Invalid pricing format", 400));
  //   }
  // }

  // Replace the existing parsedPricing block with this:
  const defaultPricing = {
    chat: 10,
    chatFix: 50,
    voice: 15,
    voiceFix: 50,
    video: 20,
    videoFix: 50,
  };
  let parsedPricing = { ...defaultPricing };
  if (pricing) {
    try {
      const val = JSON.parse(pricing);
      if (val && typeof val === "object" && !Array.isArray(val)) {
        Object.assign(parsedPricing, val);
        // ✅ FIX: mirror chat/voice/video to their Fix counterparts
        if (val.chat !== undefined) parsedPricing.chatFix = val.chat;
        if (val.voice !== undefined) parsedPricing.voiceFix = val.voice;
        if (val.video !== undefined) parsedPricing.videoFix = val.video;
      }
    } catch (err) {
      return next(new AppError("Invalid pricing format", 400));
    }
  }

  const defaultServices = { chat: true, voice: true, video: true };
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

  // ─── timeBasedPricing ───
  // Expected shape:
  // {
  //   chat: [{ startTime, endTime, price }],
  //   chatFix: [...],
  //   voice: [...],
  //   voiceFix: [...],
  //   video: [...],
  //   videoFix: [...]
  // }
  const defaultTimeBasedPricing = {
    chat: [],
    chatFix: [],
    voice: [],
    voiceFix: [],
    video: [],
    videoFix: [],
  };

  let parsedTimeBasedPricing = { ...defaultTimeBasedPricing };

  if (timeBasedPricing) {
    try {
      const val =
        typeof timeBasedPricing === "string"
          ? JSON.parse(timeBasedPricing)
          : timeBasedPricing;

      if (val && typeof val === "object" && !Array.isArray(val)) {
        const keys = [
          "chat",
          "chatFix",
          "voice",
          "voiceFix",
          "video",
          "videoFix",
        ];

        for (const key of keys) {
          if (Array.isArray(val[key])) {
            parsedTimeBasedPricing[key] = val[key]
              .filter(
                (item) => item && item.startTime && item.price !== undefined,
              )
              .map((item) => ({
                startTime: String(item.startTime),
                endTime: item.endTime ? String(item.endTime) : undefined,
                price: Number(item.price),
              }));
          }
        }
      }
    } catch (err) {
      return next(new AppError("Invalid timeBasedPricing format", 400));
    }
  }

  // 6. Main document
  const astrologerData = {
    name: nameMap,
    firstUser: false,
    displayName: displayNameMap,
    about: aboutMap,
    city: cityMap,
    state: stateMap,
    address: addressMap,
    qualification: qualMap,
    gender: genderMap,
    language: languageMap,
    timeBasedPricing: parsedTimeBasedPricing,
    tags: parsedTags,
    cities: parsedCities,
    consultPricing: parsedConsultPricing,
    accountHolderName: accountHolderName || undefined, // 👈 ADD
    upiId: upiId || undefined, // 👈 ADD

    preferredLanguage,
    email: email ? String(email).trim().toLowerCase() : undefined,
    pincode: pincode ? Number(pincode) : undefined,
    dob: dob ? new Date(dob) : undefined,
    mobile,

    status,
    isBusy: isBusy,
    experience: Number(experience),
    speciality: parsedSpeciality,
    commission: Number(commission),
    poojaCommission: Number(poojaCommission),
    giftCommission: Number(giftCommission),
    freeChatPrice: Number(freeChatPrice),
    priority: Number(priority),
    pricing: parsedPricing,
    services: parsedServices,

    performPooja: performPooja,
    isBlock: isBlock,
    isExpert: isExpert,
    isVerify: isVerify,
    isLive: isLive,

    fcmToken: String(fcmToken || ""),
    bankName: bankName || undefined,
    ifscCode: ifscCode || undefined,
    accountNumber: accountNumber || undefined,
    accountType,
    gstNumber: gstNumber || undefined,
    maxWaitingTime: String(maxWaitingTime || ""),
    referralCommission: Number(referralCommission),
    gif: String(gif || ""),

    deviceId: String(deviceId || ""),
    deviceType,
    panNumber: panNumber || undefined,
    adharNumber: adharNumber || undefined,
    availability: availability || 24,

    gallery: [],
  };

  if (chatMinDuration !== undefined)
    astrologerData.chatMinDuration = Number(chatMinDuration);
  if (voiceMinDuration !== undefined)
    astrologerData.voiceMinDuration = Number(voiceMinDuration);
  if (videoMinDuration !== undefined)
    astrologerData.videoMinDuration = Number(videoMinDuration);
  if (availabilityStartTime !== undefined)
    astrologerData.availabilityStartTime = availabilityStartTime;
  if (availabilityEndTime !== undefined)
    astrologerData.availabilityEndTime = availabilityEndTime;

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles) {
      const singleFields = [
        "profileImage",
        "adharFrontImage",
        "adharBackImage",
        "panImage",
        "bankPassbookImage",
        "cancelChecqueImage",
      ];

      singleFields.forEach((field) => {
        if (req.uploadedFiles[field]?.[0]?.cdnUrl) {
          astrologerData[field] = req.uploadedFiles[field][0].cdnUrl;
          cleanupPaths[field] = astrologerData[field];
        }
      });

      if (req.uploadedFiles.gallery?.length) {
        astrologerData.gallery = req.uploadedFiles.gallery.map((f) => f.cdnUrl);
        cleanupPaths.gallery = [...astrologerData.gallery];
      }

      // ─── Achievement images ───
      if (req.uploadedFiles.achivmentImage?.length) {
        astrologerData.achivmentImage = req.uploadedFiles.achivmentImage.map(
          (f) => f.cdnUrl,
        );
        cleanupPaths.achivmentImage = [...astrologerData.achivmentImage];
      }
    }

    if (name?.trim()) {
      astrologerData.referralCode = await generateReferralCode(name.trim());
    }

    const newAstrologer = await Astrologer.create(astrologerData);

    // Flatten response
    const responseLang = lang || "en";
    const flat = newAstrologer.toObject();

    flat.name = getLocalizedValue(newAstrologer.name, responseLang) || "";
    flat.displayName =
      getLocalizedValue(newAstrologer.displayName, responseLang) || "";
    flat.about = getLocalizedValue(newAstrologer.about, responseLang) || "";
    flat.qualification =
      getLocalizedValue(newAstrologer.qualification, responseLang) || "";
    flat.city = getLocalizedValue(newAstrologer.city, responseLang) || "";
    flat.state = getLocalizedValue(newAstrologer.state, responseLang) || "";
    flat.address = getLocalizedValue(newAstrologer.address, responseLang) || "";
    flat.gender = getLocalizedValue(newAstrologer.gender, responseLang) || "";
    flat.language = newAstrologer.language?.get(responseLang) || [];

    res.status(201).json({
      status: true,
      message: "Astrologer created successfully",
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

exports.updateAstrologer = catchAsync(async (req, res, next) => {
  const {
    name,
    displayName,
    about,
    city,
    tags, // 👈 ADD
    cities, // 👈 ADD
    consultPricing, // 👈 ADD
    upiId, // 👈 ADD
    consultDuration, // 👈 ADD
    bufferDuration, // 👈 ADD
    consultSession, // 👈 ADD
    state,
    address,
    qualification,
    gender,
    language,
    email,
    pincode,
    dob,
    mobile,
    preferredLanguage,
    status,
    isBusy,
    experience,
    speciality,
    commission,
    poojaCommission,
    giftCommission,
    freeChatPrice,
    priority,
    pricing,
    services,
    timeBasedPricing,
    performPooja,
    isBlock,
    fcmToken,
    bankName,
    ifscCode,
    accountNumber,
    accountType,
    gstNumber,
    isExpert,
    isVerify,
    maxWaitingTime,
    gif,
    referralCommission,
    isLive,
    deviceId,
    deviceType,
    panNumber,
    adharNumber,
    availability,
    lang = "en",
    chatMinDuration,
    voiceMinDuration,
    videoMinDuration,
    availabilityStartTime,
    availabilityEndTime,
    accountHolderName,
    bankVerified,
  } = req.body;

  const updatedBy = req.user._id;
  const astrologerId = req.params.id;

  const astrologer = await Astrologer.findById(astrologerId);
  if (!astrologer) return next(new AppError("Astrologer not found", 404));

  // Uniqueness
  if (email && email !== astrologer.email) {
    const dup = await Astrologer.findOne({
      email: { $regex: new RegExp(`^${email}$`, "i") },
      _id: { $ne: astrologerId },
    });
    if (dup) return next(new AppError("Email must be unique", 400));
  }

  if (mobile && mobile !== astrologer.mobile) {
    const dup = await Astrologer.findOne({
      mobile,
      _id: { $ne: astrologerId },
    });
    if (dup) return next(new AppError("Mobile must be unique", 400));
  }

  const astrologerData = { firstUser: false }; // start with empty, we'll add only provided fields

  // Helper to update Map
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    astrologerData[fieldName] = new Map(astrologer[fieldName] || []);
    astrologerData[fieldName].set(lang, trimmed);
  };

  // Translatable
  updateMapField("name", name);
  updateMapField("displayName", displayName);
  updateMapField("about", about);
  updateMapField("city", city);
  updateMapField("state", state);
  updateMapField("address", address);
  updateMapField("qualification", qualification);
  updateMapField("gender", gender);

  const languageMap = new Map(astrologer.language || []); // start with existing
  if (language) {
    let langsArray = [];

    if (Array.isArray(language)) {
      langsArray = language.map(String).filter(Boolean);
    } else if (typeof language === "string") {
      if (language.trim().startsWith("[") && language.trim().endsWith("]")) {
        try {
          const parsed = JSON.parse(language);
          if (Array.isArray(parsed)) {
            langsArray = parsed.map(String).filter(Boolean);
          }
        } catch {
          return next(new AppError("Invalid language format", 400));
        }
      }
      if (langsArray.length === 0) {
        langsArray = language
          .split(/[,;]/)
          .map((s) => s.trim())
          .filter(Boolean);
      }
    }

    if (langsArray.length > 0) {
      languageMap.set(lang, langsArray); // set for current lang
    }
  }

  if (language !== undefined) {
    astrologerData.language = languageMap; // ✅ actually save it
  }

  // Regular fields
  if (email !== undefined)
    astrologerData.email = String(email).trim().toLowerCase() || undefined;
  if (mobile !== undefined) astrologerData.mobile = String(mobile).trim();
  if (pincode !== undefined) astrologerData.pincode = Number(pincode);
  if (dob !== undefined) astrologerData.dob = new Date(dob);
  if (preferredLanguage !== undefined)
    astrologerData.preferredLanguage = preferredLanguage;
  if (status !== undefined) astrologerData.status = status;
  if (isBusy !== undefined) astrologerData.isBusy = isBusy;
  if (experience !== undefined) astrologerData.experience = Number(experience);
  if (commission !== undefined) astrologerData.commission = Number(commission);
  if (poojaCommission !== undefined)
    astrologerData.poojaCommission = Number(poojaCommission);
  if (giftCommission !== undefined)
    astrologerData.giftCommission = Number(giftCommission);
  if (freeChatPrice !== undefined)
    astrologerData.freeChatPrice = Number(freeChatPrice);
  if (priority !== undefined) astrologerData.priority = Number(priority);
  if (performPooja !== undefined) astrologerData.performPooja = performPooja;
  if (isBlock !== undefined) astrologerData.isBlock = isBlock;
  if (isExpert !== undefined) astrologerData.isExpert = isExpert;
  if (isVerify !== undefined) astrologerData.isVerify = isVerify;
  if (isLive !== undefined) astrologerData.isLive = isLive;
  if (panNumber !== undefined) astrologerData.panNumber = panNumber;
  if (adharNumber !== undefined) astrologerData.adharNumber = adharNumber;
  if (availability !== undefined) astrologerData.availability = availability;
  if (referralCommission !== undefined)
    astrologerData.referralCommission = Number(referralCommission);
  if (maxWaitingTime !== undefined)
    astrologerData.maxWaitingTime = String(maxWaitingTime);
  if (gif !== undefined) astrologerData.gif = String(gif);
  if (fcmToken !== undefined) astrologerData.fcmToken = String(fcmToken);
  if (bankName !== undefined) astrologerData.bankName = bankName;
  if (ifscCode !== undefined) astrologerData.ifscCode = ifscCode;
  if (accountNumber !== undefined) astrologerData.accountNumber = accountNumber;
  if (accountType !== undefined) astrologerData.accountType = accountType;
  if (gstNumber !== undefined) astrologerData.gstNumber = gstNumber;
  if (deviceId !== undefined) astrologerData.deviceId = String(deviceId);
  if (deviceType !== undefined) astrologerData.deviceType = deviceType;
  if (chatMinDuration !== undefined)
    astrologerData.chatMinDuration = Number(chatMinDuration);
  if (voiceMinDuration !== undefined)
    astrologerData.voiceMinDuration = Number(voiceMinDuration);
  if (videoMinDuration !== undefined)
    astrologerData.videoMinDuration = Number(videoMinDuration);
  if (availabilityStartTime !== undefined)
    astrologerData.availabilityStartTime = availabilityStartTime;
  if (availabilityEndTime !== undefined)
    astrologerData.availabilityEndTime = availabilityEndTime;

  if (accountHolderName) astrologerData.accountHolderName = accountHolderName;
  if (bankVerified) astrologerData.bankVerified = bankVerified;
  // JSON parsed
  if (speciality !== undefined) {
    try {
      const val = JSON.parse(speciality);
      astrologerData.speciality = Array.isArray(val) ? val : [];
    } catch {
      return next();
    }
  }

  if (tags !== undefined) {
    try {
      const val = JSON.parse(tags);
      astrologerData.tags = Array.isArray(val) ? val : [];
    } catch {
      return next();
    }
  }

  if (cities !== undefined) {
    try {
      const val = JSON.parse(cities);
      astrologerData.cities = Array.isArray(val) ? val : [];
    } catch {
      return next();
    }
  }

  if (consultPricing !== undefined) {
    try {
      const val =
        typeof consultPricing === "string"
          ? JSON.parse(consultPricing)
          : consultPricing;
      if (val && typeof val === "object" && !Array.isArray(val)) {
        astrologerData.consultPricing = {
          ...(astrologer.consultPricing?.toObject?.() ||
            astrologer.consultPricing ||
            {}),
          ...val,
        };
      }
    } catch {
      return next(new AppError("Invalid consultPricing format", 400));
    }
  }

  if (consultSession !== undefined)
    // 👈 ADD
    astrologerData.consultSession = Boolean(consultSession);
  if (upiId !== undefined)
    // 👈 ADD
    astrologerData.upiId = upiId;
  if (consultDuration !== undefined)
    // 👈 ADD
    astrologerData.consultDuration = Number(consultDuration);
  if (bufferDuration !== undefined)
    // 👈 ADD
    astrologerData.bufferDuration = Number(bufferDuration);

  // if (pricing !== undefined) {
  //   try {
  //     const val = JSON.parse(pricing);
  //     if (val && typeof val === "object" && !Array.isArray(val)) {
  //       astrologerData.pricing = { ...astrologer.pricing, ...val };
  //     }
  //   } catch {
  //     return next(new AppError("Invalid pricing format", 400));
  //   }
  // }

  // Replace the existing pricing block with this:
  if (pricing !== undefined) {
    try {
      const val = JSON.parse(pricing);
      if (val && typeof val === "object" && !Array.isArray(val)) {
        const merged = { ...astrologer.pricing, ...val };
        // ✅ FIX: mirror chat/voice/video to their Fix counterparts
        if (val.chat !== undefined) merged.chatFix = val.chat;
        if (val.voice !== undefined) merged.voiceFix = val.voice;
        if (val.video !== undefined) merged.videoFix = val.video;
        astrologerData.pricing = merged;
      }
    } catch {
      return next(new AppError("Invalid pricing format", 400));
    }
  }

  if (services !== undefined) {
    try {
      const val = JSON.parse(services);
      if (val && typeof val === "object" && !Array.isArray(val)) {
        astrologerData.services = { ...astrologer.services, ...val };
      }
    } catch {
      return next(new AppError("Invalid service format", 400));
    }
  }

  // ─── timeBasedPricing ───
  if (timeBasedPricing !== undefined) {
    try {
      const val =
        typeof timeBasedPricing === "string"
          ? JSON.parse(timeBasedPricing)
          : timeBasedPricing;

      if (val && typeof val === "object" && !Array.isArray(val)) {
        const keys = [
          "chat",
          "chatFix",
          "voice",
          "voiceFix",
          "video",
          "videoFix",
        ];

        const existing =
          astrologer.timeBasedPricing?.toObject?.() ||
          astrologer.timeBasedPricing ||
          {};

        const merged = {
          chat: existing.chat || [],
          chatFix: existing.chatFix || [],
          voice: existing.voice || [],
          voiceFix: existing.voiceFix || [],
          video: existing.video || [],
          videoFix: existing.videoFix || [],
        };

        for (const key of keys) {
          if (Array.isArray(val[key])) {
            merged[key] = val[key]
              .filter(
                (item) => item && item.startTime && item.price !== undefined,
              )
              .map((item) => ({
                startTime: String(item.startTime),
                endTime: item.endTime ? String(item.endTime) : undefined,
                price: Number(item.price),
              }));
          }
        }

        astrologerData.timeBasedPricing = merged;
      }
    } catch {
      return next(new AppError("Invalid timeBasedPricing format", 400));
    }
  }

  astrologerData.updatedBy = updatedBy;
  astrologerData.updatedAt = Date.now();

  const newImagePaths = {};
  const oldImagePaths = {};

  try {
    if (req.uploadedFiles) {
      const singleFields = [
        "profileImage",
        "adharFrontImage",
        "adharBackImage",
        "panImage",
        "bankPassbookImage",
        "cancelChecqueImage",
      ];

      singleFields.forEach((field) => {
        if (req.uploadedFiles[field]?.[0]?.cdnUrl) {
          const newUrl = req.uploadedFiles[field][0].cdnUrl;
          astrologerData[field] = newUrl;
          newImagePaths[field] = newUrl;

          if (astrologer[field]) {
            oldImagePaths[field] = astrologer[field];
          }
        }
      });

      if (req.uploadedFiles.gallery?.length) {
        const newGallery = req.uploadedFiles.gallery.map((f) => f.cdnUrl);
        astrologerData.gallery = newGallery;
        newImagePaths.gallery = newGallery;

        if (astrologer.gallery?.length) {
          oldImagePaths.gallery = astrologer.gallery;
        }
      }

      // ─── Achievement images ───
      if (req.uploadedFiles.achivmentImage?.length) {
        const newAchievements = req.uploadedFiles.achivmentImage.map(
          (f) => f.cdnUrl,
        );
        astrologerData.achivmentImage = newAchievements;
        newImagePaths.achivmentImage = newAchievements;

        if (astrologer.achivmentImage?.length) {
          oldImagePaths.achivmentImage = astrologer.achivmentImage;
        }
      }
    }

    if (!astrologer.referralCode && name?.trim()) {
      astrologerData.referralCode = await generateReferralCode(name.trim());
    }

    const updatedAstrologer = await Astrologer.findByIdAndUpdate(
      astrologerId,
      astrologerData,
      { new: true, runValidators: true },
    );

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
    const flat = updatedAstrologer.toObject();

    flat.name = getLocalizedValue(updatedAstrologer.name, responseLang) || "";
    flat.displayName =
      getLocalizedValue(updatedAstrologer.displayName, responseLang) || "";
    flat.about = getLocalizedValue(updatedAstrologer.about, responseLang) || "";
    flat.qualification =
      getLocalizedValue(updatedAstrologer.qualification, responseLang) || "";
    flat.city = getLocalizedValue(updatedAstrologer.city, responseLang) || "";
    flat.state = getLocalizedValue(updatedAstrologer.state, responseLang) || "";
    flat.address =
      getLocalizedValue(updatedAstrologer.address, responseLang) || "";
    flat.gender =
      getLocalizedValue(updatedAstrologer.gender, responseLang) || "";
    flat.language = updatedAstrologer.language?.get(responseLang) || [];

    return res.status(200).json({
      status: true,
      message: "Astrologer updated successfully",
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

exports.getAllAstrologers = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    isVerify,
    speciality,
    tags,
    city,
    startDate,
    endDate,
    lang = "en",
    isDeleted = false,
  } = req.query;

  let query = {};

  if (search && search.trim()) {
    const searchRegex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": searchRegex },
      { "name.hi": searchRegex },
      { "name.pa": searchRegex },
      { "name.bn": searchRegex },
      // Add more languages if you support them (ta, te, gu, mr, etc.)
      { email: searchRegex },
      { mobile: searchRegex },
    ];
  }

  if (isDeleted !== undefined) query.isDeleted = isDeleted;

  //   if (search && search.trim()) {
  //   const searchRegex = { $regex: search.trim(), $options: "i" };
  //   query.$or = [
  //     { [`name.${lang}`]: searchRegex },
  //     { email: searchRegex },
  //     { mobile: searchRegex },
  //   ];
  // }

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
  if (isVerify !== undefined)
    query.isVerify = isVerify === "true" || isVerify === true;
  if (speciality)
    query.speciality = { $in: speciality.split(",").map((id) => id.trim()) };
  if (tags) query.tags = { $in: tags.split(",").map((id) => id.trim()) };

  if (city) {
    const cityId = String(city).trim();
    query.cities = cityId;
  }

  // ─── Pagination ───
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Astrologer,
    null,
    query,
  );

  // ─── Fetch data ───
  const astrologers = await Astrologer.find(query)
    .populate("speciality")
    .populate("tags")
    .sort({ priority: 1 })
    .skip(skip)
    .limit(limit);

  // ─── Flatten translatable fields in response ───
  const preferredLang = lang || "en"; // can come from query, or later from admin preference

  const flattenedAstrologers = astrologers.map((astro) => {
    const obj = astro.toObject();

    // Main translatable fields
    obj.name = getLocalizedValue(astro.name, preferredLang);
    obj.displayName = getLocalizedValue(astro.displayName, preferredLang);
    obj.about = getLocalizedValue(astro.about, preferredLang);
    obj.qualification = getLocalizedValue(astro.qualification, preferredLang);
    obj.city = getLocalizedValue(astro.city, preferredLang);
    obj.state = getLocalizedValue(astro.state, preferredLang);
    obj.address = getLocalizedValue(astro.address, preferredLang);
    obj.gender = getLocalizedValue(astro.gender, preferredLang) || "";

    // Spoken languages array
    obj.language =
      astro.language?.get(preferredLang) || astro.language?.get("en") || [];

    // Flatten speciality names
    if (obj.speciality && Array.isArray(obj.speciality)) {
      obj.speciality = obj.speciality.map((spec) => ({
        ...spec,
        name: getLocalizedValue(spec.name, preferredLang) || "",
      }));
    }

    if (obj.tags && Array.isArray(obj.tags)) {
      obj.tags = obj.tags.map((spec) => ({
        ...spec,
        name: getLocalizedValue(spec.name, preferredLang) || "",
      }));
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Astrologers fetched successfully",
    data: flattenedAstrologers,
    usedLanguage: preferredLang,
  });
});


exports.getAllAstrologersExcel = catchAsync(async (req, res) => {
  const {
    search,
    isVerify,
    speciality,
    tags,
    city,
    startDate,
    endDate,
    lang = "en",
    isDeleted = false,
  } = req.query;

  let query = {};

  // ─── Search Filter ───
  if (search && search.trim()) {
    const searchRegex = {
      $regex: search.trim(),
      $options: "i",
    };

    query.$or = [
      { "name.en": searchRegex },
      { "name.hi": searchRegex },
      { "name.pa": searchRegex },
      { "name.bn": searchRegex },
      { email: searchRegex },
      { mobile: searchRegex },
    ];
  }

  // ─── Deleted Filter ───
  if (isDeleted !== undefined) {
    query.isDeleted = isDeleted === "true" || isDeleted === true;
  }

  // ─── Date Filter ───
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

  // ─── Verification Filter ───
  if (isVerify !== undefined && isVerify !== "") {
    query.isVerify = isVerify === "true" || isVerify === true;
  }

  // ─── Speciality Filter ───
  if (speciality) {
    query.speciality = {
      $in: speciality.split(",").map((id) => id.trim()),
    };
  }

  // ─── Tags Filter ───
  if (tags) {
    query.tags = {
      $in: tags.split(",").map((id) => id.trim()),
    };
  }

  // ─── City Filter ───
  if (city) {
    query.cities = String(city).trim();
  }

  // ─── Fetch All Astrologers (No Pagination) ───
  const astrologers = await Astrologer.find(query)
    .populate("speciality")
    .populate("tags")
    .sort({ priority: 1 });

  // ─── Localization ───
  const preferredLang = lang || "en";

  const flattenedAstrologers = astrologers.map((astro) => {
    const obj = astro.toObject();

    obj.name = getLocalizedValue(astro.name, preferredLang) || "";
    obj.displayName =
      getLocalizedValue(astro.displayName, preferredLang) || "";
    obj.about = getLocalizedValue(astro.about, preferredLang) || "";
    obj.qualification =
      getLocalizedValue(astro.qualification, preferredLang) || "";
    obj.city = getLocalizedValue(astro.city, preferredLang) || "";
    obj.state = getLocalizedValue(astro.state, preferredLang) || "";
    obj.address = getLocalizedValue(astro.address, preferredLang) || "";
    obj.gender = getLocalizedValue(astro.gender, preferredLang) || "";

    // ─── Spoken Languages ───
    obj.language =
      astro.language?.get(preferredLang) ||
      astro.language?.get("en") ||
      [];

    // ─── Speciality Names ───
    if (Array.isArray(obj.speciality)) {
      obj.speciality = obj.speciality.map((spec) => ({
        ...spec,
        name: getLocalizedValue(spec.name, preferredLang) || "",
      }));
    }

    // ─── Tags Names ───
    if (Array.isArray(obj.tags)) {
      obj.tags = obj.tags.map((tag) => ({
        ...tag,
        name: getLocalizedValue(tag.name, preferredLang) || "",
      }));
    }

    return obj;
  });

  // ─── Response ───
  res.status(200).json({
    status: true,
    totalResult: flattenedAstrologers.length,
    message: "Astrologers fetched successfully",
    data: flattenedAstrologers,
    usedLanguage: preferredLang,
  });
});


exports.getAstrologer = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const astrologer = await Astrologer.findById(req.params.id)
    .populate("speciality")
    .populate("tags") // 👈 optional: localize tags too
    .populate("cities"); // 👈 populate cities

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  const obj = astrologer.toObject();
  const preferredLang = lang || "en";

  // ─── Flatten main translatable fields ───
  obj.name = getLocalizedValue(astrologer.name, preferredLang) || "";
  obj.displayName =
    getLocalizedValue(astrologer.displayName, preferredLang) || "";
  obj.about = getLocalizedValue(astrologer.about, preferredLang) || "";
  obj.qualification =
    getLocalizedValue(astrologer.qualification, preferredLang) || "";
  obj.state = getLocalizedValue(astrologer.state, preferredLang) || "";
  obj.address = getLocalizedValue(astrologer.address, preferredLang) || "";
  obj.gender = getLocalizedValue(astrologer.gender, preferredLang) || "";

  // `city` (Map) is commented out in schema — keep it safe:
  obj.city = getLocalizedValue(astrologer.city, preferredLang) || "";

  // ─── Spoken languages ───
  obj.language =
    astrologer.language?.get(preferredLang) ||
    astrologer.language?.get("en") ||
    [];

  // ─── Localize speciality ───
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

  // ─── Localize tags (optional, same pattern) ───
  if (obj.tags && Array.isArray(obj.tags)) {
    obj.tags = obj.tags.map((tag) => {
      const tagObj = tag.toObject ? tag.toObject() : tag;
      tagObj.name =
        getLocalizedValue(tag.name, preferredLang) ||
        tag.name?.get("en") ||
        tag.name ||
        "";
      return tagObj;
    });
  }

  // ─── Localize cities (populated refs) ───
  if (obj.cities && Array.isArray(obj.cities)) {
    obj.cities = obj.cities.map((city) => {
      const cityObj = city.toObject ? city.toObject() : city;
      cityObj.name =
        getLocalizedValue(city.name, preferredLang) ||
        city.name?.get("en") ||
        city.name ||
        "";
      return cityObj;
    });
  }

  res.status(200).json({
    status: true,
    message: "Astrologer fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

exports.deleteAstrologer = catchAsync(async (req, res, next) => {
  const astrologer = await Astrologer.findById(req.params.id);

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  astrologer.isDeleted = true;
  await astrologer.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Astrologer deleted successfully",
    data: null,
  });
});

exports.restoreAstrologer = catchAsync(async (req, res, next) => {
  // ⚠️ findById won't find soft-deleted docs if you add a global
  // isDeleted:false filter elsewhere — but with a plain findById it will.
  const astrologer = await Astrologer.findById(req.params.id);

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  if (!astrologer.isDeleted) {
    return next(new AppError("Astrologer is not deleted", 400));
  }

  astrologer.isDeleted = false;
  await astrologer.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Astrologer restored successfully",
    data: {
      astrologer,
    },
  });
});
