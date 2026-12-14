const crypto = require("crypto");
const ReportPackageTransaction = require("../../../models/reportPackageTranasaction");
const ReportPackage = require("../../../models/reportPackage");
const ReportSubType = require("../../../models/reportSubType");
const ReportPackageVariant = require("../../../models/reportPackageVariant");
const User = require("../../../models/user");
const Transaction = require("../../../models/transaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const { generateReport } = require("../../../utils/generateReport");

const Razorpay = require("razorpay");

// ─── Member validation helper ───
const validateMember = (m, label) => {
  if (!m || typeof m !== "object") return `${label} details are required`;

  if (!m.fullName || !String(m.fullName).trim())
    return `${label}: fullName is required`;

  if (!["male", "female", "other"].includes(m.gender))
    return `${label}: gender must be male, female or other`;

  const day = Number(m.day);
  const month = Number(m.month);
  const year = Number(m.year);

  if (!day || day < 1 || day > 31) return `${label}: invalid day`;
  if (!month || month < 1 || month > 12) return `${label}: invalid month`;
  if (!year || year < 1900 || year > 2100) return `${label}: invalid year`;

  const hour = Number(m.hour ?? 0);
  const min = Number(m.min ?? 0);
  const sec = Number(m.sec ?? 0);

  if (Number.isNaN(hour) || hour < 0 || hour > 23)
    return `${label}: invalid hour`;
  if (Number.isNaN(min) || min < 0 || min > 59) return `${label}: invalid min`;
  if (Number.isNaN(sec) || sec < 0 || sec > 59) return `${label}: invalid sec`;

  if (!m.place || !String(m.place).trim())
    return `${label}: place is required`;

  const lat = Number(m.lat);
  const lon = Number(m.lon);

  if (Number.isNaN(lat) || lat < -90 || lat > 90)
    return `${label}: invalid latitude`;
  if (Number.isNaN(lon) || lon < -180 || lon > 180)
    return `${label}: invalid longitude`;

  const tzone = Number(m.tzone ?? 5.5);
  if (Number.isNaN(tzone) || tzone < -12 || tzone > 14)
    return `${label}: invalid timezone`;

  return null;
};

const normalizeMember = (m) => ({
  fullName: String(m.fullName).trim(),
  gender: m.gender,
  day: Number(m.day),
  month: Number(m.month),
  year: Number(m.year),
  hour: Number(m.hour ?? 0),
  min: Number(m.min ?? 0),
  sec: Number(m.sec ?? 0),
  place: String(m.place).trim(),
  lat: Number(m.lat),
  lon: Number(m.lon),
  tzone: Number(m.tzone ?? 5.5),
});

// ====================== CREATE REPORT TRANSACTION ======================
exports.createReportPackageTransaction = catchAsync(async (req, res, next) => {
  const {
    reportPackage,
    reportPackageVariant,
    reportSubType,
    members = [],
    lan = "en",
    PaymentMethod = "online",
    gstAmount = 0,
  } = req.body;

  const userId = req.user._id;

  // ─── Required fields ─────────────────────────────────
  if (!reportPackage) {
    return next(new AppError("Report package is required", 400));
  }

  if (!reportPackageVariant) {
    return next(new AppError("Report package variant is required", 400));
  }

  if (!Array.isArray(members) || members.length === 0) {
    return next(new AppError("Members array is required", 400));
  }

  if (!["en", "hi"].includes(lan)) {
    return next(new AppError("lan must be 'en' or 'hi'", 400));
  }

  if (!["online", "cod"].includes(PaymentMethod)) {
    return next(new AppError("Payment method must be 'online' or 'cod'", 400));
  }

  // ─── Validate User ───────────────────────────────────
  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  // ─── Validate Package ────────────────────────────────
  const packageDoc = await ReportPackage.findOne({
    _id: reportPackage,
    status: true,
  });

  if (!packageDoc) {
    return next(new AppError("Report package not found", 404));
  }

   let subTypeDoc = null;

  if (packageDoc.hasSubTypes) {
    if (!reportSubType) {
      return next(new AppError("Report subtype is required for this report", 400));
    }

    subTypeDoc = await ReportSubType.findOne({
      _id: reportSubType,
      reportPackage: packageDoc._id,
      status: true,
    });

    if (!subTypeDoc) {
      return next(
        new AppError("Subtype not found or does not belong to this report package", 404)
      );
    }
  }

  // ─── Validate Variant (package se belong karta hai?) ──
  const variantDoc = await ReportPackageVariant.findOne({
    _id: reportPackageVariant,
    reportPackage: reportPackage,
    status: true,
  });

  if (!variantDoc) {
    return next(
      new AppError(
        "Variant not found or does not belong to this report package",
        404
      )
    );
  }

  if (!variantDoc.url) {
    return next(
      new AppError("Report generation is not configured for this variant", 400)
    );
  }

  // ─── Validate members count ──────────────────────────
  const personCount = packageDoc.personCount || 1;

  if (members.length !== personCount) {
    return next(
      new AppError(
        `This report requires details of exactly ${personCount} person(s)`,
        400
      )
    );
  }

  for (let i = 0; i < members.length; i++) {
    const error = validateMember(members[i], `Person ${i + 1}`);
    if (error) return next(new AppError(error, 400));
  }

  const normalizedMembers = members.map(normalizeMember);

  // ─── Amounts (server-side price, client se nahi) ─────
  const baseAmount = Number(variantDoc.sellPrice);
  const finalGstAmount = Number(gstAmount) || 0;

  if (Number.isNaN(baseAmount) || baseAmount < 0) {
    return next(new AppError("Invalid variant price", 400));
  }

  if (Number.isNaN(finalGstAmount) || finalGstAmount < 0) {
    return next(new AppError("Invalid GST amount", 400));
  }

  const finalAmount = baseAmount + finalGstAmount;

  // ─── Currency ────────────────────────────────────────
  const isIndianUser = user.countryCode === "+91";
  const currency = isIndianUser ? "INR" : "USD";

  // ─── Transaction Data ────────────────────────────────
  const transactionData = {
    user: userId,
    reportCategory: packageDoc.category,
    reportPackage: packageDoc._id,
    reportPackageVariant: variantDoc._id,
    members: normalizedMembers,
    lan,
    PaymentMethod,
    amount: baseAmount,
    gstAmount: finalGstAmount,
    currency,
    reportStatus: "pending",
    status: "pending",
  };

  try {
    let razorpayOrder = null;

    if (PaymentMethod === "online") {
      const razorpay = new Razorpay({
        key_id: process.env.RAZOR_KEY_ID_TEST,
        key_secret: process.env.RAZOR_KEY_SECRET_TEST,
      });

      razorpayOrder = await razorpay.orders.create({
        amount: Math.round(finalAmount * 100),
        currency,
        receipt: `report_txn_${Date.now()}`,
      });

      transactionData.orderId = razorpayOrder.id;
    }

    const newTransaction = await ReportPackageTransaction.create(transactionData);

    res.status(201).json({
      status: true,
      message: "Report transaction created successfully",
      data: {
        transaction: newTransaction,
        razorpayOrder:
          PaymentMethod === "online"
            ? {
                orderId: razorpayOrder.id,
                amount: Math.round(finalAmount * 100),
                currency,
                key: process.env.RAZOR_KEY_ID_TEST,
              }
            : null,
        priceBreakdown: {
          amount: baseAmount,
          gstAmount: finalGstAmount,
          totalAmount: finalAmount,
          currency,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
});

// exports.createReportPackageTransaction = catchAsync(async (req, res, next) => {
//   const {
//     reportPackage,
//     reportPackageVariant,
//     reportSubType,
//     members = [],
//     lan = "en",
//     PaymentMethod = "online",
//     gstAmount = 0,
//   } = req.body;

//   const userId = req.user._id;

//   // ─── Required fields ─────────────────────────────────
//   if (!reportPackage) {
//     return next(new AppError("Report package is required", 400));
//   }

//   if (!reportPackageVariant) {
//     return next(new AppError("Report package variant is required", 400));
//   }

//   if (!Array.isArray(members) || members.length === 0) {
//     return next(new AppError("Members array is required", 400));
//   }

//   if (!["en", "hi"].includes(lan)) {
//     return next(new AppError("lan must be 'en' or 'hi'", 400));
//   }

//   if (!["online", "cod"].includes(PaymentMethod)) {
//     return next(new AppError("Payment method must be 'online' or 'cod'", 400));
//   }

//   // ─── Validate User ───────────────────────────────────
//   const user = await User.findById(userId);
//   if (!user) {
//     return next(new AppError("User not found", 404));
//   }

//   // ─── Validate Package ────────────────────────────────
//   const packageDoc = await ReportPackage.findOne({
//     _id: reportPackage,
//     status: true,
//   });

//   if (!packageDoc) {
//     return next(new AppError("Report package not found", 404));
//   }

//   let subTypeDoc = null;

//   if (packageDoc.hasSubTypes) {
//     if (!reportSubType) {
//       return next(new AppError("Report subtype is required for this report", 400));
//     }

//     subTypeDoc = await ReportSubType.findOne({
//       _id: reportSubType,
//       reportPackage: packageDoc._id,
//       status: true,
//     });

//     if (!subTypeDoc) {
//       return next(
//         new AppError("Subtype not found or does not belong to this report package", 404)
//       );
//     }
//   }

//   // ─── Validate Variant (package se belong karta hai?) ──
//   const variantDoc = await ReportPackageVariant.findOne({
//     _id: reportPackageVariant,
//     reportPackage: reportPackage,
//     status: true,
//   });

//   if (!variantDoc) {
//     return next(
//       new AppError(
//         "Variant not found or does not belong to this report package",
//         404
//       )
//     );
//   }

//   if (!variantDoc.url) {
//     return next(
//       new AppError("Report generation is not configured for this variant", 400)
//     );
//   }

//   // ─── Validate members count ──────────────────────────
//   const personCount = packageDoc.personCount || 1;

//   if (members.length !== personCount) {
//     return next(
//       new AppError(
//         `This report requires details of exactly ${personCount} person(s)`,
//         400
//       )
//     );
//   }

//   for (let i = 0; i < members.length; i++) {
//     const error = validateMember(members[i], `Person ${i + 1}`);
//     if (error) return next(new AppError(error, 400));
//   }

//   const normalizedMembers = members.map(normalizeMember);

//   // ─── Amounts (server-side price, client se nahi) ─────
//   const baseAmount = Number(variantDoc.sellPrice);
//   const finalGstAmount = Number(gstAmount) || 0;

//   if (Number.isNaN(baseAmount) || baseAmount < 0) {
//     return next(new AppError("Invalid variant price", 400));
//   }

//   if (Number.isNaN(finalGstAmount) || finalGstAmount < 0) {
//     return next(new AppError("Invalid GST amount", 400));
//   }

//   const finalAmount = baseAmount + finalGstAmount;

//   // ─── Currency ────────────────────────────────────────
//   const isIndianUser = user.countryCode === "+91";
//   const currency = isIndianUser ? "INR" : "USD";

//   // ─── Transaction Data ────────────────────────────────
//   const transactionData = {
//     user: userId,
//     reportCategory: packageDoc.category,
//     reportPackage: packageDoc._id,
//     reportPackageVariant: variantDoc._id,
//     reportSubType: subTypeDoc ? subTypeDoc._id : null,
//     members: normalizedMembers,
//     lan,
//     PaymentMethod,
//     amount: baseAmount,
//     gstAmount: finalGstAmount,
//     currency,
//     reportStatus: "pending",
//     status: "pending",
//   };

//   try {
//     let walletTxn = null;

//     // ─── WALLET PAYMENT (online = wallet se cut) ───
//     if (PaymentMethod === "online") {
//       const balance = user.wallet?.balance || 0;

//       if (balance < finalAmount) {
//         return next(
//           new AppError(
//             `Insufficient wallet balance. Required: ₹${finalAmount}, Available: ₹${balance}`,
//             400
//           )
//         );
//       }

//       // Wallet se deduct
//       user.wallet.balance = balance - finalAmount;
//       await user.save({ validateBeforeSave: false });

//       transactionData.status = "success";
//       transactionData.orderId = `WALLET_${Date.now()}`;
//     }

//     // ─── Create ReportPackageTransaction ───
//     const newTransaction = await ReportPackageTransaction.create(transactionData);

//     // ─── Transaction schema mein wallet debit record ───
//     if (PaymentMethod === "online") {
//       walletTxn = await Transaction.create({
//         amount: finalAmount,
//         gstAmount: finalGstAmount,
//         currency,
//         orderId: newTransaction.orderId || "",
//         user: userId,
//         description: `Report package purchase - Order ${newTransaction.orderId || newTransaction._id}`,
//         userDescription: `Report package purchase - ₹${finalAmount} deducted from wallet`,
//         status: "success",
//         type: "reportPurchase",
//         entryType: "debit",
//       });
//     }

//     res.status(201).json({
//       status: true,
//       message:
//         PaymentMethod === "online"
//           ? "Report ordered successfully. Amount deducted from wallet."
//           : "Report transaction created successfully (COD)",

//       data: {
//         transaction: newTransaction,
//         walletTransaction: walletTxn,
//         walletBalance:
//           PaymentMethod === "online" ? user.wallet.balance : undefined,

//         priceBreakdown: {
//           amount: baseAmount,
//           gstAmount: finalGstAmount,
//           totalAmount: finalAmount,
//           currency,
//         },
//       },
//     });
//   } catch (error) {
//     return next(error);
//   }
// });

// ====================== MY REPORTS (user) ======================
exports.getMyReportPackageTransactions = catchAsync(async (req, res) => {
  const { page, limit, lang = "en", status, reportStatus } = req.query;

  const query = { user: req.user._id };

  if (status) query.status = status;
  if (reportStatus) query.reportStatus = reportStatus;

  const {
    limit: l,
    skip,
    totalResult,
    totalPage,
  } = await pagination(page, limit, ReportPackageTransaction, null, query);

  const transactions = await ReportPackageTransaction.find(query)
    .populate("reportPackage", "title shortTitle thumbImage reportType")
    .populate("reportPackageVariant", "variantName pages price sellPrice")
    .populate("reportCategory", "title key")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(l);

  const flattened = transactions.map((txn) => {
    const obj = txn.toObject();

    if (obj.reportPackage) {
      obj.reportPackage.title =
        getLocalizedValue(txn.reportPackage.title, lang) || "";
      obj.reportPackage.shortTitle =
        getLocalizedValue(txn.reportPackage.shortTitle, lang) || "";
    }

    if (obj.reportPackageVariant) {
      obj.reportPackageVariant.variantName =
        getLocalizedValue(txn.reportPackageVariant.variantName, lang) || "";
    }

    if (obj.reportCategory) {
      obj.reportCategory.title =
        getLocalizedValue(txn.reportCategory.title, lang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Report transactions fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ====================== GET ONE ======================
exports.getReportPackageTransaction = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const transaction = await ReportPackageTransaction.findOne({
    _id: req.params.id,
    user: req.user._id,
  })
    .populate("reportPackage", "title shortTitle thumbImage reportType")
    .populate("reportPackageVariant", "variantName pages price sellPrice")
    .populate("reportCategory", "title key");

  if (!transaction) {
    return next(new AppError("Report transaction not found", 404));
  }

  const obj = transaction.toObject();

  if (obj.reportPackage) {
    obj.reportPackage.title =
      getLocalizedValue(transaction.reportPackage.title, lang) || "";
    obj.reportPackage.shortTitle =
      getLocalizedValue(transaction.reportPackage.shortTitle, lang) || "";
  }

  if (obj.reportPackageVariant) {
    obj.reportPackageVariant.variantName =
      getLocalizedValue(transaction.reportPackageVariant.variantName, lang) || "";
  }

  if (obj.reportCategory) {
    obj.reportCategory.title =
      getLocalizedValue(transaction.reportCategory.title, lang) || "";
  }

  res.status(200).json({
    status: true,
    message: "Report transaction fetched successfully",
    data: obj,
    usedLanguage: lang,
  });
});


exports.reportTransactionWebhook = async (req, res) => {
  const secret = process.env.REPORT_RAZORPAY_WEBHOOK_SECRET;

  try {
    const bodyString = JSON.stringify(req.body);
    const shasum = crypto.createHmac("sha256", secret);
    shasum.update(bodyString);
    const digest = shasum.digest("hex");

    if (digest !== req.headers["x-razorpay-signature"]) {
      return res
        .status(400)
        .json({ status: "error", message: "Invalid signature" });
    }

    const event = req.body;
    const paymentEntity = event?.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;

    if (!orderId) {
      console.warn("Order ID not found in this webhook, ignoring.");
      return res.status(200).json({ status: "ignored" });
    }

    const isCaptured = event.event === "payment.captured";

    const transaction = await ReportPackageTransaction.findOneAndUpdate(
      { orderId },
      {
        status: isCaptured ? "success" : "failed",
        transactionId: paymentEntity.id,
      },
      { new: true }
    );

    if (!transaction) {
      console.log("Report transaction not found for orderId:", orderId);
      return res.status(200).json({ status: "ignored" });
    }

    // ─── Payment success -> report generate karo ───
    // Razorpay ko turant 200 chahiye, isliye generation background mein
    if (
      isCaptured &&
      transaction.reportStatus !== "generated" &&
      transaction.reportStatus !== "processing"
    ) {
      setImmediate(() => {
        generateReport(transaction._id).catch((err) =>
          console.error("Background report generation failed:", err.message)
        );
      });
    }

    return res.status(200).json({ status: "ok" });
  } catch (error) {
    console.error("Error processing report webhook:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};


exports.testReportPackageTransaction = async (req, res) => {
  try {
    const { orderId, status } = req.body;

    if (!orderId) {
      return res
        .status(400)
        .json({ status: "error", message: "orderId is required" });
    }

    if (!["success", "failed"].includes(status)) {
      return res
        .status(400)
        .json({ status: "error", message: "status must be 'success' or 'failed'" });
    }

    console.log(
      `🔧 Test Report Package Transaction - Order ID: ${orderId} | Status: ${status}`
    );

    const transaction = await ReportPackageTransaction.findOne({ orderId : orderId });
    if (!transaction) {
      return res
        .status(404)
        .json({ status: "error", message: "Report transaction not found" });
    }

    if (status === "success") {
      // Update status + mock transactionId
      transaction.status = "success";
      transaction.transactionId =
        transaction.transactionId || `test_${Date.now()}`;
      await transaction.save();

      // Trigger report generation in background (same as real webhook)
      // if (
      //   transaction.reportStatus !== "generated" &&
      //   transaction.reportStatus !== "processing"
      // ) {
      //   setImmediate(() => {
      //     generateReport(transaction._id).catch((err) =>
      //       console.error("Background report generation failed:", err.message)
      //     );
      //   });
      // }

      console.log(`✅ SUCCESS: Report transaction marked as success`);
    } else if (status === "failed") {
      transaction.status = "failed";
      transaction.transactionId =
        transaction.transactionId || `test_${Date.now()}`;
      await transaction.save();

      console.log(`❌ FAILED: Report transaction marked as failed`);
    }

    return res.status(200).json({
      status: "ok",
      message: `Report transaction ${status} successfully processed`,
    });
  } catch (error) {
    console.error("Test Report Package Transaction Error:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};


exports.generatePdfForTransaction = catchAsync(async (req, res, next) => {
  const { id: transactionId } = req.params;

  const transaction = await ReportPackageTransaction.findById(transactionId);

  if (!transaction) {
    return next(new AppError("Transaction not found", 404));
  }

  // Already generated -> seedha return kar do, dobara API mat maaro
  if (transaction.reportStatus === "generated" && transaction.reportUrl) {
    return res.status(200).json({
      status: true,
      message: "PDF already generated",
      data: { pdfUrl: transaction.reportUrl },
    });
  }

  const result = await generateReport(transactionId);

  if (!result.success) {
    return next(
      new AppError(
        "PDF generation failed: " + (result.message || "Unknown error"),
        result.code || 502
      )
    );
  }

  return res.status(200).json({
    status: true,
    message: "PDF generated successfully",
    data: {
      transactionId: transaction._id,
      pdfUrl: result.url,
    },
  });
});

