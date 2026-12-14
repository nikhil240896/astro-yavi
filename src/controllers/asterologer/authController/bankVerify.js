const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const axios = require("axios");
const Astrologer = require("../../../models/asteroLogerSchema");
const Bank = require("../../../models/bank");

// Helper to generate the Authorization header
const getAuthorizationHeader = () => {
  const { SECRET_KEY, ACCESS_KEY } = process.env;
  return `x-api-access ${SECRET_KEY}:${ACCESS_KEY}`;
};

exports.verifyBank = catchAsync(async (req, res, next) => {
  const astro = req.user._id;
  const { bank_account_number, bank_ifsc_code } = req.body;

  if (!bank_account_number || !bank_ifsc_code) {
    return next(new AppError("Bank account number and IFSC code are required", 400));
  }

  const url = "https://api.merchant.indiconnect.in/idverification/bank/verification";

  const headers = {
    Authorization: getAuthorizationHeader(),
    "service-key": process.env.SERVICE_KEY,
    "Content-Type": "application/json",
  };

  // Generate a unique verification_reference_id
  const verification_reference_id = `S${Date.now()}${Math.floor(Math.random() * 1000)}`;

  const data = {
    bank_account_number,
    bank_ifsc_code,
    document_type: "Bank Account Verification",
    verification_reference_id,
  };

  try {
    const response = await axios.post(url, data, { headers });
    const bankData = response.data.data || {};

    console.log("✅ Bank verification response:", bankData);

    // Update astrologer document if bank verification is successful
    if (bankData.is_verified) {
      await Astrologer.findByIdAndUpdate(
        astro,
        { 
          accountNumber: bank_account_number,
          ifscCode: bank_ifsc_code,
          bankVerified: true,
        },
        { new: true, runValidators: false }
      );
    }

    // ✅ Save bank details for this astrologer
    const savedBank = await Bank.findOneAndUpdate(
      { astrologer: astro },
      {
        astrologer: astro,
        accountHolderName: bankData.account_holder_name || null,
        accountNumber: bankData.account_number || bank_account_number,
        ifscCode: bankData.ifsc_code || bank_ifsc_code,
        vpa: bankData.vpa || null,
        verificationType: bankData.verification_type || "bank_account",
        isVerified: !!bankData.is_verified,
        verificationReferenceId: bankData.verification_reference_id,
        indiconnectVerificationId: bankData.indiconnect_verification_id,
      },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res.status(200).json({
      status: true,
      message: "Bank verification completed",
      data: {
        account_holder_name: bankData.account_holder_name || null,
        bank_status: bankData.is_verified ? "verified" : "not verified",
        verification_reference_id: bankData.verification_reference_id,
        indiconnect_verification_id: bankData.indiconnect_verification_id,
        raw_response: bankData,
      },
    });
  } catch (error) {
    console.error("❌ Error verifying bank account:", error.message);

    if (error.response) {
      return next(new AppError(
        error.response.data?.message || "Bank verification failed",
        error.response.status || 500
      ));
    }

    return next(new AppError(error.message || "Bank verification failed", 500));
  }
});