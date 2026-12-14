const Razorpay = require("razorpay");
const crypto = require("crypto");
const mongoose = require("mongoose");
const moment = require("moment-timezone");
const PoojaTransaction = require("../../../models/poojaTransaction");
const Pooja = require("../../../models/pooja");
const PoojaCustomization = require("../../../models/poojaCustomization");
const AssignPoojaAstrologer = require("../../../models/assignPoojaAstrologer");
const Astrologer = require("../../../models/asteroLogerSchema");
const User = require("../../../models/user");
const Transaction = require("../../../models/transaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const Rating = require("../../../models/rating");

// ─── Helpers ─────────────────────────────────────────────
const addTimeline = (txn, action, by, byId, note = "", meta = {}) => {
  txn.timeline = txn.timeline || [];
  txn.timeline.push({ action, by, byId, note, meta, at: new Date() });
};

const lockWallet = async (userId, amount, session) => {
  const user = await User.findById(userId).session(session || null);
  if (!user) throw new Error("User not found");
  if ((user.wallet?.balance || 0) < amount) {
    throw new Error("Insufficient wallet balance");
  }
  user.wallet.balance -= amount;
  user.wallet.lockedBalance = (user.wallet.lockedBalance || 0) + amount;
  await user.save({ session: session || undefined, validateBeforeSave: false });
  return user;
};

const unlockWallet = async (userId, amount, session) => {
  const user = await User.findById(userId).session(session || null);
  if (!user) throw new Error("User not found");
  const lock = user.wallet?.lockedBalance || 0;
  const unlockAmt = Math.min(lock, amount);
  user.wallet.lockedBalance = lock - unlockAmt;
  user.wallet.balance = (user.wallet.balance || 0) + unlockAmt;
  await user.save({ session: session || undefined, validateBeforeSave: false });
  return user;
};

const settleCancel = async (userId, totalLocked, cancelCharge, session) => {
  const user = await User.findById(userId).session(session || null);
  if (!user) throw new Error("User not found");
  const charge = Math.min(Math.max(0, cancelCharge), totalLocked);
  const refund = totalLocked - charge;
  const lock = user.wallet?.lockedBalance || 0;
  const useLock = Math.min(lock, totalLocked);
  user.wallet.lockedBalance = lock - useLock;
  user.wallet.balance = (user.wallet.balance || 0) + refund;
  await user.save({ session: session || undefined, validateBeforeSave: false });
  return { refund, charge };
};

const calcCancelCharge = (assignDoc, totalAmount, poojaDate, startTime) => {
  if (!assignDoc || assignDoc.cancelChargeType === "none") return 0;

  const poojaMoment = moment.tz(
    `${moment(poojaDate).format("YYYY-MM-DD")} ${startTime || "00:00"}`,
    "YYYY-MM-DD HH:mm",
    "Asia/Kolkata",
  );
  const hoursLeft = poojaMoment.diff(
    moment().tz("Asia/Kolkata"),
    "hours",
    true,
  );

  let fixed = assignDoc.cancelFixedCharge || 0;
  let pct = assignDoc.cancelPercentage || 0;

  if (
    assignDoc.cancelChargeType === "slab" &&
    Array.isArray(assignDoc.cancelSlabs) &&
    assignDoc.cancelSlabs.length
  ) {
    const sortedAsc = [...assignDoc.cancelSlabs].sort(
      (a, b) => a.hoursBefore - b.hoursBefore,
    );
    let matched = sortedAsc[sortedAsc.length - 1];
    for (const slab of sortedAsc) {
      if (hoursLeft <= slab.hoursBefore) {
        matched = slab;
        break;
      }
    }
    fixed = matched.fixedCharge || 0;
    pct = matched.percentage || 0;
  }

  const type = assignDoc.cancelChargeType;
  let charge = 0;
  if (type === "fixed" || type === "both") charge += fixed;
  if (type === "percentage" || type === "both" || type === "slab") {
    charge += (totalAmount * pct) / 100;
    if (type === "slab") charge = (totalAmount * pct) / 100 + fixed;
  }

  return Math.min(Math.round(charge * 100) / 100, totalAmount);
};

const createLedger = async (data, session) => {
  const [doc] = await Transaction.create([data], {
    session: session || undefined,
  });
  return doc;
};

const round2 = (num) => Math.round(num * 100) / 100;

const getRazorpay = () =>
  new Razorpay({
    key_id: process.env.RAZOR_KEY_ID_TEST, // TODO: prod mein live keys
    key_secret: process.env.RAZOR_KEY_SECRET_TEST,
  });

// ====================== 1. BOOK POOJA ======================
// exports.createPoojaTransaction = catchAsync(async (req, res, next) => {
//   const {
//     pooja,
//     customizationIds = [],
//     astrologer,
//     poojaType = "online",
//     poojaRequestForm,
//     poojaDate,
//     startTime,
//     endTime,
//   } = req.body;

//   const userId = req.user._id;

//   if (
//     !pooja ||
//     !astrologer ||
//     !poojaRequestForm ||
//     !poojaDate ||
//     !startTime ||
//     !endTime
//   ) {
//     return next(
//       new AppError(
//         "pooja, astrologer, poojaRequestForm, poojaDate, startTime, endTime are required",
//         400,
//       ),
//     );
//   }

//   if (!["online", "offline","group"].includes(poojaType)) {
//     return next(new AppError("poojaType must be online or offline group", 400));
//   }

//   const user = await User.findById(userId);
//   if (!user) return next(new AppError("User not found", 404));

//   const poojaDoc = await Pooja.findById(pooja);
//   if (!poojaDoc || !poojaDoc.status) {
//     return next(new AppError("Pooja not found", 404));
//   }

//   const assign = await AssignPoojaAstrologer.findOne({
//     pooja,
//     astrologer,
//     status: true,
//   });
//   if (!assign) {
//     return next(new AppError("Astrologer not available for this pooja", 400));
//   }

//   const basePrice =
//     poojaType === "offline"
//       ? Number(assign.assignOfflinePrice) || 0
//       : Number(assign.assignOnlinePrice) || 0;

//   let customIds = Array.isArray(customizationIds) ? customizationIds : [];
//   if (typeof customizationIds === "string") {
//     try {
//       customIds = JSON.parse(customizationIds);
//     } catch {
//       customIds = [];
//     }
//   }

//   let customTotal = 0;
//   if (customIds.length) {
//     const customs = await PoojaCustomization.find({
//       _id: { $in: customIds },
//       status: true,
//     });
//     if (customs.length !== customIds.length) {
//       return next(new AppError("Invalid customization", 400));
//     }
//     customTotal = customs.reduce((s, c) => s + (Number(c.price) || 0), 0);
//   }

//   const amount = basePrice + customTotal;
//   const gstPercentage = poojaDoc.gstPercentage ?? 18;
//   const gstAmount = Math.round(((amount * gstPercentage) / 100) * 100) / 100;
//   const totalAmount = amount + gstAmount;

//   if ((user.wallet?.balance || 0) < totalAmount) {
//     return next(new AppError("Insufficient wallet balance", 400));
//   }

//   const session = await mongoose.startSession();
//   session.startTransaction();
//   try {
//     await lockWallet(userId, totalAmount, session);

//     const [txn] = await PoojaTransaction.create(
//       [
//         {
//           user: userId,
//           pooja,
//           poojaCustomization: customIds,
//           poojaType,
//           poojaRequestForm,
//           PaymentMethod: "wallet",
//           astrologer,
//           // ─── Changed: auto accepted ───
//           poojaStatus: "accepted",
//           amount,
//           gstAmount,
//           totalAmount,
//           poojaDate,
//           startTime,
//           endTime,
//           status: "success",
//           timeline: [
//             {
//               action: "booked",
//               by: "user",
//               byId: userId,
//               note: "Pooja booked, wallet amount locked",
//               meta: { totalAmount },
//               at: new Date(),
//             },
//             {
//               action: "accepted",
//               by: "system",
//               note: "Auto accepted on booking",
//               meta: {},
//               at: new Date(),
//             },
//           ],
//         },
//       ],
//       { session },
//     );

//     await createLedger(
//       {
//         type: "poojaBooking",
//         entryType: "debit",
//         user: userId,
//         astrologer,
//         poojaTransaction: txn._id,
//         pooja,
//         amount: totalAmount,
//         gstAmount,
//         status: "success",
//         userDescription: "Pooja booking - amount locked in wallet",
//         description: "Pooja booking",
//       },
//       session,
//     );

//     await session.commitTransaction();
//     session.endSession();

//     res.status(201).json({
//       status: true,
//       message: "Pooja booked successfully. Astrologer auto-accepted.",
//       data: txn,
//     });
//   } catch (err) {
//     await session.abortTransaction();
//     session.endSession();
//     return next(new AppError(err.message || "Booking failed", 400));
//   }
// });

exports.createPoojaTransaction = catchAsync(async (req, res, next) => {
  const {
    pooja,
    customizationIds = [],
    astrologer,
    poojaType = "online",
    poojaRequestForm,
    poojaDate,
    startTime,
    endTime,
    city,
    address,
  } = req.body;

  const userId = req.user._id;

  if (
    !pooja ||
    !astrologer ||
    !poojaRequestForm ||
    !poojaDate ||
    !startTime ||
    !endTime
  ) {
    return next(
      new AppError(
        "pooja, astrologer, poojaRequestForm, poojaDate, startTime, endTime are required",
        400,
      ),
    );
  }

  if (!["online", "offline", "group"].includes(poojaType)) {
    return next(
      new AppError("poojaType must be online, offline or group", 400),
    );
  }

  // Offline pooja ke liye city required
  if (poojaType === "offline" && !city && !address) {
    return next(new AppError("city and address are required for offline pooja", 400));
  }

  const user = await User.findById(userId);
  if (!user) return next(new AppError("User not found", 404));

  const poojaDoc = await Pooja.findById(pooja);
  if (!poojaDoc || !poojaDoc.status) {
    return next(new AppError("Pooja not found", 404));
  }

  const assign = await AssignPoojaAstrologer.findOne({
    pooja,
    astrologer,
    status: true,
  });
  if (!assign) {
    return next(new AppError("Astrologer not available for this pooja", 400));
  }

  const astro = await Astrologer.findById(astrologer);
  if (!astro) return next(new AppError("Astrologer not found", 404));

  // ─── Price (server-side calculate) ───
  const basePrice =
    poojaType === "offline"
      ? Number(assign.assignOfflinePrice) || 0
      : Number(assign.assignOnlinePrice) || 0;

  let customIds = Array.isArray(customizationIds) ? customizationIds : [];
  if (typeof customizationIds === "string") {
    try {
      customIds = JSON.parse(customizationIds);
    } catch {
      customIds = [];
    }
  }

  let customTotal = 0;
  if (customIds.length) {
    const customs = await PoojaCustomization.find({
      _id: { $in: customIds },
      status: true,
    });
    if (customs.length !== customIds.length) {
      return next(new AppError("Invalid customization", 400));
    }
    customTotal = customs.reduce((s, c) => s + (Number(c.price) || 0), 0);
  }

  const amount = round2(basePrice + customTotal);
  const gstPercentage = poojaDoc.gstPercentage ?? 18;
  const gstAmount = round2((amount * gstPercentage) / 100);
  const totalAmount = round2(amount + gstAmount);

  if (totalAmount <= 0) {
    return next(new AppError("Invalid booking amount", 400));
  }

  // ─── Commission split ───
  // Astrologer ka hissa: GST ke bina wale `amount` par
  const astroCommissionPercent = Number(astro.poojaCommission) || 0;
  const astrologerCommissionAmount = round2(
    (amount * astroCommissionPercent) / 100,
  );

  // Platform ka hissa: totalAmount (GST included) - astrologer ka hissa
  const platFormCommissionAmount = round2(
    totalAmount - astrologerCommissionAmount,
  );

  // Pooja prices INR mein hain, isliye currency INR rakhi hai
  const currency = "INR";

  // ─── Razorpay order ───
  let razorpayOrder;
  try {
    razorpayOrder = await getRazorpay().orders.create({
      amount: Math.round(totalAmount * 100), // paise
      currency,
      receipt: `pooja_${Date.now()}`,
      notes: { type: "pooja", user: String(userId), pooja: String(pooja) },
    });
  } catch (err) {
    console.error("Razorpay order error:", err?.error || err.message);
    return next(new AppError("Unable to create payment order", 502));
  }

  // ─── Pending booking (payment ke baad webhook accept karega) ───
  const txn = await PoojaTransaction.create({
    user: userId,
    pooja,
    poojaCustomization: customIds,
    poojaType,
    poojaRequestForm,
    city: poojaType === "offline" ? city : undefined,
    address: poojaType === "offline" ? address : "",
    PaymentMethod: "online",
    astrologer,
    poojaStatus: "confirmation_pending",
    amount,
    gstAmount,
    totalAmount,
    poojaDate,
    startTime,
    endTime,
    orderId: razorpayOrder.id,
    status: "pending",
    timeline: [
      {
        action: "booked",
        by: "user",
        byId: userId,
        note: "Pooja booking created, awaiting payment",
        meta: { totalAmount, orderId: razorpayOrder.id },
        at: new Date(),
      },
    ],
  });

  // ─── Ledger (pending) — webhook isko success karega ───
  await Transaction.create({
    type: "poojaBooking",
    entryType: "debit",
    user: userId,
    astrologer,
    poojaTransaction: txn._id,
    pooja,
    amount: totalAmount,
    platFormCommissionPercent: round2(100 - astroCommissionPercent),
    astrologerCommissionPercent: astroCommissionPercent,
    platFormCommissionAmount,
    astrologerCommissionAmount,
    gstAmount,
    currency,
    orderId: razorpayOrder.id,
    status: "pending",
    description: "Pooja booking",
    userDescription: "Pooja booking - payment pending",
  });

  res.status(201).json({
    status: true,
    message: "Booking created. Please proceed to payment.",
    data: {
      transaction: txn,
      razorpayOrder: {
        orderId: razorpayOrder.id,
        amount: Math.round(totalAmount * 100),
        currency,
        key: process.env.RAZOR_KEY_ID_TEST,
      },
      priceBreakdown: { amount, gstAmount, totalAmount, currency },
    },
  });
});


// ====================== 2. WEBHOOK ======================
// exports.poojaTransactionWebhook = async (req, res) => {
//   const secret = process.env.POOJA_RAZORPAY_WEBHOOK_SECRET;

//   try {
//     // ─── Signature verify (RAW body pe) ───
//     const rawBody = Buffer.isBuffer(req.body)
//       ? req.body
//       : Buffer.from(JSON.stringify(req.body));

//     const expected = crypto
//       .createHmac("sha256", secret)
//       .update(rawBody)
//       .digest("hex");
//     const received = String(req.headers["x-razorpay-signature"] || "");

//     const a = Buffer.from(expected);
//     const b = Buffer.from(received);
//     if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
//       return res
//         .status(400)
//         .json({ status: "error", message: "Invalid signature" });
//     }

//     const event = Buffer.isBuffer(req.body)
//       ? JSON.parse(rawBody.toString("utf8"))
//       : req.body;

//     // Sirf captured / failed handle karenge
//     if (!["payment.captured", "payment.failed"].includes(event.event)) {
//       return res.status(200).json({ status: "ignored" });
//     }

//     const paymentEntity = event.payload?.payment?.entity;
//     const orderId = paymentEntity?.order_id;

//     if (!orderId) {
//       console.warn("Pooja webhook: order_id missing, ignoring.");
//       return res.status(200).json({ status: "ignored" });
//     }

//     const existing = await PoojaTransaction.findOne({ orderId }).select(
//       "_id status totalAmount user astrologer",
//     );
//     if (!existing) {
//       console.log("Pooja transaction not found for orderId:", orderId);
//       return res.status(200).json({ status: "ignored" });
//     }

//     const isSuccess = event.event === "payment.captured";

//     // ─────────────── FAILED ───────────────
//     // Razorpay ek order pe multiple attempts allow karta hai, isliye sirf
//     // "pending" ko failed karte hain; baad mein success aaye toh upgrade ho jayega.
//     if (!isSuccess) {
//       const failed = await PoojaTransaction.findOneAndUpdate(
//         { _id: existing._id, status: "pending" },
//         {
//           $set: {
//             status: "failed",
//             transactionId: paymentEntity.id,
//             updatedAt: new Date(),
//           },
//           $push: {
//             timeline: {
//               action: "payment_failed",
//               by: "system",
//               note: paymentEntity.error_description || "Payment failed",
//               meta: { paymentId: paymentEntity.id },
//               at: new Date(),
//             },
//           },
//         },
//         { new: true },
//       );

//       if (failed) {
//         await Transaction.findOneAndUpdate(
//           { poojaTransaction: existing._id, type: "poojaBooking" },
//           {
//             $set: {
//               status: "failed",
//               transactionId: paymentEntity.id,
//               userDescription: "Pooja booking - payment failed",
//             },
//           },
//         );
//       }
//       return res.status(200).json({ status: "ok" });
//     }

//     // ─────────────── SUCCESS ───────────────

//     // Amount tamper / mismatch check
//     const expectedPaise = Math.round(existing.totalAmount * 100);
//     if (Number(paymentEntity.amount) !== expectedPaise) {
//       console.error("Pooja webhook amount mismatch", {
//         orderId,
//         expectedPaise,
//         got: paymentEntity.amount,
//       });
//       return res.status(200).json({ status: "ignored" });
//     }

//     // Atomic + idempotent: sirf pending/failed se success hoga, ek hi baar
//     const txn = await PoojaTransaction.findOneAndUpdate(
//       { _id: existing._id, status: { $in: ["pending", "failed"] } },
//       {
//         $set: {
//           status: "success",
//           poojaStatus: "accepted", // auto accepted (pehle wallet flow jaisa)
//           transactionId: paymentEntity.id,
//           updatedAt: new Date(),
//         },
//         $push: {
//           timeline: {
//             $each: [
//               {
//                 action: "payment_success",
//                 by: "system",
//                 note: "Online payment received",
//                 meta: { paymentId: paymentEntity.id },
//                 at: new Date(),
//               },
//               {
//                 action: "accepted",
//                 by: "system",
//                 note: "Auto accepted after payment",
//                 meta: {},
//                 at: new Date(),
//               },
//             ],
//           },
//         },
//       },
//       { new: true },
//     );

//     if (!txn) {
//       // Duplicate webhook — already processed
//       return res.status(200).json({ status: "duplicate" });
//     }

//     // Ledger: existing pending entry update karo (naya mat banao)
//     const ledger = await Transaction.findOneAndUpdate(
//       { poojaTransaction: txn._id, type: "poojaBooking" },
//       {
//         $set: {
//           status: "success",
//           transactionId: paymentEntity.id,
//           orderId,
//           isSettled: false,
//           userDescription: `Pooja booking payment of ₹${txn.totalAmount}`,
//         },
//       },
//       { new: true }
//     ).lean();

//     // ─── Commission split ───
//     // Pehle ledger se lo (createPoojaTransaction me store hua tha),
//     // na mile to yahin recalculate karo
//     let astroPercent;
//     let platformPercent;
//     let astrologerCommissionAmount;
//     let platFormCommissionAmount;

//     if (ledger && Number(ledger.astrologerCommissionPercent) > 0) {
//       astroPercent = Number(ledger.astrologerCommissionPercent);
//       platformPercent = Number(ledger.platFormCommissionPercent);
//       astrologerCommissionAmount = Number(ledger.astrologerCommissionAmount);
//       platFormCommissionAmount = Number(ledger.platFormCommissionAmount);
//     } else {
//       const astro = await Astrologer.findById(txn.astrologer)
//         .select("poojaCommission")
//         .lean();
//       astroPercent = Number(astro?.poojaCommission) || 0;
//       platformPercent = round2(100 - astroPercent);
//       // astrologer ka hissa: GST ke bina `amount` par
//       astrologerCommissionAmount = round2((txn.amount * astroPercent) / 100);
//       // platform ka hissa: totalAmount (GST included) - astrologer ka hissa
//       platFormCommissionAmount = round2(
//         txn.totalAmount - astrologerCommissionAmount,
//       );
//     }

//     if (!ledger) {
//       await Transaction.create({
//         type: "poojaBooking",
//         entryType: "debit",
//         user: txn.user,
//         astrologer: txn.astrologer,
//         poojaTransaction: txn._id,
//         pooja: txn.pooja,
//         amount: txn.totalAmount,
//         gstAmount: txn.gstAmount || 0,
//         orderId,
//         status: "success",
//         isSettled: false,
//         description: "Pooja booking payment successful (manual)",
//         userDescription: `Pooja booking payment of ₹${txn.totalAmount}`,
//       });
//     }

//     return res.status(200).json({
//       status: "ok",
//       message: "Pooja transaction processed successfully",
//       data: txn,
//     });
//   } catch (error) {
//     console.error("Error processing manual pooja success:", error.message);
//     return res.status(500).json({ status: "error", message: error.message });
//   }
// };

// ====================== 2. WEBHOOK ======================
exports.poojaTransactionWebhook = async (req, res) => {
  const secret = process.env.POOJA_RAZORPAY_WEBHOOK_SECRET;

  try {
    // ─── Signature verify (RAW body pe) ───
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(JSON.stringify(req.body));

    const expected = crypto
      .createHmac("sha256", secret)
      .update(rawBody)
      .digest("hex");
    const received = String(req.headers["x-razorpay-signature"] || "");

    const a = Buffer.from(expected);
    const b = Buffer.from(received);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res
        .status(400)
        .json({ status: "error", message: "Invalid signature" });
    }

    const event = Buffer.isBuffer(req.body)
      ? JSON.parse(rawBody.toString("utf8"))
      : req.body;

    // Sirf captured / failed handle karenge
    if (!["payment.captured", "payment.failed"].includes(event.event)) {
      return res.status(200).json({ status: "ignored" });
    }

    const paymentEntity = event.payload?.payment?.entity;
    const orderId = paymentEntity?.order_id;

    if (!orderId) {
      console.warn("Pooja webhook: order_id missing, ignoring.");
      return res.status(200).json({ status: "ignored" });
    }

    const existing = await PoojaTransaction.findOne({ orderId }).select(
      "_id status totalAmount user astrologer",
    );
    if (!existing) {
      console.log("Pooja transaction not found for orderId:", orderId);
      return res.status(200).json({ status: "ignored" });
    }

    const isSuccess = event.event === "payment.captured";

    // ─────────────── FAILED ───────────────
    // Razorpay ek order pe multiple attempts allow karta hai, isliye sirf
    // "pending" ko failed karte hain; baad mein success aaye toh upgrade ho jayega.
    if (!isSuccess) {
      const failed = await PoojaTransaction.findOneAndUpdate(
        { _id: existing._id, status: "pending" },
        {
          $set: {
            status: "failed",
            transactionId: paymentEntity.id,
            updatedAt: new Date(),
          },
          $push: {
            timeline: {
              action: "payment_failed",
              by: "system",
              note: paymentEntity.error_description || "Payment failed",
              meta: { paymentId: paymentEntity.id },
              at: new Date(),
            },
          },
        },
        { new: true },
      );

      if (failed) {
        await Transaction.findOneAndUpdate(
          { poojaTransaction: existing._id, type: "poojaBooking" },
          {
            $set: {
              status: "failed",
              transactionId: paymentEntity.id,
              userDescription: "Pooja booking - payment failed",
            },
          },
        );
      }
      return res.status(200).json({ status: "ok" });
    }

    // ─────────────── SUCCESS ───────────────

    // Amount tamper / mismatch check
    const expectedPaise = Math.round(existing.totalAmount * 100);
    if (Number(paymentEntity.amount) !== expectedPaise) {
      console.error("Pooja webhook amount mismatch", {
        orderId,
        expectedPaise,
        got: paymentEntity.amount,
      });
      return res.status(200).json({ status: "ignored" });
    }

    // Atomic + idempotent: sirf pending/failed se success hoga, ek hi baar
    const txn = await PoojaTransaction.findOneAndUpdate(
      { _id: existing._id, status: { $in: ["pending", "failed"] } },
      {
        $set: {
          status: "success",
          poojaStatus: "booked", // "accepted" schema enum mein nahi tha
          transactionId: paymentEntity.id,
          updatedAt: new Date(),
        },
        $push: {
          timeline: {
            $each: [
              {
                action: "payment_success",
                by: "system",
                note: "Online payment received",
                meta: { paymentId: paymentEntity.id },
                at: new Date(),
              },
              {
                action: "confirmed",
                by: "system",
                note: "Auto confirmed after payment",
                meta: {},
                at: new Date(),
              },
            ],
          },
        },
      },
      { new: true },
    );

    if (!txn) {
      // Duplicate webhook — already processed
      return res.status(200).json({ status: "duplicate" });
    }

    // ─── Ledger: same poojaBooking doc ko update karo (naya doc nahi) ───
    const ledger = await Transaction.findOneAndUpdate(
      { poojaTransaction: txn._id, type: "poojaBooking" },
      {
        $set: {
          status: "success",
          transactionId: paymentEntity.id,
          orderId,
          isSettled: false,
          userDescription: `Pooja booking payment of ₹${txn.totalAmount}`,
          astrologerDescription: "Pooja booking - earning credited",
        },
      },
      { new: true },
    ).lean();

    if (!ledger) {
      // Create controller ne doc banaya hi hota hai; yahan aaye to data issue hai
      console.error("Pooja webhook: poojaBooking ledger missing", {
        poojaTransaction: txn._id,
        orderId,
      });
      return res
        .status(500)
        .json({ status: "error", message: "Ledger missing" });
    }

    // ─── Astrologer wallet credit (create ke time store hua commission) ───
    const astrologerCommissionAmount =
      Number(ledger.astrologerCommissionAmount) || 0;

    if (astrologerCommissionAmount > 0) {
      await Astrologer.updateOne(
        { _id: txn.astrologer },
        {
          $inc: {
            "wallet.lockedBalance": astrologerCommissionAmount,
          },
        },
      );
    }

    return res.status(200).json({ status: "ok" });
  } catch (error) {
    console.error("Pooja webhook error:", error.message);
    // 500 pe Razorpay retry karega
    return res.status(500).json({ status: "error", message: error.message });
  }
};


