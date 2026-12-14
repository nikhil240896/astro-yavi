const PalmDocument = require("../../../models/palmDocument");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");

// ====================== UPLOAD PALM DOCUMENT ======================
// exports.uploadPalmDocument = catchAsync(async (req, res, next) => {
//   const { type } = req.body;
//   const userId = req.user._id;

//   // if (!req.uploadedFiles?.rightPalmImage || !req.uploadedFiles?.leftPalmImage) {
//   //   return next(
//   //     new AppError("Both right and left palm images are required", 400),
//   //   );
//   // }

//   const cleanupPaths = [];

//   try {
//     const rightPalmImage = req.uploadedFiles.rightPalmImage[0].cdnUrl;
//     const leftPalmImage = req.uploadedFiles.leftPalmImage[0].cdnUrl;

//     cleanupPaths.push(rightPalmImage, leftPalmImage);

//     const newDoc = await PalmDocument.create({
//       user: userId,
//       rightPalmImage,
//       leftPalmImage,
//     });

//     res.status(201).json({
//       status: true,
//       message: "Palm document uploaded successfully",
//       data: newDoc,
//     });
//   } catch (err) {
//     // Cleanup uploaded files if DB fails
//     await Promise.all(
//       cleanupPaths.map((p) => deleteOldFiles(p).catch(console.error)),
//     );
//     return next(err);
//   }
// });

exports.uploadPalmDocument = catchAsync(async (req, res, next) => {
  const { type } = req.body;
  const userId = req.user._id;

  const cleanupPaths = [];

  try {
    let payload = {
      user: userId,
      type: type || "palmReading",
    };

    if (type === "faceReading") {
      // Validate face image
      if (!req.uploadedFiles?.faceImage) {
        return next(new AppError("Face image is required", 400));
      }

      const faceImage = req.uploadedFiles.faceImage[0].cdnUrl;
      cleanupPaths.push(faceImage);

      payload.faceImage = faceImage;
    } else {
      // Default: palmReading
      if (
        !req.uploadedFiles?.rightPalmImage ||
        !req.uploadedFiles?.leftPalmImage
      ) {
        return next(
          new AppError("Both right and left palm images are required", 400)
        );
      }

      const rightPalmImage = req.uploadedFiles.rightPalmImage[0].cdnUrl;
      const leftPalmImage = req.uploadedFiles.leftPalmImage[0].cdnUrl;

      cleanupPaths.push(rightPalmImage, leftPalmImage);

      payload.rightPalmImage = rightPalmImage;
      payload.leftPalmImage = leftPalmImage;
    }

    const newDoc = await PalmDocument.create(payload);

    res.status(201).json({
      status: true,
      message: "Document uploaded successfully",
      data: newDoc,
    });
  } catch (err) {
    // Cleanup uploaded files if DB fails
    await Promise.all(
      cleanupPaths.map((p) => deleteOldFiles(p).catch(console.error))
    );
    return next(err);
  }
});

// ====================== GET USER DOCUMENTS ======================
exports.getMyPalmDocuments = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const docs = await PalmDocument.find({ user: userId }).sort({
    createdAt: -1,
  });

  res.status(200).json({
    status: true,
    message: "Palm documents fetched successfully",
    total: docs.length,
    data: docs,
  });
});

// ====================== GET SINGLE DOCUMENT ======================
exports.getPalmDocument = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const doc = await PalmDocument.findById(req.params.id);

  if (!doc) return next(new AppError("Palm document not found", 404));

  // Security check
  if (doc.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized access", 403));
  }

  res.status(200).json({
    status: true,
    message: "Palm document fetched successfully",
    data: doc,
  });
});

// ====================== DELETE DOCUMENT ======================
exports.deletePalmDocument = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const doc = await PalmDocument.findById(req.params.id);

  if (!doc) return next(new AppError("Palm document not found", 404));

  if (doc.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized access", 403));
  }

  // Delete images from CDN
  await Promise.all([
    deleteOldFiles(doc.rightPalmImage).catch(console.error),
    deleteOldFiles(doc.leftPalmImage).catch(console.error),
  ]);

  await PalmDocument.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Palm document deleted successfully",
    data: null,
  });
});
