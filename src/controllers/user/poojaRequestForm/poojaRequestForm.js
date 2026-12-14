const PoojaRequestForm = require("../../../models/poojaRequestForm");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");

// ====================== CREATE POOJA REQUEST FORM ======================
exports.createPoojaRequestForm = catchAsync(async (req, res, next) => {
  const {
    fullName,
    gotra,
    dateOfBirth,
    timeOfBirth,
    placeOfBirth,
    gender,
    motherName,
    fatherName,
    address,
    latitude,
    longitude,
  } = req.body;

  const userId = req.user._id;

  const requestData = {
    user: userId,
  };

  if (fullName !== undefined) requestData.fullName = String(fullName).trim();
  if (gotra !== undefined) requestData.gotra = String(gotra).trim();
  if (dateOfBirth) requestData.dateOfBirth = new Date(dateOfBirth);
  if (timeOfBirth !== undefined)
    requestData.timeOfBirth = String(timeOfBirth).trim();
  if (placeOfBirth !== undefined)
    requestData.placeOfBirth = String(placeOfBirth).trim();
  if (gender !== undefined) requestData.gender = gender;
  if (motherName !== undefined)
    requestData.motherName = String(motherName).trim();
  if (fatherName !== undefined)
    requestData.fatherName = String(fatherName).trim();
  if (address !== undefined) requestData.address = String(address).trim();
  if (latitude !== undefined) requestData.latitude = String(latitude).trim();
  if (longitude !== undefined) requestData.longitude = String(longitude).trim();

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.images?.length) {
      requestData.images = req.uploadedFiles.images.map((file) => file.cdnUrl);
      cleanupPaths.images = [...requestData.images];
    }

    const newRequest = await PoojaRequestForm.create(requestData);

    res.status(201).json({
      status: true,
      message: "Pooja request form submitted successfully",
      data: newRequest,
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

// ====================== UPDATE POOJA REQUEST FORM ======================
exports.updatePoojaRequestForm = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const request = await PoojaRequestForm.findById(req.params.id);

  if (!request) return next(new AppError("Pooja request not found", 404));

  if (request.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized access", 403));
  }

  const {
    fullName,
    gotra,
    dateOfBirth,
    timeOfBirth,
    placeOfBirth,
    gender,
    motherName,
    fatherName,
    address,
    latitude,
    longitude,
  } = req.body;

  if (fullName !== undefined) request.fullName = String(fullName).trim();
  if (gotra !== undefined) request.gotra = String(gotra).trim();
  if (dateOfBirth) request.dateOfBirth = new Date(dateOfBirth);
  if (timeOfBirth !== undefined)
    request.timeOfBirth = String(timeOfBirth).trim();
  if (placeOfBirth !== undefined)
    request.placeOfBirth = String(placeOfBirth).trim();
  if (gender !== undefined) request.gender = gender;
  if (motherName !== undefined) request.motherName = String(motherName).trim();
  if (fatherName !== undefined) request.fatherName = String(fatherName).trim();
  if (address !== undefined) request.address = String(address).trim();
  if (latitude !== undefined) request.latitude = String(latitude).trim();
  if (longitude !== undefined) request.longitude = String(longitude).trim();

  const oldImages = [];

  try {
    // New images → append (or replace if you prefer)
    if (req.uploadedFiles?.images?.length) {
      const newImages = req.uploadedFiles.images.map((file) => file.cdnUrl);
      request.images = [...(request.images || []), ...newImages];
    }

    request.updatedAt = Date.now();
    await request.save();

    res.status(200).json({
      status: true,
      message: "Pooja request form updated successfully",
      data: request,
    });
  } catch (err) {
    return next(err);
  }
});

// ====================== GET USER'S ALL REQUESTS ======================
exports.getMyPoojaRequests = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const requests = await PoojaRequestForm.find({ user: userId }).sort({
    createdAt: -1,
  });

  res.status(200).json({
    status: true,
    message: "Pooja requests fetched successfully",
    total: requests.length,
    data: requests,
  });
});

// ====================== GET SINGLE REQUEST ======================
exports.getPoojaRequest = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const request = await PoojaRequestForm.findById(req.params.id);

  if (!request) return next(new AppError("Pooja request not found", 404));

  if (request.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized access", 403));
  }

  res.status(200).json({
    status: true,
    message: "Pooja request fetched successfully",
    data: request,
  });
});

// ====================== DELETE REQUEST ======================
exports.deletePoojaRequest = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const request = await PoojaRequestForm.findById(req.params.id);

  if (!request) return next(new AppError("Pooja request not found", 404));

  if (request.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized access", 403));
  }

  if (request.images?.length) {
    await Promise.all(
      request.images.map((img) => deleteOldFiles(img).catch(console.error)),
    );
  }

  await PoojaRequestForm.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Pooja request deleted successfully",
    data: null,
  });
});