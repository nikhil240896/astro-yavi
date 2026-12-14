const ReportAstrologer = require("../../../models/reportAstrologer");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");


exports.createReportAstrologer = catchAsync(async (req, res, next) => {
  const { astrologer, reason } = req.body;

  if (!astrologer || !reason) {
    return next(
      new AppError("Astrologer and reason are required", 400)
    );
  }

  let imagePath = null;

  try {
    const reportData = {
      astrologer,
      reason: reason.trim(),
    };

    // Optional image
    if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
      reportData.image = req.uploadedFiles.image[0].cdnUrl;
      imagePath = reportData.image;
    }

    const report = await ReportAstrologer.create(reportData);

    res.status(201).json({
      status: true,
      message: "Report submitted successfully",
      data: report,
    });
  } catch (err) {
    // Cleanup uploaded image if DB save fails
    if (imagePath) {
      await deleteOldFiles(imagePath).catch((e) =>
        console.error("Cleanup image failed:", e)
      );
    }

    return next(err);
  }
});