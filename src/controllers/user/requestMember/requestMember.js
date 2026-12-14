const RequestMember = require("../../../models/requestMember");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");

exports.createRequestMember = catchAsync(async (req, res, next) => {
  const {
    name,
    gender,
    dob,
    birthTime,
    placeOfBirth,
    latitude,
    longitude,
    lang,
  } = req.body;

  const userId = req.user._id;

  // Language priority:
  // 1. Request body
  // 2. Logged-in user preferredLanguage
  // 3. Default "en"
  const language = lang || req.user?.preferredLanguage || "en";

  // Validate required fields
  if (!name || !gender) {
    return next(new AppError("Name and gender are required", 400));
  }

  // Validate gender enum
  if (!["male", "female", "other"].includes(gender)) {
    return next(new AppError("Gender must be male, female, or other", 400));
  }

  // Duplicate check
  if (name && dob) {
    const existingMember = await RequestMember.findOne({
      [`name.${language}`]: { $regex: `^${name}$`, $options: "i" },
      user: userId,
      dob,
    });

    if (existingMember) {
      return next(
        new AppError(
          "A member with this name and date of birth already exists for this user",
          400
        )
      );
    }
  }

  // Prepare multilingual fields
  const requestMemberData = {
    name: { [language]: name },
    gender,
    user: userId,
    dob,
    birthTime,
    latitude,
    longitude,
    placeOfBirth: placeOfBirth ? { [language]: placeOfBirth } : {},
  };

  const newRequestMember = await RequestMember.create(requestMemberData);

  await newRequestMember.populate("user", "name profileImage");

  // Helper for localization
  const getLocalizedValue = (field, lang, fallback = "en") => {
    if (!field) return "";

    if (field instanceof Map) {
      return field.get(lang) || field.get(fallback) || "";
    }

    if (typeof field === "object") {
      return field[lang] || field[fallback] || "";
    }

    return field;
  };

  const transformed = newRequestMember.toObject();

  // Localize response fields
  transformed.name = getLocalizedValue(newRequestMember.name, language);
  transformed.placeOfBirth = getLocalizedValue(
    newRequestMember.placeOfBirth,
    language
  );

  if (transformed.user && newRequestMember.user?.name) {
    transformed.user.name = getLocalizedValue(
      newRequestMember.user.name,
      language
    );
  }

  res.status(201).json({
    status: true,
    message: "Request member created successfully",
    data: transformed,
  });
});

exports.getAllRequestMembers = catchAsync(async (req, res, next) => {
  const { search, page: currentPage, limit: currentLimit } = req.query;
  const userId = req.user._id;

  // Get user language
  const userDoc = await User.findById(userId);
  if (!userDoc) {
    return next(new AppError("User not found", 404));
  }

  const lang = userDoc.preferredLanguage || "en";

  let query = { user: userId };

  // Search query for multilingual fields
  if (search) {
    query.$or = [
      { [`name.${lang}`]: { $regex: search, $options: "i" } },
      { gender: { $regex: search, $options: "i" } },
      { dob: { $regex: search, $options: "i" } },
      { birthTime: { $regex: search, $options: "i" } },
      { [`placeOfBirth.${lang}`]: { $regex: search, $options: "i" } },
    ];
  }

  const { limit, skip } = await pagination(
    currentPage,
    currentLimit,
    RequestMember,
    null,
    query
  );

  const requestMembers = await RequestMember.find(query)
    .populate("user", "name profileImage")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // Helper for localization
  const getLocalizedValue = (mapField, lang, fallback = "en") => {
    if (!mapField || !(mapField instanceof Map)) return "";
    return mapField.get(lang) || mapField.get(fallback) || "";
  };

  // Transform response
  const transformedMembers = requestMembers.map((member) => {
    const obj = member.toObject();

    obj.name = getLocalizedValue(member.name, lang);
    obj.placeOfBirth = getLocalizedValue(member.placeOfBirth, lang);

    if (obj.user && member.user?.name) {
      obj.user.name = getLocalizedValue(member.user.name, lang);
    }

    return obj;
  });

  const totalResult = await RequestMember.countDocuments(query);

  res.status(200).json({
    status: true,
    totalResult,
    totalPage: Math.ceil(totalResult / limit),
    message: "Request members fetched successfully",
    data: transformedMembers,
  });
});

