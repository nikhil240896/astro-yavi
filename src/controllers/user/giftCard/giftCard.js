const Astrologer = require("../../../models/asteroLogerSchema");
const GiftCard = require("../../../models/giftCard");
const Transaction = require("../../../models/transaction");
const Notification = require("../../../models/notification");
const User = require("../../../models/user");
const Bot = require("../../../models/bot");
const VirtualTemple = require("../../../models/virtualTemple");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const {
  chatNotificaion,
} = require("../../firebaseNotification/chatNotification");
const payoutConfig = require("../../../utils/payoutConfig");

exports.getAllGiftCards = catchAsync(async (req, res, next) => {
  const { search } = req.query;

  let query = {};

  if (search) {
    query.$or = [{ name: { $regex: search, $options: "i" } }];
  }

  const giftCards = await GiftCard.find(query).sort({ createdAt: -1 });

  res.status(200).json({
    status: true,

    message: "Gift cards fetched successfully",
    data: giftCards,
  });
});

// exports.sendGiftCard = catchAsync(async (req, res, next) => {
//   const { astrologerId, giftCardId } = req.body;

//   const userId = req.user._id;
//   const preferredLanguage = req.user.preferredLanguage || "en";

//   // Validate required fields
//   if (!userId || !astrologerId || !giftCardId) {
//     return next(
//       new AppError(
//         "User ID, astrologer ID, and gift card ID are required",
//         400,
//       ),
//     );
//   }

//   // Fetch user, astrologer, and gift card
//   const user = await User.findById(userId);
//   const astrologer = await Astrologer.findById(astrologerId);
//   const giftCard = await GiftCard.findById(giftCardId);

//   if (!user) {
//     return next(new AppError("User not found", 404));
//   }
//   if (!astrologer) {
//     return next(new AppError("Astrologer not found", 404));
//   }
//   if (!giftCard) {
//     return next(new AppError("Gift card not found", 404));
//   }

//   console.log(user, "user data");
//   // Calculate user's actual balance
//   const actualBalance = user.wallet.balance - user.wallet.lockedBalance;
//   // Check if user has sufficient balance
//   if (actualBalance < giftCard.amount) {
//     return next(
//       new AppError(
//         `Insufficient wallet balance. Please recharge your wallet. Required: ${giftCard.amount}, Available: ${actualBalance}`,
//         400,
//       ),
//     );
//   }

//   try {
//     // Deduct amount from user's wallet
//     user.wallet.balance -= giftCard.amount;
//     await user.save();

//     // // Calculate commission and TDS for astrologer's wallet
//     // const giftCommission = astrologer.giftCommission || 0; // Default to 0 if not set
//     // const commissionAmount = (giftCard.amount * giftCommission) / 100;
//     // const tds = parseFloat((commissionAmount * 0.1).toFixed(2));
//     // const netCommissionAmount = parseFloat((commissionAmount - tds).toFixed(2));

//     // // Add net commission amount to astrologer's wallet lockedBalance
//     // astrologer.wallet.lockedBalance += netCommissionAmount;
//     // await astrologer.save();

//     // Calculate commission and earnings for astrologer's wallet
//     const giftCommission = astrologer.giftCommission || 10; // Default to 10% if not set
//     const commissionRate = giftCommission / 100;

//     // Commission amount (platform's share)
//     const commissionAmount = giftCard.amount * commissionRate;

//     // Astrologer's share (before TDS)
//     const astrologerShare = giftCard.amount * (1 - commissionRate);

//     // TDS is calculated on astrologer's share, not commission
//     const tds = parseFloat((astrologerShare * 0.1).toFixed(2));

//     // Net earning amount (after TDS deduction)
//     const netEarningAmount = parseFloat((astrologerShare - tds).toFixed(2));

//     // Add net earning amount to astrologer's wallet lockedBalance
//     astrologer.wallet.lockedBalance += netEarningAmount;
//     await astrologer.save();

//     console.log(
//       `Credited net commission amount ${netEarningAmount} (after ${tds} TDS) to astrologer ${astrologer._id} wallet`,
//     );