// ====================== 3. TEST WEBHOOK (MOCK) ======================
exports.testWebhookPooja = async (req, res) => {
  try {
    const { orderId } = req.body;
    const paymentId = `pay_test_${Date.now()}`;

    if (!orderId) {
      return res
        .status(400)
        .json({ status: "error", message: "orderId is required" });
    }

    const existing = await PoojaTransaction.findOne({ orderId }).select(
      "_id status totalAmount user astrologer",
    );
    if (!existing) {
      return res
        .status(404)
        .json({ status: "error", message: "Pooja transaction not found" });
    }

    // Atomic + idempotent: sirf pending/failed se success hoga, ek hi baar
    const txn = await PoojaTransaction.findOneAndUpdate(
      { _id: existing._id, status: { $in: ["pending", "failed"] } },
      {
        $set: {
          status: "success",
          poojaStatus: "booked",
          transactionId: paymentId,
          updatedAt: new Date(),
        },
        $push: {
          timeline: {
            $each: [
              {
                action: "payment_success",
                by: "system",
                note: "Online payment received (test webhook)",
                meta: { paymentId },
                at: new Date(),
              },
              {
                action: "confirmed",
                by: "system",
                note: "Auto confirmed after payment",
                meta: {},
                at: new Date(),
              },
            ],
          },
        },
      },
      { new: true },
    );

    if (!txn) {
      return res.status(200).json({
        status: "duplicate",
        message: "Already processed",
      });
    }

    // ─── Ledger: same poojaBooking doc ko update karo ───
    const ledger = await Transaction.findOneAndUpdate(
      { poojaTransaction: txn._id, type: "poojaBooking" },
      {
        $set: {
          status: "success",
          transactionId: paymentId,
          orderId,
          isSettled: false,
          userDescription: `Pooja booking payment of ₹${txn.totalAmount}`,
          astrologerDescription: "Pooja booking - earning credited",
        },
      },
      { new: true },
    ).lean();

    if (!ledger) {
      console.error("Test pooja webhook: poojaBooking ledger missing", {
        poojaTransaction: txn._id,
        orderId,
      });
      return res
        .status(500)
        .json({ status: "error", message: "Ledger missing" });
    }

    // ─── Astrologer wallet credit ───
    const astrologerCommissionAmount =
      Number(ledger.astrologerCommissionAmount) || 0;

    if (astrologerCommissionAmount > 0) {
      await Astrologer.updateOne(
        { _id: txn.astrologer },
        {
          $inc: {
            "wallet.lockedBalance": astrologerCommissionAmount,
          },
        },
      );
    }

    return res.status(200).json({
      status: "ok",
      message: "Payment success simulated",
      data: {
        orderId,
        paymentId,
        totalAmount: txn.totalAmount,
        astrologerCredited: astrologerCommissionAmount,
        platformCommission: ledger.platFormCommissionAmount,
      },
    });
  } catch (error) {
    console.error("Test pooja webhook error:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};


// ====================== 2. MY LIST ======================
exports.getMyPoojaTransactions = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const lang = req.user.preferredLanguage || "en";
  const {
    page: currentPage,
    limit: currentLimit,
    poojaStatus,
    status,
    isGroupPooja,
  } = req.query;

  const query = { user: userId };

  console.log("==================", userId);

  if (poojaStatus) query.poojaStatus = poojaStatus;
  if (status) query.status = status;

  // By default isGroupPooja = false lekar chalna
  // const filterGroupPooja = String(isGroupPooja).toLowerCase() === "true";

  // // Linked Pooja model se matching pooja IDs nikalna
  // const matchingPoojaIds = await Pooja.find({
  //   isGroupPooja: filterGroupPooja,
  // }).distinct("_id");

  // query.pooja = { $in: matchingPoojaIds };

  // console.log("-----------------------------", query);

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    PoojaTransaction,
    null,
    query,
  );

  const list = await PoojaTransaction.find(query)
    .populate("pooja", "name shortDescription image isGroupPooja")
    .populate("astrologer", "name displayName profileImage")
    .populate("poojaCustomization", "name price image")
    .populate("poojaRequestForm")
    .populate("city")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

    console.log("+++++++++++++++++++++++++", list)

  const txnIds = list.map((t) => t._id);

  // Ratings for these transactions
  const ratings = await Rating.find({
    user: userId,
    poojaTransaction: { $in: txnIds },
  }).lean();

  const ratingMap = {};
  for (const r of ratings) {
    ratingMap[String(r.poojaTransaction)] = r;
  }

  const flattenMap = (mapField, preferredLang) => {
    if (!mapField) return "";
    if (mapField instanceof Map) {
      return mapField.get(preferredLang) || mapField.get("en") || "";
    }
    if (typeof mapField === "object") {
      return mapField[preferredLang] || mapField.en || "";
    }
    return "";
  };

  // Current time in IST — compute once, use for all
  const nowIST = moment().tz("Asia/Kolkata");

  const data = list.map((t) => {
    const obj = t.toObject();

    const txnIsGroupPooja = Boolean(
      t.pooja?.isGroupPooja ?? obj.pooja?.isGroupPooja ?? false,
    );
    obj.isGroupPooja = txnIsGroupPooja;

    if (obj.pooja) {
      obj.pooja.name = getLocalizedValue(t.pooja.name, lang) || "";
      obj.pooja.shortDescription =
        getLocalizedValue(t.pooja.shortDescription, lang) || "";
      obj.pooja.isGroupPooja = txnIsGroupPooja;
    }
    if (obj.astrologer) {
      obj.astrologer.name = getLocalizedValue(t.astrologer.name, lang) || "";
      obj.astrologer.displayName =
        getLocalizedValue(t.astrologer.displayName, lang) || "";
    }
    if (Array.isArray(obj.poojaCustomization)) {
      obj.poojaCustomization = t.poojaCustomization.map((c) => ({
        _id: c._id,
        name: getLocalizedValue(c.name, lang) || "",
        price: c.price,
        image: c.image,
      }));
    }

    // Rating block
    const r = ratingMap[String(t._id)];
    if (r) {
      obj.rating = {
        _id: r._id,
        rating: r.rating,
        comment: flattenMap(r.comment, lang),
        reply: flattenMap(r.reply, lang),
        selectedTags: r.selectedTags || [],
        status: r.status,
        createdAt: r.createdAt,
      };
      obj.hasRated = true;
    } else {
      obj.rating = null;
      obj.hasRated = false;
    }

    // ✅ isSupportMessageAllowed — true till end of (poojaDate + 1 day) IST
    let isSupportMessageAllowed = false;
    if (t.poojaDate) {
      const allowedTill = moment
        .tz(t.poojaDate, "Asia/Kolkata")
        .add(1, "day")
        .endOf("day"); // agle din ka 23:59:59.999 IST

      isSupportMessageAllowed = nowIST.isSameOrBefore(allowedTill);
    }
    obj.isSupportMessageAllowed = isSupportMessageAllowed;

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Pooja transactions fetched successfully",
    data,
  });
});

