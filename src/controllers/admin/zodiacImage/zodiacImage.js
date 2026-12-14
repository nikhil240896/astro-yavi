const ZodiacImage = require("../../../models/zodiacImage"); // adjust path
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");

// ─── CREATE ZODIAC IMAGE ─────────────────────────────────────────────────────
exports.createZodiacImage = catchAsync(async (req, res, next) => {
  const { zodiacSign } = req.body;

  if (!zodiacSign) {
    return next(new AppError("Zodiac sign is required", 400));
  }

  if (!req.uploadedFiles?.image?.[0]?.cdnUrl) {
    return next(new AppError("Image is required", 400));
  }

  const imageUrl = req.uploadedFiles.image[0].cdnUrl;

  // Check if zodiac sign already exists
  const existing = await ZodiacImage.findOne({ zodiacSign });
  if (existing) {
    await deleteOldFiles(imageUrl).catch(() => {});
    return next(new AppError("Zodiac sign already exists", 400));
  }

  const newZodiac = await ZodiacImage.create({
    zodiacSign: String(zodiacSign).trim(),
    imageUrl,
  });

  res.status(201).json({
    status: true,
    message: "Zodiac image created successfully",
    data: newZodiac,
  });
});

// ─── GET ALL ZODIAC IMAGES ───────────────────────────────────────────────────
exports.getAllZodiacImages = catchAsync(async (req, res) => {
  const zodiacImages = await ZodiacImage.find().sort({ zodiacSign: 1 });

  res.status(200).json({
    status: true,
    message: "Zodiac images fetched successfully",
    results: zodiacImages.length,
    data: zodiacImages,
  });
});

// ─── GET SINGLE ZODIAC IMAGE ─────────────────────────────────────────────────
exports.getZodiacImage = catchAsync(async (req, res, next) => {
  const zodiac = await ZodiacImage.findById(req.params.id);

  if (!zodiac) {
    return next(new AppError("Zodiac image not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Zodiac image fetched successfully",
    data: zodiac,
  });
});

// ─── UPDATE ZODIAC IMAGE ─────────────────────────────────────────────────────
exports.updateZodiacImage = catchAsync(async (req, res, next) => {
  const { zodiacSign } = req.body;
  const zodiac = await ZodiacImage.findById(req.params.id);

  if (!zodiac) {
    return next(new AppError("Zodiac image not found", 404));
  }

  const updateData = {};

  if (zodiacSign) {
    updateData.zodiacSign = String(zodiacSign).trim();

    // Check duplicate zodiac sign
    const existing = await ZodiacImage.findOne({
      zodiacSign: updateData.zodiacSign,
      _id: { $ne: req.params.id },
    });

    if (existing) {
      return next(new AppError("Zodiac sign already exists", 400));
    }
  }

  let newImagePath = null;

  try {
    // Handle new image upload
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      newImagePath = req.uploadedFiles.image[0].cdnUrl;
      updateData.imageUrl = newImagePath;

      // Delete old image
      if (zodiac.imageUrl) {
        await deleteOldFiles(zodiac.imageUrl).catch((e) =>
          console.error("Delete old image failed:", e),
        );
      }
    }

    const updatedZodiac = await ZodiacImage.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true },
    );

    res.status(200).json({
      status: true,
      message: "Zodiac image updated successfully",
      data: updatedZodiac,
    });
  } catch (err) {
    // Rollback new uploaded file on error
    if (newImagePath) {
      await deleteOldFiles(newImagePath).catch(() => {});
    }
    return next(err);
  }
});

// ─── DELETE ZODIAC IMAGE ─────────────────────────────────────────────────────
exports.deleteZodiacImage = catchAsync(async (req, res, next) => {
  const zodiac = await ZodiacImage.findById(req.params.id);

  if (!zodiac) {
    return next(new AppError("Zodiac image not found", 404));
  }

  // Delete image file
  if (zodiac.imageUrl) {
    await deleteOldFiles(zodiac.imageUrl).catch((err) => {
      console.error("Failed to delete image:", err);
    });
  }

  await ZodiacImage.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Zodiac image deleted successfully",
    data: null,
  });
});
