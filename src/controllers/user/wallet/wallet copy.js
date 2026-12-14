/* eslint-disable no-else-return */
const moment = require("moment-timezone");
const RechargePlan = require("../../../models/rechargePlan");
const Transaction = require("../../../models/transaction");
const Coupon = require("../../../models/coupon");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const { generateTransactionInvoice } = require("../../invoice/invoice");
const Razorpay = require("razorpay");
const crypto = require("crypto");
const ChatSession = require("../../../models/chatSession");
const TaxTransaction = require("../../../models/taxTransaction");

// ─────────────────────────────────────────────
// Helper: coupon IST ke hisaab se expire hua ya nahi
// expiryDate wale din ka poora din (IST 11:59:59 PM tak) valid rahega
// ─────────────────────────────────────────────
const isCouponExpiredIST = (expiryDate) => {
  const expiryEndOfDayIST = moment(expiryDate).tz("Asia/Kolkata").endOf("day");
  const nowIST = moment().tz("Asia/Kolkata");
  return nowIST.isAfter(expiryEndOfDayIST);
};

// ─────────────────────────────────────────────
// Helper: coupon se kitna bonus milega
// ─────────────────────────────────────────────
const getCouponBonus = (coupon, amount) => {
  if (coupon.discountType === "fixed") {
    return coupon.discountValue;
  }
  return (amount * coupon.discountValue) / 100;
};


// exports.rechargeWallet = catchAsync(async (req, res, next) => {
//   const { amount, gstAmount } = req.body;
//   const userId = req.user._id;
//   const gstIncludeAmount = amount + gstAmount;

//   const razorpay = new Razorpay({
//     key_id: process.env.RAZOR_KEY_ID_TEST,
//     key_secret: process.env.RAZOR_KEY_SECRET_TEST,
//   });

//   console.log(req.body, "body");

//   // Validate required fields
//   if (!amount) {
//     return next(new AppError("Amount is required", 400));
//   }

//   // Validate amount is a positive number
//   if (amount <= 0) {
//     return next(new AppError("Amount must be a positive number", 400));
//   }

//   // Check if user exists
//   const user = await User.findById(userId);
//   if (!user) {
//     return next(new AppError("User not found", 404));
//   }

//   let description = `Wallet recharge of ${amount}`;

//   console.log(gstIncludeAmount, "ds");
//   try {
//     // Create Razorpay order
//     const order = await razorpay.orders.create({
//       amount: Math.round(gstIncludeAmount * 100), // Convert to paise
//       currency: "INR",
//       receipt: `txn_wallet_${Date.now()}`,
//     });

//     console.log(order, "order");

//     // Create transaction record
//     const transaction = await Transaction.create({
//       amount,
//       gstAmount,
//       user: userId,
//       description,
//       status: "pending",
//       type: "walletRecharge",
//       orderId: order.id,
//       invoice: "",
//     });

//     res.status(201).json({
//       status: true,
//       message: "Wallet recharge order created successfully",
//       data: {
//         transaction,
//         razorpayOrder: {
//           orderId: order.id,
//           amount: gstIncludeAmount * 100, // In paise
//           key: process.env.RAZOR_KEY_ID_TEST,
//           currency: "INR",
//         },
//       },
//     });
//   } catch (error) {
//     return next(
//       new AppError(`Failed to create Razorpay order: ${error.message}`, 500),
//     );
//   }
// });


