const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");
const { v4: uuidv4 } = require("uuid");
const mongoose = require("mongoose");
const Transaction = require("../../../models/transaction");
const DeleteUser = require("../../../models/deleteUser");

exports.createUser = catchAsync(async (req, res, next) => {
  const {
    name,
    email,
    mobile,
    countryCode = "+91",
    dob,
    birthTime,
    gender,
    maritalStatus,
    city,
    placeOfBirth,
    latitude,
    longitude,
    preferredLanguage = "en",
    deviceId,
    deviceType = "android",
    status = true,
    lang = "en", // language for translatable fields
  } = req.body;

  // Required fields
  if (!mobile) {
    return next(new AppError("Mobile number is required", 400));
  }

  // Uniqueness checks
  const existingMobile = await User.findOne({ mobile });
  if (existingMobile) {
    return next(new AppError("Mobile number already exists", 400));
  }

  if (email) {
    const existingEmail = await User.findOne({
      email: { $regex: new RegExp(`^${email}$`, "i") },
    });
    if (existingEmail) {
      return next(new AppError("Email already exists", 400));
    }
  }

  // Helper to create Map
  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const userData = {
    name: strToMap(name),
    city: strToMap(city),
    placeOfBirth: strToMap(placeOfBirth),

    email: email ? String(email).trim().toLowerCase() : undefined,
    mobile,
    countryCode,
    dob: dob ? new Date(dob) : undefined,
    birthTime: birthTime ? String(birthTime) : undefined,
    gender,
    maritalStatus,
    latitude: latitude ? String(latitude) : undefined,
    longitude: longitude ? String(longitude) : undefined,
    preferredLanguage,
    deviceId: deviceId ? String(deviceId) : undefined,
    deviceType,
    status: Boolean(status),
    wallet: { balance: 0, lockedBalance: 0 },
  };

  let profileImagePath;

  try {
    if (req.uploadedFiles?.profileImage?.[0]?.cdnUrl) {
      userData.profileImage = req.uploadedFiles.profileImage[0].cdnUrl;
      profileImagePath = userData.profileImage;
    }

    const newUser = await User.create(userData);

    // Flatten response
    const flat = newUser.toObject();
    const responseLang = lang || "en";

    flat.name = getLocalizedValue(newUser.name, responseLang) || "";
    flat.city = getLocalizedValue(newUser.city, responseLang) || "";
    flat.placeOfBirth =
      getLocalizedValue(newUser.placeOfBirth, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "User created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    if (profileImagePath) {
      await deleteOldFiles(profileImagePath).catch((e) =>
        console.error("Cleanup failed:", e),
      );
    }
    return next(err);
  }
});

exports.getAllUsers = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    startDate,
    endDate,
    zeroBalance,
    notZeroBalance,
    status,
    gender,
    minBalance,
    maxBalance,
    lang = "en",
  } = req.query;

  let query = { isDeleted: { $ne: true } };

  // ── Search ──
  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { email: regex },
      { mobile: regex },
    ];
  }

  // ── Status (active / blocked) ──
  // status=true | false | active | inactive
  if (status !== undefined && status !== "") {
    if (status === "true" || status === true || status === "active") {
      query.status = true;
    } else if (
      status === "false" ||
      status === false ||
      status === "inactive"
    ) {
      query.status = false;
    }
  }

  // ── Gender ──
  if (gender) {
    const g = String(gender).toLowerCase();
    if (["male", "female", "other"].includes(g)) {
      query.gender = g;
    }
  }

  // ── Created at (date range) ──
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

  // ── Wallet balance ──
  if (zeroBalance === "true") {
    query["wallet.balance"] = 0;
  } else if (notZeroBalance === "true") {
    query["wallet.balance"] = { $ne: 0 };
  } else if (minBalance !== undefined || maxBalance !== undefined) {
    query["wallet.balance"] = {};
    if (minBalance !== undefined && minBalance !== "") {
      query["wallet.balance"].$gte = Number(minBalance);
    }
    if (maxBalance !== undefined && maxBalance !== "") {
      query["wallet.balance"].$lte = Number(maxBalance);
    }
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    User,
    null,
    query,
  );

  const users = await User.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = users.map((user) => {
    const obj = user.toObject();
    obj.name = getLocalizedValue(user.name, preferredLang) || "";
    obj.city = getLocalizedValue(user.city, preferredLang) || "";
    obj.placeOfBirth =
      getLocalizedValue(user.placeOfBirth, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Users fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
    filters: {
      search: search || null,
      status: status || null,
      gender: gender || null,
      startDate: startDate || null,
      endDate: endDate || null,
      zeroBalance: zeroBalance || null,
      notZeroBalance: notZeroBalance || null,
      minBalance: minBalance || null,
      maxBalance: maxBalance || null,
    },
  });
});

