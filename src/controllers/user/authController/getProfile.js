// const catchAsync = require("../../../utils/catchAsync");
// const getLocalizedValue = require("../../../utils/getLocalizedValue");
// const getZodiacSignFromDOB = require("../../../utils/getZodiacSignFromDOB");
// const HoroscopeTransaction = require("../../../models/horoscopeTransaction"); // adjust path if needed
// const HoroscopePlan = require("../../../models/horoscopePlan"); // adjust path if needed

// exports.getProfile = catchAsync(async (req, res) => {
//   const user = req.user;

//   // Optional: allow ?lang=hi override (useful for testing)
//   const requestedLang = req.query.lang;
//   const lang =
//     requestedLang && user.name.has(requestedLang)
//       ? requestedLang
//       : user.preferredLanguage || "en";

//   const zodiacSign = getZodiacSignFromDOB(user.dob);

//   // ─── Active horoscope subscription check ───
//   // const activeSubscription = await HoroscopeTransaction.findOne({
//   //   user: user._id,
//   //   status: "success",
//   //   expiryDate: { $gt: new Date() },
//   // })
//   //   .sort({ expiryDate: -1 }) // latest / longest valid first
//   //   .populate("horoscopePlan")
//   //   .lean();

    

//   const activeSubscription = await HoroscopeTransaction.findOne({
//     user: user._id,
//     status: "success",
//     expiryDate: { $gt: new Date() },
//   })
//     .sort({ expiryDate: -1 }) // latest / longest valid first
//     .populate({
//       path: "horoscopePlan",
//       match: {
//         notifyType: "inApp",
//       },
//     })
//     .lean();

//   let isHoroSubscription = false;
//   let horoSubscription = null;

//   if (activeSubscription?.horoscopePlan) {
//     isHoroSubscription = true;
//     const plan = activeSubscription.horoscopePlan;

//     horoSubscription = {
//       transactionId: activeSubscription._id,
//       orderId: activeSubscription.orderId || null,
//       amount: activeSubscription.amount,
//       gstAmount: activeSubscription.gstAmount,
//       currency: activeSubscription.currency,
//       status: activeSubscription.status,
//       expiryDate: activeSubscription.expiryDate,
//       plan: {
//         _id: plan._id,
//         title: getLocalizedValue(plan.title, lang),
//         description: getLocalizedValue(plan.description, lang),
//         features: (plan.features || []).map((f) =>
//           getLocalizedValue(f, lang)
//         ),
//         duration: plan.duration,
//         durationUnit: plan.durationUnit,
//         price: plan.price,
//         gst: plan.gst,
//         discountText: plan.discountText || null,
//         badge: plan.badge || null,
//       },
//     };
//   }

//   const responseUser = {
//     ...user?.toObject(),
//     name: getLocalizedValue(user.name, lang),
//     city: getLocalizedValue(user.city, lang),
//     placeOfBirth: getLocalizedValue(user.placeOfBirth, lang),
//     zodiacSign: zodiacSign,
//     isHoroSubscription,   // true / false
//     horoSubscription,     // null when not subscribed, else full details
//   };

//   res.status(200).json({
//     status: true,
//     message: "Profile fetched successfully",
//     data: { user: responseUser },
//   });
// });



// 2
// const catchAsync = require("../../../utils/catchAsync");
// const getLocalizedValue = require("../../../utils/getLocalizedValue");
// const getZodiacSignFromDOB = require("../../../utils/getZodiacSignFromDOB");
// const HoroscopeTransaction = require("../../../models/horoscopeTransaction"); // adjust path if needed
// const HoroscopePlan = require("../../../models/horoscopePlan"); // adjust path if needed

// exports.getProfile = catchAsync(async (req, res) => {
//   const user = req.user;

//   // Optional: allow ?lang=hi override (useful for testing)
//   const requestedLang = req.query.lang;
//   const lang =
//     requestedLang && user.name.has(requestedLang)
//       ? requestedLang
//       : user.preferredLanguage || "en";

//   const zodiacSign = getZodiacSignFromDOB(user.dob);

//   // ── Get only inApp type plan IDs first (populate.match filters AFTER
//   // findOne already picked a document, so it can silently pick the wrong
//   // transaction — filter plan type up-front instead) ──
//   const inAppPlans = await HoroscopePlan.find(
//     { notifyType: "inApp" },
//     { _id: 1 }
//   );
//   const inAppPlanIds = inAppPlans.map((p) => p._id);

//   const activeSubscription = await HoroscopeTransaction.findOne({
//     user: user._id,
//     status: "success",
//     expiryDate: { $gt: new Date() },
//     horoscopePlan: { $in: inAppPlanIds },
//   })
//     .sort({ expiryDate: -1 }) // latest / longest valid first
//     .populate("horoscopePlan")
//     .lean();

//   let isHoroSubscription = false;
//   let horoSubscription = null;

//   if (activeSubscription?.horoscopePlan) {
//     isHoroSubscription = true;
//     const plan = activeSubscription.horoscopePlan;

