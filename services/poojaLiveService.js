const ChatSession = require("../src/models/chatSession");
const PoojaTransaction = require("../src/models/poojaTransaction");
const User = require("../src/models/user");
const Astrologer = require("../src/models/asteroLogerSchema");
const AppError = require("../src/utils/AppError");
const getLocalizedValue = require("../src/utils/getLocalizedValue");
const {
  chatNotificaion,
} = require("../src/controllers/firebaseNotification/chatNotification");
const { RtcTokenBuilder, RtcRole } = require("agora-access-token");


// =================== AGORA TOKEN ===================
const generateAgoraToken = (channelName, uid, role = RtcRole.PUBLISHER) => {
  console.log(channelName, "channel name");
  console.log(uid, "uid");
  console.log(role, "role");
  const privExp = Math.floor(Date.now() / 1000) + 3600;
  return RtcTokenBuilder.buildTokenWithUid(
    "146ded7496614e2eaeb5b74dc7387464",
    "7c7ec73468354cb3b98e9049eae461bb",
    channelName,
    uid,
    role,
    privExp,
  );
};

// =================== END POOJA LIVE SESSION LOGIC ===================
const endPoojaLiveSessionLogic = async (
  poojaTransactionId,
  endedBy, // "user" | "astrologer"
  endedById, // the _id of the one who ended
  reason,
  io,
  socket,
  RedisManager,
) => {
  const lockKey = `end:poojaLive:${poojaTransactionId}`;
  try {
    const locked = await RedisManager.acquireLock(lockKey, 10);
    if (!locked) {
      if (socket) socket.emit("error", { message: "Session is being ended" });
      return;
    }

    const poojaTransaction = await PoojaTransaction.findById(
      poojaTransactionId,
    ).populate("user astrologer pooja");

    if (!poojaTransaction) {
      if (socket)
        socket.emit("error", { message: "Pooja transaction not found" });
      return;
    }

    if (poojaTransaction.poojaStatus === "complete") {
      const endData = {
        poojaTransactionId,
        reason: "Pooja live session already ended.",
        status: false,
      };
      const userSock = await RedisManager.getConnection(
        poojaTransaction.user._id.toString(),
        "user",
      );
      const astroSock = await RedisManager.getConnection(
        poojaTransaction.astrologer._id.toString(),
        "astrologer",
      );
      if (userSock) io.to(userSock).emit("poojaLiveSessionEnded", endData);
      if (astroSock) io.to(astroSock).emit("poojaLiveSessionEnded", endData);
      return;
    }

    // Close linked ChatSession if exists
    if (poojaTransaction.chatSession) {
      await ChatSession.findByIdAndUpdate(poojaTransaction.chatSession, {
        status: "ended",
        endedAt: new Date(),
      });
    }

    // Mark pooja as complete
    poojaTransaction.poojaStatus = "complete";
    await poojaTransaction.save();

    const endData = {
      poojaTransactionId,
      reason: reason || `Pooja session ended by ${endedBy}`,
      status: true,
      endedBy,
      endedAt: new Date().toISOString(),
      poojaName: poojaTransaction.pooja?.name || "",
      astrologerId: poojaTransaction.astrologer._id,
      userId: poojaTransaction.user._id,
    };

    const userSock = await RedisManager.getConnection(
      poojaTransaction.user._id.toString(),
      "user",
    );
    const astroSock = await RedisManager.getConnection(
      poojaTransaction.astrologer._id.toString(),
      "astrologer",
    );

    if (userSock) io.to(userSock).emit("poojaLiveSessionEnded", endData);
    if (astroSock) io.to(astroSock).emit("poojaLiveSessionEnded", endData);

    // Mark astrologer free if needed
    await Astrologer.findByIdAndUpdate(poojaTransaction.astrologer._id, {
      isBusy: false,
    });

    await RedisManager.removeSession(`poojaLive:${poojaTransactionId}`);

    console.log(
      `✅ Pooja live session ended — Transaction: ${poojaTransactionId}, EndedBy: ${endedBy}`,
    );
  } catch (error) {
    console.error("❌ End pooja live session error:", error);
    if (socket) socket.emit("error", { message: error.message });
  } finally {
    await RedisManager.releaseLock(lockKey);
  }
};