exports.getAllUsersExcel = catchAsync(async (req, res) => {
  const {
    search,
    startDate,
    endDate,
    zeroBalance,
    notZeroBalance,
    status,
    gender,
    minBalance,
    maxBalance,
    lang = "en",
  } = req.query;

  let query = { isDeleted: { $ne: true } };

  // ── Search ──
  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };

    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { email: regex },
      { mobile: regex },
    ];
  }

  // ── Status ──
  if (status !== undefined && status !== "") {
    if (
      status === "true" ||
      status === true ||
      status === "active"
    ) {
      query.status = true;
    } else if (
      status === "false" ||
      status === false ||
      status === "inactive"
    ) {
      query.status = false;
    }
  }

  // ── Gender ──
  if (gender) {
    const g = String(gender).toLowerCase();

    if (["male", "female", "other"].includes(g)) {
      query.gender = g;
    }
  }

  // ── Created At ──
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

  // ── Wallet Balance ──
  if (zeroBalance === "true") {
    query["wallet.balance"] = 0;
  } else if (notZeroBalance === "true") {
    query["wallet.balance"] = { $ne: 0 };
  } else if (
    minBalance !== undefined ||
    maxBalance !== undefined
  ) {
    query["wallet.balance"] = {};

    if (minBalance !== undefined && minBalance !== "") {
      query["wallet.balance"].$gte = Number(minBalance);
    }

    if (maxBalance !== undefined && maxBalance !== "") {
      query["wallet.balance"].$lte = Number(maxBalance);
    }
  }

  // ── Fetch All Users (No Pagination) ──
  const users = await User.find(query).sort({ createdAt: -1 });

  // ── Language Localization ──
  const preferredLang = lang || "en";

  const flattened = users.map((user) => {
    const obj = user.toObject();

    obj.name = getLocalizedValue(user.name, preferredLang) || "";
    obj.city = getLocalizedValue(user.city, preferredLang) || "";
    obj.placeOfBirth =
      getLocalizedValue(user.placeOfBirth, preferredLang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult: flattened.length,
    message: "Users fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
    filters: {
      search: search || null,
      status: status || null,
      gender: gender || null,
      startDate: startDate || null,
      endDate: endDate || null,
      zeroBalance: zeroBalance || null,
      notZeroBalance: notZeroBalance || null,
      minBalance: minBalance || null,
      maxBalance: maxBalance || null,
    },
  });
});

exports.getUser = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const user = await User.findById(req.params.id);

  if (!user) {
    return next(new AppError("User not found", 404));
  }

  const obj = user.toObject();
  const preferredLang = lang || "en";

  // Flatten translatable fields
  obj.name = getLocalizedValue(user.name, preferredLang) || "";
  obj.city = getLocalizedValue(user.city, preferredLang) || "";
  obj.placeOfBirth = getLocalizedValue(user.placeOfBirth, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "User fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

exports.updateUser = catchAsync(async (req, res, next) => {
  const {
    name,
    email,
    mobile,
    countryCode,
    dob,
    birthTime,
    gender,
    maritalStatus,
    city,
    placeOfBirth,
    latitude,
    longitude,
    preferredLanguage,
    deviceId,
    deviceType,
    status,
    lang = "en",
  } = req.body;

  const user = await User.findById(req.params.id);
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  // Uniqueness
  if (email && email !== user.email) {
    const dup = await User.findOne({
      email: { $regex: new RegExp(`^${email}$`, "i") },
      _id: { $ne: req.params.id },
    });
    if (dup) return next(new AppError("Email already in use", 400));
  }

  if (mobile && mobile !== user.mobile) {
    const dup = await User.findOne({
      mobile,
      _id: { $ne: req.params.id },
    });
    if (dup) return next(new AppError("Mobile already in use", 400));
  }

  const userData = {};

  // Helper to update Map field
  const updateMap = (field, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;
    if (!userData[field]) userData[field] = new Map(user[field] || []);
    userData[field].set(lang, trimmed);
  };

  updateMap("name", name);
  updateMap("city", city);
  updateMap("placeOfBirth", placeOfBirth);

  if (email !== undefined)
    userData.email = String(email).trim().toLowerCase() || undefined;
  if (mobile !== undefined) userData.mobile = String(mobile).trim();
  if (countryCode !== undefined) userData.countryCode = String(countryCode);
  if (dob !== undefined) userData.dob = new Date(dob);
  if (birthTime !== undefined) userData.birthTime = String(birthTime);
  if (gender !== undefined) userData.gender = gender;
  if (maritalStatus !== undefined) userData.maritalStatus = maritalStatus;
  if (latitude !== undefined) userData.latitude = String(latitude);
  if (longitude !== undefined) userData.longitude = String(longitude);
  if (preferredLanguage !== undefined)
    userData.preferredLanguage = preferredLanguage;
  if (deviceId !== undefined) userData.deviceId = String(deviceId);
  if (deviceType !== undefined) userData.deviceType = deviceType;
  if (status !== undefined) userData.status = status;

  let newProfileImagePath;

  try {
    if (req.uploadedFiles?.profileImage?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.profileImage[0].cdnUrl;
      userData.profileImage = newUrl;
      newProfileImagePath = newUrl;

      if (user.profileImage) {
        await deleteOldFiles(user.profileImage).catch((e) =>
          console.error("Delete old failed:", e),
        );
      }
    }

    const updatedUser = await User.findByIdAndUpdate(req.params.id, userData, {
      new: true,
      runValidators: true,
    });

    // Flatten response
    const flat = updatedUser.toObject();
    const responseLang = lang || "en";

    flat.name = getLocalizedValue(updatedUser.name, responseLang) || "";
    flat.city = getLocalizedValue(updatedUser.city, responseLang) || "";
    flat.placeOfBirth =
      getLocalizedValue(updatedUser.placeOfBirth, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "User updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    if (newProfileImagePath) {
      await deleteOldFiles(newProfileImagePath).catch((e) =>
        console.error("Rollback failed:", e),
      );
    }
    return next(err);
  }
});

exports.deleteUser = catchAsync(async (req, res, next) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    return next(new AppError("User not found", 404));
  }

  // Delete associated profile image if exists
  if (user.profileImage) {
    await deleteOldFiles(user.profileImage).catch((err) => {
      console.error("Failed to delete profile image:", err);
    });
  }

  await User.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "User deleted successfully",
    data: null,
  });
});

