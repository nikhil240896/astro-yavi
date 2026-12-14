const ChatRequest = require("../src/models/chatRequest");
const ChatSession = require("../src/models/chatSession");
const User = require("../src/models/user");
const Astrologer = require("../src/models/asteroLogerSchema");
const Transaction = require("../src/models/transaction");
const Platform = require("../src/models/platformSetting");
const getLocalizedValue = require("../src/utils/getLocalizedValue");
const AppError = require("../src/utils/AppError");
const getName = require("../src/utils/getName");
const {
  isInternationalUser,
  createTransactionData,
} = require("../src/utils/pricingHelper");
const {
  chatNotificaion,
} = require("../src/controllers/firebaseNotification/chatNotification");
const { RtcTokenBuilder, RtcRole } = require("agora-access-token");

const { AGORA_APP_ID, AGORA_APP_CERTIFICATE } = process.env;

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

function resolveServicePrice(astro, user, serviceKey) {
  // serviceKey: "chat" | "voice" | "video"
  const isInternational = isInternationalUser(user.countryCode);

  if (isInternational) {
    return Number(
      astro.internationalPricing?.[serviceKey] ??
        astro.pricing?.[serviceKey] ??
        0,
    );
  }

  const currentTime = moment().tz("Asia/Kolkata").format("HH:mm");
  const base = astro.pricing?.[serviceKey] ?? 0;
  const slots = astro.timeBasedPricing?.[serviceKey] || [];
  return getEffectivePrice(base, slots, currentTime);
}

// =================== AGORA TOKEN ===================
const generateAgoraToken = (channelName, uid, role = RtcRole.PUBLISHER) => {
  console.log(AGORA_APP_ID, AGORA_APP_CERTIFICATE, "dlod");
  const exp = 3600;
  const now = Math.floor(Date.now() / 1000);
  const privExp = now + exp;
  return RtcTokenBuilder.buildTokenWithUid(
    "146ded7496614e2eaeb5b74dc7387464",
    "7c7ec73468354cb3b98e9049eae461bb",
    channelName,
    uid,
    role,
  );
};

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

