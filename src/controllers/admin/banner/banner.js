const Banner = require("../../../models/banner");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const pagination = require("../../../utils/pagination");

exports.getAllBanners = catchAsync(async (req, res) => {
  const { search, status, page: currentPage, limit: currentLimit } = req.query;

  let query = { status: status !== undefined ? status === "true" : true };

  if (search) {
    query.title = { $regex: search, $options: "i" };
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Banner,
    null,
    query,
  );

  const banners = await Banner.find(query)
    .sort({ priority: 1, createdAt: -1 }) // most common sort pattern
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    message: "Banners fetched successfully",
    data: banners,
  });
});

exports.getBanner = catchAsync(async (req, res, next) => {
  const banner = await Banner.findById(req.params.id);

  if (!banner) {
    return next(new AppError("Banner not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Banner fetched successfully",
    data: banner,
  });
});

exports.updateBanner = catchAsync(async (req, res, next) => {
  const {
    title,
    priority,
    platform,
    redirectPage,
    redirectId,
    status,
    bannerType,
  } = req.body;

  const banner = await Banner.findById(req.params.id);
  if (!banner) {
    return next(new AppError("Banner not found", 404));
  }

  const updateData = {};

  if (title !== undefined) updateData.title = title;
  if (priority !== undefined) updateData.priority = Number(priority);
  if (platform !== undefined) updateData.platform = platform;
  if (redirectPage !== undefined) updateData.redirectPage = redirectPage;
  if (redirectId !== undefined) updateData.redirectId = redirectId;
  if (bannerType) updateData.bannerType = bannerType;
  if (status !== undefined)
    updateData.status = status === "true" || status === true;

  let newImagePath = null;

  try {
    // Handle new image upload
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const imageUrl = req.uploadedFiles.image[0].cdnUrl;
      updateData.image = imageUrl;
      newImagePath = imageUrl;

      // Delete old image if exists
      if (banner.image) {
        await deleteOldFiles(banner.image).catch((err) =>
          console.error("Failed to delete old image:", err),
        );
      }
    }

    const updatedBanner = await Banner.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true },
    );

    res.status(200).json({
      status: true,
      message: "Banner updated successfully",
      data: updatedBanner,
    });
  } catch (error) {
    if (newImagePath) {
      await deleteOldFiles(newImagePath).catch((err) =>
        console.error("Failed to delete new uploaded image:", err),
      );
    }
    return next(error);
  }
});

exports.deleteBanner = catchAsync(async (req, res, next) => {
  const banner = await Banner.findById(req.params.id);

  if (!banner) {
    return next(new AppError("Banner not found", 404));
  }

  // Clean up image
  if (banner.image) {
    await deleteOldFiles(banner.image).catch((err) =>
      console.error("Failed to delete banner image:", err),
    );
  }

  await Banner.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Banner deleted successfully",
    data: null,
  });
});

exports.createBanner = catchAsync(async (req, res, next) => {
  const {
    title = "",
    priority = 1,
    platform = "both",
    redirectPage = "none",
    redirectId = "",
    status = true,
    bannerType
  } = req.body;

  const bannerData = {
    title,
    priority: Number(priority),
    platform,
    redirectPage,
    redirectId,
    status: status === "true" || status === true,
    bannerType: bannerType || "platform",
  };

  let imagePath = null;

  try {
    // Handle image upload (assuming your middleware sets req.uploadedFiles)
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      const imageUrl = req.uploadedFiles.image[0].cdnUrl;
      bannerData.image = imageUrl;
      imagePath = imageUrl;
    }

    const newBanner = await Banner.create(bannerData);

    res.status(201).json({
      status: true,
      message: "Banner created successfully",
      data: newBanner,
    });
  } catch (error) {
    if (imagePath) {
      await deleteOldFiles(imagePath).catch((err) =>
        console.error("Failed to delete uploaded image:", err),
      );
    }
    return next(error);
  }
});