//     // Create transaction record
//     const transaction = await Transaction.create({
//       amount: giftCard.amount,
//       user: userId,
//       astrologer: astrologerId,
//       description: `Gift card (${giftCard.name}) sent to astrologer ${astrologer.name}`,
//       status: "success",
//       type: "giftCard",
//       isSettled: false,
//       referralAmount: netEarningAmount, // Store net earning amount in transaction
//     });

//     // Populate references for response
//     await transaction.populate("user astrologer");

//     // CREATE NOTIFICATION DOCUMENT
//     // ============================
//     await Notification.create({
//       recipient: astrologer._id,
//       recipientModel: "Astrologer",

//       sender: null,
//       senderModel: null,

//       title: "New Gift Card Received",
//       message: `You received a ${giftCard.name} gift card worth ₹${giftCard.amount} from ${
//         (getLocalizedValue(user.name, preferredLanguage)) || "User"
//       }.`,

//       type: "giftCard",

//       referenceId: giftCard._id,
//       referenceModel: "GiftCard",
//     });

//     // Emit socket event to notify astrologer
//     const io = req.app.locals.io;
//     const RedisManager = req.app.locals.RedisManager; // ⚠️ Make sure to set this in server.js

//     // Get astrologer socket from Redis
//     const recipientSocket = await RedisManager.getConnection(
//       astrologerId.toString(),
//       "astrologer",
//     );

//     if (recipientSocket) {
//       io.to(recipientSocket).emit("giftCardReceived", {
//         transactionId: transaction._id,
//         userId,
//         userName: user.name || "Unknown",
//         giftCardName: giftCard.name,
//         amount: giftCard.amount,
//         commissionAmount: netEarningAmount,
//         createdAt: transaction.createdAt,
//         profileImage: user.profileImage || "",
//         message: `You received a ${giftCard.name} gift card worth ${
//           giftCard.amount
//         } (net commission: ${netEarningAmount} after ${tds} TDS) from ${
//           user.name || "Unknown"
//         }`,
//       });
//       if (astrologer.fcmToken) {
//         // Send FCM notification if astrologer is offline
//         await chatNotificaion(
//           astrologer.fcmToken,
//           "New Gift Card Received",
//           `You received a ${giftCard.name?.en || "Gift Card"} worth ₹${giftCard.amount} from ${user.name?.en || "User"}`,
//           {
//             transactionId: transaction._id?.toString() || "",
//             userId: userId?.toString() || "",
//             userName: user.name?.en || "Unknown",
//             giftCardName: giftCard.name?.en || "",
//             amount: giftCard.amount?.toString() || "0", // Ensure string
//             commissionAmount: netEarningAmount?.toString() || "0",
//             tdsAmount: tds?.toString() || "0",
//             type: "giftCard",
//             profileImage: user.profileImage || "",
//           },
//         );
//       }
//     } else if (astrologer.fcmToken) {
//       // Send FCM notification if astrologer is offline
//       await chatNotificaion(
//         astrologer.fcmToken,
//         "New Gift Card Received",
//         `You received a ${giftCard.name} gift card worth ${
//           giftCard.amount
//         } (net commission: ${netEarningAmount} after ${tds} TDS) from ${user.name || "Unknown"}`,
//         {
//           transactionId: transaction._id.toString(),
//           userId: userId.toString(),
//           userName: user.name || "Unknown",
//           giftCardName: giftCard.name,
//           amount: giftCard.amount.toString(),
//           commissionAmount: netEarningAmount.toString(),
//           type: "giftCard",
//           profileImage: user.profileImage || "",
//         },
//       );
//     }

//     res.status(201).json({
//       status: true,
//       message: "Gift card sent successfully",
//       data: {
//         transaction,
//         giftCard,
//         userWallet: user.wallet,
//         astrologerWallet: astrologer.wallet,
//       },
//     });
//   } catch (error) {
//     return next(error);
//   }
// });

