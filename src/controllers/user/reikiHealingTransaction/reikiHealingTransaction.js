/* eslint-disable no-else-return */
const ReikiHealingTransaction = require("../../../models/reikiHealingTransaction");
const ReikiHealing = require("../../../models/reikiHealing");
const User = require("../../../models/user");
const Notification = require("../../../models/notification");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getName = require("../../../utils/getName");
const pagination = require("../../../utils/pagination");

// ====================== CREATE REIKI HEALING TRANSACTION ======================
exports.createReikiHealingTransaction = catchAsync(async (req, res, next) => {
  const { reikiHealing, quantity = 1, PaymentMethod, referralCode } = req.body;

  const userId = req.user._id;

  if (!reikiHealing) {
    return next(new AppError("reikiHealing is required", 400));
  }

  if (!["online", "cod"].includes(PaymentMethod)) {
    return next(new AppError("Payment method must be 'online' or 'cod'", 400));
  }

  const user = await User.findById(userId);
  if (!user) return next(new AppError("User not found", 404));

  const healingDoc = await ReikiHealing.findById(reikiHealing);
  if (!healingDoc) return next(new AppError("Reiki Healing not found", 404));
  if (!healingDoc.status)
    return next(new AppError("Reiki Healing is not available", 400));

  const qty = Number(quantity);
  const sellPrice = Number(healingDoc.sellPrice || 0);
  const totalAmount = qty * sellPrice;
  const gstPercent = Number(healingDoc.gst || 18);
  const gstAmount = Math.round(totalAmount * (gstPercent / 100));
  const grandTotal = totalAmount + gstAmount;

  const merchantOrderId = `REIKI_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  const transactionData = {
    user: userId,
    reikiHealing,
    quantity: qty,
    price: Number(healingDoc.price || sellPrice),
    sellPrice,
    PaymentMethod,
    totalAmount,
    gstAmount,
    grandTotal,
    deliverStatus: "pending",
    paymentStatus: "pending",
    orderId: merchantOrderId,
  };

  if (referralCode) {
    transactionData.referralCode = referralCode;
  }

  const newTransaction = await ReikiHealingTransaction.create(transactionData);

  // Send Notification
  try {
    await Notification.create({
      recipient: userId,
      recipientModel: "User",
      title: "Reiki Healing Booked Successfully!",
      message: `Your Reiki Healing session has been booked. Order ID: ${merchantOrderId}`,
      type: "product_purchased",
      referenceId: newTransaction._id,
      referenceModel: "ReikiHealingTransaction",
    });
  } catch (notifError) {
    console.error("Notification error:", notifError.message);
  }

  const responseData = {
    transaction: newTransaction,
  };

  if (PaymentMethod === "online") {
    responseData.merchantOrderId = merchantOrderId;
    responseData.paymentAmount = grandTotal;
    responseData.customer = {
      name: getName(user.name, user.preferredLanguage) || "",
      email: user.email || "",
      phone: user.mobile || user.phone || "",
    };
    responseData.url = `https://reikhealing.astrofirst.in?name=${encodeURIComponent(getName(user.name, user.preferredLanguage) || "")}&email=${encodeURIComponent(user.email || "test@gmail.com")}&phone=${encodeURIComponent(user.mobile || user.phone || "")}&amount=${grandTotal}&merchantOrderId=${merchantOrderId}`;
  }

  res.status(201).json({
    status: true,
    message:
      PaymentMethod === "online"
        ? "Reiki Healing booking created. Please proceed to payment in webview."
        : "Reiki Healing booked successfully (COD)",
    data: responseData,
  });
});

