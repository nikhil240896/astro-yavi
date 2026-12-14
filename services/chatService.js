const ChatRequest = require("../src/models/chatRequest");
const ChatRequestForWhatsapp = require("../src/models/chatRequestForWhatsapp");
const ChatSession = require("../src/models/chatSession");
const ChatSessionForWhatsapp = require("../src/models/chatSessionForWhatsapp");
const User = require("../src/models/user");
const Astrologer = require("../src/models/asteroLogerSchema");
const Transaction = require("../src/models/transaction");
const Platform = require("../src/models/platformSetting");
const Message = require("../src/models/message");
const getName = require("../src/utils/getName");
const getLocalizedValue = require("../src/utils/getLocalizedValue");
const mongoose = require("mongoose");
const AppError = require("../src/utils/AppError");
const sendWhatsappMessage = require("../src/utils/whatsappService");
const {
  isInternationalUser,
  createTransactionData,
} = require("../src/utils/pricingHelper");
const {
  chatNotificaion,
} = require("../src/controllers/firebaseNotification/chatNotification");
const {
  sendMessage,
  editMessage,
  deleteMessage,
  markMessagesAsRead,
} = require("../src/controllers/user/messageOperation");
const PalmDocument = require("../src/models/palmDocument");

// =================== HELPERS ===================
const moment = require("moment-timezone");

function getEffectivePrice(basePrice, slots, currentTime) {
  if (!Array.isArray(slots) || !slots.length) return Number(basePrice) || 0;

  const matched = slots.find((s) => {
    if (!s?.startTime || s.price === undefined || s.price === null)
      return false;
    const start = s.startTime;
    const end = s.endTime || "23:59";
    return currentTime >= start && currentTime <= end;
  });

  return matched ? Number(matched.price) : Number(basePrice) || 0;
}

function resolveChatPrice(astro, user) {
  const isInternational = isInternationalUser(user.countryCode);

  // International: time-based nahi (agar baad mein chahiye to alag field)
  if (isInternational) {
    return Number(astro.internationalPricing?.chat ?? astro.pricing?.chat ?? 0);
  }

  const currentTime = moment().tz("Asia/Kolkata").format("HH:mm");
  const base = astro.pricing?.chat ?? 0;
  const slots = astro.timeBasedPricing?.chat || [];
  return getEffectivePrice(base, slots, currentTime);
}

function calculateTotalActiveDuration(session) {
  const now = session.endedAt || new Date();
  const totalElapsed = Math.floor((now - session.startedAt) / 1000);
  const totalPaused = session.pauseEvents.reduce((sum, ev) => {
    if (!ev.resumedAt)
      return sum + Math.floor((new Date() - ev.pausedAt) / 1000);
    return sum + ev.durationPaused;
  }, 0);
  return Math.max(0, totalElapsed - totalPaused);
}

function calculateRemainingTime(session) {
  const activeSeconds = calculateTotalActiveDuration(session);
  return Math.max(0, session.initialMaxWaitingTime - activeSeconds);
}

// =================== END CHAT SESSION LOGIC ===================
// Exported so server.js can use it for Redis expiry subscription

const endChatSessionLogic = async (
  chatSessionId,
  userId,
  userType,
  reason,
  io,
  socket,
  RedisManager,
  redisClient,
) => {
  console.log(
    `>>> Ending chat session ${chatSessionId} by ${userType} ${userId} for reason: ${reason}`,
  );
  const lockKey = `end:${chatSessionId}`;
  try {
    const locked = await RedisManager.acquireLock(lockKey, 10);
    if (!locked) {
      if (socket) socket.emit("error", { message: "Session is being ended" });
      return;
    }

    const chatSess = await ChatSession.findById(chatSessionId)
      .populate("user")
      .populate({
        path: "astrologer",
        populate: {
          path: "speciality", // nested populate
          model: "Speciality",
        },
      });

    const specialityNames =
      chatSess?.astrologer?.speciality?.map((spec) => getName(spec?.name)) ||
      [];

    if (!chatSess || chatSess.status === "ended") {
      const endData = {
        chatSessionId,
        astrologerId: chatSess?.astrologer?._id,
        userId: chatSess?.user?._id,
        astrologerName: getName(chatSess?.astrologer?.name),
        astrologerProfileImage:
          chatSess?.astrologer?.profileImage || "public/logo_astrokashi.png",
        speciality: specialityNames,
        reason: "Chat session already ended.",
        status: false,
      };
      if (chatSess) {
        const userSock = await RedisManager.getConnection(
          chatSess.user._id.toString(),
          "user",
        );
        const astroSock = await RedisManager.getConnection(
          chatSess.astrologer._id.toString(),
          "astrologer",
        );
        if (userSock) io.to(userSock).emit("chatSessionEnded", endData);
        if (astroSock) io.to(astroSock).emit("chatSessionEnded", endData);
      }
      throw new AppError("Session already ended", 400);
    }

    // Authorisation
    if (
      (userType === "user" && chatSess.user._id.toString() !== userId) ||
      (userType === "astrologer" &&
        chatSess.astrologer._id.toString() !== userId)
    )
      throw new AppError("Unauthorized", 403);

    // Close any open pause
    if (chatSess.status === "paused") {
      const lastPause = chatSess.pauseEvents[chatSess.pauseEvents.length - 1];
      if (!lastPause.resumedAt) {
        lastPause.resumedAt = new Date();
        lastPause.durationPaused = Math.floor(
          (lastPause.resumedAt - lastPause.pausedAt) / 1000,
        );
      }
    }

    // ----------- FINAL CALCULATIONS -----------
    let finalActiveDuration = calculateTotalActiveDuration(chatSess);
    finalActiveDuration =
      chatSess.initialMaxWaitingTime >= finalActiveDuration
        ? finalActiveDuration
        : chatSess.initialMaxWaitingTime;

    const freeSeconds = chatSess.isFree ? chatSess.freeMinutes * 60 : 0;
    const billableSeconds = Math.max(0, finalActiveDuration - freeSeconds);
    const billableMinutes =
      billableSeconds > 0 ? Math.ceil(billableSeconds / 60) : 0;
    const totalMinutes = Math.ceil(finalActiveDuration / 60);
    const freeMinutes = Math.min(
      chatSess.freeMinutes,
      Math.floor(finalActiveDuration / 60),
    );

    // // ----------- WALLET & BILLING -----------
    // const user = await User.findById(chatSess.user._id);
    // const astro = await Astrologer.findById(chatSess.astrologer._id);

    // const isInternational = isInternationalUser(user.countryCode);
    // const userPrice = isInternational
    //   ? astro.internationalPricing.chat
    //   : astro.pricing.chat;
    // const astroPrice = astro.pricing.chat;

    // if (billableMinutes > 0) {
    //   const userAmount = userPrice * billableMinutes;
    //   user.wallet.balance -= userAmount;
    //   user.wallet.lockedBalance += userAmount;
    //   await user.save({ validateBeforeSave: false });

    //   let netToAstro = astroPrice * billableMinutes;
    //   const platform = await Platform.findOne().lean();
    //   if (platform?.isCommission) {
    //     const commRate = astro.commission / 100;
    //     netToAstro *= 1 - commRate;
    //   }
    //   const tds = parseFloat((netToAstro * 0.1).toFixed(2));
    //   netToAstro = parseFloat((netToAstro - tds).toFixed(2));

    //   await Astrologer.findByIdAndUpdate(chatSess.astrologer._id, {
    //     $inc: { "wallet.lockedBalance": netToAstro },
    //   });

    //   user.wallet.lockedBalance = 0;
    //   await user.save({ validateBeforeSave: false });

    //   const userSock3 = await RedisManager.getConnection(
    //     chatSess.user._id.toString(),
    //     "user",
    //   );
    //   if (userSock3) {
    //     io.to(userSock3).emit("walletUpdate", {
    //       balance: user.wallet.balance,
    //       lockedBalance: user.wallet.lockedBalance,
    //     });
    //   }
    // }

    // ----------- WALLET & BILLING -----------
    const user = await User.findById(chatSess.user._id);
    const astro = await Astrologer.findById(chatSess.astrologer._id);

    // ✅ session start pe jo price lock hua tha
    const lockedPrice =
      chatSess.calculationPrice !== undefined &&
      chatSess.calculationPrice !== null
        ? Number(chatSess.calculationPrice)
        : null;

    // fallback purane sessions ke liye (jahan calculationPrice nahi tha)
    const isInternational = isInternationalUser(user.countryCode);
    const fallbackUserPrice = isInternational
      ? (astro.internationalPricing?.chat ?? astro.pricing.chat)
      : astro.pricing.chat;
    const fallbackAstroPrice = astro.pricing.chat;

    const userPrice = lockedPrice ?? fallbackUserPrice;
    const astroPrice = lockedPrice ?? fallbackAstroPrice;

    if (billableMinutes > 0) {
      const userAmount = userPrice * billableMinutes;
      user.wallet.balance -= userAmount;
      user.wallet.lockedBalance += userAmount;
      await user.save({ validateBeforeSave: false });

      // let netToAstro = astroPrice * billableMinutes;
      let netToAstro = (userPrice * (astro.commission || 0) * billableMinutes) / 100;
      const platform = await Platform.findOne().lean();
      // if (platform?.isCommission) {
      //   const commRate = astro.commission / 100;
      //   netToAstro *= 1 - commRate;
      // }
      // const tds = parseFloat((netToAstro * 0.1).toFixed(2));
      // netToAstro = parseFloat((netToAstro - tds).toFixed(2));

      await Astrologer.findByIdAndUpdate(chatSess.astrologer._id, {
        $inc: { "wallet.lockedBalance": netToAstro },
      });

      user.wallet.lockedBalance = 0;
      await user.save({ validateBeforeSave: false });

      const userSock3 = await RedisManager.getConnection(
        chatSess.user._id.toString(),
        "user",
      );
      if (userSock3) {
        io.to(userSock3).emit("walletUpdate", {
          balance: user.wallet.balance,
          lockedBalance: user.wallet.lockedBalance,
        });
      }
    }

    // ----------- TRANSACTION -----------
    let userDesc = "";
    let astroDesc = "";
    if (chatSess?.isFree) {
      userDesc = `Chat with ${getName(astro?.name)} - ${totalMinutes} min${totalMinutes > 1 ? "s" : ""} (${billableMinutes} paid)`;
      astroDesc = `Chat with ${getName(user?.name)} - ${totalMinutes} min${totalMinutes > 1 ? "s" : ""} (${billableMinutes} paid)`;
    } else {
      userDesc = `Chat with ${getName(astro?.name)} - ${billableMinutes} min${billableMinutes > 1 ? "s" : ""} `;
      astroDesc = `Chat with ${getName(user?.name)} - ${billableMinutes} min${billableMinutes > 1 ? "s" : ""} `;
    }

    const transactionData = createTransactionData({
      userPrice,
      astroPrice,
      isInternational,
      minutes: billableMinutes,
      userId: chatSess.user._id,
      astrologerId: chatSess.astrologer._id,
      description: userDesc,
      astroDescription: astroDesc,
      type: chatSess.type,
      chatSession: chatSess._id,
      // commissionAmount:
      //   (userPrice * (chatSess.astrologer.commission || 0)) / 100,
      commissionAmount:
        (userPrice * (astro.commission || 0) * billableMinutes) / 100,
      commission: astro.commission || 0,
      platFormCommissionPercent: (100 - (astro.commission || 0)),
      astrologerCommissionPercent:  astro.commission || 0,
      platFormCommissionAmount:  (userPrice * (100 - (astro.commission || 0)) * billableMinutes) / 100,
      astrologerCommissionAmount: (userPrice * (astro.commission || 0) * billableMinutes) / 100,
    });
    await Transaction.create(transactionData);

    // ----------- FREE AMOUNT ACCRUED -----------
    if (chatSess.freeAmountAccrued > 0) {
      const platform = await Platform.findOne().lean();
      let netFree = chatSess.freeAmountAccrued;
      if (platform?.isCommission) {
        const commRate = astro.commission / 100;
        netFree *= 1 - commRate;
      }
      const tds = parseFloat((netFree * 0.1).toFixed(2));
      netFree = parseFloat((netFree - tds).toFixed(2));
      await Astrologer.findByIdAndUpdate(chatSess.astrologer._id, {
        $inc: { "wallet.lockedBalance": netFree },
      });
    }

    // ----------- FINAL UPDATE & EMIT -----------
    chatSess.status = "ended";
    chatSess.endedAt = new Date();
    chatSess.totalActiveDuration = finalActiveDuration;
    await chatSess.save();

    await RedisManager.delSessionExpiry(`session:expire:${chatSessionId}`);

    astro.isBusy = false;
    astro.maxWaitingTime = 0;
    await astro.save();

    const endMsg =
      reason ||
      (userType === "user"
        ? "Session ended by user"
        : "Session ended by astrologer");
    const endData = {
      chatSessionId,
      reason: endMsg,
      status: true,
      astrologerId: chatSess?.astrologer?._id,
      userId: chatSess?.user?._id,
      astrologerName: getName(chatSess?.astrologer?.name),
      astrologerProfileImage:
        chatSess?.astrologer?.profileImage || "public/logo_astrokashi.png",
      speciality: specialityNames,
      totalMinutes,
      billableMinutes,
      freeMinutes,
      totalActiveDuration: finalActiveDuration,
      endedAt: chatSess.endedAt.toISOString(),
    };

    const userSock = await RedisManager.getConnection(
      chatSess.user._id.toString(),
      "user",
    );
    const astroSock = await RedisManager.getConnection(
      chatSess.astrologer._id.toString(),
      "astrologer",
    );
    if (userSock) io.to(userSock).emit("chatSessionEnded", endData);
    if (astroSock) io.to(astroSock).emit("chatSessionEnded", endData);

    io.emit("astrologerStatus", {
      astrologerId: chatSess.astrologer._id,
      status: astro.status,
      isBusy: false,
    });

    await RedisManager.removeSession(chatSess._id.toString());
  } catch (error) {
    console.error(`❌ End session error:`, error);
    if (socket) socket.emit("error", { message: error.message });
  } finally {
    await RedisManager.releaseLock(lockKey);
  }
};

