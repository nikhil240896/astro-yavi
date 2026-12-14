const axios = require("axios");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const Astrologer = require("../../../models/asteroLogerSchema");
// const Pan = require("../../../models/pan");



exports.verifyPan = catchAsync(async (req, res, next) => {
  const { panNumber } = req.body;

  if (!panNumber) {
    return res.status(400).json({
      status: false,
      message: "panNumber is required",
    });
  }

  // Basic PAN format validation (optional but recommended)
  const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
  if (!panRegex.test(panNumber.toUpperCase())) {
    return res.status(400).json({
      status: false,
      message: "Invalid PAN number format",
    });
  }

  const response = await axios.post(
    "https://ekyc.nerotix.in/api/v1/service/pan/360",
    {
      panNumber: panNumber.toUpperCase(),
    },
    {
      headers: {
        Authorization: `Bearer ${process.env.KYC_TOKEN}`,
        "Content-Type": "application/json",
      },
    }
  );

  res.status(200).json({
    status: true,
    message: "PAN verified successfully",
    data: response.data,
  });
});