// ====================== 3. GET ONE ======================
exports.getMyPoojaTransaction = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const lang = req.user.preferredLanguage || "en";

  const txn = await PoojaTransaction.findById(req.params.id)
    .populate("pooja", "name shortDescription image")
    .populate("astrologer", "name displayName profileImage")
    .populate("proposedAstrologer", "name displayName profileImage")
    .populate("poojaCustomization", "name price image")
    .populate("poojaRequestForm")
    .populate("city");

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (String(txn.user) !== String(userId)) {
    return next(new AppError("Not authorized", 403));
  }

  const obj = txn.toObject();

  if (obj.pooja) {
    obj.pooja.name = getLocalizedValue(txn.pooja.name, lang) || "";
    obj.pooja.shortDescription =
      getLocalizedValue(txn.pooja.shortDescription, lang) || "";
  }
  if (obj.astrologer) {
    obj.astrologer.name = getLocalizedValue(txn.astrologer.name, lang) || "";
    obj.astrologer.displayName =
      getLocalizedValue(txn.astrologer.displayName, lang) || "";
  }
  if (obj.proposedAstrologer) {
    obj.proposedAstrologer.name =
      getLocalizedValue(txn.proposedAstrologer.name, lang) || "";
    obj.proposedAstrologer.displayName =
      getLocalizedValue(txn.proposedAstrologer.displayName, lang) || "";
  }

  if (obj.city) {
    console.log(obj.city.name, "city name log", lang);
    obj.city = {
      _id: obj.city._id,
      name: getLocalizedValue(obj.city.name, lang) || "",
      status: obj.city.status,
    };
  }

  if (Array.isArray(obj.poojaCustomization)) {
    obj.poojaCustomization = txn.poojaCustomization.map((c) => ({
      _id: c._id,
      name: getLocalizedValue(c.name, lang) || "",
      price: c.price,
      image: c.image,
    }));
  }

  // Rating for this transaction
  const r = await Rating.findOne({
    user: userId,
    poojaTransaction: txn._id,
  }).lean();

  const flattenMap = (mapField, preferredLang) => {
    if (!mapField) return "";
    if (mapField instanceof Map) {
      return mapField.get(preferredLang) || mapField.get("en") || "";
    }
    if (typeof mapField === "object") {
      return mapField[preferredLang] || mapField.en || "";
    }
    return "";
  };

  if (r) {
    obj.rating = {
      _id: r._id,
      rating: r.rating,
      comment: flattenMap(r.comment, lang),
      reply: flattenMap(r.reply, lang),
      selectedTags: r.selectedTags || [],
      status: r.status,
      createdAt: r.createdAt,
    };
    obj.hasRated = true;
  } else {
    obj.rating = null;
    obj.hasRated = false;
  }

  // ✅ isSupportMessageAllowed — true till end of (poojaDate + 1 day) IST
  let isSupportMessageAllowed = false;
  if (txn.poojaDate) {
    const nowIST = moment().tz("Asia/Kolkata");
    const allowedTill = moment
      .tz(txn.poojaDate, "Asia/Kolkata")
      .add(1, "day")
      .endOf("day");

    isSupportMessageAllowed = nowIST.isSameOrBefore(allowedTill);
  }
  obj.isSupportMessageAllowed = isSupportMessageAllowed;

  res.status(200).json({
    status: true,
    message: "Pooja transaction fetched successfully",
    data: obj,
  });
});