const endChatSessionForWhatsappLogic = async (
  chatSessionId,
  userId,
  userType,
  reason,
  io,
  socket,
  RedisManager,
  redisClient,
) => {
  console.log(
    `>>> Ending WhatsApp chat session ${chatSessionId} by ${userType} ${userId} for reason: ${reason}`,
  );

  const lockKey = `end:whatsapp:${chatSessionId}`;

  try {
    const locked = await RedisManager.acquireLock(lockKey, 10);
    if (!locked) {
      if (socket) socket.emit("error", { message: "Session is being ended" });
      return;
    }

    // Use ChatSessionForWhatsapp model
    const chatSess = await ChatSessionForWhatsapp.findById(chatSessionId)
      .populate("user")
      .populate({
        path: "astrologer",
        populate: {
          path: "speciality",
          model: "Speciality",
        },
      });

    const specialityNames =
      chatSess?.astrologer?.speciality?.map((spec) => getName(spec?.name)) ||
      [];

    if (!chatSess || chatSess.status === "ended") {
      const endData = {
        chatSessionId,
        astrologerId: chatSess?.astrologer?._id,
        userId: chatSess?.user?._id,
        astrologerName: getName(chatSess?.astrologer?.name),
        astrologerProfileImage:
          chatSess?.astrologer?.profileImage || "public/logo_astrokashi.png",
        speciality: specialityNames,
        reason: "Chat session already ended.",
        status: false,
        isWhatsapp: true,
      };

      if (chatSess) {
        const userSock = await RedisManager.getConnection(
          chatSess.user._id.toString(),
          "user",
        );
        const astroSock = await RedisManager.getConnection(
          chatSess.astrologer._id.toString(),
          "astrologer",
        );
        if (userSock) io.to(userSock).emit("chatSessionEnded", endData);
        if (astroSock) io.to(astroSock).emit("chatSessionEnded", endData);
      }
      throw new AppError("Session already ended", 400);
    }

    // ----------- FINAL CALCULATIONS -----------
    let finalActiveDuration = calculateTotalActiveDuration(chatSess);
    finalActiveDuration =
      chatSess.initialMaxWaitingTime >= finalActiveDuration
        ? finalActiveDuration
        : chatSess.initialMaxWaitingTime;

    // const freeSeconds = chatSess.isFree ? chatSess.freeMinutes * 60 : 0;
    const freeSeconds = 0;
    const billableSeconds = Math.max(0, finalActiveDuration - freeSeconds);

    const actualMinutes =
      billableSeconds > 0 ? Math.ceil(billableSeconds / 60) : 0;
    const billableMinutes =
      actualMinutes > 0 ? Math.ceil(actualMinutes / 5) * 5 : 0;

    const totalMinutes = Math.ceil(finalActiveDuration / 60);
    const freeMinutes = 0;

    // ----------- WALLET & BILLING -----------
    const user = await User.findById(chatSess.user._id);
    const astro = await Astrologer.findById(chatSess.astrologer._id);

    const isInternational = isInternationalUser(user.countryCode);
    const userPrice = isInternational
      ? astro.internationalPricing.chat
      : astro.pricing.chat;
    const astroPrice = astro.pricing.chat;

    if (billableMinutes > 0) {
      const userAmount = userPrice * billableMinutes;
      user.wallet.balance -= userAmount;
      user.wallet.lockedBalance += userAmount;
      await user.save({ validateBeforeSave: false });

      let netToAstro = astroPrice * billableMinutes;
      const platform = await Platform.findOne().lean();
      if (platform?.isCommission) {
        const commRate = astro.commission / 100;
        netToAstro *= 1 - commRate;
      }
      const tds = parseFloat((netToAstro * 0.1).toFixed(2));
      netToAstro = parseFloat((netToAstro - tds).toFixed(2));

      await Astrologer.findByIdAndUpdate(chatSess.astrologer._id, {
        $inc: { "wallet.lockedBalance": netToAstro },
      });

      user.wallet.lockedBalance = 0;
      await user.save({ validateBeforeSave: false });

      const userSock3 = await RedisManager.getConnection(
        chatSess.user._id.toString(),
        "user",
      );
      if (userSock3) {
        io.to(userSock3).emit("walletUpdate", {
          balance: user.wallet.balance,
          lockedBalance: user.wallet.lockedBalance,
        });
      }
    }

    // ----------- TRANSACTION -----------
    let userDesc = "";
    let astroDesc = "";
    if (chatSess?.isFree) {
      userDesc = `Whatsapp with ${getName(astro?.name)} - ${totalMinutes} min${
        totalMinutes > 1 ? "s" : ""
      } (${freeMinutes} free + ${billableMinutes} paid) [WhatsApp]`;
      astroDesc = `Whatsapp with ${getName(user?.name)} - ${totalMinutes} min${
        totalMinutes > 1 ? "s" : ""
      } (${freeMinutes} free + ${billableMinutes} paid) [WhatsApp]`;
    } else {
      userDesc = `Whatsapp with ${getName(astro?.name)} - ${billableMinutes} min${
        billableMinutes > 1 ? "s" : ""
      } [WhatsApp]`;
      astroDesc = `Whatsapp with ${getName(user?.name)} - ${billableMinutes} min${
        billableMinutes > 1 ? "s" : ""
      } [WhatsApp]`;
    }

    const transactionData = createTransactionData({
      userPrice,
      astroPrice,
      isInternational,
      minutes: billableMinutes,
      userId: chatSess.user._id,
      astrologerId: chatSess.astrologer._id,
      description: userDesc,
      astroDescription: astroDesc,
      type: "whatsapp",
      chatSessionForWhatsapp: chatSess._id, // Important: Use this field
      // chatSession remains undefined
    });

    await Transaction.create(transactionData);

    // ----------- FINAL UPDATE & EMIT -----------
    chatSess.status = "ended";
    chatSess.endedAt = new Date();
    chatSess.totalActiveDuration = finalActiveDuration;
    await chatSess.save();

    await RedisManager.delSessionExpiry(
      `session:expire:whatsapp:${chatSessionId}`,
    );

    astro.isBusy = false;
    astro.maxWaitingTime = 0;
    await astro.save();

    const endMsg =
      reason ||
      (userType === "user"
        ? "Session ended by user"
        : "Session ended by astrologer");

    const endData = {
      chatSessionId,
      reason: endMsg,
      status: true,
      astrologerId: chatSess?.astrologer?._id,
      userId: chatSess?.user?._id,
      astrologerName: getName(chatSess?.astrologer?.name),
      astrologerProfileImage:
        chatSess?.astrologer?.profileImage || "public/logo_astrokashi.png",
      speciality: specialityNames,
      totalMinutes,
      billableMinutes,
      freeMinutes,
      totalActiveDuration: finalActiveDuration,
      endedAt: chatSess.endedAt.toISOString(),
      isWhatsapp: true, // Flag to differentiate
    };

    const astroSock = await RedisManager.getConnection(
      chatSess.astrologer._id.toString(),
      "astrologer",
    );

    await sendWhatsappMessage({
      mobile: `91${chatSess.user.mobile}`, // chatSess.astrologer?.name?.en
      message: `Your chat session with ${getName(chatSess.astrologer?.name) || "the astrologer"} has ended. Please start a new session to continue.`,
      type: "text",
      key: process.env.WHATSAPP_SECRET_KEY,
    });

    if (astroSock) io.to(astroSock).emit("chatSessionEnded", endData);

    io.emit("astrologerStatus", {
      astrologerId: chatSess.astrologer._id,
      status: astro.status,
      isBusy: false,
    });

    await RedisManager.removeSession(chatSess._id.toString());
  } catch (error) {
    console.error(`❌ End WhatsApp session error:`, error);
    if (socket) socket.emit("error", { message: error.message });
  } finally {
    await RedisManager.releaseLock(lockKey);
  }
};

// =================== EXPORT ===================
// Named exports for server.js Redis expiry subscription
module.exports.endChatSessionLogic = endChatSessionLogic;
module.exports.endChatSessionForWhatsappLogic = endChatSessionForWhatsappLogic;
module.exports.calculateTotalActiveDuration = calculateTotalActiveDuration;
module.exports.calculateRemainingTime = calculateRemainingTime;

