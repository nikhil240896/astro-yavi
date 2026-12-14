/* eslint-disable no-unreachable */
/* eslint-disable no-unused-vars */

// const Transaction = require("../../../models/transaction");
// const AppError = require("../../../utils/AppError");
// const catchAsync = require("../../../utils/catchAsync");
// const getLocalizedValue = require("../../../utils/getLocalizedValue");
// const Platform = require("../../../models/platformSetting");
// const User = require("../../../models/user");
// const Astrologer = require("../../../models/asteroLogerSchema");
// const ChatSession = require("../../../models/chatSession");

// const getPlainNumber = (encodedNumber) => {
//   const decoded = decodeURIComponent(encodedNumber);
//   return decoded.replace(/^\+91/, "");
// };

// const parseCallDuration = (duration) => {
//   if (!duration) return 0;
//   const [hours, minutes, seconds] = duration.split(":").map(Number);
//   return (hours || 0) * 3600 + (minutes || 0) * 60 + (seconds || 0);
// };

// exports.knowlarityWebhook = catchAsync(async (req, res) => {
//   const { data } = req.body;

//   const userNumber = getPlainNumber(data.caller_id);
//   const astrologerNumber = getPlainNumber(data.receiver_id);
//   const callDuration = parseCallDuration(data.duration);
//   const callTransferStatus = data.call_transfer_status;
//   const recordingUrl = data.recording_url || "";


//   try {
//     const user = await User.findOne({ mobile: userNumber });
//     const astrologer = await Astrologer.findOne({ mobile: astrologerNumber });

//     if (!user || !astrologer) {
//       return res.status(404).json({
//         status: 404,
//         message: "User or Astrologer not found",
//       });
//     }

//     const io = req.app.locals.io;
//     const RedisManager = req.app.locals.RedisManager;

//     // ====================== LOCALIZED NAMES ======================
//     const userName =
//       getLocalizedValue(user.name, "en") || user.displayName || "User";

//     const astrologerName =
//       getLocalizedValue(astrologer.name, "en") ||
//       astrologer.displayName?.en ||
//       astrologer.name?.en ||
//       "Astrologer";

//     const astrologerSocket = await RedisManager.getConnection(
//       astrologer._id.toString(),
//       "astrologer",
//     );
//     const userSocket = await RedisManager.getConnection(
//       user._id.toString(),
//       "user",
//     );

//     // Find active voice call session
//     const voiceCallSession = await ChatSession.findOne({
//       user: user._id,
//       astrologer: astrologer._id,
//       type: "voice",
//       status: { $in: ["active", "paused"] },
//     });

//     if (!voiceCallSession) {
//       return res.status(404).json({
//         status: 404,
//         message: "No active voice call session found",
//       });
//     }

//     // Update session
//     voiceCallSession.status = "ended";
//     voiceCallSession.endedAt = new Date();
//     voiceCallSession.totalActiveDuration = callDuration;
//     voiceCallSession.recordingUrl = recordingUrl;

//     const platform = await Platform.findOne();
//     const isCommission = platform ? platform.isCommission : true;
//     const existingSessions = await ChatSession.countDocuments({
//       user: user._id,
//     });
//     const isFree = existingSessions === 1;
//     const freeMinutesTotal = isFree ? platform?.freeChatMinute || 2 : 0;
//     const voicePrice = astrologer.pricing.voice;
//     const freePrice = astrologer.freeChatPrice;
//     const minutes = Math.ceil(callDuration / 60) || 1;
//     const freeMinutesUsed = isFree ? Math.min(freeMinutesTotal, minutes) : 0;
//     const paidMinutes = minutes - freeMinutesUsed;
//     const totalAmount = voicePrice * paidMinutes;
//     let freeAmountAccrued = 0;
//     if (isFree && freePrice > 0) {
//       freeAmountAccrued = freeMinutesUsed * freePrice;
//     }

//     voiceCallSession.isFree = isFree;
//     voiceCallSession.freeMinutes = freeMinutesTotal;
//     voiceCallSession.freeAmountAccrued = freeAmountAccrued;
//     await voiceCallSession.save();

//     const initialLockedValue = voicePrice;

//     // Tracked purely for the Transaction record (see below).
//     let sessionCommission = 0;
//     let sessionGst = 0;
//     let sessionTds = 0;

//     if (callTransferStatus === "Connected") {
//       console.log("Call connected, processing transaction.");

