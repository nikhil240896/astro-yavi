const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const axios = require("axios");
const Astrologer = require("../../../models/asteroLogerSchema");
// const Aadhaar = require("../../../models/aadhaar");



exports.generateAadhaarOtp = catchAsync(async (req, res, next) => {
  const { aadhaarNumber } = req.body;

  if (!aadhaarNumber) {
    return res.status(400).json({
      status: false,
      message: "aadhaarNumber is required",
    });
  }

  // Basic Aadhaar validation (12 digits)
  const aadhaarRegex = /^\d{12}$/;
  if (!aadhaarRegex.test(aadhaarNumber)) {
    return res.status(400).json({
      status: false,
      message: "Invalid Aadhaar number. It must be 12 digits.",
    });
  }

  const response = await axios.post(
    "https://ekyc.nerotix.in/api/v1/service/aadhaar/otp/generate",
    {
      aadhaarNumber,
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
    message: "Aadhaar OTP generated successfully",
    data: response.data,
  });
});


exports.verifyAadhaarOtp = catchAsync(async (req, res, next) => {
  const { otp, ref_id } = req.body;

  if (!otp || !ref_id) {
    return res.status(400).json({
      status: false,
      message: "otp and ref_id are required",
    });
  }

  const response = await axios.post(
    "https://ekyc.nerotix.in/api/v1/service/aadhaar/otp/verify",
    {
      otp,
      ref_id,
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
    message: "Aadhaar OTP verified successfully",
    data: response.data,
  });
});

