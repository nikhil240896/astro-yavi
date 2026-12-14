const { isValidObjectId } = require("mongoose");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const User = require("../../../models/user");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

exports.updateProfile = catchAsync(async (req, res, next) => {
  const {
    name,
    email,
    mobile,
    dob,
    gender,
    birthTime,
    maritalStatus,
    placeOfBirth,
    city,
    latitude,
    longitude,
    preferredLanguage,
    lang,
  } = req.body;

  const user = req.user;
  const id = user._id;

  if (!isValidObjectId(id)) {
    return next(new AppError("Invalid user ID", 400));
  }

  const updateObj = {};

  // ─── Unique field checks ───
  if (email && email !== user.email) {
    const existing = await User.findOne({ email, _id: { $ne: id } });
    if (existing) return next(new AppError("Email already in use", 400));
    updateObj.email = email.trim().toLowerCase();
  }

  if (mobile && mobile !== user.mobile) {
    const existing = await User.findOne({ mobile, _id: { $ne: id } });
    if (existing) return next(new AppError("Mobile already in use", 400));
    updateObj.mobile = mobile;
  }

  // ─── Language Handling ───
  let targetLang = lang || user.preferredLanguage || "en";
  const validLanguages = ["en", "hi", "pa", "bn", "ta", "te", "gu", "mr"];
  if (!validLanguages.includes(targetLang)) targetLang = "en";

  // ─── Translatable fields ───
  if (name) {
    const nameMap = user.name instanceof Map ? new Map(user.name) : new Map();
    nameMap.set(targetLang, name.trim());
    updateObj.name = nameMap;
  }

  if (city) {
    const cityMap = user.city instanceof Map ? new Map(user.city) : new Map();
    cityMap.set(targetLang, city.trim());
    updateObj.city = cityMap;
  }

  if (placeOfBirth) {
    const pobMap =
      user.placeOfBirth instanceof Map ? new Map(user.placeOfBirth) : new Map();
    pobMap.set(targetLang, placeOfBirth.trim());
    updateObj.placeOfBirth = pobMap;
  }

  // ─── Normal fields ───
  if (dob) updateObj.dob = new Date(dob);
  if (gender) updateObj.gender = gender;
  if (birthTime) updateObj.birthTime = birthTime;
  if (maritalStatus !== undefined) updateObj.maritalStatus = maritalStatus;
  if (latitude) updateObj.latitude = latitude;
  if (longitude) updateObj.longitude = longitude;

  if (preferredLanguage && validLanguages.includes(preferredLanguage)) {
    updateObj.preferredLanguage = preferredLanguage;
  }

  // ─── Profile Image ───
  let profileImagePath;
  try {
    if (req.uploadedFiles?.profileImage?.[0]?.cdnUrl) {
      const url = req.uploadedFiles.profileImage[0].cdnUrl;
      updateObj.profileImage = url;
      profileImagePath = url;

      if (user.profileImage) {
        await deleteOldFiles(user.profileImage).catch(console.error);
      }
    }

    // ====================== PROFILE COMPLETION LOGIC ======================
    const currentDob = updateObj.dob || user.dob;
    const currentEmail = updateObj.email || user.email;

    if (currentDob && currentEmail) {
      updateObj.isProfileComplete = true;
    }

    const updatedUser = await User.findByIdAndUpdate(id, updateObj, {
      new: true,
      runValidators: true,
    }).select("-otp -__v");

    return res.status(200).json({
      status: true,
      message: "Profile updated successfully",
      data: {
        user: transformUserForResponse(updatedUser),
      },
    });
  } catch (error) {
    if (profileImagePath) {
      await deleteOldFiles(profileImagePath).catch(console.error);
    }
    return next(error);
  }
});

// Helper – flattens translatable fields
function transformUserForResponse(user) {
  const lang = user.preferredLanguage || "en";

  return {
    ...user.toObject(),
    name: getLocalizedValue(user.name, lang),
    city: getLocalizedValue(user.city, lang),
    placeOfBirth: getLocalizedValue(user.placeOfBirth, lang),
  };
}
