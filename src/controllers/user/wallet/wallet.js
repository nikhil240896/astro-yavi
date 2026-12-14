const Razorpay = require("razorpay");
const crypto = require("crypto");
const moment = require("moment-timezone");
const mongoose = require("mongoose");
const Coupon = require("../../../models/coupon");
const CouponUsage = require("../../../models/couponUsage");
const User = require("../../../models/user");
const Transaction = require("../../../models/transaction");
const TaxTransaction = require("../../../models/taxTransaction");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const { generateTransactionInvoice } = require("../../invoice/invoice");

// ============================================
// RECHARGE WALLET
// ============================================
exports.rechargeWallet = catchAsync(async (req, res, next) => {
  const { amount, gstAmount = 0, code } = req.body;   // ← coupon ID hata diya, ab code aayega
  const userId = req.user._id;
  const gstIncludeAmount = amount + gstAmount;

  const razorpay = new Razorpay({
    key_id: process.env.RAZOR_KEY_ID_TEST,
    key_secret: process.env.RAZOR_KEY_SECRET_TEST,
  });

  // Basic validations
  if (!amount) {
    return next(new AppError("Amount is required", 400));
  }

  if (amount <= 0) {
    return next(new AppError("Amount must be a positive number", 400));
  }

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  let selectedCoupon = null;

  // ─────────── Coupon Validation by CODE ───────────
  if (code) {
    const normalizedCode = code.trim().toUpperCase();

    if (!normalizedCode) {
      return next(new AppError("Coupon code cannot be empty", 400));
    }

    const nowIST = moment().tz("Asia/Kolkata");

    selectedCoupon = await Coupon.findOne({
      code: normalizedCode,
      isActive: true,
      startDate: { $lte: nowIST.toDate() },
      endDate: { $gte: nowIST.toDate() },
      $or: [{ user: null }, { user: userId }],
    });

    if (!selectedCoupon) {
      return next(new AppError("Invalid or expired coupon code", 400));
    }

    // Check if already used by this user
    const alreadyUsed = await CouponUsage.findOne({
      user: userId,
      coupon: selectedCoupon._id,
    });

    if (alreadyUsed) {
      return next(new AppError("You have already used this coupon", 400));
    }

    // minRechargeAmount check
    if (amount < selectedCoupon.minRechargeAmount) {
      return next(
        new AppError(
          `Minimum recharge amount for this coupon is ₹${selectedCoupon.minRechargeAmount}`,
          400
        )
      );
    }
  }

  let description = `Wallet recharge of ${amount}`;

  try {
    const order = await razorpay.orders.create({
      amount: Math.round(gstIncludeAmount * 100),
      currency: "INR",
      receipt: `txn_wallet_${Date.now()}`,
    });

    const transaction = await Transaction.create({
      amount,
      gstAmount,
      user: userId,
      description,
      status: "pending",
      type: "walletRecharge",
      orderId: order.id,
      invoice: "",
      coupon: selectedCoupon ? selectedCoupon._id : undefined,
    });

    res.status(201).json({
      status: true,
      message: "Wallet recharge order created successfully",
      data: {
        transaction,
        razorpayOrder: {
          orderId: order.id,
          amount: gstIncludeAmount * 100,
          key: process.env.RAZOR_KEY_ID_TEST,
          currency: "INR",
        },
      },
    });
  } catch (error) {
    return next(
      new AppError(`Failed to create Razorpay order: ${error.message}`, 500)
    );
  }
});

