const PrivacyPolicy = require("../../../models/privacyPolicy");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ===================== HELPERS =====================
const createMap = (value, lang = "en") => {
  if (!value || typeof value !== "string" || !value.trim()) return new Map();
  return new Map([[lang, value.trim()]]);
};

const updateMapField = (existing, value, lang) => {
  if (!value || typeof value !== "string" || !value.trim()) return existing;
  const map = new Map(existing || []);
  map.set(lang, value.trim());
  return map;
};

// ===================== CREATE =====================
exports.createPrivacyPolicy = catchAsync(async (req, res, next) => {
  const { privacyPolicy, type, lang = "en" } = req.body;

  if (!privacyPolicy?.trim()) {
    return next(new AppError("Privacy policy content is required", 400));
  }

  if (!["user", "astrologer"].includes(type)) {
    return next(new AppError("Invalid type", 400));
  }

  const policyData = {
    privacyPolicy: createMap(privacyPolicy, lang),
    type,
  };

  const newPolicy = await PrivacyPolicy.create(policyData);

  const flat = newPolicy.toObject();
  flat.privacyPolicy =
    getLocalizedValue(newPolicy.privacyPolicy, lang) || "";

  res.status(201).json({
    status: true,
    message: "Privacy policy created successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ===================== GET ALL =====================
// exports.getAllPrivacyPolicies = catchAsync(async (req, res) => {
//   const {
//     page: currentPage,
//     limit: currentLimit = 50,
//     type,
//     lang = "en",
//     search,
//   } = req.query;

//   let query = {};

//   if (type && ["user", "astrologer"].includes(type)) {
//     query.type = type;
//   }

//   if (search && search.trim()) {
//     const regex = { $regex: search.trim(), $options: "i" };
//     query.$or = [
//       { "privacyPolicy.en": regex },
//       { "privacyPolicy.hi": regex },
//     ];
//   }

//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     PrivacyPolicy,
//     null,
//     query
//   );

//   const policies = await PrivacyPolicy.find(query)
//     .sort({ createdAt: -1 })
//     .skip(skip)
//     .limit(limit);

//   const flattened = policies.map(policy => {
//     const obj = policy.toObject();
//     obj.privacyPolicy =
//       getLocalizedValue(policy.privacyPolicy, lang) || "";
//     return obj;
//   });

//   res.status(200).json({
//     status: true,
//     totalResult,
//     totalPage,
//     message: "Privacy policies fetched successfully",
//     data: flattened,
//     usedLanguage: lang,
//   });
// });

exports.getAllPrivacyPolicies = catchAsync(async (req, res) => {
  const { type, lang = "en", search } = req.query;

  let query = {};

  if (type && ["user", "astrologer"].includes(type)) {
    query.type = type;
  }

  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "privacyPolicy.en": regex },
      { "privacyPolicy.hi": regex },
    ];
  }

  const policies = await PrivacyPolicy.find(query)
    .sort({ createdAt: -1 });

  const flattened = policies.map(policy => {
    const obj = policy.toObject();
    obj.privacyPolicy =
      getLocalizedValue(policy.privacyPolicy, lang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Privacy policies fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ===================== GET SINGLE =====================
exports.getPrivacyPolicy = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const policy = await PrivacyPolicy.findById(req.params.id);
  if (!policy) {
    return next(new AppError("Privacy policy not found", 404));
  }

  const obj = policy.toObject();
  obj.privacyPolicy =
    getLocalizedValue(policy.privacyPolicy, lang) || "";

  res.status(200).json({
    status: true,
    message: "Privacy policy fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});

// ===================== UPDATE =====================
exports.updatePrivacyPolicy = catchAsync(async (req, res, next) => {
  const { privacyPolicy, type, lang = "en" } = req.body;

  const policy = await PrivacyPolicy.findById(req.params.id);
  if (!policy) {
    return next(new AppError("Privacy policy not found", 404));
  }

  const updateData = {};

  if (privacyPolicy !== undefined) {
    updateData.privacyPolicy = updateMapField(
      policy.privacyPolicy,
      privacyPolicy,
      lang
    );
  }

  if (type && ["user", "astrologer"].includes(type)) {
    updateData.type = type;
  }

  if (Object.keys(updateData).length === 0) {
    return res.status(200).json({
      status: true,
      message: "No changes provided",
      data: policy,
    });
  }

  const updatedPolicy = await PrivacyPolicy.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true }
  );

  const flat = updatedPolicy.toObject();
  flat.privacyPolicy =
    getLocalizedValue(updatedPolicy.privacyPolicy, lang) || "";

  res.status(200).json({
    status: true,
    message: "Privacy policy updated successfully",
    data: flat,
    usedLanguage: lang,
  });
});

// ===================== DELETE =====================
exports.deletePrivacyPolicy = catchAsync(async (req, res, next) => {
  const policy = await PrivacyPolicy.findById(req.params.id);

  if (!policy) {
    return next(new AppError("Privacy policy not found", 404));
  }

  await PrivacyPolicy.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Privacy policy deleted successfully",
    data: null,
  });
});