// ====================== 4. USER ACCEPT (reschedule / reassign) ======================
exports.userAcceptPoojaAction = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (String(txn.user) !== String(userId)) {
    return next(new AppError("Not authorized", 403));
  }
  if (txn.poojaStatus !== "pending_user_action") {
    return next(new AppError("No pending action to accept", 400));
  }

  if (txn.pendingActionType === "reschedule") {
    if (txn.proposedPoojaDate) txn.poojaDate = txn.proposedPoojaDate;
    if (txn.proposedStartTime) txn.startTime = txn.proposedStartTime;
    if (txn.proposedEndTime) txn.endTime = txn.proposedEndTime;
  }

  if (txn.pendingActionType === "reassign" && txn.proposedAstrologer) {
    txn.previousAstrologer = txn.astrologer;
    txn.astrologer = txn.proposedAstrologer;
    if (txn.proposedPoojaDate) txn.poojaDate = txn.proposedPoojaDate;
    if (txn.proposedStartTime) txn.startTime = txn.proposedStartTime;
    if (txn.proposedEndTime) txn.endTime = txn.proposedEndTime;
  }

  txn.poojaStatus = "confirmed";
  txn.pendingActionType = "";
  txn.proposedBy = "";
  txn.proposedNote = "";
  txn.proposedAstrologer = undefined;
  txn.proposedPoojaDate = undefined;
  txn.proposedStartTime = undefined;
  txn.proposedEndTime = undefined;

  addTimeline(
    txn,
    "user_accepted_change",
    "user",
    userId,
    "User accepted new schedule/astrologer",
  );
  await txn.save();

  res.status(200).json({
    status: true,
    message: "Accepted successfully. Pooja confirmed.",
    data: txn,
  });
});