// =================== END VIDEO CALL SESSION LOGIC ===================
const endVideoCallSessionLogic = async (
  videoCallSessionId,
  userId,
  userType,
  reason,
  io,
  socket,
  RedisManager,
) => {
  const lockKey = `end:${videoCallSessionId}`;
  try {
    const locked = await RedisManager.acquireLock(lockKey, 10);
    if (!locked) {
      if (socket) socket.emit("error", { message: "Session is being ended" });
      return;
    }

    const videoSess = await ChatSession.findById(videoCallSessionId)
      .populate("user")
      .populate({
        path: "astrologer",
        populate: {
          path: "speciality",
          model: "Speciality",
        },
      });

    const specialityNames =
      videoSess?.astrologer?.speciality?.map((spec) => getName(spec?.name)) ||
      [];

    if (!videoSess || videoSess.status === "ended") {
      const endData = {
        videoCallSessionId,
        reason: "Video call session already ended.",
        status: false,
        astrologerId: videoSess?.astrologer?._id,
        userId: videoSess?.user?._id,
        astrologerName: getName(videoSess?.astrologer?.name),
        astrologerProfileImage:
          videoSess?.astrologer?.profileImage || "public/logo_astrokashi.png",
        speciality: specialityNames,
      };
      if (videoSess) {
        const userSock = await RedisManager.getConnection(
          videoSess.user._id.toString(),
          "user",
        );
        const astroSock = await RedisManager.getConnection(
          videoSess.astrologer._id.toString(),
          "astrologer",
        );
        if (userSock) io.to(userSock).emit("videoCallSessionEnded", endData);
        if (astroSock) io.to(astroSock).emit("videoCallSessionEnded", endData);
      }
      throw new AppError("Session already ended", 400);
    }

    // Authorization
    if (
      (userType === "user" && videoSess.user._id.toString() !== userId) ||
      (userType === "astrologer" &&
        videoSess.astrologer._id.toString() !== userId)
    )
      throw new AppError("Unauthorized", 403);

    // Close any open pause
    if (videoSess.status === "paused") {
      const lastPause = videoSess.pauseEvents[videoSess.pauseEvents.length - 1];
      if (!lastPause.resumedAt) {
        lastPause.resumedAt = new Date();
        lastPause.durationPaused = Math.floor(
          (lastPause.resumedAt - lastPause.pausedAt) / 1000,
        );
      }
    }

    // ----------- FINAL CALCULATIONS -----------
    let finalActiveDuration = calculateTotalActiveDuration(videoSess);
    finalActiveDuration =
      videoSess.initialMaxWaitingTime >= finalActiveDuration
        ? finalActiveDuration
        : videoSess.initialMaxWaitingTime;

    const freeSeconds = videoSess.isFree ? videoSess.freeMinutes * 60 : 0;
    const billableSeconds = Math.max(0, finalActiveDuration - freeSeconds);
    const billableMinutes =
      billableSeconds > 0 ? Math.ceil(billableSeconds / 60) : 0;
    const totalMinutes = Math.ceil(finalActiveDuration / 60);
    const freeMinutes = Math.min(
      videoSess.freeMinutes,
      Math.floor(finalActiveDuration / 60),
    );

    // // ----------- WALLET & BILLING -----------
    // const user = await User.findById(videoSess.user._id);
    // const astro = await Astrologer.findById(videoSess.astrologer._id);

    // const isInternational = isInternationalUser(user.countryCode);
    // const userPrice = isInternational
    //   ? astro.internationalPricing.video
    //   : astro.pricing.video;
    // const astroPrice = astro.pricing.video;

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

    //   await Astrologer.findByIdAndUpdate(videoSess.astrologer._id, {
    //     $inc: { "wallet.lockedBalance": netToAstro },
    //   });

    //   user.wallet.lockedBalance = 0;
    //   await user.save({ validateBeforeSave: false });

    //   const userSock3 = await RedisManager.getConnection(
    //     videoSess.user._id.toString(),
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
    const user = await User.findById(videoSess.user._id);
    const astro = await Astrologer.findById(videoSess.astrologer._id);

    const lockedPrice =
      videoSess.calculationPrice !== undefined &&
      videoSess.calculationPrice !== null
        ? Number(videoSess.calculationPrice)
        : null;

    const isInternational = isInternationalUser(user.countryCode);
    const fallbackUserPrice = isInternational
      ? (astro.internationalPricing?.video ?? astro.pricing.video)
      : astro.pricing.video;
    const fallbackAstroPrice = astro.pricing.video;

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

      await Astrologer.findByIdAndUpdate(videoSess.astrologer._id, {
        $inc: { "wallet.lockedBalance": netToAstro },
      });

      user.wallet.lockedBalance = 0;
      await user.save({ validateBeforeSave: false });

      const userSock3 = await RedisManager.getConnection(
        videoSess.user._id.toString(),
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
    if (videoSess?.isFree) {
      userDesc = `Video call with ${getLocalizedValue(astro.name, "en")} - ${totalMinutes} min${totalMinutes > 1 ? "s" : ""} (${billableMinutes} paid)`;
      astroDesc = `Video call with ${getLocalizedValue(user.name, "en")} - ${totalMinutes} min${totalMinutes > 1 ? "s" : ""} (${billableMinutes} paid)`;
    } else {
      userDesc = `Video call with ${getLocalizedValue(astro.name, "en")} - ${billableMinutes} min${billableMinutes > 1 ? "s" : ""} `;
      astroDesc = `Video call with ${getLocalizedValue(user.name, "en")} - ${billableMinutes} min${billableMinutes > 1 ? "s" : ""} `;
    }

    const transactionData = createTransactionData({
      userPrice,
      astroPrice,
      isInternational,
      minutes: billableMinutes,
      userId: videoSess.user._id,
      astrologerId: videoSess.astrologer._id,
      description: userDesc,
      astroDescription: astroDesc,
      type: "video",
      chatSession: videoSess._id,
      commissionAmount:
        (userPrice * (videoSess.astrologer.commission || 0)) / 100,
      commission: videoSess.astrologer.commission || 0,
      platFormCommissionPercent: (100 - (astro.commission || 0)),
      astrologerCommissionPercent:  astro.commission || 0,
      platFormCommissionAmount:  (userPrice * (100 - (astro.commission || 0)) * billableMinutes) / 100,
      astrologerCommissionAmount: (userPrice * (astro.commission || 0) * billableMinutes) / 100,
    });
    await Transaction.create(transactionData);

    // ----------- FREE AMOUNT ACCRUED -----------
    if (videoSess.freeAmountAccrued > 0) {
      const platform = await Platform.findOne().lean();
      let netFree = videoSess.freeAmountAccrued;
      if (platform?.isCommission) {
        const commRate = astro.commission / 100;
        netFree *= 1 - commRate;
      }
      const tds = parseFloat((netFree * 0.1).toFixed(2));
      netFree = parseFloat((netFree - tds).toFixed(2));
      await Astrologer.findByIdAndUpdate(videoSess.astrologer._id, {
        $inc: { "wallet.lockedBalance": netFree },
      });
    }

    // ----------- FINAL UPDATE & EMIT -----------
    videoSess.status = "ended";
    videoSess.endedAt = new Date();
    videoSess.totalActiveDuration = finalActiveDuration;
    await videoSess.save();

    astro.isBusy = false;
    astro.maxWaitingTime = 0;
    await astro.save();

    const endMsg =
      reason ||
      (userType === "user"
        ? "Session ended by user"
        : "Session ended by astrologer");
    const endData = {
      videoCallSessionId,
      reason: endMsg,
      status: true,
      astrologerId: videoSess?.astrologer?._id,
      userId: videoSess?.user?._id,
      astrologerName: getName(videoSess?.astrologer?.name),
      astrologerProfileImage:
        videoSess?.astrologer?.profileImage || "public/logo_astrokashi.png",
      speciality: specialityNames,
      totalMinutes,
      billableMinutes,
      freeMinutes,
      totalActiveDuration: finalActiveDuration,
      endedAt: videoSess.endedAt.toISOString(),
    };

    const userSock = await RedisManager.getConnection(
      videoSess.user._id.toString(),
      "user",
    );
    const astroSock = await RedisManager.getConnection(
      videoSess.astrologer._id.toString(),
      "astrologer",
    );
    if (userSock) io.to(userSock).emit("videoCallSessionEnded", endData);
    if (astroSock) io.to(astroSock).emit("videoCallSessionEnded", endData);

    io.emit("astrologerStatus", {
      astrologerId: videoSess.astrologer._id,
      status: astro.status,
      isBusy: false,
    });

    console.log(
      `✅ Video session ${videoCallSessionId} ended - Total: ${totalMinutes} mins, Billable: ${billableMinutes} mins, Free: ${freeMinutes} mins`,
    );

    await RedisManager.removeSession(videoSess._id.toString());
  } catch (error) {
    console.error(`❌ End video session error:`, error);
    if (socket) socket.emit("error", { message: error.message });
  } finally {
    await RedisManager.releaseLock(lockKey);
  }
};

// =================== EXPORT ===================
module.exports = (io, RedisManager) => (socket) => {
  // ── sendVideoCallRequest ─────────────────────────────────────────────────
  socket.on("sendVideoCallRequest", async ({ userId, astrologerId }) => {
    try {
      if (!userId || !astrologerId)
        throw new AppError("User ID and Astrologer ID required", 400);

      const userSockCheck = await RedisManager.getConnection(
        userId.toString(),
        "user",
      );
      if (!userSockCheck) {
        socket.emit("error", {
          status: false,
          message:
            "User socket not connected. Cannot proceed with video request.",
        });
        throw new AppError("User socket not connected", 400);
      }

      const astro = await Astrologer.findById(astrologerId).lean();
      if (!astro) throw new AppError("Astrologer not found", 404);
      if (astro.isBusy || astro.status === "offline" || !astro.services.video)
        throw new AppError("Astrologer busy/offline or video unavailable", 400);

      const user = await User.findById(userId).lean();
      if (!user) throw new AppError("User not found", 404);

      let platform = await RedisManager.getCached("platform:settings");
      if (!platform) {
        platform = await Platform.findOne().lean();
        if (platform)
          await RedisManager.cacheData("platform:settings", platform);
      }

      // const isFree = false;
      // const freeMins = 0;
      // const isInternational = isInternationalUser(user.countryCode);
      // const videoPrice = isInternational
      //   ? astro.internationalPricing.video
      //   : astro.pricing.video;

      // const paidBalance = user.wallet.balance;
      // const paidMinutes = Math.floor(paidBalance / videoPrice);
      // const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;

      // if (freeMins <= 0 && +user.wallet.balance < +videoPrice)
      //   throw new AppError(
      //     `Insufficient balance. Required: ${videoPrice}`,
      //     400,
      //   );

      const isFree = false;
      const freeMins = 0;

      // ✅ time-based video price
      const videoPrice = resolveServicePrice(astro, user, "video");

      const paidBalance = user.wallet.balance;
      const paidMinutes = Math.floor(paidBalance / videoPrice);
      const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;

      if (freeMins <= 0 && +user.wallet.balance < +videoPrice)
        throw new AppError(
          `Insufficient balance. Required: ${videoPrice}`,
          400,
        );

      const videoReq = await ChatRequest.create({
        user: userId,
        astrologer: astrologerId,
        status: "pending",
        type: "video",
      });

      let notiSent = false;
      try {
        const astroSock = await RedisManager.getConnection(
          astrologerId,
          "astrologer",
        );
        if (astroSock) {
          io.to(astroSock).emit("videoCallRequestReceived", {
            videoCallRequestId: videoReq._id,
            userId,
            userName: user?.name?.en || "Unknown",
            createdAt: videoReq.createdAt,
            profileImage: user.profileImage || "public/logo_astrokashi.png",
            astrologerId,
          });
          if (astro.fcmToken) {
            await chatNotificaion(
              astro.fcmToken,
              "New Video Call Request",
              `You have a new video call request from ${user?.name?.en || "Unknown"}`,
              {
                videoCallRequestId: videoReq._id.toString(),
                userId: userId.toString(),
                userName: user?.name?.en || "Unknown",
                type: "video",
                notificationType: "videoCallRequest",
                applicationStatus: "active",
                profileImage: user.profileImage || "public/logo_astrokashi.png",
                astrologerId,
                maxWaitingTime: maxWaitingTimeSeconds.toString(),
              },
            );
          }
          notiSent = true;
        } else if (astro.fcmToken) {
          await chatNotificaion(
            astro.fcmToken,
            "New Video Call Request",
            `You have a new video call request from ${user?.name?.en || "Unknown"}`,
            {
              videoCallRequestId: videoReq._id.toString(),
              userId: userId.toString(),
              userName: user?.name?.en || "Unknown",
              type: "video",
              notificationType: "videoCallRequest",
              applicationStatus: "inActive",
              profileImage: user.profileImage || "public/logo_astrokashi.png",
              astrologerId,
              maxWaitingTime: maxWaitingTimeSeconds.toString(),
            },
          );
          notiSent = true;
        }
      } catch (errr) {
        notiSent = false;
      }

      if (notiSent) {
        socket.emit("videoCallRequestSent", {
          videoCallRequestId: videoReq._id,
          astrologerId,
          astrologerName: astro?.name?.en,
          astrologerProfileImage:
            astro.profileImage || "public/logo_astrokashi.png",
          status: "pending",
        });
      } else {
        socket.emit("VideoRequestFailed", {
          chatRequestId: videoReq._id,
          astrologerId,
          message:
            "Astrologer is currently unavailable. Please try another astrologer or try again after some time.",
        });
      }
    } catch (error) {
      socket.emit("error", {
        status: false,
        message: `Failed to send video request: ${error.message}`,
      });
    }
  });

  // ── respondVideoCallRequest ──────────────────────────────────────────────
  socket.on(
    "respondVideoCallRequest",
    async ({ videoCallRequestId, astrologerId, action }) => {
      try {
        console.log(
          "=== Respond Video Call Request ===",
          videoCallRequestId,
          astrologerId,
          action,
        );
        if (!videoCallRequestId)
          throw new AppError("Video call request ID required", 400);
        if (!["accept", "reject", "notRespond"].includes(action))
          throw new AppError("Invalid action", 400);

        const videoReq =
          await ChatRequest.findById(videoCallRequestId).populate("user");
        if (!videoReq) throw new AppError("Video request not found", 404);
        if (videoReq.astrologer.toString() !== astrologerId)
          throw new AppError("Unauthorized", 403);
        if (videoReq.status === "accept" && action === "notRespond")
          throw new AppError("Cannot cancel active session", 400);
        if (videoReq.status === "notRespond")
          throw new AppError("Video request expired", 400);

        const astro = await Astrologer.findById(astrologerId);
        const user = await User.findById(videoReq.user._id);

        // ===== HANDLE ACCEPT =====
        if (action === "accept") {
          if (astro.isBusy) throw new AppError("Astrologer busy", 400);

          videoReq.status = "accept";
          videoReq.respondedAt = new Date();
          await videoReq.save();

          // const platform = await Platform.findOne().lean();
          // const existingSess = await ChatSession.countDocuments({
          //   user: user._id,
          // });
          // const isFree = existingSess === 0 && platform.isFreeService;
          // const freeMins = isFree ? platform.freeChatMinute || 0 : 0;

          // const isInternational = isInternationalUser(user.countryCode);
          // const videoPrice = isInternational
          //   ? astro.internationalPricing.video
          //   : astro.pricing.video;
          // const paidBalance = user.wallet.balance;
          // const paidMinutes = Math.floor(paidBalance / videoPrice);
          // const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;

          // if (maxWaitingTimeSeconds <= 0)
          //   throw new AppError(
          //     `Insufficient balance. Required: ${videoPrice}`,
          //     400,
          //   );

          const platform = await Platform.findOne().lean();
          const existingSess = await ChatSession.countDocuments({
            user: user._id,
          });
          const isFree = existingSess === 0 && platform.isFreeService;
          const freeMins = isFree ? platform.freeChatMinute || 0 : 0;

          // ✅ lock price at accept/start
          const videoPrice = resolveServicePrice(astro, user, "video");

          const paidBalance = user.wallet.balance;
          const paidMinutes = Math.floor(paidBalance / videoPrice);
          const maxWaitingTimeSeconds = (freeMins + paidMinutes) * 60;

          if (maxWaitingTimeSeconds <= 0)
            throw new AppError(
              `Insufficient balance. Required: ${videoPrice}`,
              400,
            );

          // Generate Agora tokens
          const channelName = `video_${videoCallRequestId}`;
          const userUid = parseInt(videoReq.user._id.toString().slice(-6), 16);
          const astroUid = parseInt(astrologerId.toString().slice(-6), 16);
          console.log("upper side+++++++++++++++");
          const userToken = generateAgoraToken(channelName, userUid);
          console.log("user token clall", userToken);
          const astroToken = generateAgoraToken(channelName, astroUid);
          console.log(astroToken, "astrotoken++");

          const videoSess = await ChatSession.create({
            user: user._id,
            astrologer: astrologerId,
            chatRequest: videoCallRequestId,
            type: "video",
            status: "active",
            startedAt: new Date(),
            maxWaitingTime: maxWaitingTimeSeconds,
            initialMaxWaitingTime: maxWaitingTimeSeconds,
            totalActiveDuration: 0,
            isFree,
            freeMinutes: freeMins,
            channelName,
            token: astroToken,
            uid: astroUid,
            userUid: userToken,
            calculationPrice: videoPrice, // ✅ LOCKED
          });

          await RedisManager.addSession(videoSess._id.toString(), {
            userId: user._id.toString(),
            astrologerId: astrologerId.toString(),
            type: "video",
            startedAt: videoSess.startedAt.toISOString(),
            maxWaitingTime: maxWaitingTimeSeconds.toString(),
            isFree: isFree.toString(),
            freeMinutes: freeMins.toString(),
          });

          astro.isBusy = true;
          astro.maxWaitingTime = maxWaitingTimeSeconds;
          await astro.save();

          const userSock = await RedisManager.getConnection(
            user._id.toString(),
            "user",
          );
          if (userSock) {
            io.to(userSock).emit("videoCallRequestAccepted", {
              videoCallSessionId: videoSess._id,
              astrologerId,
              astrologerName: astro.name.get("en") || "Unknown", // astro?.name?.en
              profileImage: astro.profileImage || "public/logo_astrokashi.png",
              channelName,
              token: userToken,
              uid: userUid,
              maxWaitingTime: maxWaitingTimeSeconds,
              totalActiveDuration: 0,
              price: videoPrice,
              isFree,
              freeMinutes: freeMins,
              balance: user.wallet.balance,
              lockedBalance: user.wallet.lockedBalance,
            });
          } else {
            if (user.fcmToken) {
              await chatNotificaion(
                user.fcmToken,
                "Video Call Accepted",
                `${astro?.name?.en} has accepted your video call request`,
                {
                  videoCallSessionId: videoSess._id.toString(),
                  astrologerId: astrologerId.toString(),
                  astrologerName: astro?.name?.en,
                  type: "video",
                  notificationType: "videoCallAccepted",
                  applicationStatus: "inActive",
                  profileImage:
                    astro.profileImage || "public/logo_astrokashi.png",
                },
              );
            }
          }

          socket.emit("videoCallSessionStarted", {
            videoCallSessionId: videoSess._id,
            userId: user._id,
            userName: getLocalizedValue(user.name, "en"),
            profileImage: user.profileImage,
            channelName,
            token: astroToken,
            uid: astroUid,
            maxWaitingTime: maxWaitingTimeSeconds,
            totalActiveDuration: 0,
            isFree,
            freeMinutes: freeMins,
            user: videoReq.user,
          });

          io.emit("astrologerStatus", {
            astrologerId,
            status: astro.status,
            isBusy: true,
          });
          console.log(
            `✅ Video call session started - ${maxWaitingTimeSeconds}s max time`,
          );

          // ===== HANDLE REJECT =====
        } else if (action === "reject") {
          videoReq.status = "reject";
          videoReq.respondedAt = new Date();
          await videoReq.save();

          const userSock = await RedisManager.getConnection(
            videoReq.user._id.toString(),
            "user",
          );
          if (userSock) {
            io.to(userSock).emit("videoCallRequestRejected", {
              videoCallRequestId,
              astrologerId,
              astrologerName: astro?.name?.en,
              message: "Video call request rejected by astrologer",
            });
          } else {
            if (user.fcmToken) {
              await chatNotificaion(
                user.fcmToken,
                "Video Call Rejected",
                `${astro?.name?.en} is currently unavailable`,
                {
                  videoCallRequestId: videoCallRequestId.toString(),
                  astrologerId: astrologerId.toString(),
                  astrologerName: astro?.name?.en,
                  type: "video",
                  notificationType: "videoCallRejected",
                  applicationStatus: "inActive",
                  profileImage:
                    astro.profileImage || "public/logo_astrokashi.png",
                },
              );
            }
          }
          socket.emit("videoCallRequestResponded", {
            videoCallRequestId,
            status: "rejected",
            message: "Video call request rejected successfully",
          });

          // ===== HANDLE NOT RESPOND =====
        } else if (action === "notRespond") {
          const userSock = await RedisManager.getConnection(
            videoReq.user._id.toString(),
            "user",
          );
          if (userSock)
            io.to(userSock).emit("videoCallRequestDisconnected", {
              videoCallRequestId,
              astrologerId,
            });

          const astroSock = await RedisManager.getConnection(
            astrologerId,
            "astrologer",
          );
          if (astroSock) {
            io.to(astroSock).emit("videoCallRequestDisconnected", {
              videoCallRequestId,
              astrologerId,
            });
            io.to(astroSock).emit("videoCallRequestRejected", {
              videoCallRequestId,
              astrologerId,
              astrologerName: astro?.name?.en,
              message: "Video call request rejected by User",
            });
            if (astro.fcmToken) {
              await chatNotificaion(
                astro.fcmToken,
                "Video Request Rejected",
                `Your video request has been rejected by ${videoReq.user?.name?.en || "Unknown"}`,
                {
                  chatRequestId: videoReq._id.toString(),
                  userId: videoReq.user._id.toString(),
                  userName: videoReq.user?.name?.en || "Unknown",
                  type: "videoReject",
                  notificationType: "videoCallRequestReject",
                  action: "",
                  applicationStatus: "active",
                  profileImage:
                    videoReq.user.profileImage || "public/astroMillap.png",
                  astrologerId,
                },
              );
            }
          } else {
            if (astro.fcmToken) {
              await chatNotificaion(
                astro.fcmToken,
                "Video Request Rejected",
                `Your video request has been rejected by ${videoReq.user?.name?.en || "Unknown"}`,
                {
                  chatRequestId: videoReq._id.toString(),
                  userId: videoReq.user._id.toString(),
                  userName: videoReq?.user?.name?.en || "Unknown",
                  type: "videoReject",
                  notificationType: "videoCallRequestReject",
                  action: "",
                  applicationStatus: "inActive",
                  profileImage:
                    videoReq.user.profileImage || "public/astroMillap.png",
                  astrologerId,
                },
              );
            }
          }
          socket.emit("videoCallRequestResponded", {
            videoCallRequestId,
            status: "notRespond",
          });
        }
      } catch (error) {
        console.error("Respond video request error:", error);
        socket.emit("error", {
          message: `Failed to respond: ${error.message}`,
        });
      }
    },
  );

  // ── pauseVideoCallSession ────────────────────────────────────────────────
  socket.on(
    "pauseVideoCallSession",
    async ({ videoCallSessionId, userId, userType }) => {
      console.log("inside pause video session ++++++++++++++++++++");
      const lockKey = `pause:${videoCallSessionId}`;
      try {
        const locked = await RedisManager.acquireLock(lockKey, 5);
        if (!locked)
          return socket.emit("error", { message: "Session is being modified" });

        const videoSess =
          await ChatSession.findById(videoCallSessionId).populate(
            "user astrologer",
          );
        if (!videoSess || videoSess.status !== "active")
          throw new AppError("Session not active", 400);

        if (
          (userType === "user" && videoSess.user._id.toString() !== userId) ||
          (userType === "astrologer" &&
            videoSess.astrologer._id.toString() !== userId)
        )
          throw new AppError("Unauthorized", 403);

        const secondsJustUsed =
          calculateTotalActiveDuration(videoSess) -
          videoSess.totalActiveDuration;
        const newRemaining = Math.max(
          0,
          videoSess.maxWaitingTime - secondsJustUsed,
        );

        videoSess.pauseEvents.push({ pausedAt: new Date(), reason: "manual" });
        videoSess.status = "paused";
        videoSess.totalActiveDuration = calculateTotalActiveDuration(videoSess);
        videoSess.maxWaitingTime = newRemaining;
        await videoSess.save();

        const userSock = await RedisManager.getConnection(
          videoSess.user._id.toString(),
          "user",
        );
        const astroSock = await RedisManager.getConnection(
          videoSess.astrologer._id.toString(),
          "astrologer",
        );

        const pauseData = {
          videoCallSessionId,
          pausedAt: new Date().toISOString(),
          totalActiveDuration: videoSess.totalActiveDuration,
          maxWaitingTime: newRemaining,
          message: "Video call session has been paused.",
        };

        if (userSock) {
          console.log("inside user socket call pause video++++");
          io.to(userSock).emit("videoCallSessionPaused", pauseData);
        }
        if (astroSock) {
          console.log("inside astro socket call pause video++++");
          io.to(astroSock).emit("videoCallSessionPaused", pauseData);
        }

        console.log(
          `⏸️ Video session ${videoCallSessionId} paused - Active: ${videoSess.totalActiveDuration}s, Remaining: ${newRemaining}s`,
        );

        // Auto-end after 10 min if still paused
        setTimeout(
          async () => {
            const sess = await ChatSession.findById(videoCallSessionId);
            if (sess && sess.status === "paused") {
              const uSock = await RedisManager.getConnection(
                sess.user.toString(),
                "user",
              );
              const aSock = await RedisManager.getConnection(
                sess.astrologer.toString(),
                "astrologer",
              );
              const payload = {
                videoCallSessionId,
                reason: "Prolonged pause – auto-ended after 10 minutes",
              };
              if (uSock) io.to(uSock).emit("forceEndVideoSession", payload);
              if (aSock) io.to(aSock).emit("forceEndVideoSession", payload);
            }
          },
          10 * 60 * 1000,
        );
      } catch (e) {
        socket.emit("error", { message: e.message });
      } finally {
        await RedisManager.releaseLock(lockKey);
      }
    },
  );

  // ── resumeVideoCallSession ───────────────────────────────────────────────
  socket.on(
    "resumeVideoCallSession",
    async ({ videoCallSessionId, userId, userType }) => {
      console.log("resume video session call++++++++++++++++");
      const lockKey = `resume:${videoCallSessionId}`;
      try {
        const locked = await RedisManager.acquireLock(lockKey, 5);
        if (!locked) {
          socket.emit("error", { message: "Session is being modified" });
          return;
        }

        const videoSess =
          await ChatSession.findById(videoCallSessionId).populate(
            "user astrologer",
          );
        if (!videoSess || videoSess.status !== "paused")
          throw new AppError("Session not paused", 400);

        if (
          (userType === "user" && videoSess.user._id.toString() !== userId) ||
          (userType === "astrologer" &&
            videoSess.astrologer._id.toString() !== userId)
        )
          throw new AppError("Unauthorized", 403);

        const lastPause =
          videoSess.pauseEvents[videoSess.pauseEvents.length - 1];
        lastPause.resumedAt = new Date();
        lastPause.durationPaused = Math.floor(
          (lastPause.resumedAt - lastPause.pausedAt) / 1000,
        );
        videoSess.status = "active";
        await videoSess.save();

        const userSock = await RedisManager.getConnection(
          videoSess.user._id.toString(),
          "user",
        );
        const astroSock = await RedisManager.getConnection(
          videoSess.astrologer._id.toString(),
          "astrologer",
        );
        const user = await User.findById(videoSess.user._id);

        const resumeData = {
          videoCallSessionId,
          resumedAt: new Date().toISOString(),
          totalActiveDuration: videoSess.totalActiveDuration,
          maxWaitingTime: videoSess.maxWaitingTime,
          balance: user.wallet.balance,
          lockedBalance: user.wallet.lockedBalance,
          message: "Video Call Session has been resumed.",
        };

        if (userSock) {
          console.log("inside user socket call resume video++++", resumeData);
          io.to(userSock).emit("videoCallSessionResumed", resumeData);
        }
        if (astroSock) {
          console.log("inside astro socket call resume video++++", resumeData);
          io.to(astroSock).emit("videoCallSessionResumed", resumeData);
        }

        console.log(
          `▶️ Video session ${videoCallSessionId} resumed - Active: ${videoSess.totalActiveDuration}s, Remaining: ${videoSess.maxWaitingTime}s`,
        );
      } catch (error) {
        socket.emit("error", { message: error.message });
      } finally {
        await RedisManager.releaseLock(lockKey);
      }
    },
  );

  // ── videoTimeExpired ─────────────────────────────────────────────────────
  socket.on(
    "videoTimeExpired",
    async ({ videoCallSessionId, userId, userType }) => {
      try {
        console.log(userId, userType);
        console.log(`⏱️ Time expired for video session ${videoCallSessionId}`);

        const videoSess =
          await ChatSession.findById(videoCallSessionId).populate(
            "user astrologer",
          );
        if (!videoSess || videoSess.status === "ended") return;

        await endVideoCallSessionLogic(
          videoCallSessionId,
          userId,
          userType,
          "Balance exhausted - Time expired",
          io,
          socket,
          RedisManager,
        );
      } catch (error) {
        console.error("Video time expired error:", error);
      }
    },
  );

  // ── endVideoCallSession ──────────────────────────────────────────────────
  socket.on(
    "endVideoCallSession",
    async ({ videoCallSessionId, userId, userType, reason }) => {
      console.log(
        "====================inside the end video session+++++++++++++++++++++++++",
        videoCallSessionId,
        userId,
        userType,
        reason,
      );
      await endVideoCallSessionLogic(
        videoCallSessionId,
        userId,
        userType,
        reason,
        io,
        socket,
        RedisManager,
      );
    },
  );
};

module.exports.endVideoCallSessionLogic = endVideoCallSessionLogic;
module.exports.generateAgoraToken = generateAgoraToken;