exports.sendGiftCard = catchAsync(async (req, res, next) => {
  const { astrologerId, giftCardId } = req.body;

  const userId = req.user._id;
  const preferredLanguage = req.user.preferredLanguage || "en";

  if (!userId || !astrologerId || !giftCardId) {
    return next(
      new AppError(
        "User ID, astrologer ID, and gift card ID are required",
        400,
      ),
    );
  }

  const user = await User.findById(userId);
  const astrologer = await Astrologer.findById(astrologerId);
  const giftCard = await GiftCard.findById(giftCardId);

  if (!user) return next(new AppError("User not found", 404));
  if (!astrologer) return next(new AppError("Astrologer not found", 404));
  if (!giftCard) return next(new AppError("Gift card not found", 404));

  const actualBalance = user.wallet.balance - user.wallet.lockedBalance;
  if (actualBalance < giftCard.amount) {
    return next(
      new AppError(
        `Insufficient wallet balance. Please recharge your wallet. Required: ${giftCard.amount}, Available: ${actualBalance}`,
        400,
      ),
    );
  }

  try {
    // Deduct from user wallet
    user.wallet.balance -= giftCard.amount;
    await user.save();

    // ─── Only platform commission at earning time ───
    const giftCommission = astrologer.giftCommission || 10;
    const commissionRate = giftCommission / 100;

    const commissionAmount = parseFloat(
      (giftCard.amount * commissionRate).toFixed(2),
    );

    // Full astrologer share (GST + TDS at withdrawal)
    const astrologerShare = parseFloat(
      (giftCard.amount * (1 - commissionRate)).toFixed(2),
    );

    astrologer.wallet.lockedBalance += astrologerShare;
    await astrologer.save();

    console.log(
      `Credited ₹${astrologerShare} (after ₹${commissionAmount} commission only; GST/TDS at withdrawal) to astrologer ${astrologer._id}`,
    );

    // const transaction = await Transaction.create({
    //   amount: giftCard.amount,
    //   commission: astrologer.giftCommission,
    //   commissionAmount,
    //   gstAmount: 0,
    //   tdsAmount: 0,
    //   user: userId,
    //   astrologer: astrologerId,
    //   description: `Gift card sent to astrologer`,
    //   status: "success",
    //   type: "giftCard",
    //   isSettled: false,
    //   referralAmount: astrologerShare,
    // });

    // ─── Ledger Entry ───
    const transaction = await Transaction.create({
      type: "giftCard",
      entryType: "debit",
      amount: giftCard.amount,
      gstAmount: 0,
      tdsAmount: 0,
      commission: giftCommission,        // percentage
      commissionAmount: commissionAmount, // calculated amount
      user: userId,
      astrologer: astrologerId,
      status: "success",
      isSettled: false,
      description: "Gift card sent to astrologer",
      userDescription: `Gift card of ₹${giftCard.amount} sent`,
      astroDescription: `Gift card received. Credited ₹${astrologerShare} after commission ₹${commissionAmount}`,
      referralAmount: astrologerShare, // net amount going to astrologer
    });

    await transaction.populate("user astrologer");

    // ─── Map-safe display names ───
    const userDisplayName =
      getLocalizedValue(user.name, preferredLanguage) || "User";

    let giftCardDisplayName = "Gift Card";
    if (typeof giftCard.name === "string") {
      giftCardDisplayName = giftCard.name;
    } else {
      giftCardDisplayName =
        getLocalizedValue(giftCard.name, preferredLanguage) || "Gift Card";
    }

    await Notification.create({
      recipient: astrologer._id,
      recipientModel: "Astrologer",
      sender: null,
      senderModel: null,
      title: "New Gift Card Received",
      message: `You received a ${giftCardDisplayName} gift card worth ₹${giftCard.amount} from ${userDisplayName}.`,
      type: "giftCard",
      referenceId: giftCard._id,
      referenceModel: "GiftCard",
    });

    const io = req.app.locals.io;
    const RedisManager = req.app.locals.RedisManager;

    const recipientSocket = await RedisManager.getConnection(
      astrologerId.toString(),
      "astrologer",
    );

    const socketPayload = {
      transactionId: String(transaction._id || ""),
      userId: String(userId || ""),
      userName: userDisplayName,
      giftCardName: giftCardDisplayName,
      amount: String(giftCard.amount ?? 0),
      commissionAmount: String(commissionAmount ?? 0),
      creditedAmount: String(astrologerShare ?? 0),
      gstAmount: "0",
      tdsAmount: "0",
      createdAt: transaction.createdAt
        ? new Date(transaction.createdAt).toISOString()
        : "",
      profileImage: user.profileImage || "",
      message: `You received a ${giftCardDisplayName} gift card worth ₹${giftCard.amount} (credited ₹${astrologerShare} after platform commission) from ${userDisplayName}`,
    };

    if (recipientSocket) {
      io.to(recipientSocket).emit("giftCardReceived", socketPayload);
    }

    // FCM — all data values MUST be strings
    if (astrologer.fcmToken) {
      await chatNotificaion(
        astrologer.fcmToken,
        "New Gift Card Received",
        `You received a ${giftCardDisplayName} worth ₹${giftCard.amount} from ${userDisplayName}`,
        {
          transactionId: String(transaction._id || ""),
          userId: String(userId || ""),
          userName: String(userDisplayName),
          giftCardName: String(giftCardDisplayName),
          amount: String(giftCard.amount ?? 0),
          commissionAmount: String(commissionAmount ?? 0),
          creditedAmount: String(astrologerShare ?? 0),
          type: "giftCard",
          profileImage: String(user.profileImage || ""),
        },
      );
    }

    res.status(201).json({
      status: true,
      message: "Gift card sent successfully",
      data: {
        transaction,
        giftCard,
        userWallet: user.wallet,
        astrologerWallet: astrologer.wallet,
      },
    });
  } catch (error) {
    return next(error);
  }
});