// =================== EXPORT ===================
module.exports = (io, RedisManager) => (socket) => {
  // ── startPoojaLiveSession ─────────────────────────────────────────────────
  // Astrologer triggers this to invite the user to a video call for their booked pooja
  socket.on(
    "startPoojaLiveSession",
    async ({ poojaTransactionId, astrologerId }) => {
      try {
        console.log(poojaTransactionId, astrologerId, "dkd+++++++++++++++");
        if (!poojaTransactionId || !astrologerId)
          throw new AppError(
            "poojaTransactionId and astrologerId required",
            400,
          );

        const poojaTransaction = await PoojaTransaction.findById(
          poojaTransactionId,
        ).populate("user astrologer pooja");

        if (!poojaTransaction)
          throw new AppError("Pooja transaction not found", 404);

        if (poojaTransaction.astrologer._id.toString() !== astrologerId)
          throw new AppError(
            "Unauthorized — you are not the assigned astrologer",
            403,
          );

        if (poojaTransaction.poojaType !== "online")
          throw new AppError("Live session is only for online poojas", 400);

        if (!["booked", "ongoing"].includes(poojaTransaction.poojaStatus))
          throw new AppError(
            `Cannot start live session — current status: ${poojaTransaction.poojaStatus}`,
            400,
          );

        const user = poojaTransaction.user;
        const astro = poojaTransaction.astrologer;

        // Generate Agora channel + tokens
        const channelName = `pooja_live_${poojaTransactionId}`;
        const astroUid = parseInt(astrologerId.toString().slice(-6), 16);
        const userUid = parseInt(user._id.toString().slice(-6), 16);

        const astroToken = generateAgoraToken(
          channelName,
          astroUid,
          RtcRole.PUBLISHER,
        );
        const userToken = generateAgoraToken(
          channelName,
          userUid,
          RtcRole.PUBLISHER,
        );
        console.log(astroToken, "astroToken");
        console.log(userToken, "usertoken");

        // Mark pooja as ongoing
        poojaTransaction.poojaStatus = "ongoing";
        await poojaTransaction.save();

        // Save session info in Redis so we can clean up on disconnect
        await RedisManager.addSession(`poojaLive:${poojaTransactionId}`, {
          poojaTransactionId: poojaTransactionId.toString(),
          userId: user._id.toString(),
          astrologerId: astrologerId.toString(),
          channelName,
          type: "poojaLive",
          startedAt: new Date().toISOString(),
        });

        // Invite payload sent to user
        const invitePayload = {
          poojaTransactionId,
          channelName,
          token: userToken,
          uid: userUid,
          astrologerId,
          astrologerName: getLocalizedValue(astro.name, "en") || "Unknown",
          astrologerProfileImage:
            astro.profileImage || "public/logo_astrokashi.png",
          poojaName: getLocalizedValue(poojaTransaction.pooja?.name, "en") || "",
          message:
            "Your astrologer has started the pooja. Please join the live session.",
        };

        const userSock = await RedisManager.getConnection(
          user._id.toString(),
          "user",
        );

        if (userSock) {
          io.to(userSock).emit("poojaLiveInvite", invitePayload);

          if (user.fcmToken) {
          // User not connected via socket — send push notification
            await chatNotificaion(
              user.fcmToken,
              "Pooja Live Started",
              `${getLocalizedValue(astro.name, "en") || "Your astrologer"} has started the pooja. Join now!`,
              {
                poojaTransactionId: poojaTransactionId.toString(),
                channelName,
                type: "poojaLive",
                notificationType: "poojaLiveInvite",
                applicationStatus: "inActive",
              },
            );
        }
          
        } else if (user.fcmToken) {
          // User not connected via socket — send push notification
            await chatNotificaion(
              user.fcmToken,
              "Pooja Live Started",
              `${getLocalizedValue(astro.name, "en") || "Your astrologer"} has started the pooja. Join now!`,
              {
                poojaTransactionId: poojaTransactionId.toString(),
                channelName,
                type: "poojaLive",
                notificationType: "poojaLiveInvite",
                applicationStatus: "inActive",
              },
            );
        }

        // Acknowledge astrologer — give them their token so they can join too
        socket.emit("poojaLiveSessionReady", {
          poojaTransactionId,
          channelName,
          token: astroToken,
          uid: astroUid,
          userId: user._id,
          userName: getLocalizedValue(user.name, "en") || "Unknown",
          userProfileImage: user.profileImage || "public/logo_astrokashi.png",
          message: "Live session initiated. Waiting for user to join.",
        });

        console.log(
          `✅ Pooja live session initiated — Transaction: ${poojaTransactionId}, Channel: ${channelName}`,
        );
      } catch (error) {
        console.error("❌ startPoojaLiveSession error:", error);
        socket.emit("error", {
          message: `Failed to start pooja live session: ${error.message}`,
        });
      }
    },
  );

  // ── respondPoojaLiveSession ───────────────────────────────────────────────
  // User accepts or rejects the live invite from astrologer
  socket.on(
    "respondPoojaLiveSession",
    async ({ poojaTransactionId, userId, action }) => {
      try {
        if (!poojaTransactionId || !userId || !action)
          throw new AppError(
            "poojaTransactionId, userId, and action required",
            400,
          );

        if (!["accept", "reject"].includes(action))
          throw new AppError("action must be 'accept' or 'reject'", 400);

        const poojaTransaction = await PoojaTransaction.findById(
          poojaTransactionId,
        ).populate("user astrologer pooja");

        if (!poojaTransaction)
          throw new AppError("Pooja transaction not found", 404);

        if (poojaTransaction.user._id.toString() !== userId)
          throw new AppError(
            "Unauthorized — this pooja does not belong to you",
            403,
          );

        if (poojaTransaction.poojaStatus !== "ongoing")
          throw new AppError(
            "No active live session invite to respond to",
            400,
          );

        const astro = poojaTransaction.astrologer;
        const astroSock = await RedisManager.getConnection(
          astro._id.toString(),
          "astrologer",
        );

        // ===== ACCEPT =====
        if (action === "accept") {
          const user = poojaTransaction.user;
          const channelName = `pooja_live_${poojaTransactionId}`;
          const userUid = parseInt(userId.toString().slice(-6), 16);

          // Re-generate token (fresh expiry)
          const userToken = generateAgoraToken(
            channelName,
            userUid,
            RtcRole.PUBLISHER,
          );

          socket.emit("poojaLiveSessionJoined", {
            poojaTransactionId,
            channelName,
            token: userToken,
            uid: userUid,
            astrologerId: astro._id,
            astrologerName: getLocalizedValue(astro.name, "en") || "Unknown",
            astrologerProfileImage:
              astro.profileImage || "public/logo_astrokashi.png",
            poojaName: getLocalizedValue(poojaTransaction.pooja?.name, "en") || "",
            message: "You have joined the pooja live session.",
          });

          // Notify astrologer that user joined
          if (astroSock) {
            io.to(astroSock).emit("poojaLiveUserJoined", {
              poojaTransactionId,
              userId,
              userName: getLocalizedValue(user.name, "en") || "Unknown",
              userProfileImage:
                user.profileImage || "public/logo_astrokashi.png",
              message: "User has joined the live session.",
            });
          }

          console.log(
            `✅ User ${userId} accepted pooja live session — Transaction: ${poojaTransactionId}`,
          );

          // ===== REJECT =====
        } else if (action === "reject") {
          // Revert status to booked so astrologer can try again later
          poojaTransaction.poojaStatus = "booked";
          await poojaTransaction.save();

          await RedisManager.removeSession(`poojaLive:${poojaTransactionId}`);

          socket.emit("poojaLiveInviteRejected", {
            poojaTransactionId,
            message: "You have rejected the live session invite.",
          });

          if (astroSock) {
            io.to(astroSock).emit("poojaLiveUserRejected", {
              poojaTransactionId,
              userId,
              message: "User rejected the pooja live session invite.",
            });
          } else if (astro.fcmToken) {
            await chatNotificaion(
              astro.fcmToken,
              "Pooja Live Rejected",
              "The user has rejected your pooja live session invite.",
              {
                poojaTransactionId: poojaTransactionId.toString(),
                type: "poojaLive",
                notificationType: "poojaLiveRejected",
                applicationStatus: "inActive",
              },
            );
          }

          console.log(
            `ℹ️ User ${userId} rejected pooja live session — Transaction: ${poojaTransactionId}`,
          );
        }
      } catch (error) {
        console.error("❌ respondPoojaLiveSession error:", error);
        socket.emit("error", {
          message: `Failed to respond to pooja live invite: ${error.message}`,
        });
      }
    },
  );

  // ── endPoojaLiveSession ───────────────────────────────────────────────────
  // Either astrologer or user can end the live session
  socket.on(
    "endPoojaLiveSession",
    async ({ poojaTransactionId, endedById, endedBy, reason }) => {
      try {
        if (!poojaTransactionId || !endedById || !endedBy)
          throw new AppError(
            "poojaTransactionId, endedById, and endedBy required",
            400,
          );

        if (!["user", "astrologer"].includes(endedBy))
          throw new AppError("endedBy must be 'user' or 'astrologer'", 400);

        const poojaTransaction =
          await PoojaTransaction.findById(poojaTransactionId);
        if (!poojaTransaction)
          throw new AppError("Pooja transaction not found", 404);

        // Auth check
        const ownerId =
          endedBy === "user"
            ? poojaTransaction.user.toString()
            : poojaTransaction.astrologer.toString();

        if (ownerId !== endedById) throw new AppError("Unauthorized", 403);

        await endPoojaLiveSessionLogic(
          poojaTransactionId,
          endedBy,
          endedById,
          reason,
          io,
          socket,
          RedisManager,
        );
      } catch (error) {
        console.error("❌ endPoojaLiveSession error:", error);
        socket.emit("error", {
          message: `Failed to end pooja live session: ${error.message}`,
        });
      }
    },
  );

  // ── poojaLiveHeartbeat ────────────────────────────────────────────────────
  // Client pings every 30s to keep the session alive in Redis
  socket.on("poojaLiveHeartbeat", async ({ poojaTransactionId }) => {
    try {
      await RedisManager.updateSession(
        `poojaLive:${poojaTransactionId}`,
        "lastHeartbeat",
        new Date().toISOString(),
      );
      socket.emit("poojaLiveHeartbeatAck", { poojaTransactionId });
    } catch (error) {
      console.error("❌ poojaLiveHeartbeat error:", error.message);
    }
  });
};

module.exports.endPoojaLiveSessionLogic = endPoojaLiveSessionLogic;
module.exports.generateAgoraToken = generateAgoraToken;