//     horoSubscription = {
//       transactionId: activeSubscription._id,
//       orderId: activeSubscription.orderId || null,
//       amount: activeSubscription.amount,
//       gstAmount: activeSubscription.gstAmount,
//       currency: activeSubscription.currency,
//       status: activeSubscription.status,
//       expiryDate: activeSubscription.expiryDate,
//       plan: {
//         _id: plan._id,
//         title: getLocalizedValue(plan.title, lang),
//         description: getLocalizedValue(plan.description, lang),
//         features: (plan.features || []).map((f) =>
//           getLocalizedValue(f, lang)
//         ),
//         duration: plan.duration,
//         durationUnit: plan.durationUnit,
//         price: plan.price,
//         gst: plan.gst,
//         discountText: plan.discountText || null,
//         badge: plan.badge || null,
//       },
//     };
//   }

//   const responseUser = {
//     ...user?.toObject(),
//     name: getLocalizedValue(user.name, lang),
//     city: getLocalizedValue(user.city, lang),
//     placeOfBirth: getLocalizedValue(user.placeOfBirth, lang),
//     zodiacSign: zodiacSign,
//     isHoroSubscription,   // true / false
//     horoSubscription,     // null when not subscribed, else full details
//   };

//   res.status(200).json({
//     status: true,
//     message: "Profile fetched successfully",
//     data: { user: responseUser },
//   });
// });


const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const getZodiacSignFromDOB = require("../../../utils/getZodiacSignFromDOB");
const HoroscopeTransaction = require("../../../models/horoscopeTransaction");
const HoroscopePlan = require("../../../models/horoscopePlan");

// ── converts UTC Date -> IST formatted string (for display only) ──
function toISTString(date) {
  if (!date) return null;
  return new Date(date).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
  // example output: "25 Aug 2026, 12:00 AM"
}

async function getActiveSubscriptionByType(userId, notifyType) {
  const plans = await HoroscopePlan.find({ notifyType }, { _id: 1 });
  const planIds = plans.map((p) => p._id);

  if (!planIds.length) return null;

  return HoroscopeTransaction.findOne({
    user: userId,
    status: "success",
    expiryDate: { $gt: new Date() },
    horoscopePlan: { $in: planIds },
  })
    .sort({ expiryDate: -1 }) // latest / longest valid first
    .populate("horoscopePlan")
    .lean();
}

function buildSubscriptionResponse(activeSubscription, lang) {
  if (!activeSubscription?.horoscopePlan) return null;

  const plan = activeSubscription.horoscopePlan;

  return {
    transactionId: activeSubscription._id,
    orderId: activeSubscription.orderId || null,
    amount: activeSubscription.amount,
    gstAmount: activeSubscription.gstAmount,
    currency: activeSubscription.currency,
    status: activeSubscription.status,
    expiryDate: activeSubscription.expiryDate,
    expiryDateIST: toISTString(activeSubscription.expiryDate), // new — IST formatted string
    plan: {
      _id: plan._id,
      title: getLocalizedValue(plan.title, lang),
      description: getLocalizedValue(plan.description, lang),
      features: (plan.features || []).map((f) => getLocalizedValue(f, lang)),
      duration: plan.duration,
      durationUnit: plan.durationUnit,
      price: plan.price,
      gst: plan.gst,
      discountText: plan.discountText || null,
      badge: plan.badge || null,
    },
  };
}

exports.getProfile = catchAsync(async (req, res) => {
  const user = req.user;

  // Optional: allow ?lang=hi override (useful for testing)
  const requestedLang = req.query.lang;
  const lang =
    requestedLang && user.name.has(requestedLang)
      ? requestedLang
      : user.preferredLanguage || "en";

  const zodiacSign = getZodiacSignFromDOB(user.dob);

  // ── inApp subscription ──
  const activeSubscription = await getActiveSubscriptionByType(user._id, "inApp");
  let isHoroSubscription = false;
  let horoSubscription = null;

  if (activeSubscription?.horoscopePlan) {
    isHoroSubscription = true;
    horoSubscription = buildSubscriptionResponse(activeSubscription, lang);
  }

  // ── whatsapp subscription ──
  const activeWhatsappSubscription = await getActiveSubscriptionByType(user._id, "whatsapp");
  let isWhatsappSubscription = false;
  let whatsappSubscription = null;

  if (activeWhatsappSubscription?.horoscopePlan) {
    isWhatsappSubscription = true;
    whatsappSubscription = buildSubscriptionResponse(activeWhatsappSubscription, lang);
  }

  const responseUser = {
    ...user?.toObject(),
    name: getLocalizedValue(user.name, lang),
    city: getLocalizedValue(user.city, lang),
    placeOfBirth: getLocalizedValue(user.placeOfBirth, lang),
    zodiacSign: zodiacSign,
    isHoroSubscription,       // true / false (inApp)
    horoSubscription,         // null when not subscribed, else full details (with expiryDateIST)
    isWhatsappSubscription,   // true / false (whatsapp)
    whatsappSubscription,     // null when not subscribed, else full details (with expiryDateIST)
  };

  res.status(200).json({
    status: true,
    message: "Profile fetched successfully",
    data: { user: responseUser },
  });
});