exports.sendGiftCardToBot = catchAsync(async (req, res, next) => {
  const { botId, giftCardId } = req.body;

  const userId = req.user._id;
  const preferredLanguage = req.user.preferredLanguage || "en";

  if (!userId || !botId || !giftCardId) {
    return next(
      new AppError(
        "User ID, bot ID, and gift card ID are required",
        400,
      ),
    );
  }

  const user = await User.findById(userId);
  const bot = await Bot.findById(botId);
  const giftCard = await GiftCard.findById(giftCardId);

  if (!user) return next(new AppError("User not found", 404));
  if (!bot) return next(new AppError("Bot not found", 404));
  if (!giftCard) return next(new AppError("Gift card not found", 404));

  const actualBalance = user.wallet.balance - user.wallet.lockedBalance;
  if (actualBalance < giftCard.amount) {
    return next(
      new AppError(
        `Insufficient wallet balance. Please recharge your wallet. Required: ${giftCard.amount}, Available: ${actualBalance}`,
        400,
      ),
    );
  }

  try {
    // Deduct from user wallet
    user.wallet.balance -= giftCard.amount;
    await user.save();

    // ─── Bot has no wallet/payout — platform retains full amount ───
    // commissionAmount is recorded as the full gift value since there's
    // no astrologer-style share to credit; kept for reporting parity
    // with the Transaction schema's astrologer-payout fields.
    const commissionAmount = 0;

    const transaction = await Transaction.create({
      amount: giftCard.amount,
      commissionAmount,
      gstAmount: 0,
      tdsAmount: 0,
      user: userId,
      bot: botId,
      description: `Gift card sent to bot`,
      status: "success",
      type: "giftCard",
      isSettled: true, // no payout pending, nothing to settle later
    });

    await transaction.populate("user");

    // ─── Map-safe display names ───
    const userDisplayName =
      getLocalizedValue(user.name, preferredLanguage) || "User";

    let giftCardDisplayName = "Gift Card";
    if (typeof giftCard.name === "string") {
      giftCardDisplayName = giftCard.name;
    } else {
      giftCardDisplayName =
        getLocalizedValue(giftCard.name, preferredLanguage) || "Gift Card";
    }

    const botDisplayName =
      getLocalizedValue(bot.name, preferredLanguage) || "Bot";

    res.status(201).json({
      status: true,
      message: "Gift card sent successfully",
      data: {
        transaction,
        giftCard,
        userWallet: user.wallet,
      },
    });
  } catch (error) {
    return next(error);
  }
});