//       // Refund initial locked amount if free
//       if (
//         isFree &&
//         freeMinutesUsed > 0 &&
//         voiceCallSession.totalActiveDuration <= freeMinutesTotal * 60
//       ) {
//         if (user.wallet.lockedBalance > 0) {
//           user.wallet.balance += initialLockedValue;
//           user.wallet.lockedBalance = Math.max(
//             0,
//             user.wallet.lockedBalance - initialLockedValue,
//           );
//           await user.save({ validateBeforeSave: false });
//         }
//       }

//       // Deduct and lock for paid minutes
//       if (paidMinutes > 0) {
//         const paidAmount = voicePrice * paidMinutes;
//         if (user.wallet.balance < paidAmount) {
//           throw new AppError("Insufficient balance for paid minutes", 400);
//         }
//         user.wallet.balance -= paidAmount;
//         user.wallet.lockedBalance += paidAmount;
//         await user.save({ validateBeforeSave: false });

//         // Transfer to astrologer — base the astrologer's share on
//         // paidAmount (what THIS call actually billed), not on
//         // user.wallet.lockedBalance, since that can carry stray/leftover
//         // locked amounts from elsewhere and throws the commission off.
//         const grossToAstro = paidAmount;
//         sessionCommission = parseFloat(
//           (grossToAstro * (astrologer.commission / 100)).toFixed(2),
//         );

//         await Astrologer.findByIdAndUpdate(astrologer._id, {
//           $inc: { "wallet.lockedBalance": sessionCommission },
//         });
//         user.wallet.lockedBalance = 0;
//         await user.save({ validateBeforeSave: false });
//       }

//       // Free amount accrual for astrologer — commission/TDS deduction
//       // removed, astrologer gets the full free-accrued amount.
//       if (freeAmountAccrued > 0) {
//         const netFree = freeAmountAccrued;
//         await Astrologer.findByIdAndUpdate(astrologer._id, {
//           $inc: { "wallet.lockedBalance": netFree },
//         });
//       }

//       // Create Transaction
//       const transaction = await Transaction.create({
//         amount: totalAmount,
//         user: user._id,
//         astrologer: astrologer._id,
//         description: `Voice call with ${astrologerName} for ${minutes} minute${minutes > 1 ? "s" : ""}`,
//         astroDescription: `Voice call with ${userName} for ${minutes} minute${minutes > 1 ? "s" : ""}`,
//         status: "success",
//         type: "voice",
//         duration: minutes,
//         // commissionAmount = amount credited to astrologer's lockedBalance
//         // for the paid-minutes portion (see sessionCommission above).
//         // gstAmount/tdsAmount always 0 now.
//         commission: astrologer.commission || 0,
//         commissionAmount: sessionCommission,
//         gstAmount: sessionGst,
//         tdsAmount: sessionTds,
//       });

//       // Socket Events
//       if (userSocket) {
//         io.to(userSocket).emit("voiceCallCompleted", {
//           message: "Voice call session has been completed",
//           voiceCallSessionId: voiceCallSession._id,
//         });
//       }
//       if (astrologerSocket) {
//         io.to(astrologerSocket).emit("voiceCallCompleted", {
//           message: "Voice call session has been completed",
//           voiceCallSessionId: voiceCallSession._id,
//         });
//       }
//     } else {
//       // Failed / Not Connected
//       if (user.wallet.lockedBalance > 0) {
//         user.wallet.balance += user.wallet.lockedBalance;
//         user.wallet.lockedBalance = 0;
//         await user.save({ validateBeforeSave: false });
//       }

//       if (userSocket) {
//         io.to(userSocket).emit("walletUpdate", {
//           balance: user.wallet.balance,
//           lockedBalance: user.wallet.lockedBalance,
//         });
//       }
//     }

//     // Reset Astrologer Status
//     astrologer.isBusy = false;
//     astrologer.maxWaitingTime = 0;
//     await astrologer.save();

//     // Final Socket Broadcast
//     const endReason =
//       callTransferStatus === "Connected" ? "Call ended" : "Call not connected";
//     if (userSocket)
//       io.to(userSocket).emit("voiceCallSessionEnded", {
//         voiceCallSessionId: voiceCallSession._id,
//         reason: endReason,
//       });
//     if (astrologerSocket)
//       io.to(astrologerSocket).emit("voiceCallSessionEnded", {
//         voiceCallSessionId: voiceCallSession._id,
//         reason: endReason,
//       });

//     io.emit("astrologerStatus", {
//       astrologerId: astrologer._id,
//       status: astrologer.status,
//       isBusy: false,
//     });