// ====================== VERIFY INDICONNECT REIKI HEALING TRANSACTION ======================
exports.verifyIndiconnectReikiHealingTransaction = async (req, res, next) => {
  try {
    const { merchantOrderId, indicTransactionId, status } = req.body;

    if (!merchantOrderId) {
      return next(new AppError("merchantOrderId is required", 400));
    }

    const transaction = await ReikiHealingTransaction.findOne({
      orderId: merchantOrderId,
    }).populate("user");

    if (!transaction) {
      return next(
        new AppError("Transaction not found for given merchantOrderId", 404),
      );
    }

    // ==================== SUCCESS CASE ====================
    if (status === "success" || status === "SUCCESS") {
      transaction.paymentStatus = "success";
      transaction.transactionId = indicTransactionId;
      transaction.deliverStatus = "dispatched";
      await transaction.save();

      try {
        await Notification.create({
          recipient: transaction.user._id,
          recipientModel: "User",
          title: "Payment Successful!",
          message: `Payment received for Reiki Healing Order ID: ${merchantOrderId}. Your session is being prepared.`,
          type: "product_purchased",
          referenceId: transaction._id,
          referenceModel: "ReikiHealingTransaction",
        });
      } catch (notifError) {
        console.error("Notification error:", notifError.message);
      }

      console.log(
        `✅ Reiki Healing Payment Success | Order: ${merchantOrderId} | Indic ID: ${indicTransactionId}`,
      );

      return res.status(200).json({
        status: "ok",
        message:
          "Payment verified successfully. Reiki Healing session is being prepared.",
      });
    }

    // ==================== FAILED CASE ====================
    else if (status === "failed" || status === "FAILED") {
      transaction.paymentStatus = "failed";
      transaction.transactionId = indicTransactionId || "";
      await transaction.save();

      console.log(
        `❌ Reiki Healing Payment Failed | Order: ${merchantOrderId}`,
      );

      return res.status(200).json({
        status: "ok",
        message: "Transaction marked as failed",
      });
    }

    // Unknown status
    else {
      console.warn(
        "Unhandled status in Indiconnect reiki healing callback:",
        status,
      );
      return res.status(200).json({ status: "ok" });
    }
  } catch (error) {
    console.error(
      "Error processing Indiconnect reiki healing payment callback:",
      error.message,
    );
    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
};

// ====================== GET ALL TRANSACTIONS (User) ======================
exports.getAllReikiHealingTransactions = catchAsync(async (req, res) => {
  const { page: currentPage, limit: currentLimit } = req.query;
  const userId = req.user._id;

  const query = { user: userId };

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ReikiHealingTransaction,
    null,
    query,
  );

  const transactions = await ReikiHealingTransaction.find(query)
    .populate("user", "name email")
    .populate("reikiHealing", "name thumbImage sellPrice price")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Reiki Healing transactions fetched successfully",
    data: transactions,
  });
});

// ====================== GET SINGLE TRANSACTION ======================
exports.getReikiHealingTransaction = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const transaction = await ReikiHealingTransaction.findById(req.params.id)
    .populate("user", "name email")
    .populate(
      "reikiHealing",
      "name thumbImage sellPrice price description benefits",
    );

  if (!transaction) return next(new AppError("Transaction not found", 404));

  if (transaction.user._id.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized access", 403));
  }

  res.status(200).json({
    status: true,
    message: "Transaction fetched successfully",
    data: transaction,
  });
});

// ====================== UPDATE (Cancel / Status) ======================
exports.updateReikiHealingTransaction = catchAsync(async (req, res, next) => {
  const { deliverStatus, paymentStatus } = req.body;
  const userId = req.user._id;

  const transaction = await ReikiHealingTransaction.findById(req.params.id);
  if (!transaction) return next(new AppError("Transaction not found", 404));

  if (transaction.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized", 403));
  }

  const updateData = {};
  if (deliverStatus) updateData.deliverStatus = deliverStatus;
  if (paymentStatus) updateData.paymentStatus = paymentStatus;

  const updated = await ReikiHealingTransaction.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true },
  ).populate("reikiHealing", "name");

  res.status(200).json({
    status: true,
    message: "Transaction updated successfully",
    data: updated,
  });
});