exports.sendTempleOffering = catchAsync(async (req, res, next) => {
  const { templeId, giftCardId } = req.body;
  const userId = req.user._id;

  // Validate required fields
  if (!userId || !templeId || !giftCardId) {
    return next(
      new AppError("User ID, temple ID, and gift card ID are required", 400),
    );
  }

  // Fetch user, temple, and gift card
  const user = await User.findById(userId);
  const temple = await VirtualTemple.findById(templeId);
  const giftCard = await GiftCard.findById(giftCardId);

  if (!user) return next(new AppError("User not found", 404));
  if (!temple) return next(new AppError("Virtual temple not found", 404));
  if (!giftCard) return next(new AppError("Gift card not found", 404));
  if (!temple.isActive)
    return next(new AppError("This temple is currently inactive", 400));

  // Calculate actual spendable balance
  const actualBalance = user.wallet.balance - user.wallet.lockedBalance;

  if (actualBalance < giftCard.amount) {
    return next(
      new AppError(
        `Insufficient wallet balance. Please recharge your wallet. Required: ${giftCard.amount}, Available: ${actualBalance}`,
        400,
      ),
    );
  }

  try {
    // Deduct gift card amount from user's wallet
    user.wallet.balance -= giftCard.amount;
    await user.save();

    // Commission & TDS calculation (same logic as astrologer gift card)
    const offeringCommission = temple.offeringCommission || 10; // platform's cut %
    const commissionRate = offeringCommission / 100;

    const commissionAmount = giftCard.amount * commissionRate; // platform share
    const templeShare = giftCard.amount * (1 - commissionRate); // temple share (before TDS)
    const tds = parseFloat((templeShare * 0.1).toFixed(2)); // 10% TDS on temple share
    const netEarningAmount = parseFloat((templeShare - tds).toFixed(2)); // final credited amount

    // Credit net amount to temple's lockedBalance
    temple.wallet = temple.wallet || { balance: 0, lockedBalance: 0 };
    temple.wallet.lockedBalance += netEarningAmount;
    await temple.save();

    console.log(
      `Credited net amount ${netEarningAmount} (after ${tds} TDS) to temple ${temple._id}`,
    );

    // Create transaction record
    const transaction = await Transaction.create({
      amount: giftCard.amount,
      user: userId,
      virtualTemple: templeId,
      description: `Gift card (${giftCard.name}) sent to temple "${temple.name.get("en") || templeId}"`,
      status: "success",
      type: "templeGiftCard",
      isSettled: false,
      referralAmount: netEarningAmount,
    });

    await transaction.populate("user virtualTemple");

    // Socket / FCM notification
    const io = req.app.locals.io;
    const RedisManager = req.app.locals.RedisManager;

    const templeSocket = await RedisManager.getConnection(
      templeId.toString(),
      "temple",
    );

    if (templeSocket) {
      io.to(templeSocket).emit("templeGiftCardReceived", {
        transactionId: transaction._id,
        userId,
        userName: user.name || "Unknown",
        giftCardName: giftCard.name,
        amount: giftCard.amount,
        netEarningAmount,
        tds,
        createdAt: transaction.createdAt,
        profileImage: user.profileImage || "",
        message: `You received a ${giftCard.name} gift card worth ₹${giftCard.amount} (net: ₹${netEarningAmount} after ₹${tds} TDS) from ${user.name || "Unknown"}`,
      });
    } else if (temple.fcmToken) {
      // Uncomment when FCM helper is ready:
      // await chatNotification(
      //   temple.fcmToken,
      //   "New Gift Card Received",
      //   `₹${giftCard.amount} gift card from ${user.name || "Unknown"} (net ₹${netEarningAmount})`,
      //   {
      //     transactionId: transaction._id.toString(),
      //     userId:        userId.toString(),
      //     giftCardName:  giftCard.name,
      //     amount:        giftCard.amount.toString(),
      //     type:          "templeGiftCard",
      //     profileImage:  user.profileImage || "",
      //   }
      // );
    }

    res.status(201).json({
      status: true,
      message: "Gift card sent to temple successfully",
      data: {
        transaction,
        giftCard,
        userWallet: user.wallet,
        templeWallet: temple.wallet,
        breakdown: {
          grossAmount: giftCard.amount,
          platformCommission: parseFloat(commissionAmount.toFixed(2)),
          tds,
          netEarningToTemple: netEarningAmount,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
});