// Default export: socket event handler factory
module.exports = (io, RedisManager, redisClient) => {
  // Attach named exports again since module.exports is overwritten
  module.exports.endChatSessionLogic = endChatSessionLogic;
  module.exports.endChatSessionForWhatsappLogic =
    endChatSessionForWhatsappLogic;
  module.exports.calculateTotalActiveDuration = calculateTotalActiveDuration;
  module.exports.calculateRemainingTime = calculateRemainingTime;

  return (socket) => {
    // ── sendChatRequest ──────────────────────────────────────────────────────
    // socket.on(
    //   "sendChatRequest",
    //   async ({ userId, astrologerId, memberData, palmDocumentId }) => {
    //     console.log("+++ sendChatRequest called +++");
    //     console.log(userId, astrologerId, memberData, " Sending chat request");
    //     try {
    //       if (mongoose.connection.readyState !== 1) {
    //         socket.emit("error", {
    //           status: false,
    //           message: "Database not connected. Please try again.",
    //         });
    //         return;
    //       }
    //       if (!RedisManager.isConnected()) {
    //         socket.emit("error", {
    //           status: false,
    //           message: "Service temporarily unavailable. Please try again.",
    //         });
    //         return;
    //       }

    //       const userSockCheck = await RedisManager.getConnection(
    //         userId.toString(),
    //         "user",
    //       );
    //       if (!userSockCheck) {
    //         socket.emit("error", {
    //           status: false,
    //           message:
    //             "User socket not connected. Cannot proceed with chat request.",
    //         });
    //         return;
    //       }
    //       if (!userId || !astrologerId) {
    //         socket.emit("error", {
    //           status: false,
    //           message: "User ID and Astrologer ID required",
    //         });
    //         return;
    //       }

    //       const astro = await Astrologer.findById(astrologerId).lean();
    //       if (!astro) {
    //         socket.emit("error", {
    //           status: false,
    //           message: "Astrologer not found",
    //         });
    //         return;
    //       }
    //       if (astro.isBusy || astro.status === "offline") {
    //         socket.emit("error", {
    //           status: false,
    //           message: "Astrologer is currently busy or offline",
    //         });
    //         return;
    //       }

    //       const user = await User.findById(userId).lean();
    //       console.log("User details fetched for chat request:", user);
    //       if (!user) {
    //         socket.emit("error", { status: false, message: "User not found" });
    //         return;
    //       }

    //       let platform = await RedisManager.getCached("platform:settings");
    //       if (!platform) {
    //         platform = await Platform.findOne().lean();
    //         if (platform)
    //           await RedisManager.cacheData("platform:settings", platform);
    //       }

    //       const existingSess = await ChatSession.countDocuments({
    //         user: userId,
    //       });
    //       const isFree = existingSess === 0 && platform.isFreeService == true;
    //       const freeMins = isFree ? platform?.freeChatMinute || 2 : 0;

    //       const isInternational = isInternationalUser(user.countryCode);
    //       const chatPrice = isInternational
    //         ? astro.internationalPricing.chat
    //         : astro.pricing.chat;

    //       const paidBalance = user.wallet.balance;
    //       const paidMinutes = Math.floor(paidBalance / chatPrice);
    //       const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;
    //       console.log("maxWaitingTimeSeconds", maxWaitingTimeSeconds);
    //       console.log(freeMins, paidMinutes, "Free mins and paid minutes calculated for chat request");
    //       console.log("Chat price:", chatPrice, "User wallet balance:", user.wallet.balance);

    //       if (freeMins <= 0 && +user.wallet.balance < +chatPrice) {
    //         socket.emit("error", {
    //           status: false,
    //           message: `Insufficient balance. Required: ${chatPrice}`,
    //         });
    //         return;
    //       }

    //       let notiSent = false;
    //       const req = await ChatRequest.create({
    //         user: userId,
    //         astrologer: astrologerId,
    //         status: "pending",
    //         memberData: memberData || [],
    //         palmDocumentId: palmDocumentId || null,
    //       });

    //       try {
    //         const astroSock = await RedisManager.getConnection(
    //           astrologerId,
    //           "astrologer",
    //         );

    //         console.log(
    //           "astrosocket>>>>>>>>>>>>>>>>>>>>>>>",
    //           astroSock,
    //           memberData[0]?.name,
    //         );
    //         if (astroSock) {
    //           io.to(astroSock).emit("chatRequestReceived", {
    //             chatRequestId: req._id,
    //             userId,
    //             type: "chat",
    //             profileImage: user.profileImage || "public/logo_astrokashi.png",
    //             userName: memberData[0]?.name || "Unknown",
    //             createdAt: req.createdAt,
    //             astrologerId: astrologerId,
    //             maxWaitingTime: maxWaitingTimeSeconds,
    //           });
    //           console.log("chatRequestReceived=====================");
    //           if (astro.fcmToken) {
    //             await chatNotificaion(
    //               astro.fcmToken,
    //               "New Chat Request",
    //               `You have a new chat request from ${user?.name?.en || "Unknown"}`,
    //               {
    //                 chatRequestId: req._id.toString(),
    //                 userId: userId.toString(),
    //                 userName: user?.name?.en || "Unknown",
    //                 type: "chat",
    //                 notificationType: "chatRequest",
    //                 action: "",
    //                 applicationStatus: "active",
    //                 profileImage:
    //                   user.profileImage || "public/logo_astrokashi.png",
    //                 astrologerId,
    //                 maxWaitingTime: maxWaitingTimeSeconds.toString(),
    //               },
    //             );
    //           }
    //           notiSent = true;
    //         } else if (astro.fcmToken) {
    //           await chatNotificaion(
    //             astro.fcmToken,
    //             "New Chat Request",
    //             `You have a new chat request from ${user?.name?.en || "Unknown"}`,
    //             {
    //               chatRequestId: req._id.toString(),
    //               userId: userId.toString(),
    //               userName: user?.name?.en || "Unknown",
    //               type: "chat",
    //               notificationType: "chatRequest",
    //               action: "",
    //               applicationStatus: "inActive",
    //               profileImage:
    //                 user.profileImage || "public/logo_astrokashi.png",
    //               astrologerId,
    //               maxWaitingTime: maxWaitingTimeSeconds.toString(),
    //             },
    //           );
    //           notiSent = true;
    //         }
    //       } catch (err) {
    //         console.error("Notification error:", err.message);
    //         notiSent = false;
    //       }

    //       if (notiSent) {
    //         console.log("Chat request sent successfully");
    //         socket.emit("chatRequestSent", {
    //           chatRequestId: req._id,
    //           astrologerId,
    //           astrologerName: astro?.name?.en,
    //           astrologerProfileImage:
    //             astro.profileImage || "public/logo_astrokashi.png",
    //           status: "pending",
    //         });
    //       } else {
    //         console.log("Chat request failed - astrologer unavailable");
    //         socket.emit("chatRequestFailed", {
    //           chatRequestId: req._id,
    //           astrologerId,
    //           message:
    //             "Astrologer is currently unavailable. Please try another astrologer or try again after some time.",
    //         });
    //       }
    //     } catch (error) {
    //       console.error("sendChatRequest error:", error.message);
    //       socket.emit("error", {
    //         status: false,
    //         message: `Failed to send chat request: ${error.message}`,
    //       });
    //     }
    //   },
    // );

    socket.on(
      "sendChatRequest",
      async ({ userId, astrologerId, memberData, palmDocumentId }) => {
        console.log("+++ sendChatRequest called +++");
        console.log(userId, astrologerId, memberData, " Sending chat request");
        try {
          if (mongoose.connection.readyState !== 1) {
            socket.emit("error", {
              status: false,
              message: "Database not connected. Please try again.",
            });
            return;
          }
          if (!RedisManager.isConnected()) {
            socket.emit("error", {
              status: false,
              message: "Service temporarily unavailable. Please try again.",
            });
            return;
          }

          const userSockCheck = await RedisManager.getConnection(
            userId.toString(),
            "user",
          );
          if (!userSockCheck) {
            socket.emit("error", {
              status: false,
              message:
                "User socket not connected. Cannot proceed with chat request.",
            });
            return;
          }
          if (!userId || !astrologerId) {
            socket.emit("error", {
              status: false,
              message: "User ID and Astrologer ID required",
            });
            return;
          }

          const astro = await Astrologer.findById(astrologerId).lean();
          if (!astro) {
            socket.emit("error", {
              status: false,
              message: "Astrologer not found",
            });
            return;
          }
          if (astro.isBusy || astro.status === "offline") {
            socket.emit("error", {
              status: false,
              message: "Astrologer is currently busy or offline",
            });
            return;
          }

          const user = await User.findById(userId).lean();
          console.log("User details fetched for chat request:", user);
          if (!user) {
            socket.emit("error", { status: false, message: "User not found" });
            return;
          }

          let platform = await RedisManager.getCached("platform:settings");
          if (!platform) {
            platform = await Platform.findOne().lean();
            if (platform)
              await RedisManager.cacheData("platform:settings", platform);
          }

          const existingSess = await ChatSession.countDocuments({
            user: userId,
          });
          const isFree = existingSess === 0 && platform.isFreeService == true;
          const freeMins = isFree ? platform?.freeChatMinute || 2 : 0;

          // ✅ time-based effective price
          const chatPrice = resolveChatPrice(astro, user);

          const paidBalance = user.wallet.balance;
          const paidMinutes = Math.floor(paidBalance / chatPrice);
          const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;
          console.log("maxWaitingTimeSeconds", maxWaitingTimeSeconds);
          console.log(
            freeMins,
            paidMinutes,
            "Free mins and paid minutes calculated for chat request",
          );
          console.log(
            "Chat price:",
            chatPrice,
            "User wallet balance:",
            user.wallet.balance,
          );

          if (freeMins <= 0 && +user.wallet.balance < +chatPrice) {
            socket.emit("error", {
              status: false,
              message: `Insufficient balance. Required: ${chatPrice}`,
            });
            return;
          }

          let notiSent = false;
          const req = await ChatRequest.create({
            user: userId,
            astrologer: astrologerId,
            status: "pending",
            memberData: memberData || [],
            palmDocumentId: palmDocumentId || null,
          });

          try {
            const astroSock = await RedisManager.getConnection(
              astrologerId,
              "astrologer",
            );

            console.log(
              "astrosocket>>>>>>>>>>>>>>>>>>>>>>>",
              astroSock,
              memberData[0]?.name,
            );
            if (astroSock) {
              io.to(astroSock).emit("chatRequestReceived", {
                chatRequestId: req._id,
                userId,
                type: "chat",
                profileImage: user.profileImage || "public/logo_astrokashi.png",
                userName: memberData[0]?.name || "Unknown",
                createdAt: req.createdAt,
                astrologerId: astrologerId,
                maxWaitingTime: maxWaitingTimeSeconds,
              });
              console.log("chatRequestReceived=====================");
              if (astro.fcmToken) {
                await chatNotificaion(
                  astro.fcmToken,
                  "New Chat Request",
                  `You have a new chat request from ${user?.name?.en || "Unknown"}`,
                  {
                    chatRequestId: req._id.toString(),
                    userId: userId.toString(),
                    userName: user?.name?.en || "Unknown",
                    type: "chat",
                    notificationType: "chatRequest",
                    action: "",
                    applicationStatus: "active",
                    profileImage:
                      user.profileImage || "public/logo_astrokashi.png",
                    astrologerId,
                    maxWaitingTime: maxWaitingTimeSeconds.toString(),
                  },
                );
              }
              notiSent = true;
            } else if (astro.fcmToken) {
              await chatNotificaion(
                astro.fcmToken,
                "New Chat Request",
                `You have a new chat request from ${user?.name?.en || "Unknown"}`,
                {
                  chatRequestId: req._id.toString(),
                  userId: userId.toString(),
                  userName: user?.name?.en || "Unknown",
                  type: "chat",
                  notificationType: "chatRequest",
                  action: "",
                  applicationStatus: "inActive",
                  profileImage:
                    user.profileImage || "public/logo_astrokashi.png",
                  astrologerId,
                  maxWaitingTime: maxWaitingTimeSeconds.toString(),
                },
              );
              notiSent = true;
            }
          } catch (err) {
            console.error("Notification error:", err.message);
            notiSent = false;
          }

          if (notiSent) {
            console.log("Chat request sent successfully");
            socket.emit("chatRequestSent", {
              chatRequestId: req._id,
              astrologerId,
              astrologerName: astro?.name?.en,
              astrologerProfileImage:
                astro.profileImage || "public/logo_astrokashi.png",
              status: "pending",
            });
          } else {
            console.log("Chat request failed - astrologer unavailable");
            socket.emit("chatRequestFailed", {
              chatRequestId: req._id,
              astrologerId,
              message:
                "Astrologer is currently unavailable. Please try another astrologer or try again after some time.",
            });
          }
        } catch (error) {
          console.error("sendChatRequest error:", error.message);
          socket.emit("error", {
            status: false,
            message: `Failed to send chat request: ${error.message}`,
          });
        }
      },
    );

    // ── respondChatRequest ───────────────────────────────────────────────────
    socket.on(
      "respondChatRequest",
      async ({ chatRequestId, astrologerId, action, userId, appState }) => {
        try {
          console.log(
            "=== Respond Chat Request ===",
            chatRequestId,
            astrologerId,
            action,
          );
          if (!chatRequestId)
            throw new AppError("Chat request ID required", 400);
          if (!["accept", "reject", "notRespond"].includes(action))
            throw new AppError("Invalid action", 400);

          const req =
            await ChatRequest.findById(chatRequestId).populate("user");
          if (!req) throw new AppError("Chat request not found", 404);
          if (req.astrologer.toString() !== astrologerId)
            throw new AppError("Unauthorized", 403);
          if (req.status === "accept" && action === "notRespond")
            throw new AppError("Cannot cancel active session", 400);
          if (req.status === "notRespond")
            throw new AppError("Chat request expired", 400);

          const astro = await Astrologer.findById(astrologerId);
          const user = await User.findById(req.user._id);

          // ===== HANDLE ACCEPT =====
          if (action === "accept") {
            if (astro.isBusy) throw new AppError("Astrologer busy", 400);

            const platform = await Platform.findOne().lean();
            const existingSess = await ChatSession.countDocuments({
              user: user._id,
            });
            const isFree =
              existingSess === 0
                ? true
                : false && platform.isFreeService == true;
            const freeMins = isFree ? platform.freeChatMinute || 0 : 0;

            // const isInternational = isInternationalUser(user.countryCode);
            // const chatPrice = isInternational
            //   ? astro.internationalPricing.chat
            //   : astro.pricing.chat;
            // const paidBalance = user.wallet.balance;
            // const paidMinutes = Math.floor(paidBalance / chatPrice);
            // const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;

            // if (maxWaitingTimeSeconds <= 0)
            //   throw new AppError(
            //     `Insufficient balance. Required: ${chatPrice}`,
            //     400,
            //   );

            // const cloneChatSess = await ChatSession.findOne({
            //   chatRequest: chatRequestId,
            // });
            // if (cloneChatSess)
            //   throw new AppError("Chat session already accepted.", 400);

            // const chatSess = await ChatSession.create({
            //   user: user._id,
            //   astrologer: astrologerId,
            //   chatRequest: chatRequestId,
            //   type: req.type,
            //   status: "active",
            //   startedAt: new Date(),
            //   maxWaitingTime: maxWaitingTimeSeconds,
            //   initialMaxWaitingTime: maxWaitingTimeSeconds,
            //   totalActiveDuration: 0,
            //   isFree,
            //   freeMinutes: freeMins,
            //   appState: appState || "active",
            // });

            const isInternational = isInternationalUser(user.countryCode);

            // ✅ session start time pe effective price lock
            const chatPrice = resolveChatPrice(astro, user);

            const paidBalance = user.wallet.balance;
            const paidMinutes = Math.floor(paidBalance / chatPrice);
            const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;

            if (maxWaitingTimeSeconds <= 0)
              throw new AppError(
                `Insufficient balance. Required: ${chatPrice}`,
                400,
              );

            const cloneChatSess = await ChatSession.findOne({
              chatRequest: chatRequestId,
            });
            if (cloneChatSess)
              throw new AppError("Chat session already accepted.", 400);

            const chatSess = await ChatSession.create({
              user: user._id,
              astrologer: astrologerId,
              chatRequest: chatRequestId,
              type: req.type,
              status: "active",
              startedAt: new Date(),
              maxWaitingTime: maxWaitingTimeSeconds,
              initialMaxWaitingTime: maxWaitingTimeSeconds,
              totalActiveDuration: 0,
              isFree,
              freeMinutes: freeMins,
              appState: appState || "active",
              calculationPrice: chatPrice, // ✅ LOCKED PRICE
            });

            await RedisManager.addSession(chatSess._id.toString(), {
              userId: user._id.toString(),
              astrologerId: astrologerId.toString(),
              type: "chat",
              startedAt: chatSess.startedAt.toISOString(),
              maxWaitingTime: maxWaitingTimeSeconds.toString(),
              isFree: isFree.toString(),
              freeMinutes: freeMins.toString(),
            });

            // Server side chat end logic via Redis TTL
            const sessionTTL = maxWaitingTimeSeconds + 60;
            await redisClient.setEx(
              `session:expire:${chatSess._id}`,
              sessionTTL,
              "pending",
            );

            // Send member data if exists
            if (req.memberData && req.memberData.length > 0) {
              const memberText = req.memberData
                .map((m) => {
                  return [
                    `Name: ${m.name}`,
                    `Gender: ${m.gender}`,
                    m.dob ? `Date of Birth: ${m.dob}` : null,
                    m.birthTime ? `Birth Time: ${m.birthTime}` : null,
                    m.placeOfBirth ? `Place of Birth: ${m.placeOfBirth}` : null,
                    m.latitude ? `Latitude: ${m.latitude}` : null,
                    m.longitude ? `Longitude: ${m.longitude}` : null,
                  ]
                    .filter((f) => f !== null)
                    .join("\n");
                })
                .join("\n\n");

              await sendMessage(
                req.user._id,
                astrologerId,
                memberText,
                "User",
                "Astrologer",
                chatSess._id,
                null,
                io,
                RedisManager,
              );
            }

            // ✅ NEW: Send palm document images if palmDocumentId exists
            if (req.palmDocumentId) {
              // const palmDoc = await PalmDocument.findById(
              //   req.palmDocumentId,
              // ).lean();

              // if (palmDoc) {
              //   // Right palm image — ek alag message
              //   if (palmDoc.rightPalmImage) {
              //     await sendMessage(
              //       req.user._id,
              //       astrologerId,
              //       "Right Hand Palm", // caption text
              //       "User",
              //       "Astrologer",
              //       chatSess._id,
              //       [palmDoc.rightPalmImage], // string URL array — sendMessage handles it
              //       io,
              //       RedisManager,
              //     );
              //   }

              //   // Left palm image — doosra alag message
              //   if (palmDoc.leftPalmImage) {
              //     await sendMessage(
              //       req.user._id,
              //       astrologerId,
              //       "Left Hand Palm", // caption text
              //       "User",
              //       "Astrologer",
              //       chatSess._id,
              //       [palmDoc.leftPalmImage], // string URL array
              //       io,
              //       RedisManager,
              //     );
              //   }
              // }

              if (req.palmDocumentId) {
                const palmDoc = await PalmDocument.findById(
                  req.palmDocumentId,
                ).lean();

                if (palmDoc) {
                  // 👉 If type is palmReading
                  if (palmDoc.type === "palmReading") {
                    if (palmDoc.rightPalmImage) {
                      await sendMessage(
                        req.user._id,
                        astrologerId,
                        "Right Hand Palm",
                        "User",
                        "Astrologer",
                        chatSess._id,
                        [palmDoc.rightPalmImage],
                        io,
                        RedisManager,
                      );
                    }

                    if (palmDoc.leftPalmImage) {
                      await sendMessage(
                        req.user._id,
                        astrologerId,
                        "Left Hand Palm",
                        "User",
                        "Astrologer",
                        chatSess._id,
                        [palmDoc.leftPalmImage],
                        io,
                        RedisManager,
                      );
                    }
                  }

                  // 👉 If type is faceReading
                  if (palmDoc.type === "faceReading") {
                    if (palmDoc.faceImage) {
                      await sendMessage(
                        req.user._id,
                        astrologerId,
                        "Face Image",
                        "User",
                        "Astrologer",
                        chatSess._id,
                        [palmDoc.faceImage],
                        io,
                        RedisManager,
                      );
                    }
                  }
                }
              }
            }

            astro.isBusy = true;
            astro.maxWaitingTime = maxWaitingTimeSeconds;
            await astro.save();

            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            console.log(
              "astorologer nami++++",
              getLocalizedValue(astro.name, "en"),
            );
            if (userSock) {
              io.to(userSock).emit("chatRequestAccepted", {
                chatSessionId: chatSess._id,
                astrologerId,
                astrologerName: getLocalizedValue(astro.name, "en"),
                profileImage:
                  astro.profileImage || "public/logo_astrokashi.png",
                maxWaitingTime: maxWaitingTimeSeconds,
                totalActiveDuration: 0,
                price: chatPrice,
                isFree,
                freeMinutes: freeMins,
                balance: user.wallet.balance,
                lockedBalance: user.wallet.lockedBalance,
              });
            }

            console.log(
              "Chat session started successfully======>>>>>>>>>>>",
              user?.name?.en,
            );

            socket.emit("chatSessionStarted", {
              chatSessionId: chatSess._id,
              userId: user._id,
              userName: getLocalizedValue(user.name, "en"), //user?.name?.en
              profileImage: user.profileImage,
              maxWaitingTime: maxWaitingTimeSeconds,
              totalActiveDuration: 0,
              isFree,
              freeMinutes: freeMins,
              appState: chatSess.appState,
            });

            io.emit("astrologerStatus", {
              astrologerId,
              status: astro.status,
              isBusy: true,
            });

            // ===== HANDLE REJECT =====
          } else if (action === "reject") {
            req.status = "reject";
            req.rejectedAt = new Date();
            await req.save();

            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("chatRequestRejected", {
                chatRequestId,
                astrologerId,
                astrologerName: getLocalizedValue(astro.name, "en"), // astro.name
                message: "The astrologer has rejected your chat request.",
              });
            }
            socket.emit("chatRequestHandled", { chatRequestId, action });

            // ===== HANDLE NOT RESPOND =====
          } else if (action === "notRespond") {
            console.log("===== HANDLE NOT RESPOND =====", chatRequestId);
            const userSock = await RedisManager.getConnection(
              req.user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("chatRequestDisconnected", {
                chatRequestId,
                astrologerId,
              });
            }

            const astroSock = await RedisManager.getConnection(
              astrologerId,
              "astrologer",
            );
            if (astroSock) {
              io.to(astroSock).emit("chatRequestDisconnected", {
                chatRequestId,
                astrologerId,
              });
              io.to(astroSock).emit("chatRequestRejected", {
                chatRequestId,
                astrologerId,
                astrologerName: getLocalizedValue(astro.name, "en"), // astro.name
                message: "The user has rejected your chat request.",
              });
              if (astro.fcmToken) {
                await chatNotificaion(
                  astro.fcmToken,
                  "Chat Request Rejected",
                  `Your chat request has been rejected by ${req.user?.name?.en || "Unknown"}`,
                  {
                    chatRequestId: req._id.toString(),
                    userId: req.user._id.toString(),
                    userName: getLocalizedValue(req.user.name, "en"), // req.user?.name?.en
                    type: "chatReject",
                    notificationType: "chatRequestReject",
                    action: "",
                    applicationStatus: "active",
                    profileImage:
                      req.user.profileImage || "public/astroMillap.png",
                    astrologerId,
                  },
                );
              }
            } else {
              if (astro.fcmToken) {
                await chatNotificaion(
                  astro.fcmToken,
                  "Chat Request Rejected",
                  `Your chat request has been rejected by ${getLocalizedValue(req.user.name, "en") || "Unknown"}`,
                  {
                    chatRequestId: req._id.toString(),
                    userId: req.user._id.toString(),
                    userName: getLocalizedValue(req.user.name, "en"), // req.user?.name?.en
                    type: "chatReject",
                    notificationType: "chatRequestReject",
                    action: "",
                    applicationStatus: "inActive",
                    profileImage:
                      req.user.profileImage || "public/astroMillap.png",
                    astrologerId,
                  },
                );
              }
            }
            socket.emit("chatRequestResponded", {
              chatRequestId,
              status: "notRespond",
            });
          }
        } catch (error) {
          console.error("Error in respondChatRequest:", error);
          socket.emit("error", { message: error.message });
        }
      },
    );

    // ── endChatSession ───────────────────────────────────────────────────────
    socket.on(
      "endChatSession",
      async ({ chatSessionId, userId, userType, reason }) => {
        await endChatSessionLogic(
          chatSessionId,
          userId,
          userType,
          reason,
          io,
          socket,
          RedisManager,
          redisClient,
        );
      },
    );

    // ── pauseChatSession ─────────────────────────────────────────────────────
    socket.on(
      "pauseChatSession",
      async ({ chatSessionId, userId, userType }) => {
        const lockKey = `pause:${chatSessionId}`;
        try {
          const locked = await RedisManager.acquireLock(lockKey, 5);
          if (!locked)
            return socket.emit("error", {
              message: "Session is being modified",
            });

          const chatSess =
            await ChatSession.findById(chatSessionId).populate(
              "user astrologer",
            );
          if (!chatSess || chatSess.status !== "active")
            throw new AppError("Session not active", 400);

          if (
            (userType === "user" && chatSess.user._id.toString() !== userId) ||
            (userType === "astrologer" &&
              chatSess.astrologer._id.toString() !== userId)
          )
            throw new AppError("Unauthorized", 403);

          const secondsJustUsed =
            calculateTotalActiveDuration(chatSess) -
            chatSess.totalActiveDuration;
          const newRemaining = Math.max(
            0,
            chatSess.maxWaitingTime - secondsJustUsed,
          );

          chatSess.pauseEvents.push({ pausedAt: new Date(), reason: "manual" });
          chatSess.status = "paused";
          chatSess.totalActiveDuration = calculateTotalActiveDuration(chatSess);
          chatSess.maxWaitingTime = newRemaining;
          await chatSess.save();

          const userSock = await RedisManager.getConnection(
            chatSess.user._id.toString(),
            "user",
          );
          const astroSock = await RedisManager.getConnection(
            chatSess.astrologer._id.toString(),
            "astrologer",
          );

          const pauseData = {
            chatSessionId,
            pausedAt: new Date().toISOString(),
            totalActiveDuration: chatSess.totalActiveDuration,
            maxWaitingTime: newRemaining,
            message: "Chat session has been paused.",
          };
          if (userSock) io.to(userSock).emit("chatSessionPaused", pauseData);
          if (astroSock) io.to(astroSock).emit("chatSessionPaused", pauseData);

          const newRemainingTTL = Math.max(
            0,
            chatSess.maxWaitingTime - secondsJustUsed,
          );
          const newTTL = Math.ceil(newRemainingTTL) + 60;
          await redisClient.setEx(
            `session:expire:${chatSessionId}`,
            newTTL,
            "paused",
          );

          // Auto-end after 3 min if still paused
          setTimeout(
            async () => {
              const sess = await ChatSession.findById(chatSessionId);
              if (sess && sess.status === "paused") {
                await endChatSessionLogic(
                  chatSessionId,
                  userId,
                  userType,
                  "Prolonged pause – auto-ended after 3 minute",
                  io,
                  socket,
                  RedisManager,
                  redisClient,
                );
              }
            },
            3 * 60 * 1000,
          );
        } catch (e) {
          socket.emit("error", { message: e.message });
        } finally {
          await RedisManager.releaseLock(lockKey);
        }
      },
    );

    // ── resumeChatSession ────────────────────────────────────────────────────
    socket.on(
      "resumeChatSession",
      async ({ chatSessionId, userId, userType }) => {
        console.log("resume session call++++++++++++++++");
        const lockKey = `resume:${chatSessionId}`;
        try {
          const locked = await RedisManager.acquireLock(lockKey, 5);
          if (!locked) {
            socket.emit("error", { message: "Session is being modified" });
            return;
          }

          const chatSess =
            await ChatSession.findById(chatSessionId).populate(
              "user astrologer",
            );
          if (!chatSess || chatSess.status !== "paused") return;

          if (
            (userType === "user" && chatSess.user._id.toString() !== userId) ||
            (userType === "astrologer" &&
              chatSess.astrologer._id.toString() !== userId)
          )
            throw new AppError("Unauthorized", 403);

          const lastPause =
            chatSess.pauseEvents[chatSess.pauseEvents.length - 1];
          lastPause.resumedAt = new Date();
          lastPause.durationPaused = Math.floor(
            (lastPause.resumedAt - lastPause.pausedAt) / 1000,
          );

          chatSess.status = "active";
          await redisClient.del(`session:expire:${chatSessionId}`);
          await chatSess.save();

          const userSock = await RedisManager.getConnection(
            chatSess.user._id.toString(),
            "user",
          );
          const astroSock = await RedisManager.getConnection(
            chatSess.astrologer._id.toString(),
            "astrologer",
          );
          const user = await User.findById(chatSess.user._id);

          const resumeData = {
            chatSessionId,
            resumedAt: new Date().toISOString(),
            totalActiveDuration: chatSess.totalActiveDuration,
            maxWaitingTime: chatSess.maxWaitingTime,
            balance: user.wallet.balance,
            lockedBalance: user.wallet.lockedBalance,
            message: "Chat session has been resumed.",
          };

          if (userSock) io.to(userSock).emit("chatSessionResumed", resumeData);
          if (astroSock)
            io.to(astroSock).emit("chatSessionResumed", resumeData);

          console.log(
            `▶️ Session ${chatSessionId} resumed - Active: ${chatSess.totalActiveDuration}s, Remaining: ${chatSess.maxWaitingTime}s`,
          );
        } catch (error) {
          socket.emit("error", { message: error.message });
        } finally {
          await RedisManager.releaseLock(lockKey);
        }
      },
    );

    // ── timeExpired ──────────────────────────────────────────────────────────
    socket.on("timeExpired", async ({ chatSessionId, userId, userType }) => {
      try {
        console.log(`⏱️ Time expired for session ${chatSessionId}`);
        const chatSess =
          await ChatSession.findById(chatSessionId).populate("user astrologer");
        if (!chatSess || chatSess.status === "ended") return;

        await endChatSessionLogic(
          chatSessionId,
          userId,
          userType,
          "Balance exhausted - Time expired",
          io,
          socket,
          RedisManager,
          redisClient,
        );
      } catch (error) {
        console.error("Time expired error:", error);
      }
    });

    // ── sendMessage ───────────────────────────────────────────────────────
    // socket.on(
    //   "sendMessage",
    //   async ({ chatSessionId, senderId, senderType, messageText }) => {
    //     try {
    //       const allowed = await RedisManager.checkRate(
    //         `msg:${senderId}`,
    //         30,
    //         60,
    //       );
    //       if (!allowed) {
    //         socket.emit("error", { message: "Too many messages" });
    //         return;
    //       }

    //       const chatSess =
    //         await ChatSession.findById(chatSessionId).populate(
    //           "user astrologer",
    //         );
    //       if (chatSess?.status == "ended")
    //         throw new AppError("Invalid/inactive session", 400);
    //       if (!messageText) throw new AppError("Message text required", 400);

    //       const recipientId =
    //         senderType === "User" ? chatSess.astrologer._id : chatSess.user._id;
    //       const recipientType = senderType === "User" ? "Astrologer" : "User";

    //       const msgData = await sendMessage(
    //         senderId,
    //         recipientId,
    //         messageText,
    //         senderType,
    //         recipientType,
    //         chatSessionId,
    //       );

    //       const recipSock = await RedisManager.getConnection(
    //         recipientId.toString(),
    //         recipientType.toLowerCase(),
    //       );
    //       if (recipSock) {
    //         io.to(recipSock).emit("newMessage", msgData);
    //         console.log("newMessage=====================", msgData);
    //       } else {
    //         const recipModel = recipientType === "User" ? User : Astrologer;
    //         const recip = await recipModel.findById(recipientId).lean();
    //         const sender = await (senderType === "User" ? User : Astrologer)
    //           .findById(senderId)
    //           .lean();
    //         if (recip && recip.fcmToken) {
    //           await chatNotificaion(
    //             recip.fcmToken,
    //             `New Message from ${sender.name || "Unknown"}`,
    //             messageText,
    //             {
    //               chatSessionId: chatSessionId.toString(),
    //               senderId: senderId.toString(),
    //               senderType,
    //               recipientId: recipientId.toString(),
    //               recipientType,
    //               applicationStatus: "inActive",
    //               senderProfileImage: sender.profileImage || "",
    //               senderName: sender?.name?.en || "N/A",
    //               recipientProfileImage: recip.profileImage || "",
    //               recipientName: recip?.name?.en || "N/A",
    //             },
    //           );
    //         }
    //       }
    //       socket.emit("messageSent", msgData);
    //     } catch (error) {
    //       socket.emit("messageError", {
    //         message: `Failed to send: ${error.message}`,
    //       });
    //     }
    //   },
    // );

    socket.on(
      "sendMessage",
      async ({
        chatSessionId,
        senderId,
        senderType,
        messageText,
        sessionType = "normal",
      }) => {
        try {
          const allowed = await RedisManager.checkRate(
            `msg:${senderId}`,
            30,
            60,
          );
          if (!allowed) {
            socket.emit("error", { message: "Too many messages" });
            return;
          }

          const ChatModel =
            sessionType === "whatsapp" ? ChatSessionForWhatsapp : ChatSession;

          const chatSess =
            await ChatModel.findById(chatSessionId).populate("user astrologer");

          if (chatSess?.status === "ended")
            throw new AppError("Invalid/inactive session", 400);
          if (!messageText) throw new AppError("Message text required", 400);

          const resolvedSenderType =
            sessionType === "whatsapp" ? "Astrologer" : senderType;
          const recipientId =
            resolvedSenderType === "User"
              ? chatSess.astrologer._id
              : chatSess.user._id;
          const recipientType =
            resolvedSenderType === "User" ? "Astrologer" : "User";

          // ===== WHATSAPP: 120 SEC GAP CHECK =====
          if (sessionType === "whatsapp") {
            const lastMessage = await Message.findOne({
              chatSessionForWhatsapp: chatSessionId,
            }).sort({ timestamp: -1 });

            if (lastMessage) {
              const now = new Date();
              const diffInSeconds =
                (now - new Date(lastMessage.timestamp)) / 1000;

              if (diffInSeconds >= 120) {
                chatSess.status = "ended";
                chatSess.endedAt = now;
                await chatSess.save();

                // send whatsapp message to user
                await sendWhatsappMessage({
                  mobile: `91${chatSess.user.mobile}`,
                  message: `Your chat session with ${chatSess.astrologer?.name?.en || "the astrologer"} has ended due to inactivity. Please start a new session to continue.`,
                  type: "text",
                  key: process.env.WHATSAPP_SECRET_KEY,
                });

                // Astrologer ko socket se notify karo
                socket.emit("whatsappSessionEnded", {
                  chatSessionId,
                  userId: chatSess.user._id,
                  userName: chatSess.user?.name?.en || "User",
                  reason: "Session ended due to 2-minute message gap",
                  endedAt: now,
                });

                return; // Aage kuch mat karo
              }
            }
          }

          // ===== END OF GAP CHECK =====

          const msgData = await sendMessage(
            senderId,
            recipientId,
            messageText,
            resolvedSenderType,
            recipientType,
            chatSessionId,
            [],
            io,
            RedisManager,
            sessionType,
          );

          if (sessionType === "whatsapp") {
            // send message through api
            await sendWhatsappMessage({
              mobile: `91${chatSess.user.mobile}`,
              message: messageText,
              type: "text",
              key: process.env.WHATSAPP_SECRET_KEY,
            });
          } else {
            // Normal session: socket ya FCM se deliver karo
            const recipSock = await RedisManager.getConnection(
              recipientId.toString(),
              recipientType.toLowerCase(),
            );

            if (recipSock) {
              // io.to(recipSock).emit("newMessage", msgData);
              console.log(
                "newMessage ===================== in side the outer function",
                msgData,
              );
            } else {
              const recipModel = recipientType === "User" ? User : Astrologer;
              const recip = await recipModel.findById(recipientId).lean();
              const sender = await (
                resolvedSenderType === "User" ? User : Astrologer
              )
                .findById(senderId)
                .lean();

              if (recip && recip.fcmToken) {
                await chatNotificaion(
                  recip.fcmToken,
                  `New Message from ${getName(sender?.name) || "Unknown"}`,
                  // `New Message from ${sender?.name?.en || sender?.name || "Unknown"}`,
                  messageText,
                  {
                    chatSessionId: chatSessionId.toString(),
                    senderId: senderId.toString(),
                    senderType: resolvedSenderType,
                    recipientId: recipientId.toString(),
                    recipientType,
                    applicationStatus: "inActive",
                    senderProfileImage: sender?.profileImage || "",
                    senderName: sender?.name?.en || "N/A",
                    recipientProfileImage: recip?.profileImage || "",
                    recipientName: recip?.name?.en || "N/A",
                  },
                );
              }
            }
          }

          socket.emit("messageSent", msgData);
        } catch (error) {
          console.error("sendMessage error:", error);
          socket.emit("messageError", {
            message: `Failed to send: ${error.message}`,
          });
        }
      },
    );

    // ── editMessage ───────────────────────────────────────────────────────
    socket.on("editMessage", async ({ messageId, userId, newMessageText }) => {
      try {
        const msg = await editMessage(messageId, userId, newMessageText);
        const recipSock =
          msg.senderModel === "User"
            ? await RedisManager.getConnection(
                msg.recipient.toString(),
                "astrologer",
              )
            : await RedisManager.getConnection(
                msg.recipient.toString(),
                "user",
              );
        if (recipSock) io.to(recipSock).emit("messageUpdated", msg);
        socket.emit("messageEdited", msg);
      } catch (error) {
        socket.emit("messageError", { error: error.message });
      }
    });

    // ── deleteMessage ─────────────────────────────────────────────────────
    socket.on("deleteMessage", async ({ messageId, userId, forEveryone }) => {
      try {
        const msg = await deleteMessage(messageId, userId, forEveryone);
        const recipSock =
          msg.senderModel === "User"
            ? await RedisManager.getConnection(
                msg.recipient.toString(),
                "astrologer",
              )
            : await RedisManager.getConnection(
                msg.recipient.toString(),
                "user",
              );
        if (recipSock && msg.sender.toString() !== userId.toString()) {
          io.to(recipSock).emit("messageDeleted", {
            messageId,
            forEveryone: msg.deletedForEveryone,
          });
        }
        socket.emit("messageDeleted", {
          messageId,
          forEveryone: msg.deletedForEveryone,
        });
      } catch (error) {
        socket.emit("messageError", { error: error.message });
      }
    });

    // ── markMessagesAsRead ────────────────────────────────────────────────
    socket.on("markMessagesAsRead", async ({ senderId, recipientId }) => {
      try {
        await markMessagesAsRead(senderId, recipientId);
        const senderSock =
          (await RedisManager.getConnection(senderId, "user")) ||
          (await RedisManager.getConnection(senderId, "astrologer"));
        if (senderSock) io.to(senderSock).emit("messagesRead", { recipientId });
        socket.emit("messagesMarkedAsRead", { senderId, recipientId });
      } catch (error) {
        socket.emit("messageError", { error: error.message });
      }
    });

    // ── typing / stopTyping ───────────────────────────────────────────────
    socket.on("typing", async ({ senderId, recipientId, senderType }) => {
      console.log("typing event received:", senderId, "senderId");
      console.log("typing event received:", recipientId, "recipientId");
      console.log("typing event received:", senderType, "senderType");
      const recipSock =
        senderType === "user"
          ? await RedisManager.getConnection(recipientId, "astrologer")
          : await RedisManager.getConnection(recipientId, "user");
      if (recipSock) io.to(recipSock).emit("userTyping", { senderId });
    });

    socket.on("stopTyping", async ({ senderId, recipientId, senderType }) => {
      const recipSock =
        senderType === "user"
          ? await RedisManager.getConnection(recipientId, "astrologer")
          : await RedisManager.getConnection(recipientId, "user");
      if (recipSock) io.to(recipSock).emit("userStoppedTyping", { senderId });
    });

    // ── sendMessageThroughWhatsapp ───────────────────────────────────────────
    // socket.on(
    //   "sendMessageThroughWhatsapp",
    //   async ({ chatSessionId, senderId, messageText }) => {
    //     try {
    //       const allowed = await RedisManager.checkRate(
    //         `msg:${senderId}`,
    //         30,
    //         60,
    //       );
    //       if (!allowed) {
    //         socket.emit("error", { message: "Too many messages" });
    //         return;
    //       }

    //       // Use ChatSessionForWhatsapp model
    //       const chatSess = await ChatSessionForWhatsapp.findById(chatSessionId)
    //         .populate("user astrologer");

    //       if (chatSess?.status === "ended") {
    //         throw new AppError("Invalid/inactive session", 400);
    //       }

    //       if (!messageText) {
    //         throw new AppError("Message text required", 400);
    //       }

    //       // In WhatsApp flow, sender is always Astrologer
    //       const senderType = "Astrologer";
    //       const recipientId = chatSess.user._id;
    //       const recipientType = "User";

    //       // Call sendMessage with sessionType = "whatsapp"
    //       const msgData = await sendMessage(
    //         senderId,
    //         recipientId,
    //         messageText,
    //         senderType,
    //         recipientType,
    //         chatSessionId,
    //         [],           // files (empty for text message)
    //         io,
    //         RedisManager,
    //         "whatsapp"    // Important: sessionType
    //       );

    //       await sendWhatsappMessage({
    //         mobile: `91${chatSess.user.mobile}`,
    //         message: messageText,
    //         type: "text",
    //         key: process.env.WHATSAPP_SECRET_KEY
    //       });

    //       // // Get recipient socket
    //       // const recipSock = await RedisManager.getConnection(
    //       //   recipientId.toString(),
    //       //   recipientType.toLowerCase()
    //       // );

    //       // if (recipSock) {
    //       //   // Emit using the WhatsApp-specific event
    //       //   io.to(recipSock).emit("newMessageFromWhatsapp", msgData);
    //       //   console.log("newMessageFromWhatsapp =====================", msgData);
    //       // } else {
    //       //   // Offline → Send FCM Notification
    //       //   const recip = await User.findById(recipientId).lean();
    //       //   const sender = await Astrologer.findById(senderId).lean();

    //       //   if (recip && recip.fcmToken) {
    //       //     await chatNotificaion(
    //       //       recip.fcmToken,
    //       //       `New Message from ${sender.name?.en || "Unknown"}`,
    //       //       messageText,
    //       //       {
    //       //         chatSessionId: chatSessionId.toString(),
    //       //         senderId: senderId.toString(),
    //       //         senderType,
    //       //         recipientId: recipientId.toString(),
    //       //         recipientType,
    //       //         applicationStatus: "inActive",
    //       //         senderProfileImage: sender.profileImage || "",
    //       //         senderName: sender?.name?.en || "N/A",
    //       //         recipientProfileImage: recip.profileImage || "",
    //       //         recipientName: recip?.name?.en || "N/A",
    //       //         sessionType: "whatsapp",
    //       //       }
    //       //     );
    //       //   }
    //       // }

    //       // Acknowledge to sender
    //       socket.emit("messageSentThroughWhatsapp", msgData);
    //     } catch (error) {
    //       console.error("sendMessageThroughWhatsapp error:", error);
    //       socket.emit("messageError", {
    //         message: `Failed to send: ${error.message}`,
    //       });
    //     }
    //   }
    // );

    // ─────────────────────── whatsapp  ───────────────────────────────────

    // ── sendWhatsappChatRequest ──────────────────────────────────────────────────────────
    socket.on("sendWhatsappChatRequest", async ({ userId, astrologerId }) => {
      console.log("+++ sendWhatsappChatRequest called +++");
      console.log(userId, astrologerId, "Sending WhatsApp chat request");

      try {
        if (mongoose.connection.readyState !== 1) {
          socket.emit("error", {
            status: false,
            message: "Database not connected. Please try again.",
          });
          return;
        }

        if (!RedisManager.isConnected()) {
          socket.emit("error", {
            status: false,
            message: "Service temporarily unavailable. Please try again.",
          });
          return;
        }

        if (!userId || !astrologerId) {
          socket.emit("error", {
            status: false,
            message: "User ID and Astrologer ID are required",
          });
          return;
        }

        const astro = await Astrologer.findById(astrologerId).lean();
        if (!astro) {
          socket.emit("error", {
            status: false,
            message: "Astrologer not found",
          });
          return;
        }

        if (astro.isBusy || astro.status === "offline") {
          socket.emit("error", {
            status: false,
            message: "Astrologer is currently busy or offline",
          });
          return;
        }

        const user = await User.findById(userId).lean();
        // console.log("User details fetched for WhatsApp chat request:", user);

        if (!user) {
          socket.emit("error", { status: false, message: "User not found" });
          return;
        }

        // Platform settings for free service
        let platform = await RedisManager.getCached("platform:settings");
        if (!platform) {
          platform = await Platform.findOne().lean();
          if (platform)
            await RedisManager.cacheData("platform:settings", platform);
        }

        const existingSess = await ChatSessionForWhatsapp.countDocuments({
          user: userId,
        });
        const isFree = existingSess === 0 && platform?.isFreeService === true;
        // const freeMins = isFree ? platform?.freeChatMinute || 2 : 0;
        const freeMins = 0;

        const isInternational = isInternationalUser(user.countryCode);
        const chatPrice = isInternational
          ? astro.internationalPricing.chat
          : astro.pricing.chat;

        // Validate chat price
        if (chatPrice == null || chatPrice <= 0) {
          socket.emit("error", {
            status: false,
            message: "Astrologer chat price is not configured.",
          });
          return;
        }

        const MIN_CHAT_MINUTES = 5;
        const requiredBalance = chatPrice * MIN_CHAT_MINUTES;

        if (user.wallet.balance < requiredBalance) {
          socket.emit("whatsappChatInsufficientBalance", {
            status: false,
            requiredMinutes: MIN_CHAT_MINUTES,
            requiredBalance,
            currentBalance: user.wallet.balance,
            chatPrice,
            message: `Our platform requires a minimum chat duration of ${MIN_CHAT_MINUTES} minutes to start a conversation. Please maintain at least ₹${requiredBalance} in your wallet and try again.`,
          });

          console.log(
            "User has insufficient balance for WhatsApp chat request<<<<<<<<<<<<<<<,",
          );

          return;
        }

        const paidBalance = user.wallet.balance;
        const paidMinutes = Math.floor(paidBalance / chatPrice);
        const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;

        console.log("maxWaitingTimeSeconds", maxWaitingTimeSeconds);
        console.log(
          freeMins,
          paidMinutes,
          "Free mins and paid minutes calculated for WhatsApp chat request",
        );

        if (freeMins <= 0 && +user.wallet.balance < +chatPrice) {
          socket.emit("error", {
            status: false,
            message: `Insufficient balance. Required: ${chatPrice}`,
          });
          return;
        }

        // Create WhatsApp-specific chat request (without palmDocumentId)
        const req = await ChatRequestForWhatsapp.create({
          user: userId,
          astrologer: astrologerId,
          status: "pending",
          // memberData: memberData || [],
          type: "whatsapp",
        });

        let notiSent = false;

        try {
          const astroSock = await RedisManager.getConnection(
            astrologerId,
            "astrologer",
          );

          console.log(
            "astroSocket (WhatsApp) >>>>>>>>>>>>>>>>>>>>>>",
            astroSock,
          );

          if (astroSock) {
            io.to(astroSock).emit("whatsappChatRequestReceived", {
              chatRequestId: req._id,
              userId,
              type: "whatsappChat",
              profileImage: user.profileImage || "public/logo_astrokashi.png",
              // userName: memberData?.[0]?.name || "Unknown",
              createdAt: req.createdAt,
              astrologerId,
              maxWaitingTime: maxWaitingTimeSeconds,
              isWhatsapp: true,
            });
            notiSent = true;
          }

          // FCM Notification
          if (astro.fcmToken) {
            console.log("token>>>>>>>>>>>>>>>>>>>>.......", astro.fcmToken);
            await chatNotificaion(
              astro.fcmToken,
              "New WhatsApp Chat Request",
              `You have a new WhatsApp chat request from ${getName(user?.name) || "Unknown"}`,
              {
                chatRequestId: req._id.toString(),
                userId: userId.toString(),
                userName: getName(user?.name) || "Unknown",
                type: "whatsappChat",
                notificationType: "chatRequest",
                action: "",
                applicationStatus: astroSock ? "active" : "inActive",
                profileImage: user.profileImage || "public/logo_astrokashi.png",
                astrologerId: astrologerId.toString(),
                maxWaitingTime: maxWaitingTimeSeconds.toString(),
                isWhatsapp: String(true),
              },
            );
            notiSent = true;
          }
        } catch (err) {
          console.error("WhatsApp Notification error:", err.message);
          notiSent = false;
        }

        console.log("notisent>>>>>>>>>>>>>>>>>>>>.......", notiSent);

        if (notiSent) {
          console.log("WhatsApp Chat request sent successfully");
          socket.emit("whatsappChatRequestSent", {
            chatRequestId: req._id,
            astrologerId,
            astrologerName: getName(astro?.name),
            astrologerProfileImage:
              astro.profileImage || "public/logo_astrokashi.png",
            status: "pending",
            isWhatsapp: true,
          });
        } else {
          console.log("WhatsApp Chat request failed - astrologer unavailable");
          socket.emit("whatsappChatRequestFailed", {
            chatRequestId: req._id,
            astrologerId,
            message:
              "Astrologer is currently unavailable. Please try again later.",
          });
        }
      } catch (error) {
        console.error("sendWhatsappChatRequest error:", error.message);
        socket.emit("error", {
          status: false,
          message: `Failed to send WhatsApp chat request: ${error.message}`,
        });
      }
    });

    // ── respondWhatsappChatRequest ──────────────────────────────────────────────────────────
    // socket.on("respondWhatsappChatRequest", async ({ chatRequestId, astrologerId, action }) => {
    //   try {
    //     console.log("=== Respond WhatsApp Chat Request ===", chatRequestId, action);

    //     if (!chatRequestId) throw new AppError("Chat request ID required", 400);
    //     if (!["accept", "reject", "notRespond"].includes(action))
    //       throw new AppError("Invalid action", 400);

    //     const req = await ChatRequestForWhatsapp.findById(chatRequestId).populate("user");
    //     if (!req) throw new AppError("Chat request not found", 404);

    //     if (req.astrologer.toString() !== astrologerId)
    //       throw new AppError("Unauthorized", 403);

    //     if (req.status === "accept" && action === "notRespond")
    //       throw new AppError("Cannot cancel active session", 400);

    //     if (req.status === "notRespond")
    //       throw new AppError("Chat request expired", 400);

    //     const astro = await Astrologer.findById(astrologerId);
    //     const user = await User.findById(req.user._id);

    //     // ===== HANDLE ACCEPT =====
    //     if (action === "accept") {
    //       if (astro.isBusy) throw new AppError("Astrologer busy", 400);

    //       const platform = await Platform.findOne().lean();

    //       const existingSess = await ChatSessionForWhatsapp.countDocuments({
    //         user: user._id,
    //       });

    //       const isFree =
    //         existingSess === 0 ? true : false && platform.isFreeService === true;

    //       // const freeMins = isFree ? platform.freeChatMinute || 0 : 0;
    //       const freeMins = 0;

    //       const isInternational = isInternationalUser(user.countryCode);
    //       const chatPrice = isInternational
    //         ? astro.internationalPricing.chat
    //         : astro.pricing.chat;

    //       if (chatPrice == null || chatPrice <= 0) {
    //         socket.emit("whatsappChatPriceNotSet", {
    //           astrologerId,
    //           isInternational,
    //           message: `Please set your ${isInternational ? "international" : "domestic"
    //             } chat price before accepting chat requests.`,
    //         });

    //         return;
    //       }

    //       const paidBalance = user.wallet.balance;
    //       const paidMinutes = Math.floor(paidBalance / chatPrice);

    //       const allowedWhatsappMinutes = Math.floor(paidMinutes / 5) * 5;
    //       // Final minutes including free minutes
    //       const totalAllowedMinutes = freeMins + allowedWhatsappMinutes;
    //       // const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;
    //       const maxWaitingTimeSeconds = totalAllowedMinutes * 60;

    //       if (totalAllowedMinutes < 5) {
    //         // call the api
    //         socket.emit("whatsappChatInsufficientBalance", {
    //           requiredMinutes: 5,
    //           currentBalance: paidBalance,
    //           requiredBalance: chatPrice * 5,
    //           chatPrice,
    //           message:
    //             "Our platform requires a minimum chat duration of 5 minutes to start a WhatsApp chat. Please recharge your wallet and try again.",
    //         });

    //         throw new AppError(`Insufficient balance. Required: ${chatPrice * 5}`, 400);

    //         // return;
    //       }

    //       if (maxWaitingTimeSeconds <= 0)
    //         throw new AppError(
    //           `Insufficient balance. Required: ${chatPrice}`,
    //           400
    //         );

    //       // Prevent duplicate session
    //       const existingSession = await ChatSessionForWhatsapp.findOne({
    //         user: user._id,
    //         astrologer: astrologerId,
    //       });

    //       if (existingSession)
    //         throw new AppError("Chat session already exists for this request", 400);

    //       const chatSess = await ChatSessionForWhatsapp.create({
    //         user: user._id,
    //         astrologer: astrologerId,
    //         chatRequestForWhatsapp: req._id,
    //         type: req.type,
    //         status: "active",
    //         startedAt: new Date(),

    //         maxWaitingTime: maxWaitingTimeSeconds,
    //         initialMaxWaitingTime: maxWaitingTimeSeconds,
    //         totalActiveDuration: 0,

    //         allowedWhatsappMinutes,

    //         isFree,
    //         freeMinutes: freeMins,
    //         appState: "active",
    //       });

    //       // Mark astrologer busy
    //       astro.isBusy = true;
    //       astro.maxWaitingTime = maxWaitingTimeSeconds;
    //       await astro.save();

    //       // Notify User
    //       const userSock = await RedisManager.getConnection(
    //         user._id.toString(),
    //         "user"
    //       );
    //       if (userSock) {
    //         io.to(userSock).emit("whatsappChatRequestAccepted", {
    //           chatSessionId: chatSess._id,
    //           astrologerId,
    //           astrologerName: astro.name,
    //           profileImage: astro.profileImage || "public/logo_astrokashi.png",
    //           maxWaitingTime: maxWaitingTimeSeconds,
    //           allowedWhatsappMinutes,
    //           totalActiveDuration: 0,
    //           price: chatPrice,
    //           isFree,
    //           freeMinutes: freeMins,
    //           balance: user.wallet.balance,
    //           lockedBalance: user.wallet.lockedBalance,
    //         });
    //       }

    //       // Notify Astrologer
    //       socket.emit("whatsappChatSessionStarted", {
    //         chatSessionId: chatSess._id,
    //         userId: user._id,
    //         userName: getName(user.name) || "Unknown",
    //         profileImage: user.profileImage || "public/logo_astrokashi.png",

    //         maxWaitingTime: maxWaitingTimeSeconds,
    //         allowedWhatsappMinutes,

    //         totalActiveDuration: 0,
    //         isFree,
    //         freeMinutes: freeMins,
    //         appState: chatSess.appState,
    //       });

    //       io.emit("astrologerStatus", {
    //         astrologerId,
    //         status: astro.status,
    //         isBusy: true,
    //       });

    //       console.log("WhatsApp Chat session started successfully", user?.name?.en);

    //       // ===== HANDLE REJECT =====
    //     } else if (action === "reject") {
    //       req.status = "reject";
    //       req.respondedAt = new Date();
    //       await req.save();

    //       const userSock = await RedisManager.getConnection(
    //         user._id.toString(),
    //         "user"
    //       );

    //       if (userSock) {
    //         io.to(userSock).emit("whatsappChatRequestRejected", {
    //           chatRequestId,
    //           astrologerId,
    //           astrologerName: astro.name?.en || astro.name,
    //           message: "The astrologer has rejected your chat request.",
    //         });
    //       }

    //       socket.emit("chatRequestHandled", { chatRequestId, action });

    //       // ===== HANDLE NOT RESPOND =====
    //     } else if (action === "notRespond") {
    //       console.log("===== HANDLE WHATSAPP NOT RESPOND =====", chatRequestId);

    //       const userSock = await RedisManager.getConnection(
    //         req.user._id.toString(),
    //         "user"
    //       );

    //       if (userSock) {
    //         io.to(userSock).emit("whatsappChatRequestDisconnected", {
    //           chatRequestId,
    //           astrologerId,
    //         });
    //       }

    //       const astroSock = await RedisManager.getConnection(
    //         astrologerId,
    //         "astrologer"
    //       );

    //       if (astroSock) {
    //         io.to(astroSock).emit("whatsappChatRequestDisconnected", {
    //           chatRequestId,
    //           astrologerId,
    //         });
    //       }

    //       socket.emit("whatsappChatRequestResponded", {
    //         chatRequestId,
    //         status: "notRespond",
    //       });
    //     }
    //   } catch (error) {
    //     console.error("Error in respondWhatsappChatRequest:", error);
    //     socket.emit("error", { message: error.message });
    //   }
    // }
    // );

    socket.on(
      "respondWhatsappChatRequest",
      async ({ chatRequestId, astrologerId, userId, action }) => {
        try {
          console.log(
            "=== Respond WhatsApp Chat Request ===",
            chatRequestId,
            action,
          );

          if (!chatRequestId)
            throw new AppError("Chat request ID required", 400);
          if (!["accept", "reject", "notRespond"].includes(action)) {
            throw new AppError("Invalid action", 400);
          }

          const req =
            await ChatRequestForWhatsapp.findById(chatRequestId).populate(
              "user",
            );
          if (!req) throw new AppError("Chat request not found", 404);

          if (req.astrologer.toString() !== astrologerId) {
            throw new AppError("Unauthorized", 403);
          }

          if (req.status === "accept")
            throw new AppError("Request already accepted", 400);
          if (req.status === "notRespond")
            throw new AppError("Chat request expired", 400);

          const astro = await Astrologer.findById(astrologerId);
          const user = await User.findById(req.user._id);

          // ==================== HANDLE ACCEPT ====================
          if (action === "accept") {
            if (astro.isBusy) throw new AppError("Astrologer is busy", 400);

            const platform = (await Platform.findOne().lean()) || {};

            const existingSessCount =
              await ChatSessionForWhatsapp.countDocuments({ user: user._id });
            const isFree = false;
              // existingSessCount === 0 && platform.isFreeService === true;
            const freeMins = 0;

            const isInternational = isInternationalUser(user.countryCode);
            const chatPrice = isInternational
              ? astro.internationalPricing?.chat
              : astro.pricing?.chat;

            if (!chatPrice || chatPrice <= 0) {
              socket.emit("whatsappChatPriceNotSet", {
                astrologerId,
                message: `Please set your ${isInternational ? "international" : "domestic"} chat price before accepting.`,
              });
              return;
            }

            const paidBalance = user.wallet.balance;
            const paidMinutes = Math.floor(paidBalance / chatPrice);
            const allowedWhatsappMinutes = Math.floor(paidMinutes / 5) * 5;
            const totalAllowedMinutes = freeMins + allowedWhatsappMinutes;
            const maxWaitingTimeSeconds = totalAllowedMinutes * 60;

            // Minimum 5 Minutes Balance Check
            if (totalAllowedMinutes < 5) {
              // Notify User
              const userSock = await RedisManager.getConnection(
                user._id.toString(),
                "user",
              );
              if (userSock) {
                io.to(userSock).emit("whatsappChatInsufficientBalance", {
                  requiredMinutes: 5,
                  currentBalance: paidBalance,
                  requiredBalance: chatPrice * 5,
                  chatPrice,
                  message:
                    "Our platform requires a minimum 5 minutes chat duration. Please recharge your wallet and try again.",
                });
              }

              // Notify Astrologer (Clear Message)
              socket.emit("whatsappChatInsufficientBalance", {
                status: false,
                message:
                  "User does not have sufficient balance for minimum 5 minutes chat.",
                userName: getName(user?.name) || "User",
              });

              // Auto Reject Request
              req.status = "reject";
              req.respondedAt = new Date();
              await req.save();

              return;
            }

            // === FIXED: Check for Active Session Only ===
            const existingActiveSession = await ChatSessionForWhatsapp.findOne({
              user: user._id,
              astrologer: astrologerId,
              status: { $in: ["active", "paused"] },
            });

            if (existingActiveSession) {
              throw new AppError(
                "You already have an active WhatsApp chat session with this astrologer.",
                400,
              );
            }

            // // Extra Safety: Same request ke liye session already exist karta hai?
            // const sessionForThisRequest = await ChatSessionForWhatsapp.findOne({
            //   chatRequestForWhatsapp: req._id
            // });

            // if (sessionForThisRequest) {
            //   throw new AppError("Session already created for this request", 400);
            // }

            // Create New Chat Session
            const chatSess = await ChatSessionForWhatsapp.create({
              user: user._id,
              astrologer: astrologerId,
              chatRequestForWhatsapp: req._id,
              type: req.type,
              status: "active",
              startedAt: new Date(),
              maxWaitingTime: maxWaitingTimeSeconds,
              initialMaxWaitingTime: maxWaitingTimeSeconds,
              totalActiveDuration: 0,
              allowedWhatsappMinutes,
              isFree,
              freeMinutes: freeMins,
              appState: "active",
            });

            // Update Request Status
            req.status = "accept";
            req.respondedAt = new Date();
            await req.save();

            // Mark Astrologer Busy
            astro.isBusy = true;
            astro.maxWaitingTime = maxWaitingTimeSeconds;
            await astro.save();

            const memberText = [
              `Name: ${getName(user.name) || ""}`,
              user.gender ? `Gender: ${user.gender}` : null,
              user.dob
                ? `Date of Birth: ${new Date(user.dob).toISOString().split("T")[0]}`
                : null,
              user.birthTime ? `Birth Time: ${user.birthTime}` : null,
              user.placeOfBirth
                ? `Place of Birth: ${getLocalizedValue(user.placeOfBirth)}`
                : null,
              user.latitude ? `Latitude: ${user.latitude}` : null,
              user.longitude ? `Longitude: ${user.longitude}` : null,
            ]
              .filter(Boolean)
              .join("\n");

            if (memberText.trim()) {
              await sendMessage(
                user._id,
                astrologerId,
                memberText,
                "User",
                "Astrologer",
                chatSess._id,
                [],
                io,
                RedisManager,
                "whatsapp",
              );
            }

            // Notify User
            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("whatsappChatRequestAccepted", {
                chatSessionId: chatSess._id,
                astrologerId,
                astrologerName: getName(astro.name),
                profileImage:
                  astro.profileImage || "public/logo_astrokashi.png",
                maxWaitingTime: maxWaitingTimeSeconds,
                allowedWhatsappMinutes,
                totalActiveDuration: 0,
                price: chatPrice,
                isFree,
                freeMinutes: freeMins,
                balance: user.wallet.balance,
                lockedBalance: user.wallet.lockedBalance,
                chatLink: `https://wa.me/15556633112`,
              });
            }

            // Notify Astrologer
            socket.emit("whatsappChatSessionStarted", {
              chatSessionId: chatSess._id,
              userId: user._id,
              userName: getName(user.name) || "Unknown",
              astrologerName: getName(astro.name) || "Unknown",
              astrologerProfileImage:
                astro.profileImage || "public/logo_astrokashi.png",
              profileImage: user.profileImage || "public/logo_astrokashi.png",
              maxWaitingTime: maxWaitingTimeSeconds,
              allowedWhatsappMinutes,
              allowedWhatsappSeconds: allowedWhatsappMinutes * 60,
              totalActiveDuration: 0,
              isFree,
              freeMinutes: freeMins,
              appState: chatSess.appState,
            });

            // Broadcast Astrologer Status Update
            io.emit("astrologerStatus", {
              astrologerId,
              status: astro.status,
              isBusy: true,
            });

            console.log(
              `WhatsApp Chat session started successfully for user: ${user?.name?.en}`,
            );
          }
          // ==================== HANDLE REJECT ====================
          else if (action === "reject") {
            req.status = "reject";
            req.respondedAt = new Date();
            await req.save();

            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("whatsappChatRequestRejected", {
                chatRequestId,
                astrologerId,
                astrologerName: getName(astro.name),
                message: "The astrologer has rejected your chat request.",
              });
            }

            socket.emit("chatRequestHandled", {
              chatRequestId,
              action: "reject",
            });
          }
          // ==================== HANDLE NOT RESPOND ====================
          else if (action === "notRespond") {
            req.status = "notRespond";
            req.respondedAt = new Date();
            await req.save();

            const userSock = await RedisManager.getConnection(
              req.user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("whatsappChatRequestDisconnected", {
                chatRequestId,
                astrologerId,
                astrologerName: getName(astro.name),
                message:
                  "The astrologer has not responded to your chat request.",
              });
            }

            const astroSock = await RedisManager.getConnection(
              astrologerId,
              "astrologer",
            );
            if (astroSock) {
              io.to(astroSock).emit("whatsappChatRequestDisconnected", {
                chatRequestId,
                astrologerId,
              });
            }

            socket.emit("whatsappChatRequestResponded", {
              chatRequestId,
              status: "notRespond",
            });
          }
        } catch (error) {
          console.error("Error in respondWhatsappChatRequest:", error);
          socket.emit("error", { message: error.message });
        }
      },
    );

    // ── endChatSession ───────────────────────────────────────────────────────
    socket.on(
      "endWhatsappChatSession",
      async ({ chatSessionId, userId, userType, reason }) => {
        await endChatSessionForWhatsappLogic(
          chatSessionId,
          userId,
          userType,
          reason,
          io,
          socket,
          RedisManager,
          redisClient,
        );
      },
    );

    // ── timeExpired for WhatsApp ─────────────────────────────────────────────
    socket.on(
      "timeExpiredWhatsapp",
      async ({ chatSessionId, userId, userType }) => {
        try {
          console.log(`⏱️ Time expired for WhatsApp session ${chatSessionId}`);

          const chatSess =
            await ChatSessionForWhatsapp.findById(chatSessionId).populate(
              "user astrologer",
            );

          if (!chatSess || chatSess.status === "ended") return;

          await endChatSessionForWhatsappLogic(
            chatSessionId,
            userId,
            userType,
            "Balance exhausted - Time expired",
            io,
            socket,
            RedisManager,
            redisClient,
          );
        } catch (error) {
          console.error("WhatsApp Time expired error:", error);
        }
      },
    );
  };
};
