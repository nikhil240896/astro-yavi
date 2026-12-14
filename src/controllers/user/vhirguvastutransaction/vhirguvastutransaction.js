/* eslint-disable no-else-return */
const User = require("../../../models/user");
const Notification = require("../../../models/notification");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getName = require("../../../utils/getName");
const pagination = require("../../../utils/pagination");
const VhirguVastu = require("../../../models/bhirguVastu");
const VhirguVastuTransaction = require("../../../models/vhirguvastutransaction");

// ====================== CREATE VHIRGU VASTU TRANSACTION ======================
exports.createVhirguVastuTransaction = catchAsync(async (req, res, next) => {
  const { vhirguVastu, quantity = 1, PaymentMethod, referralCode } = req.body;

  const userId = req.user._id;

  if (!vhirguVastu) {
    return next(new AppError("vhirguVastu is required", 400));
  }

  if (!["online", "cod"].includes(PaymentMethod)) {
    return next(new AppError("Payment method must be 'online' or 'cod'", 400));
  }

  const user = await User.findById(userId);
  if (!user) return next(new AppError("User not found", 404));

  const vastuDoc = await VhirguVastu.findById(vhirguVastu);
  if (!vastuDoc) return next(new AppError("VhirguVastu not found", 404));
  if (!vastuDoc.status)
    return next(new AppError("VhirguVastu is not available", 400));

  const qty = Number(quantity);
  const sellPrice = Number(vastuDoc.sellPrice || 0);
  const totalAmount = qty * sellPrice;
  const gstPercent = Number(vastuDoc.gst || 18);
  const gstAmount = Math.round(totalAmount * (gstPercent / 100));
  const grandTotal = totalAmount + gstAmount;

  const merchantOrderId = `VASTU_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  const transactionData = {
    user: userId,
    vhirguVastu,
    quantity: qty,
    price: Number(vastuDoc.price || sellPrice),
    PaymentMethod,
    totalAmount,
    gstAmount,
    grandTotal,
    paymentStatus: "pending",
    orderId: merchantOrderId,
  };

  if (referralCode) {
    transactionData.referralCode = referralCode;
  }

  const newTransaction = await VhirguVastuTransaction.create(transactionData);

  // Send Notification
  try {
    await Notification.create({
      recipient: userId,
      recipientModel: "User",
      title: "VhirguVastu Order Placed Successfully!",
      message: `Your VhirguVastu order has been placed. Order ID: ${merchantOrderId}`,
      type: "product_purchased",
      referenceId: newTransaction._id,
      referenceModel: "VhirguVastuTransaction",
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
    responseData.url = `https://shop.astrofirst.in?name=${encodeURIComponent(getName(user.name, user.preferredLanguage) || "")}&email=${encodeURIComponent(user.email || "test@gmail.com")}&phone=${encodeURIComponent(user.mobile || user.phone || "")}&amount=${grandTotal}&merchantOrderId=${merchantOrderId}`;
  }

  res.status(201).json({
    status: true,
    message:
      PaymentMethod === "online"
        ? "VhirguVastu order created. Please proceed to payment in webview."
        : "VhirguVastu order placed successfully (COD)",
    data: responseData,
  });
});

// ====================== VERIFY INDICONNECT VHIRGU VASTU TRANSACTION ======================
exports.verifyIndiconnectVhirguVastuTransaction = async (req, res, next) => {
  try {
    const { merchantOrderId, indicTransactionId, status } = req.body;

    if (!merchantOrderId) {
      return next(new AppError("merchantOrderId is required", 400));
    }

    const transaction = await VhirguVastuTransaction.findOne({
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
      await transaction.save();

      try {
        await Notification.create({
          recipient: transaction.user._id,
          recipientModel: "User",
          title: "Payment Successful!",
          message: `Payment received for VhirguVastu Order ID: ${merchantOrderId}.`,
          type: "product_purchased",
          referenceId: transaction._id,
          referenceModel: "VhirguVastuTransaction",
        });
      } catch (notifError) {
        console.error("Notification error:", notifError.message);
      }

      console.log(
        `✅ VhirguVastu Payment Success | Order: ${merchantOrderId} | Indic ID: ${indicTransactionId}`,
      );

      return res.status(200).json({
        status: "ok",
        message: "Payment verified successfully.",
      });
    }

    // ==================== FAILED CASE ====================
    else if (status === "failed" || status === "FAILED") {
      transaction.paymentStatus = "failed";
      transaction.transactionId = indicTransactionId || "";
      await transaction.save();

      console.log(`❌ VhirguVastu Payment Failed | Order: ${merchantOrderId}`);

      return res.status(200).json({
        status: "ok",
        message: "Transaction marked as failed",
      });
    }

    // Unknown status
    else {
      console.warn(
        "Unhandled status in Indiconnect VhirguVastu callback:",
        status,
      );
      return res.status(200).json({ status: "ok" });
    }
  } catch (error) {
    console.error(
      "Error processing Indiconnect VhirguVastu payment callback:",
      error.message,
    );
    return res.status(500).json({
      status: "error",
      message: error.message,
    });
  }
};

// ====================== UPDATE (Cancel / Status) ======================
exports.updateVhirguVastuTransaction = catchAsync(async (req, res, next) => {
  const { paymentStatus } = req.body;
  const userId = req.user._id;

  const transaction = await VhirguVastuTransaction.findById(req.params.id);
  if (!transaction) return next(new AppError("Transaction not found", 404));

  if (transaction.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized", 403));
  }

  const updateData = {};
  if (paymentStatus) updateData.paymentStatus = paymentStatus;

  const updated = await VhirguVastuTransaction.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true },
  ).populate("vhirguVastu", "name");

  res.status(200).json({
    status: true,
    message: "Transaction updated successfully",
    data: updated,
  });
});

// ====================== GET ALL TRANSACTIONS (User) ======================
exports.getAllVhirguVastuTransactions = catchAsync(async (req, res) => {
  const { page: currentPage, limit: currentLimit } = req.query;
  const userId = req.user._id;

  const query = { user: userId };

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    VhirguVastuTransaction,
    null,
    query,
  );

  const transactions = await VhirguVastuTransaction.find(query)
    .populate("user", "name email")
    .populate("shipping")
    .populate("vhirguVastu", "name thumbImage sellPrice price")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "VhirguVastu transactions fetched successfully",
    data: transactions,
  });
});

// ====================== GET SINGLE TRANSACTION ======================
exports.getVhirguVastuTransaction = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const transaction = await VhirguVastuTransaction.findById(req.params.id)
    .populate("user", "name email")
    .populate("shipping")
    .populate(
      "vhirguVastu",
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