exports.getRequestMember = catchAsync(async (req, res, next) => {
  const requestMember = await RequestMember.findById(req.params.id).populate(
    "user",
    "name profileImage"
  );

  if (!requestMember) {
    return next(new AppError("Request member not found", 404));
  }

  // Get user language
  const userDoc = await User.findById(req.user._id);
  if (!userDoc) {
    return next(new AppError("User not found", 404));
  }

  const lang = userDoc.preferredLanguage || "en";

  // Helper function
  const getLocalizedValue = (mapField, lang, fallback = "en") => {
    if (!mapField || !(mapField instanceof Map)) return "";
    return mapField.get(lang) || mapField.get(fallback) || "";
  };

  const transformed = requestMember.toObject();

  // Localize fields
  transformed.name = getLocalizedValue(requestMember.name, lang);
  transformed.placeOfBirth = getLocalizedValue(
    requestMember.placeOfBirth,
    lang
  );

  // Localize user name
  if (transformed.user && requestMember.user?.name) {
    transformed.user.name = getLocalizedValue(requestMember.user.name, lang);
  }

  res.status(200).json({
    status: true,
    message: "Request member fetched successfully",
    data: transformed,
  });
});


exports.updateRequestMember = catchAsync(async (req, res, next) => {
  const { name, gender, dob, birthTime, placeOfBirth, latitude, longitude, lang } =
    req.body;

  const userId = req.user._id;
  const language = lang || req.user?.preferredLanguage || "en";


  const requestMember = await RequestMember.findById(req.params.id);
  if (!requestMember) {
    return next(new AppError("Request member not found", 404));
  }

  // Validate gender
  if (gender && !["male", "female", "other"].includes(gender)) {
    return next(new AppError("Gender must be male, female, or other", 400));
  }

  // Duplicate check
  if (name || dob) {
    const checkName =
      name ||
      (requestMember.name instanceof Map
        ? requestMember.name.get(language)
        : requestMember.name?.[language]);

    const checkDob = dob || requestMember.dob;

    const existingMember = await RequestMember.findOne({
      [`name.${language}`]: { $regex: `^${checkName}$`, $options: "i" },
      user: userId,
      dob: checkDob,
      _id: { $ne: req.params.id },
    });

    if (existingMember) {
      return next(
        new AppError(
          "A member with this name and date of birth already exists for this user",
          400
        )
      );
    }
  }

  const updateData = {};

  // Multilingual fields
  if (name) updateData[`name.${language}`] = name;
  if (placeOfBirth) updateData[`placeOfBirth.${language}`] = placeOfBirth;

  // Normal fields
  if (latitude) updateData.latitude = latitude;
  if (longitude) updateData.longitude = longitude;
  if (gender) updateData.gender = gender;
  if (dob) updateData.dob = dob;
  if (birthTime) updateData.birthTime = birthTime;

  const updatedRequestMember = await RequestMember.findByIdAndUpdate(
    req.params.id,
    { $set: updateData },
    { new: true, runValidators: true }
  ).populate("user", "name profileImage");

  const getLocalizedValue = (field, lang, fallback = "en") => {
    if (!field) return "";

    if (field instanceof Map) {
      return field.get(lang) || field.get(fallback) || "";
    }

    if (typeof field === "object") {
      return field[lang] || field[fallback] || "";
    }

    return field;
  };

  const transformed = updatedRequestMember.toObject();

  transformed.name = getLocalizedValue(updatedRequestMember.name, language);
  transformed.placeOfBirth = getLocalizedValue(
    updatedRequestMember.placeOfBirth,
    language
  );

  if (transformed.user && updatedRequestMember.user?.name) {
    transformed.user.name = getLocalizedValue(
      updatedRequestMember.user.name,
      language
    );
  }

  res.status(200).json({
    status: true,
    message: "Request member updated successfully",
    data: transformed,
  });
});

exports.deleteRequestMember = catchAsync(async (req, res, next) => {
  const requestMember = await RequestMember.findById(req.params.id);

  if (!requestMember) {
    return next(new AppError("Request member not found", 404));
  }

  await RequestMember.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Request member deleted successfully",
    data: null,
  });
});
