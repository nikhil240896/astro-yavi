const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const Astrologer = require("../../../models/asteroLogerSchema");
const Aadhaar = require("../../../models/aadhaar");
const Pan = require("../../../models/pan");
const Bank = require("../../../models/bank");

exports.getAadhaarDetails = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;

  // Step 1: Find astrologer
  const astrologer = await Astrologer.findById(astrologerId).select("adharNumber panNumber");

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  if (!astrologer.adharNumber) {
    return next(
      new AppError("Aadhaar number not linked with this astrologer", 400)
    );
  }

  // Step 2: Find Aadhaar document
  const aadhaarDoc = await Aadhaar.findOne({
    adharNumber: astrologer.adharNumber,
  });

  // if (!aadhaarDoc) {
  //   return next(new AppError("Aadhaar details not found", 404));
  // }

  const panDoc = await Pan.findOne({
    panNumber: astrologer.panNumber,
  });

  const bankDoc = await Bank.findOne({ astrologer: astrologerId })

  // Step 3: Send response
  res.status(200).json({
    status: true,
    message: "Aadhaar details fetched successfully",
    data: {
      aadhaar: aadhaarDoc || null,
      pan: panDoc || null,
      bank: bankDoc || null
    },
  });
});