exports.rechargeWallet = catchAsync(async (req, res, next) => {
  const { amount, gstAmount = 0, couponCode } = req.body;
  const userId = req.user._id;
  const gstIncludeAmount = amount + gstAmount;

  const razorpay = new Razorpay({
    key_id: process.env.RAZOR_KEY_ID_TEST,
    key_secret: process.env.RAZOR_KEY_SECRET_TEST,
  });

  console.log(req.body, "body");

  // Validate required fields
  if (!amount) {
    return next(new AppError("Amount is required", 400));
  }

  // Validate amount is a positive number
  if (amount <= 0) {
    return next(new AppError("Amount must be a positive number", 400));
  }

  // Check if user exists
  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  // ─── Coupon validate (agar user ne apply kiya ho) ───
  let coupon = null;
  if (couponCode) {
    coupon = await Coupon.findOne({
      user: userId,
      code: couponCode.trim().toUpperCase(),
      isUsed: false,
    });

    if (!coupon) {
      return next(new AppError("Invalid or already used coupon", 400));
    }

    if (isCouponExpiredIST(coupon.expiryDate)) {
      return next(new AppError("Coupon has expired", 400));
    }
  }

  let description = `Wallet recharge of ${amount}`;

  console.log(gstIncludeAmount, "ds");
  try {
    // Create Razorpay order
    const order = await razorpay.orders.create({
      amount: Math.round(gstIncludeAmount * 100), // Convert to paise
      currency: "INR",
      receipt: `txn_wallet_${Date.now()}`,
    });

    console.log(order, "order");

    // Create transaction record
    const transaction = await Transaction.create({
      amount,
      gstAmount,
      user: userId,
      description,
      status: "pending",
      type: "walletRecharge",
      orderId: order.id,
      invoice: "",
      coupon: coupon ? coupon._id : undefined,
    });

    res.status(201).json({
      status: true,
      message: "Wallet recharge order created successfully",
      data: {
        transaction,
        razorpayOrder: {
          orderId: order.id,
          amount: gstIncludeAmount * 100, // In paise
          key: process.env.RAZOR_KEY_ID_TEST,
          currency: "INR",
        },
      },
    });
  } catch (error) {
    return next(
      new AppError(`Failed to create Razorpay order: ${error.message}`, 500),
    );
  }
});


// exports.walletWebhook = async (req, res) => {
//   const secret = process.env.RAZORPAY_WALLET_WEBHOOK_SECRET;

//   try {
//     const bodyString = JSON.stringify(req.body);
//     const shasum = crypto.createHmac("sha256", secret);
//     shasum.update(bodyString);
//     const digest = shasum.digest("hex");

//     if (digest === req.headers["x-razorpay-signature"]) {
//       const event = req.body;
//       const paymentEntity = event.payload.payment.entity;
//       const orderId = paymentEntity.order_id;

//       if (!orderId) {
//         console.warn("Order ID not found in this webhook, ignoring.");
//         return res.status(200).json({ status: "ignored" });
//       }

//       const transaction = await Transaction.findOne({ orderId }).populate(
//         "user",
//       );
//       if (!transaction) {
//         console.error("Transaction not found for orderId:", orderId);
//         return res
//           .status(404)
//           .json({ status: "error", message: "Transaction not found" });
//       }

//       if (event.event === "payment.captured") {
//         const user = await User.findById(transaction.user._id);
//         if (!user) {
//           console.error("User not found for transaction:", transaction._id);
//           return res
//             .status(400)
//             .json({ status: "error", message: "User not found" });
//         }

//         //create tax transaction record
//         await TaxTransaction.create({
//           user: transaction.user._id,
//           type: "walletRecharge",
//           amount: transaction.amount,
//           gstAmount: transaction.gstAmount,
//           orderId: transaction.orderId,
//           transactionId: paymentEntity.id,
//         });

//         let offerValue = transaction.amount;
//         const rechargePlan = await RechargePlan.findOne({
//           rechargeAmount: transaction.amount,
//         });
//         if (rechargePlan) {
//           if (rechargePlan.offerType === "fixed") {
//             offerValue = transaction.amount + rechargePlan.offerValue; // Fixed: use transaction.amount
//             transaction.description = `Wallet recharge of ${transaction.amount} with fixed offer of ${rechargePlan.offerValue}`;
//           } else if (rechargePlan.offerType === "percentage") {
//             const offerAmount =
//               (transaction.amount * rechargePlan.offerValue) / 100;
//             offerValue = transaction.amount + offerAmount; // Fixed: consistent calculation
//             transaction.description = `Wallet recharge of ${transaction.amount} with ${rechargePlan.offerValue}% offer`;
//           }
//         }

//         transaction.status = "success";
//         transaction.transactionId = paymentEntity.id;
//         await transaction.save();

//         user.wallet.balance += offerValue;
//         await user.save({ validateBeforeSave: false });

//         await generateTransactionInvoice(transaction._id);
//       } else if (event.event === "payment.failed") {
//         transaction.status = "failed";
//         transaction.transactionId = paymentEntity.id;
//         await transaction.save();
//       } else {
//         console.warn("Unhandled event:", event.event);
//         return res.status(200).json({ status: "ok" });
//       }

//       return res.status(200).json({ status: "ok" });
//     } else {
//       console.error("Invalid signature");
//       return res
//         .status(400)
//         .json({ status: "error", message: "Invalid signature" });
//     }
//   } catch (error) {
//     console.error("Error processing webhook:", error.message);
//     return res.status(500).json({ status: "error", message: error.message });
//   }
// };


