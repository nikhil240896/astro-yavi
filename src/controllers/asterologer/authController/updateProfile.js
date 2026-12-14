const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const Astrologer = require("../../../models/asteroLogerSchema");
const CommissionHistory = require("../../../models/commissionHistory"); // path apne folder ke hisaab se adjust kar lena
// const deleteOldFiles = require("../../../utils/deleteOldFiles");
const generateReferralCode = require("../../../utils/generateReferralCode");
const ConsultPriceRequest = require("../../../models/consultPriceRequest");

// Helper function - get localized value with fallback
const getLocalizedValue = (mapField, lang, fallback = "en") => {
  if (!mapField || !(mapField instanceof Map)) return "";
  return mapField.get(lang) || mapField.get(fallback) || "";
};

exports.updateProfile = catchAsync(async (req, res, next) => {
  const {
    name,
    displayName,
    email,
    pincode,
    timeBasedPricing,
    city,
    mobile,
    otherPlatformWork,
    qualification,
    status,
    isBusy,
    about,
    language,
    experience,
    speciality,
    tags,
    cities,
    commission,
    pricing,
    consultPricing,
    services,
    isBlock,
    fcmToken,
    bankName,
    ifscCode,
    accountNumber,
    gstNumber,
    state,
    address,
    isExpert,
    isVerify,
    referralCommission,
    poojaCommission,
    giftCommission,
    gender,
    dob,
    accountType,
    preferredLanguage,
    lang,
    performPooja,
    panNumber,
    adharNumber,
    availability,
    changeType,
    changeReason,
    changePrice,
    currentPrice,
    chatMinDuration,
    voiceMinDuration,
    videoMinDuration,
    availabilityStartTime,
    availabilityEndTime,
    consultDuration,
    bufferDuration,
    accountHolderName,
    upiId,
    consultSession,
  } = req.body;

  console.log(req.body, "body astrol yai vi");
  console.log(req.uploadedFiles, "fielse");

  const io = req.app.locals.io;

  const astrologer = await Astrologer.findById(req.user._id);
  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  // ─── Unique checks ───
  if (email && email !== astrologer.email) {
    const existingEmail = await Astrologer.findOne({
      email: { $regex: `^${email}$`, $options: "i" },
      _id: { $ne: req.user._id },
    });
    if (existingEmail) {
      console.log("Email already exists:", email);
      return next(new AppError("Email must be unique", 400));
    }
  }

  if (mobile && mobile !== astrologer.mobile) {
    console.log("Checking mobile uniqueness for:", mobile);
    const existingMobile = await Astrologer.findOne({
      mobile,
      _id: { $ne: req.user._id },
    });
    if (existingMobile) {
      return next(new AppError("Mobile number must be unique", 400));
    }
  }

  const updateData = { firstUser: false };

  // ─── Decide target language for translatable fields ───
  const targetLang = lang || astrologer.preferredLanguage || "en";

  if (
    changeType !== undefined &&
    changePrice !== undefined &&
    currentPrice !== undefined
  ) {
    await ConsultPriceRequest.create({
      astrologer: req.user._id,
      changeType,
      changeReason: changeReason || "",
      changePrice: Number(changePrice),
      currentPrice: Number(currentPrice),
      status: "Pending",
    });
  }

  // Optional: restrict to known languages
  const validLanguages = ["en", "hi", "pa", "bn", "ta", "te", "gu", "mr"];
  if (!validLanguages.includes(targetLang)) {
    console.log(`Invalid language code: ${targetLang}`);
    return next(
      new AppError(
        `Invalid language code. Allowed: ${validLanguages.join(", ")}`,
        400,
      ),
    );
  }

  // ─── Translatable fields ───
  if (name !== undefined) {
    const nameMap =
      astrologer.name instanceof Map ? new Map(astrologer.name) : new Map();
    nameMap.set(targetLang, name.trim());
    updateData.name = nameMap;
  }

  if (displayName !== undefined) {
    const displayNameMap =
      astrologer.displayName instanceof Map
        ? new Map(astrologer.displayName)
        : new Map();
    displayNameMap.set(targetLang, displayName.trim());
    updateData.displayName = displayNameMap;
  }

  if (about !== undefined) {
    const aboutMap =
      astrologer.about instanceof Map ? new Map(astrologer.about) : new Map();
    aboutMap.set(targetLang, about.trim());
    updateData.about = aboutMap;
  }

  if (qualification !== undefined) {
    const qualMap =
      astrologer.qualification instanceof Map
        ? new Map(astrologer.qualification)
        : new Map();
    qualMap.set(targetLang, qualification.trim());
    updateData.qualification = qualMap;
  }

  if (city !== undefined) {
    const cityMap =
      astrologer.city instanceof Map ? new Map(astrologer.city) : new Map();
    cityMap.set(targetLang, city.trim());
    updateData.city = cityMap;
  }

  if (state !== undefined) {
    const stateMap =
      astrologer.state instanceof Map ? new Map(astrologer.state) : new Map();
    stateMap.set(targetLang, state.trim());
    updateData.state = stateMap;
  }

  if (address !== undefined) {
    const addrMap =
      astrologer.address instanceof Map
        ? new Map(astrologer.address)
        : new Map();
    addrMap.set(targetLang, address.trim());
    updateData.address = addrMap;
  }

  if (gender !== undefined) {
    const genderMap =
      astrologer.gender instanceof Map ? new Map(astrologer.gender) : new Map();
    genderMap.set(targetLang, gender.trim());
    updateData.gender = genderMap;
  }

  if (language !== undefined) {
    const langArray = Array.isArray(language) ? language : JSON.parse(language);
    const langMap =
      astrologer.language instanceof Map
        ? new Map(astrologer.language)
        : new Map();
    langMap.set(targetLang, langArray);
    updateData.language = langMap;
  }

  // Allow changing preferred language
  if (preferredLanguage && validLanguages.includes(preferredLanguage)) {
    updateData.preferredLanguage = preferredLanguage;
  }

  // ─── Non-translatable fields ───
  if (accountType !== undefined) updateData.accountType = accountType;
  if (upiId !== undefined) updateData.upiId = upiId;
  if (performPooja !== undefined)
    updateData.performPooja = Boolean(performPooja);
  if (consultSession !== undefined) {
    console.log(consultSession, "consultaion");
    updateData.consultSession = consultSession;
  }
  if (accountHolderName !== undefined)
    updateData.accountHolderName = accountHolderName;
  if (dob !== undefined) updateData.dob = new Date(dob);
  if (email !== undefined) updateData.email = email.trim().toLowerCase();
  if (pincode !== undefined) updateData.pincode = Number(pincode);
  if (mobile !== undefined) updateData.mobile = mobile;
  if (experience !== undefined) updateData.experience = Number(experience);
  if (chatMinDuration !== undefined)
    updateData.chatMinDuration = Number(chatMinDuration);
  if (voiceMinDuration !== undefined)
    updateData.voiceMinDuration = Number(voiceMinDuration);
  if (videoMinDuration !== undefined)
    updateData.videoMinDuration = Number(videoMinDuration);
  if (availabilityStartTime !== undefined)
    updateData.availabilityStartTime = availabilityStartTime;
  if (availabilityEndTime !== undefined)
    updateData.availabilityEndTime = availabilityEndTime;
  if (consultDuration !== undefined)
    updateData.consultDuration = Number(consultDuration);
  if (bufferDuration !== undefined)
    updateData.bufferDuration = Number(bufferDuration);

  if (panNumber !== undefined) updateData.panNumber = panNumber;
  if (adharNumber !== undefined) updateData.adharNumber = adharNumber;
  if (otherPlatformWork !== undefined)
    updateData.otherPlatformWork = Boolean(otherPlatformWork);
  if (status !== undefined) {
    io.emit("astrologerStatus", {
      astrologerId: req.user._id,
      status: status,
      isBusy: isBusy,
    });
    updateData.status = status;
  }
  if (isBusy !== undefined) updateData.isBusy = isBusy;
  if (experience !== undefined) updateData.experience = Number(experience);
  if (speciality !== undefined)
    updateData.speciality = speciality ? JSON.parse(speciality) : [];
  if (tags !== undefined) updateData.tags = tags ? JSON.parse(tags) : [];
  if (cities !== undefined)
    updateData.cities = cities ? JSON.parse(cities) : [];
  // if (commission !== undefined) updateData.commission = Number(commission);
  if (commission !== undefined) {
    const newCommission = Number(commission);

    const lastHistory = await CommissionHistory.findOne({
      astrologer: req.user._id,
      commissionType: "normal",
    }).sort({ createdAt: -1 });

    if (!lastHistory || lastHistory.commission !== newCommission) {
      await CommissionHistory.create({
        astrologer: req.user._id,
        commissionType: "normal",
        commission: newCommission,
      });
    }
  }

  if (pricing !== undefined)
    updateData.pricing = pricing ? JSON.parse(pricing) : undefined;
  if (consultPricing !== undefined)
    updateData.consultPricing = consultPricing
      ? JSON.parse(consultPricing)
      : undefined;

  if (timeBasedPricing !== undefined) {
    let parsedTimeBasedPricing;
    try {
      parsedTimeBasedPricing =
        typeof timeBasedPricing === "string"
          ? JSON.parse(timeBasedPricing)
          : timeBasedPricing;
    } catch (err) {
      return next(new AppError("Invalid timeBasedPricing format", 400));
    }

    // Validate structure: each key must be an array of { startTime, endTime, price }
    const allowedKeys = [
      "chat",
      "chatFix",
      "voice",
      "voiceFix",
      "video",
      "videoFix",
    ];
    const isValid =
      parsedTimeBasedPricing &&
      typeof parsedTimeBasedPricing === "object" &&
      !Array.isArray(parsedTimeBasedPricing) &&
      Object.keys(parsedTimeBasedPricing).every((key) =>
        allowedKeys.includes(key),
      ) &&
      Object.values(parsedTimeBasedPricing).every(
        (slots) =>
          Array.isArray(slots) &&
          slots.every(
            (s) =>
              s &&
              typeof s.startTime === "string" &&
              typeof s.endTime === "string" &&
              typeof s.price === "number",
          ),
      );

    if (!isValid) {
      return next(new AppError("Invalid timeBasedPricing structure", 400));
    }

    updateData.timeBasedPricing = parsedTimeBasedPricing;
  }
  if (services !== undefined)
    updateData.services = services ? JSON.parse(services) : undefined;
  if (isBlock !== undefined) updateData.isBlock = Boolean(isBlock);
  if (fcmToken !== undefined) updateData.fcmToken = fcmToken;
  if (bankName !== undefined) updateData.bankName = bankName;
  if (ifscCode !== undefined) updateData.ifscCode = ifscCode;
  if (accountNumber !== undefined) updateData.accountNumber = accountNumber;
  if (availability !== undefined) updateData.availability = availability;
  if (gstNumber !== undefined) updateData.gstNumber = gstNumber;
  if (isExpert !== undefined) updateData.isExpert = Boolean(isExpert);
  if (isVerify !== undefined) updateData.isVerify = Boolean(isVerify);
  // if (referralCommission !== undefined)
  //   updateData.referralCommission = Number(referralCommission);

  if (referralCommission !== undefined) {
    const newReferralCommission = Number(referralCommission);

    const lastReferralHistory = await CommissionHistory.findOne({
      astrologer: req.user._id,
      commissionType: "referral",
    }).sort({ createdAt: -1 });

    if (!lastReferralHistory || lastReferralHistory.commission !== newReferralCommission) {
      await CommissionHistory.create({
        astrologer: req.user._id,
        commissionType: "referral",
        commission: newReferralCommission,
      });
    }
  }

  // if (poojaCommission !== undefined)
  //   updateData.poojaCommission = Number(poojaCommission);

  if (poojaCommission !== undefined) {
    const newPoojaCommission = Number(poojaCommission);

    const lastPoojaHistory = await CommissionHistory.findOne({
      astrologer: req.user._id,
      commissionType: "pooja",
    }).sort({ createdAt: -1 });

    if (!lastPoojaHistory || lastPoojaHistory.commission !== newPoojaCommission) {
      await CommissionHistory.create({
        astrologer: req.user._id,
        commissionType: "pooja",
        commission: newPoojaCommission,
      });
    }
  }

  if (giftCommission !== undefined) {
    const newGiftCommission = Number(giftCommission);

    const lastGiftHistory = await CommissionHistory.findOne({
      astrologer: req.user._id,
      commissionType: "giftCard",
    }).sort({ createdAt: -1 });

    if (!lastGiftHistory || lastGiftHistory.commission !== newGiftCommission) {
      await CommissionHistory.create({
        astrologer: req.user._id,
        commissionType: "giftCard",
        commission: newGiftCommission,
      });
    }
  }

  let imagePaths = {};
  let oldImagePaths = {};

  try {
    // ─── Image handling ───
    if (req.uploadedFiles) {
      if (req.uploadedFiles.profileImage) {
        updateData.profileImage = req.uploadedFiles.profileImage[0].cdnUrl;
        imagePaths.profileImage = updateData.profileImage;
        if (astrologer.profileImage)
          oldImagePaths.profileImage = astrologer.profileImage;
      }
      if (req.uploadedFiles.adharFrontImage) {
        updateData.adharFrontImage =
          req.uploadedFiles.adharFrontImage[0].cdnUrl;
        imagePaths.adharFrontImage = updateData.adharFrontImage;
        if (astrologer.adharFrontImage)
          oldImagePaths.adharFrontImage = astrologer.adharFrontImage;
      }
      if (req.uploadedFiles.adharBackImage) {
        updateData.adharBackImage = req.uploadedFiles.adharBackImage[0].cdnUrl;
        imagePaths.adharBackImage = updateData.adharBackImage;
        if (astrologer.adharBackImage)
          oldImagePaths.adharBackImage = astrologer.adharBackImage;
      }
      if (req.uploadedFiles.panImage) {
        updateData.panImage = req.uploadedFiles.panImage[0].cdnUrl;
        imagePaths.panImage = updateData.panImage;
        if (astrologer.panImage) oldImagePaths.panImage = astrologer.panImage;
      }
      if (req.uploadedFiles.bankPassbookImage) {
        updateData.bankPassbookImage =
          req.uploadedFiles.bankPassbookImage[0].cdnUrl;
        imagePaths.bankPassbookImage = updateData.bankPassbookImage;
        if (astrologer.bankPassbookImage)
          oldImagePaths.bankPassbookImage = astrologer.bankPassbookImage;
      }
      if (req.uploadedFiles.cancelChecqueImage) {
        updateData.cancelChecqueImage =
          req.uploadedFiles.cancelChecqueImage[0].cdnUrl;
        imagePaths.cancelChecqueImage = updateData.cancelChecqueImage;
        if (astrologer.cancelChecqueImage)
          oldImagePaths.cancelChecqueImage = astrologer.cancelChecqueImage;
      }
      if (req.uploadedFiles.gallery) {
        updateData.gallery = req.uploadedFiles.gallery.map(
          (file) => file.cdnUrl,
        );
        imagePaths.gallery = updateData.gallery;
        if (astrologer.gallery && astrologer.gallery.length > 0) {
          oldImagePaths.gallery = astrologer.gallery;
        }
      }
      // ─── Achievement images (same as gallery) ───
      if (req.uploadedFiles.achivmentImage) {
        updateData.achivmentImage = req.uploadedFiles.achivmentImage.map(
          (file) => file.cdnUrl,
        );
        imagePaths.achivmentImage = updateData.achivmentImage;
        if (astrologer.achivmentImage && astrologer.achivmentImage.length > 0) {
          oldImagePaths.achivmentImage = astrologer.achivmentImage;
        }
      }
    }

    // Referral code
    if (!astrologer.referralCode && name) {
      updateData.referralCode = await generateReferralCode(name);
    }

    updateData.panVerified = true;
    updateData.aadhaarVerified = true;

    // ─── Perform update ───
    const updatedAstrologer = await Astrologer.findByIdAndUpdate(
      req.user._id,
      updateData,
      { new: true, runValidators: true },
    )
      .populate("speciality")
      .populate("tags")
      .populate("cities");

    // Delete old images
    await Promise.all(
      Object.values(oldImagePaths).flat(),
      // .map((path) =>
      //   deleteOldFiles(path).catch((err) =>
      //     console.error(`Failed to delete old image ${path}:`, err),
      //   ),
      // ),
    );

    // ─── Transform response (flatten translatable fields) ───
    const responseLang = updatedAstrologer.preferredLanguage || "en";

    const transformed = updatedAstrologer.toObject();

    transformed.name = getLocalizedValue(updatedAstrologer.name, responseLang);
    transformed.about = getLocalizedValue(
      updatedAstrologer.about,
      responseLang,
    );
    transformed.qualification = getLocalizedValue(
      updatedAstrologer.qualification,
      responseLang,
    );
    transformed.city = getLocalizedValue(updatedAstrologer.city, responseLang);
    transformed.state = getLocalizedValue(
      updatedAstrologer.state,
      responseLang,
    );
    transformed.address = getLocalizedValue(
      updatedAstrologer.address,
      responseLang,
    );
    transformed.gender =
      getLocalizedValue(updatedAstrologer.gender, responseLang) || "";

    // Spoken languages array
    transformed.language =
      updatedAstrologer.language?.get(responseLang) ||
      updatedAstrologer.language?.get("en") ||
      [];

    // Speciality names (flatten)
    if (transformed.speciality && Array.isArray(transformed.speciality)) {
      transformed.speciality = transformed.speciality.map((spec) => ({
        ...spec,
        name:
          getLocalizedValue(spec.name, responseLang) ||
          spec.name?.get("en") ||
          spec.name ||
          "",
      }));
    }

    if (transformed.tags && Array.isArray(transformed.tags)) {
      transformed.tags = transformed.tags.map((tag) => ({
        ...tag,
        name:
          getLocalizedValue(tag.name, responseLang) ||
          tag.name?.get("en") ||
          tag.name ||
          "",
      }));
    }

    if (transformed.cities && Array.isArray(transformed.cities)) {
      transformed.cities = transformed.cities.map((city) => ({
        ...city,
        name:
          getLocalizedValue(city.name, responseLang) ||
          city.name?.get("en") ||
          city.name ||
          "",
      }));
    }

    res.status(200).json({
      status: true,
      message: "Astrologer updated successfully",
      data: {
        astrologer: transformed,
      },
    });
  } catch (error) {
    // Cleanup new images on error
    await Promise.all(
      Object.values(imagePaths).flat(),
      // .map((path) =>
      //   deleteOldFiles(path).catch((err) =>
      //     console.error(`Failed to delete image ${path}:`, err),
      //   ),
      // ),
    );
    return next(error);
  }
});

