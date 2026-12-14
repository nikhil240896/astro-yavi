const HoroscopePlan = require("../../../models/horoscopePlan");
const HoroscopeTransaction = require("../../../models/horoscopeTransaction");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const calculateHoroscopeExpiryDate = require("../../../utils/calculateHoroscopeExpiryDate");
const getName = require("../../../utils/getName");



exports.createHoroscopeTransaction = catchAsync(async (req, res, next) => {
  const { horoscopePlan } = req.body;

  const userId = req.user._id;

  if (!horoscopePlan) {
    return next(new AppError("horoscopePlan is required", 400));
  }

  // ====================== USER ======================

  const user = await User.findById(userId);

  // ====================== PLAN ======================

  const plan = await HoroscopePlan.findById(horoscopePlan);

  if (!plan) {
    return next(new AppError("Horoscope plan not found", 404));
  }

  const amount = Number(plan.price || 0);

  if (amount <= 0) {
    return next(new AppError("Invalid horoscope amount", 400));
  }

  // ====================== GST ======================

  const gst = Number(plan.gst || 18);

  const gstAmount = Math.round(amount * (gst / 100));

  const grandTotal = amount + gstAmount;

  // ====================== ORDER ID ======================

  const merchantOrderId = `HORO_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  // const expiryDate =
  //       calculateHoroscopeExpiryDate(plan.duration, plan.durationUnit);

  // ====================== CREATE TRANSACTION ======================

  const transaction =
    await HoroscopeTransaction.create({
      user: userId,
      horoscopePlan,
      orderId: merchantOrderId,
      amount,
      gstAmount,
      // expiryDate,
      status: "pending",
    });

  // ====================== NOTIFICATION ======================

  // try {
  //   await Notification.create({
  //     recipient: userId,
  //     recipientModel: "User",
  //     title: "Horoscope Order Created!",
  //     message: `Your Horoscope order has been created successfully. Order ID: ${merchantOrderId}`,
  //     type: "product_purchased",
  //     referenceId: transaction._id,
  //     referenceModel: "HoroscopeTransaction",
  //   });
  // } catch (notifError) {
  //   console.error(
  //     "Notification error:",
  //     notifError.message
  //   );
  // }

  // ====================== RESPONSE ======================

  res.status(201).json({
    status: true,
    message: "Horoscope transaction created successfully",
    data: {
      transaction,
      merchantOrderId,
      paymentAmount: grandTotal,

      // Payment URL
      url: `https://reikhealing.astrofirst.in?name=${encodeURIComponent(
        getName(
          user.name,
          user.preferredLanguage
        ) || ""
      )}&email=${encodeURIComponent(
        user.email || "test@gmail.com"
      )}&phone=${encodeURIComponent(
        user.mobile || ""
      )}&amount=${grandTotal}&merchantOrderId=${merchantOrderId}`,
    },
  });
});



exports.verifyIndiconnectHoroscopeTransaction = async (req, res, next) => {
  try {
    const { merchantOrderId, indicTransactionId, status } = req.body;

    if (!merchantOrderId) {
      return next(new AppError("merchantOrderId is required", 400));
    }

    const transaction = await HoroscopeTransaction.findOne({ orderId: merchantOrderId })
      .populate("user")
      .populate("horoscopePlan");

    if (!transaction) {
      return next(new AppError("Transaction not found for given merchantOrderId", 404));
    }

    // ====================== SUCCESS CASE ======================
    if (status === "success" || status === "SUCCESS") {
      transaction.status = "success";
      transaction.transactionId = indicTransactionId;

      // Expiry Date Calculation
      transaction.expiryDate =
        calculateHoroscopeExpiryDate(transaction.horoscopePlan.duration, transaction.horoscopePlan.durationUnit);

      await transaction.save();

      // Notification
      // try {
      //   await Notification.create({
      //     recipient: transaction.user._id,
      //     recipientModel: "User",
      //     title: "Payment Successful!",
      //     message: `Payment received for Horoscope Order ID: ${merchantOrderId}.`,
      //     type: "product_purchased",
      //     referenceId: transaction._id,
      //     referenceModel:
      //       "HoroscopeTransaction",
      //   });
      // } catch (notifError) {
      //   console.error("Notification error:", notifError.message);
      // }

      return res.status(200).json({
        status: "ok",
        message: "Payment verified successfully. Horoscope activated.",
      });
    }

    // ====================== FAILED CASE ======================

    else if (status === "failed" || status === "FAILED") {
      transaction.status = "failed";
      transaction.transactionId = indicTransactionId || "";

      await transaction.save();

      return res.status(200).json({
        status: "ok",
        message: "Transaction marked as failed",
      });
    }
  } catch (error) {
    console.error(
      "Error processing horoscope payment callback:",
      error.message
    );

    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
};



// exports.horoscopeWebhook = async (req, res) => {
//   try {
//     const signature = req.headers["x-razorpay-signature"];

//     if (!signature) {
//       return res.status(400).json({ error: "Signature missing" });
//     }

//     const expectedSignature = crypto
//       .createHmac("sha256", process.env.RAZOR_WEBHOOK_SECRET)
//       .update(req.body)
//       .digest("hex");

//     if (expectedSignature !== signature) {
//       console.error("Invalid webhook signature");
//       return res.status(400).json({ error: "Invalid signature" });
//     }

//     const event = JSON.parse(req.body.toString());
//     const paymentEntity = event.payload?.payment?.entity;

//     console.log("Razorpay Event:", event.event);

//     switch (event.event) {

//       case "payment.captured": {
//         await HoroscopeTransaction.findOneAndUpdate(
//           { razorpayOrderId: paymentEntity.order_id },
//           {
//             status: "success",
//             razorpayPaymentId: paymentEntity.id,
//           }
//         );

//         console.log("Payment success - Order:", paymentEntity.order_id);
//         break;
//       }

//       case "payment.failed": {
//         await HoroscopeTransaction.findOneAndUpdate(
//           { razorpayOrderId: paymentEntity.order_id },
//           {
//             status: "failed",
//             razorpayPaymentId: paymentEntity.id,
//           }
//         );

//         console.log("Payment failed:", paymentEntity.error_description);
//         break;
//       }

//       default:
//         console.log("Unhandled event:", event.event);
//     }

//     return res.status(200).json({ received: true });

//   } catch (error) {
//     console.error("Webhook processing error:", error);
//     return res.status(500).json({ error: "Webhook failed" });
//   }
// };