exports.adminManageWallet = catchAsync(async (req, res, next) => {
  const { userId, amount, type } = req.body;

  // Validate required fields
  if (!userId || !amount || !type) {
    return next(new AppError("User ID, amount, and type are required", 400));
  }

  if (!["credit", "debit"].includes(type)) {
    return next(new AppError("Type must be either 'credit' or 'debit'", 400));
  }

  if (amount <= 0) {
    return next(new AppError("Amount must be greater than 0", 400));
  }

  // Find user
  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  // Prepare transaction data
  const transactionData = {
    user: userId,
    amount,
    type: type === "credit" ? "walletRecharge" : "debt",
    description: `Wallet ${type === "credit" ? "recharge" : "debit"} By Admin`,
    status: "success", // Admin operations are considered successful immediately
    isSettled: true, // Admin operations are settled immediately
  };

  // For debit operations, generate random orderId and transactionId
  if (type === "debit") {
    transactionData.orderId = `ORD-${uuidv4().slice(0, 8)}`;
    transactionData.transactionId = `TXN-${uuidv4().slice(0, 8)}`;
  }

  // Update user wallet balance
  if (type === "credit") {
    user.wallet.balance += amount;
  } else {
    if (user.wallet.balance < amount) {
      return next(new AppError("Insufficient wallet balance for debit", 400));
    }
    user.wallet.balance -= amount;
  }

  try {
    // Create transaction and save user updates in a single transaction
    const session = await mongoose.startSession();
    session.startTransaction();

    try {
      // Create transaction
      const transaction = await Transaction.create([transactionData], {
        session,
      });

      // Save user wallet changes
      await user.save({ session });

      await session.commitTransaction();
      session.endSession();

      // Populate user in transaction for response
      await transaction[0].populate("user");

      res.status(200).json({
        status: true,
        message: `Wallet ${type} operation successful`,
        data: {
          transaction: transaction[0],
          newBalance: user.wallet.balance,
        },
      });
    } catch (error) {
      await session.abortTransaction();
      session.endSession();
      throw error;
    }
  } catch (error) {
    return next(
      new AppError(`Failed to process wallet ${type}: ${error.message}`, 500),
    );
  }
});

exports.getAllDeletedUsers = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    startDate,
    endDate,
  } = req.query;

  let query = {};

  // Search filter for name and mobile
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: "i" } },
      { mobile: { $regex: search, $options: "i" } },
    ];
  }

  // Date filter
  if (startDate || endDate) {
    query.createdAt = {};

    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0); // Set to start of day
      query.createdAt.$gte = start;
    }

    if (endDate) {
      const end = new Date(endDate);
      // If startDate and endDate are same, include whole day
      if (startDate && startDate === endDate) {
        end.setHours(23, 59, 59, 999); // Set to end of day
      } else {
        end.setHours(23, 59, 59, 999); // Set to end of day
      }
      query.createdAt.$lte = end;
    }
  }

  // Pagination (assuming pagination utility is defined)
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    DeleteUser,
    null,
    query,
  );

  const deletedUsers = await DeleteUser.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Deleted users fetched successfully",
    data: deletedUsers,
  });
});