exports.getPriceHistory = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;

  const {
    startDate,
    endDate,
    changeType,
    status,
    page = 1,
    limit = 10,
  } = req.query;

  // ─── Build filter ───
  const filter = { astrologer: astrologerId };

  // Date range filter
  if (startDate || endDate) {
    filter.createdAt = {};

    if (startDate) {
      const start = new Date(startDate);
      if (isNaN(start.getTime())) {
        console.log(`Invalid startDate format: ${startDate}`);
        return next(
          new AppError("Invalid startDate format. Use YYYY-MM-DD", 400),
        );
      }
      start.setHours(0, 0, 0, 0);
      filter.createdAt.$gte = start;
    }

    if (endDate) {
      const end = new Date(endDate);
      if (isNaN(end.getTime())) {
        console.log(`Invalid endDate format: ${endDate}`);
        return next(
          new AppError("Invalid endDate format. Use YYYY-MM-DD", 400),
        );
      }
      end.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }

  // Optional filters
  if (changeType) {
    const validTypes = ["Chat", "Call", "Video"];
    if (!validTypes.includes(changeType)) {
      console.log(`Invalid changeType: ${changeType}`);
      return next(
        new AppError(
          `Invalid changeType. Allowed: ${validTypes.join(", ")}`,
          400,
        ),
      );
    }
    filter.changeType = changeType;
  }

  if (status) {
    const validStatuses = ["Pending", "Approved", "Rejected"];
    if (!validStatuses.includes(status)) {
      console.log;
      return next(
        new AppError(
          `Invalid status. Allowed: ${validStatuses.join(", ")}`,
          400,
        ),
      );
    }
    filter.status = status;
  }

  // ─── Pagination ───
  const pageNum = Math.max(1, parseInt(page));
  const limitNum = Math.min(100, Math.max(1, parseInt(limit)));
  const skip = (pageNum - 1) * limitNum;

  // ─── Query ───
  const [requests, total] = await Promise.all([
    ConsultPriceRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    ConsultPriceRequest.countDocuments(filter),
  ]);

  res.status(200).json({
    status: true,
    message: "Price change history fetched successfully",
    data: {
      requests,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum),
        hasNextPage: pageNum < Math.ceil(total / limitNum),
        hasPrevPage: pageNum > 1,
      },
    },
  });
});

// ====================== TOGGLE ONLINE / OFFLINE ======================
exports.toggleAvailability = catchAsync(async (req, res, next) => {
  const astrologer = await Astrologer.findById(req.user._id);

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  // Pure Toggle Logic
  const newStatus = astrologer.status === "online" ? "offline" : "online";

  const updatedAstrologer = await Astrologer.findByIdAndUpdate(
    req.user._id,
    {
      status: newStatus,
      updatedAt: Date.now(),
    },
    { new: true, runValidators: true },
  );

  res.status(200).json({
    status: true,
    message: `Astrologer is now ${newStatus.toUpperCase()}`,
    data: {
      _id: updatedAstrologer._id,
      status: updatedAstrologer.status,
      isBusy: updatedAstrologer.isBusy,
      updatedAt: updatedAstrologer.updatedAt,
    },
  });
});