// ====================== 5. USER REJECT PENDING ACTION → cancel + full refund ======================
exports.userRejectPoojaAction = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const { reason = "" } = req.body;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (String(txn.user) !== String(userId)) {
    return next(new AppError("Not authorized", 403));
  }
  if (txn.poojaStatus !== "pending_user_action") {
    return next(new AppError("No pending action to reject", 400));
  }

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    await unlockWallet(txn.user, txn.totalAmount, session);

    txn.poojaStatus = "cancel";
    txn.cancelBy = "user";
    txn.cancelReason = reason || "User rejected reschedule/reassign";
    txn.refundAmount = txn.totalAmount;
    txn.cancelCharge = 0;
    txn.status = "refunded";
    txn.pendingActionType = "";
    addTimeline(
      txn,
      "user_rejected_change_cancelled",
      "user",
      userId,
      txn.cancelReason,
    );
    await txn.save({ session });

    await createLedger(
      {
        type: "poojaRefund",
        entryType: "credit",
        user: txn.user,
        astrologer: txn.astrologer,
        poojaTransaction: txn._id,
        pooja: txn.pooja,
        amount: txn.totalAmount,
        status: "success",
        userDescription: "Full refund - rejected reschedule/reassign",
        description: "Pooja refund",
      },
      session,
    );

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      status: true,
      message: "Rejected. Booking cancelled and amount refunded to wallet.",
      data: txn,
    });
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    return next(e);
  }
});