// exports.testWalletRecharge = async (req, res) => {
//   try {
//     const { transactionId, status } = req.body;

//     if (!transactionId) {
//       return res.status(400).json({ status: "error", message: "transactionId is required" });
//     }

//     if (!["success", "failed"].includes(status)) {
//       return res.status(400).json({ status: "error", message: "status must be 'success' or 'failed'" });
//     }

//     console.log(`🔧 Test Wallet Recharge - Transaction ID: ${transactionId} | Status: ${status}`);

//     const transaction = await Transaction.findById(transactionId).populate("user");
//     if (!transaction) {
//       return res.status(404).json({ status: "error", message: "Transaction not found" });
//     }

//     if (status === "success") {
//       const user = await User.findById(transaction.user._id);
//       if (!user) {
//         return res.status(400).json({ status: "error", message: "User not found" });
//       }

//       // Tax Transaction Record
//       await TaxTransaction.create({
//         user: transaction.user._id,
//         type: "walletRecharge",
//         amount: transaction.amount,
//         gstAmount: transaction.gstAmount,
//         orderId: transaction.orderId,
//         transactionId: transaction.transactionId || `test_${Date.now()}`,
//       });

//       // Offer Logic
//       let offerValue = transaction.amount;
//       const rechargePlan = await RechargePlan.findOne({
//         rechargeAmount: transaction.amount,
//       });

//       if (rechargePlan) {
//         if (rechargePlan.offerType === "fixed") {
//           offerValue = transaction.amount + rechargePlan.offerValue;
//           transaction.description = `Wallet recharge of ${transaction.amount} with fixed offer of ${rechargePlan.offerValue}`;
//         } else if (rechargePlan.offerType === "percentage") {
//           const offerAmount = (transaction.amount * rechargePlan.offerValue) / 100;
//           offerValue = transaction.amount + offerAmount;
//           transaction.description = `Wallet recharge of ${transaction.amount} with ${rechargePlan.offerValue}% offer`;
//         }
//       }

//       transaction.status = "success";
//       await transaction.save();

//       user.wallet.balance += offerValue;
//       await user.save({ validateBeforeSave: false });

//       // await generateTransactionInvoice(transaction._id);

//       console.log(`✅ SUCCESS: ₹${offerValue} added to user wallet`);

//     } else if (status === "failed") {
//       transaction.status = "failed";
//       await transaction.save();
//       console.log(`❌ FAILED: Transaction marked as failed`);
//     }

//     return res.status(200).json({ 
//       status: "ok", 
//       message: `Transaction ${status} successfully processed` 
//     });

//   } catch (error) {
//     console.error("Test Recharge Error:", error.message);
//     return res.status(500).json({ status: "error", message: error.message });
//   }
// };


