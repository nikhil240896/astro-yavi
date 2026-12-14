const axios = require("axios");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const generateOtp = require("../../../utils/generateOtp");
const sendOtp = require("../../../utils/sendOtp");

// Utility function to validate and trim mobile number
const validateMobile = (mobile) => {
  if (!mobile) throw new AppError("Mobile number is required.", 400);
  mobile = String(mobile).trim();

  if (
    isNaN(mobile) ||
    mobile.includes("e") ||
    mobile.includes(".") ||
    mobile.length > 10
  ) {
    throw new AppError("Invalid mobile number.", 400);
  }

  return mobile;
};

// const sendOtp = async (mobile, otp) => {
//   const apiUrl = `http://www.commnestsmsa.com/api/push.json?apikey=683af7d0597bd&route=transactional&sender=ASKssSHI&mobileno=${mobile}&text=Dear%20User,%0A${otp}%20is%20your%20One%20Time%20Password%20to%20verify%20your%20mobile%20number%20on%20AstroKashi.`;
//   try {
//     await axios.get(apiUrl);
//   } catch (error) {
//     console.error("Error sending OTP:", error);
//   }
// };


// const sendOtp = async (mobile, otp) => {
//   try {
//     const apiUrl = "https://api.equence.in/pushsms";

//     const payload = {
//       username: process.env.EQUENCE_USERNAME,
//       password: process.env.EQUENCE_PASSWORD,
//       peId: process.env.EQUENCE_PEID,
//       tmplId: process.env.EQUENCE_TMPLID,

//       // E.g. 919876543210
//       to: `91${mobile}`,

//       // Your DLT registered Sender ID / Header
//       from: process.env.EQUENCE_SENDER_ID,

//       // IMPORTANT:
//       // This text should match your DLT template.
//       text: `Dear Customer, Your AstroFirst login OTP is ${otp}. This OTP is valid for 5 minutes. Do not share this OTP with anyone. Team AstroFirst`,
//     };

//     const response = await axios.post(apiUrl, payload, {
//       headers: {
//         "Content-Type": "application/json",
//       },
//       timeout: 10000,
//     });

//     console.log("Equence OTP response:", response.data);

//     return response.data;
//   } catch (error) {
//     console.error(
//       "Error sending OTP:",
//       error.response?.data || error.message
//     );

//     throw new AppError("Failed to send OTP. Please try again.", 500);
//   }
// };


const processOtpAndUser = async (identifier, field, countryCode = "+91", next) => {
  const otp = generateOtp();
  const otpExpiry = new Date(Date.now() + 5 * 60 * 1000);
  let newUser = false;

  let query = {};
  query[field] = identifier;

  let user = await User.findOne(query);

  if(user?.isDeleted) {
    return next(new AppError("This account has been deleted. Please contact support.", 403));
  }

  if (!user) {
    const userData = { [field]: identifier };
    userData.countryCode = countryCode;
    user = await User.create(userData);
    newUser = true;
  }

  user.otp = otp;
  user.otpExpiry = otpExpiry;
  user.countryCode = countryCode;
  await user.save();
  user.otp = undefined;

  if (field === "mobile") {
    await sendOtp(identifier, otp);
  }

  return { user, newUser, otpExpiry };
};

exports.signUp = catchAsync(async (req, res, next) => {
  const { mobile, email, countryCode } = req.body;
  let type;

  if (!mobile && !email) {
    return next(
      new AppError("Either mobile number or email is required.", 400)
    );
  }

  let identifier, field;

  if (mobile) {
    identifier = validateMobile(mobile);
    field = "mobile";
    type = "mobile";
  }

  if (email) {
    if (!email.includes("@") || !email.includes(".")) {
      return next(new AppError("Invalid email address.", 400));
    }
    identifier = email.trim().toLowerCase();
    field = "email";
    type = "email";
  }

  const { user, newUser, otpExpiry } = await processOtpAndUser(
    identifier,
    field,
    countryCode,
    next
  );

  return res.status(200).json({
    status: true,
    message: "OTP has been sent",
    data: {
      mobile: user[field] === "mobile" ? user[field] : "",
      email: user[field] === "email" ? user[field] : "",
      otpExpiry,
      user,
      type,
    },
    newUser,
  });
});

exports.initiateKnowlarityCall = async (req, res, next) => {
  try {
    const { userNum, astroNum, balance, maxDur=60 } = req.body;

    if (!userNum || !astroNum || !maxDur) {
      return res.status(400).json({
        success: false,
        message: "userNum, astroNum and maxDur are required",
      });
    }

    const {
      KNOWLARITY_CALLER_ID,
      KNOWLARITY_AUTH_TOKEN,
      KNOWLARITY_API_KEY,
      KNOWLARITY_K_NUMBER,
    } = process.env;

    const payload = {
      k_number: KNOWLARITY_K_NUMBER,
      agent_number: `+91${astroNum}`,
      customer_number: `+91${userNum}`,
      caller_id: KNOWLARITY_CALLER_ID,
      additional_params: {
        timeout: Number(maxDur),
      },
    };

    const response = await axios.post(
      "https://kpi.knowlarity.com/Basic/v1/account/call/makecall",
      payload,
      {
        headers: {
          authorization: KNOWLARITY_AUTH_TOKEN,
          "x-api-key": KNOWLARITY_API_KEY,
          "Content-Type": "application/json",
        },
        timeout: 15000,
      }
    );

    return res.status(200).json({
      success: true,
      message: "Call initiated successfully",
      data: response.data,
    });

  } catch (error) {
    console.error(
      "Knowlarity Error:",
      error.response?.data || error.message
    );

    return next(
      new AppError("Failed to initiate voice call", 500)
    );
  }
};