//     res.status(200).json({
//       status: 200,
//       message: "Webhook processed successfully",
//     });
//   } catch (error) {
//     console.error("Knowlarity Webhook Error:", error.message);
//     res.status(error.statusCode || 500).json({
//       status: error.statusCode || 500,
//       message: `Failed to process webhook: ${error.message}`,
//     });
//   }
// });




const Transaction = require("../../../models/transaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const Platform = require("../../../models/platformSetting");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const ChatSession = require("../../../models/chatSession");

const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));

// const getPlainNumber = (encodedNumber) => {
//   const decoded = decodeURIComponent(encodedNumber);
//   return decoded.replace(/^\+91/, "");
// };

const getPlainNumber = (encodedNumber) => {
  if (!encodedNumber) return "";
  
  let number = decodeURIComponent(encodedNumber).trim();
  
  // +91, 91, 0 se start hone wale cases handle karo
  number = number.replace(/^\+91/, "");
  number = number.replace(/^91/, "");
  number = number.replace(/^0/, "");
  
  return number;
};

const parseCallDuration = (duration) => {
  if (!duration) return 0;
  const [hours, minutes, seconds] = duration.split(":").map(Number);
  return (hours || 0) * 3600 + (minutes || 0) * 60 + (seconds || 0);
};

exports.knowlarityWebhook = catchAsync(async (req, res) => {
  const { data } = req.body;

  const userNumber = getPlainNumber(data.caller_id);
  const astrologerNumber = getPlainNumber(data.receiver_id);
  const callDuration = parseCallDuration(data.duration);
  const callTransferStatus = data.call_transfer_status;
  const recordingUrl = data.recording_url || "";

  return res.status(200).json({
    message: "Webhook received successfully",
    data:data,
  })


  try {
    const user = await User.findOne({ mobile: userNumber });
    const astrologer = await Astrologer.findOne({ mobile: astrologerNumber });

    if (!user || !astrologer) {
      return res.status(404).json({
        status: 404,
        message: "User or Astrologer not found",
      });
    }

    const io = req.app.locals.io;
    const RedisManager = req.app.locals.RedisManager;

    // ====================== LOCALIZED NAMES ======================
    const userName = getLocalizedValue(user.name, "en") || "User";
    const astrologerName = getLocalizedValue(astrologer.name, "en") || "Astrologer";

    const astrologerSocket = await RedisManager.getConnection(
      astrologer._id.toString(),
      "astrologer",
    );
    const userSocket = await RedisManager.getConnection(
      user._id.toString(),
      "user",
    );

    // Find active voice call session
    const voiceCallSession = await ChatSession.findOne({
      user: user._id,
      astrologer: astrologer._id,
      type: "voice",
      status: { $in: ["active", "paused"] },
    });

    if (!voiceCallSession) {
      return res.status(404).json({
        status: 404,
        message: "No active voice call session found",
      });
    }

    // Update session
    voiceCallSession.status = "ended";
    voiceCallSession.endedAt = new Date();
    voiceCallSession.totalActiveDuration = callDuration;
    voiceCallSession.recordingUrl = recordingUrl;

    const platform = await Platform.findOne();
    
    const isFree = false;
    const freeMinutesTotal = 0;

    // ✅ session start pe jo price lock hua tha (fallback: purane sessions)
    const lockedPrice =
      voiceCallSession.calculationPrice !== undefined &&
      voiceCallSession.calculationPrice !== null
        ? Number(voiceCallSession.calculationPrice)
        : null;
    const voicePrice = lockedPrice ?? astrologer.pricing.voice;

    const freePrice = astrologer.freeChatPrice;
    const minutes = Math.ceil(callDuration / 60) || 1;
    const freeMinutesUsed = isFree ? Math.min(freeMinutesTotal, minutes) : 0;
    const paidMinutes = minutes - freeMinutesUsed;
    const totalAmount = voicePrice * paidMinutes;
    let freeAmountAccrued = 0;
    if (isFree && freePrice > 0) {
      freeAmountAccrued = freeMinutesUsed * freePrice;
    }

    voiceCallSession.isFree = isFree;
    voiceCallSession.freeMinutes = freeMinutesTotal;
    voiceCallSession.freeAmountAccrued = freeAmountAccrued;
    await voiceCallSession.save();

    const initialLockedValue = voicePrice;

    // ----------- COMMISSION (chat jaisa, GST/TDS nahi) -----------
    const commissionPercent = Number(astrologer.commission) || 0;
    const platformPercent = 100 - commissionPercent;
    let astrologerCommissionAmount = 0;
    let platFormCommissionAmount = 0;

    if (callTransferStatus === "Connected") {
      console.log("Call connected, processing transaction.");

      // Refund initial locked amount if free
      if (
        isFree &&
        freeMinutesUsed > 0 &&
        voiceCallSession.totalActiveDuration <= freeMinutesTotal * 60
      ) {
        if (user.wallet.lockedBalance > 0) {
          user.wallet.balance += initialLockedValue;
          user.wallet.lockedBalance = Math.max(
            0,
            user.wallet.lockedBalance - initialLockedValue,
          );
          await user.save({ validateBeforeSave: false });
        }
      }

      // Deduct and lock for paid minutes
      if (paidMinutes > 0) {
        const paidAmount = voicePrice * paidMinutes;
        if (user.wallet.balance < paidAmount) {
          throw new AppError("Insufficient balance for paid minutes", 400);
        }
        user.wallet.balance -= paidAmount;
        user.wallet.lockedBalance += paidAmount;
        await user.save({ validateBeforeSave: false });

        astrologerCommissionAmount = round2(
          (voicePrice * commissionPercent * paidMinutes) / 100,
        );
        platFormCommissionAmount = round2(
          (voicePrice * platformPercent * paidMinutes) / 100,
        );

        await Astrologer.findByIdAndUpdate(astrologer._id, {
          $inc: { "wallet.lockedBalance": astrologerCommissionAmount },
        });
        user.wallet.lockedBalance = 0;
        await user.save({ validateBeforeSave: false });
      }

      // Free amount accrual for astrologer — commission/TDS deduction
      // removed, astrologer gets the full free-accrued amount.
      if (freeAmountAccrued > 0) {
        const netFree = freeAmountAccrued;
        await Astrologer.findByIdAndUpdate(astrologer._id, {
          $inc: { "wallet.lockedBalance": netFree },
        });
      }

      // Create Transaction
      const transaction = await Transaction.create({
        amount: totalAmount,
        user: user._id,
        astrologer: astrologer._id,
        chatSession: voiceCallSession._id,
        description: `Voice call with ${astrologerName} for ${minutes} minute${minutes > 1 ? "s" : ""}`,
        astroDescription: `Voice call with ${userName} for ${minutes} minute${minutes > 1 ? "s" : ""}`,
        status: "success",
        type: "voice",
        duration: minutes,
        commission: commissionPercent,
        commissionAmount: astrologerCommissionAmount,
        platFormCommissionPercent: platformPercent,
        astrologerCommissionPercent: commissionPercent,
        platFormCommissionAmount,
        astrologerCommissionAmount,
      });

      // Socket Events
      if (userSocket) {
        io.to(userSocket).emit("voiceCallCompleted", {
          message: "Voice call session has been completed",
          voiceCallSessionId: voiceCallSession._id,
        });
      }
      if (astrologerSocket) {
        io.to(astrologerSocket).emit("voiceCallCompleted", {
          message: "Voice call session has been completed",
          voiceCallSessionId: voiceCallSession._id,
        });
      }
    } else {
      // Failed / Not Connected
      if (user.wallet.lockedBalance > 0) {
        user.wallet.balance += user.wallet.lockedBalance;
        user.wallet.lockedBalance = 0;
        await user.save({ validateBeforeSave: false });
      }

      if (userSocket) {
        io.to(userSocket).emit("walletUpdate", {
          balance: user.wallet.balance,
          lockedBalance: user.wallet.lockedBalance,
        });
      }
    }

    // Reset Astrologer Status
    astrologer.isBusy = false;
    astrologer.maxWaitingTime = 0;
    await astrologer.save();

    // Final Socket Broadcast
    const endReason =
      callTransferStatus === "Connected" ? "Call ended" : "Call not connected";
    if (userSocket)
      io.to(userSocket).emit("voiceCallSessionEnded", {
        voiceCallSessionId: voiceCallSession._id,
        reason: endReason,
      });
    if (astrologerSocket)
      io.to(astrologerSocket).emit("voiceCallSessionEnded", {
        voiceCallSessionId: voiceCallSession._id,
        reason: endReason,
      });

    io.emit("astrologerStatus", {
      astrologerId: astrologer._id,
      status: astrologer.status,
      isBusy: false,
    });

    res.status(200).json({
      status: 200,
      message: "Webhook processed successfully",
    });
  } catch (error) {
    console.error("Knowlarity Webhook Error:", error.message);
    res.status(error.statusCode || 500).json({
      status: error.statusCode || 500,
      message: `Failed to process webhook: ${error.message}`,
    });
  }
});