exports.walletWebhook = async (req, res) => {
  const secret = process.env.RAZORPAY_WALLET_WEBHOOK_SECRET;

  try {
    const bodyString = JSON.stringify(req.body);
    const shasum = crypto.createHmac("sha256", secret);
    shasum.update(bodyString);
    const digest = shasum.digest("hex");

    if (digest === req.headers["x-razorpay-signature"]) {
      const event = req.body;
      const paymentEntity = event.payload.payment.entity;
      const orderId = paymentEntity.order_id;

      if (!orderId) {
        console.warn("Order ID not found in this webhook, ignoring.");
        return res.status(200).json({ status: "ignored" });
      }

      const transaction = await Transaction.findOne({ orderId }).populate(
        "user",
      );
      if (!transaction) {
        console.error("Transaction not found for orderId:", orderId);
        return res
          .status(404)
          .json({ status: "error", message: "Transaction not found" });
      }

      // Razorpay webhook retry karta hai, isliye already processed ho to ignore karo
      if (transaction.status !== "pending") {
        console.warn(
          `Transaction ${transaction._id} already ${transaction.status}, ignoring.`,
        );
        return res.status(200).json({ status: "ok" });
      }

      if (event.event === "payment.captured") {
        const user = await User.findById(transaction.user._id);
        if (!user) {
          console.error("User not found for transaction:", transaction._id);
          return res
            .status(400)
            .json({ status: "error", message: "User not found" });
        }

        //create tax transaction record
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
        let couponApplied = false;

        // 1) Pehle coupon check karo (coupon ko priority hai)
        if (transaction.coupon) {
          const coupon = await Coupon.findOne({
            _id: transaction.coupon,
            user: transaction.user._id,
            isUsed: false,
          });

          if (coupon && !isCouponExpiredIST(coupon.expiryDate)) {
            // Atomic update: double use se bachne ke liye
            const markedUsed = await Coupon.findOneAndUpdate(
              { _id: coupon._id, isUsed: false },
              { isUsed: true },
              { new: true },
            );

            if (markedUsed) {
              const bonus = getCouponBonus(coupon, transaction.amount);
              offerValue = transaction.amount + bonus;
              couponApplied = true;

              transaction.couponBonusAmount = bonus;
              transaction.description =
                coupon.discountType === "fixed"
                  ? `Wallet recharge of ${transaction.amount} with coupon ${coupon.code} (fixed offer of ${coupon.discountValue})`
                  : `Wallet recharge of ${transaction.amount} with coupon ${coupon.code} (${coupon.discountValue}% offer)`;
            }
          }
        }

        // 2) Coupon apply nahi hua toh normal recharge plan logic
        if (!couponApplied) {
          const rechargePlan = await RechargePlan.findOne({
            rechargeAmount: transaction.amount,
          });

          if (rechargePlan) {
            if (rechargePlan.offerType === "fixed") {
              offerValue = transaction.amount + rechargePlan.offerValue;
              transaction.description = `Wallet recharge of ${transaction.amount} with fixed offer of ${rechargePlan.offerValue}`;
            } else if (rechargePlan.offerType === "percentage") {
              const offerAmount =
                (transaction.amount * rechargePlan.offerValue) / 100;
              offerValue = transaction.amount + offerAmount;
              transaction.description = `Wallet recharge of ${transaction.amount} with ${rechargePlan.offerValue}% offer`;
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
    } else {
      console.error("Invalid signature");
      return res
        .status(400)
        .json({ status: "error", message: "Invalid signature" });
    }
  } catch (error) {
    console.error("Error processing webhook:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};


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

    // Already processed transaction dobara process na ho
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

      // Tax Transaction Record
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
      let couponApplied = false;

      // 1) Pehle coupon check karo (coupon ko priority hai)
      if (transaction.coupon) {
        const coupon = await Coupon.findOne({
          _id: transaction.coupon,
          user: transaction.user._id,
          isUsed: false,
        });

        if (coupon && !isCouponExpiredIST(coupon.expiryDate)) {
          // Atomic update: double use se bachne ke liye
          const markedUsed = await Coupon.findOneAndUpdate(
            { _id: coupon._id, isUsed: false },
            { isUsed: true },
            { new: true },
          );

          if (markedUsed) {
            const bonus = getCouponBonus(coupon, transaction.amount);
            offerValue = transaction.amount + bonus;
            couponApplied = true;

            transaction.couponBonusAmount = bonus;
            transaction.description =
              coupon.discountType === "fixed"
                ? `Wallet recharge of ${transaction.amount} with coupon ${coupon.code} (fixed offer of ${coupon.discountValue})`
                : `Wallet recharge of ${transaction.amount} with coupon ${coupon.code} (${coupon.discountValue}% offer)`;
          }
        }
      }

      // 2) Coupon apply nahi hua toh normal recharge plan logic
      if (!couponApplied) {
        const rechargePlan = await RechargePlan.findOne({
          rechargeAmount: transaction.amount,
        });

        if (rechargePlan) {
          if (rechargePlan.offerType === "fixed") {
            offerValue = transaction.amount + rechargePlan.offerValue;
            transaction.description = `Wallet recharge of ${transaction.amount} with fixed offer of ${rechargePlan.offerValue}`;
          } else if (rechargePlan.offerType === "percentage") {
            const offerAmount = (transaction.amount * rechargePlan.offerValue) / 100;
            offerValue = transaction.amount + offerAmount;
            transaction.description = `Wallet recharge of ${transaction.amount} with ${rechargePlan.offerValue}% offer`;
          }
        }
      }

      transaction.status = "success";
      await transaction.save();

      user.wallet.balance += offerValue;
      await user.save({ validateBeforeSave: false });

      // await generateTransactionInvoice(transaction._id);

      console.log(
        `✅ SUCCESS: ₹${offerValue} added to user wallet ${couponApplied ? "(coupon applied)" : ""}`,
      );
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