// ============================================
// WALLET WEBHOOK
// ============================================
exports.walletWebhook = async (req, res) => {
  const secret = process.env.RAZORPAY_WALLET_WEBHOOK_SECRET;

  try {
    const bodyString = JSON.stringify(req.body);
    const shasum = crypto.createHmac("sha256", secret);
    shasum.update(bodyString);
    const digest = shasum.digest("hex");

    if (digest !== req.headers["x-razorpay-signature"]) {
      console.error("Invalid signature");
      return res.status(400).json({ status: "error", message: "Invalid signature" });
    }

    const event = req.body;
    const paymentEntity = event.payload.payment.entity;
    const orderId = paymentEntity.order_id;

    if (!orderId) {
      console.warn("Order ID not found in this webhook, ignoring.");
      return res.status(200).json({ status: "ignored" });
    }

    const transaction = await Transaction.findOne({ orderId }).populate("user");
    if (!transaction) {
      console.error("Transaction not found for orderId:", orderId);
      return res.status(404).json({ status: "error", message: "Transaction not found" });
    }

    // Already processed
    if (transaction.status !== "pending") {
      console.warn(`Transaction ${transaction._id} already ${transaction.status}, ignoring.`);
      return res.status(200).json({ status: "ok" });
    }

    if (event.event === "payment.captured") {
      const user = await User.findById(transaction.user._id);
      if (!user) {
        console.error("User not found for transaction:", transaction._id);
        return res.status(400).json({ status: "error", message: "User not found" });
      }

      // Tax Transaction
      await TaxTransaction.create({
        user: transaction.user._id,
        type: "walletRecharge",
        amount: transaction.amount,
        gstAmount: transaction.gstAmount,
        orderId: transaction.orderId,
        transactionId: paymentEntity.id,
      });

      // ─────────── Offer Logic ───────────
      let offerValue = transaction.amount;
      const userId = transaction.user._id;

      if (transaction.coupon) {
        const plan = await Coupon.findById(transaction.coupon);

        if (plan && plan.isActive) {
          // Double safety: amount check
          if (transaction.amount >= plan.minRechargeAmount) {
            if (plan.offerType === "fixed") {
              offerValue = transaction.amount + plan.offerValue;
              transaction.couponBonusAmount = plan.offerValue;
              transaction.description = `Wallet recharge of ${transaction.amount} with fixed offer of ${plan.offerValue}`;
            } else {
              const offerAmount = (transaction.amount * plan.offerValue) / 100;
              offerValue = transaction.amount + offerAmount;
              transaction.couponBonusAmount = offerAmount;
              transaction.description = `Wallet recharge of ${transaction.amount} with ${plan.offerValue}% offer`;
            }

            // Mark coupon as used
            await CouponUsage.findOneAndUpdate(
              { user: userId, coupon: plan._id },
              { user: userId, coupon: plan._id },
              { upsert: true, new: true }
            );
          }
        }
      }

      transaction.status = "success";
      transaction.transactionId = paymentEntity.id;
      await transaction.save();

      user.wallet.balance += offerValue;
      await user.save({ validateBeforeSave: false });

      await generateTransactionInvoice(transaction._id);
    } else if (event.event === "payment.failed") {
      transaction.status = "failed";
      transaction.transactionId = paymentEntity.id;
      await transaction.save();
    } else {
      console.warn("Unhandled event:", event.event);
      return res.status(200).json({ status: "ok" });
    }

    return res.status(200).json({ status: "ok" });
  } catch (error) {
    console.error("Error processing webhook:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};

// ============================================
// TEST WALLET RECHARGE
// ============================================
exports.testWalletRecharge = async (req, res) => {
  try {
    const { transactionId, status } = req.body;

    if (!transactionId) {
      return res.status(400).json({ status: "error", message: "transactionId is required" });
    }

    if (!["success", "failed"].includes(status)) {
      return res.status(400).json({ status: "error", message: "status must be 'success' or 'failed'" });
    }

    console.log(`🔧 Test Wallet Recharge - Transaction ID: ${transactionId} | Status: ${status}`);

    const transaction = await Transaction.findById(transactionId).populate("user");
    if (!transaction) {
      return res.status(404).json({ status: "error", message: "Transaction not found" });
    }

    if (transaction.status !== "pending") {
      return res.status(400).json({
        status: "error",
        message: `Transaction already ${transaction.status}`,
      });
    }

    if (status === "success") {
      const user = await User.findById(transaction.user._id);
      if (!user) {
        return res.status(400).json({ status: "error", message: "User not found" });
      }

      // Tax Transaction
      await TaxTransaction.create({
        user: transaction.user._id,
        type: "walletRecharge",
        amount: transaction.amount,
        gstAmount: transaction.gstAmount,
        orderId: transaction.orderId,
        transactionId: transaction.transactionId || `test_${Date.now()}`,
      });

      // ─────────── Offer Logic ───────────
      let offerValue = transaction.amount;
      const userId = transaction.user._id;

      if (transaction.coupon) {
        const plan = await Coupon.findById(transaction.coupon);

        if (plan && plan.isActive) {
          if (transaction.amount >= plan.minRechargeAmount) {
            if (plan.offerType === "fixed") {
              offerValue = transaction.amount + plan.offerValue;
              transaction.couponBonusAmount = plan.offerValue;
              transaction.description = `Wallet recharge of ${transaction.amount} with fixed offer of ${plan.offerValue}`;
            } else {
              const offerAmount = (transaction.amount * plan.offerValue) / 100;
              offerValue = transaction.amount + offerAmount;
              transaction.couponBonusAmount = offerAmount;
              transaction.description = `Wallet recharge of ${transaction.amount} with ${plan.offerValue}% offer`;
            }

            // Mark coupon as used
            await CouponUsage.findOneAndUpdate(
              { user: userId, coupon: plan._id },
              { user: userId, coupon: plan._id },
              { upsert: true, new: true }
            );
          }
        }
      }

      transaction.status = "success";
      await transaction.save();

      user.wallet.balance += offerValue;
      await user.save({ validateBeforeSave: false });

      console.log(`✅ SUCCESS: ₹${offerValue} added to user wallet`);
    } else if (status === "failed") {
      transaction.status = "failed";
      await transaction.save();
      console.log(`❌ FAILED: Transaction marked as failed`);
    }

    return res.status(200).json({
      status: "ok",
      message: `Transaction ${status} successfully processed`,
    });
  } catch (error) {
    console.error("Test Recharge Error:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};


exports.getWalletBalance = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  // Validate userId
  if (!userId) {
    return next(new AppError("User ID is required", 400));
  }

  // Check if user exists
  const user = await User.findById(userId).select("wallet");

  if (!user) {
    return next(new AppError("User not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Wallet balance fetched successfully",
    data: {
      wallet: {
        balance: user.wallet.balance,
        lockedBalance: user.wallet.lockedBalance,
      },
    },
  });
});