// ====================== 6. USER CANCEL (with possible cancel charge) ======================
exports.userCancelPooja = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const { reason = "" } = req.body;
  const txn = await PoojaTransaction.findById(req.params.id);

  if (!txn) return next(new AppError("Transaction not found", 404));
  if (String(txn.user) !== String(userId)) {
    return next(new AppError("Not authorized", 403));
  }
  if (["cancel", "complete", "ongoing"].includes(txn.poojaStatus)) {
    return next(new AppError("Cannot cancel in current status", 400));
  }

  const assign = await AssignPoojaAstrologer.findOne({
    pooja: txn.pooja,
    astrologer: txn.astrologer,
  });

  const charge = calcCancelCharge(
    assign,
    txn.totalAmount,
    txn.poojaDate,
    txn.startTime,
  );

  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { refund, charge: applied } = await settleCancel(
      txn.user,
      txn.totalAmount,
      charge,
      session,
    );

    txn.poojaStatus = "cancel";
    txn.cancelBy = "user";
    txn.cancelReason = reason || "Cancelled by user";
    txn.cancelCharge = applied;
    txn.refundAmount = refund;
    txn.status = "refunded";
    txn.pendingActionType = "";
    addTimeline(txn, "user_cancelled", "user", userId, reason, {
      cancelCharge: applied,
      refund,
    });
    await txn.save({ session });

    if (refund > 0) {
      await createLedger(
        {
          type: "poojaRefund",
          entryType: "credit",
          user: txn.user,
          astrologer: txn.astrologer,
          poojaTransaction: txn._id,
          pooja: txn.pooja,
          amount: refund,
          refundAmount: refund,
          cancelChargeAmount: applied,
          status: "success",
          userDescription: "Pooja cancel refund",
          description: "Pooja refund",
        },
        session,
      );
    }

    if (applied > 0) {
      await createLedger(
        {
          type: "poojaCancelCharge",
          entryType: "debit",
          user: txn.user,
          astrologer: txn.astrologer,
          poojaTransaction: txn._id,
          pooja: txn.pooja,
          amount: applied,
          cancelChargeAmount: applied,
          refundAmount: refund,
          status: "success",
          userDescription: "Pooja cancellation charge",
          description: "Pooja cancel charge",
        },
        session,
      );
    }

    await session.commitTransaction();
    session.endSession();

    res.status(200).json({
      status: true,
      message: "Pooja cancelled",
      data: {
        transaction: txn,
        cancelCharge: applied,
        refund,
      },
    });
  } catch (e) {
    await session.abortTransaction();
    session.endSession();
    return next(e);
  }
});
