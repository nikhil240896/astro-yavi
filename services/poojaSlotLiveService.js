const moment = require("moment-timezone");
const PoojaTransaction = require("../src/models/poojaTransaction");
const Astrologer = require("../src/models/asteroLogerSchema");
const AppError = require("../src/utils/AppError");
const getLocalizedValue = require("../src/utils/getLocalizedValue");
const {
  chatNotificaion,
} = require("../src/controllers/firebaseNotification/chatNotification");
const { RtcTokenBuilder, RtcRole } = require("agora-access-token");

const IST = "Asia/Kolkata";
const TOKEN_TTL_SECONDS = 4 * 3600; // 4 hours
const MAX_MESSAGE_LENGTH = 1000;
const STARTABLE_STATUSES = ["booked", "accepted", "confirmed", "ongoing"];
const DEFAULT_IMG = "public/logo_astrokashi.png";

// =================== AGORA ===================
// Keys ko .env me rakho (AGORA_APP_ID, AGORA_APP_CERTIFICATE)
const generateAgoraToken = (channelName, uid, role = RtcRole.SUBSCRIBER) => {
  const privExp = Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS;
  return RtcTokenBuilder.buildTokenWithUid(
    // process.env.AGORA_APP_ID,
    // process.env.AGORA_APP_CERTIFICATE,
    "146ded7496614e2eaeb5b74dc7387464",
    "7c7ec73468354cb3b98e9049eae461bb",
    channelName,
    uid,
    role,
    privExp,
  );
};

const uidFromId = (id, fallback) =>
  parseInt(id.toString().slice(-6), 16) || fallback;

// =================== SLOT HELPERS ===================
// Slot = astrologer + IST date + startTime
const getSlotQuery = (tx) => {
  const astroId = tx.astrologer?._id || tx.astrologer;
  return {
    astrologer: astroId,
    poojaType: "online",
    poojaDate: {
      $gte: moment(tx.poojaDate).tz(IST).startOf("day").toDate(),
      $lte: moment(tx.poojaDate).tz(IST).endOf("day").toDate(),
    },
    startTime: tx.startTime,
  };
};

const getChannelName = (tx) => {
  const astroId = (tx.astrologer?._id || tx.astrologer).toString();
  const day = moment(tx.poojaDate).tz(IST).format("YYYYMMDD");
  const time = String(tx.startTime || "").replace(/[^a-zA-Z0-9]/g, "");
  return `pooja_${astroId}_${day}_${time}`;
};

// const nameOf = (doc) => doc?.name?.en || doc?.name || "Unknown";
const nameOf = (doc, lang = "en") => {
  console.log(doc, "doc data");
  if (!doc?.name) return "Unknown";

  const nameObj = doc.name;

  // Mongoose Map
  if (typeof nameObj.get === "function") {
    return nameObj.get(lang) || nameObj.get("en") || "Unknown";
  }

  // Plain object
  if (typeof nameObj === "object") {
    return nameObj[lang] || nameObj.en || "Unknown";
  }

  // Already a string
  if (typeof nameObj === "string") {
    return nameObj;
  }

  return "Unknown";
};

// channelName -> Map(poojaTransactionId -> { userId, socketId })
// NOTE: in-memory hai. Multiple server instances ho to Redis set use karna.
const slotParticipants = new Map();

const addParticipant = (channel, txId, data) => {
  if (!slotParticipants.has(channel)) slotParticipants.set(channel, new Map());
  slotParticipants.get(channel).set(txId.toString(), data);
};
const removeParticipant = (channel, txId) => {
  const m = slotParticipants.get(channel);
  if (!m) return;
  m.delete(txId.toString());
  if (m.size === 0) slotParticipants.delete(channel);
};

const getSock = (RedisManager, id, type) =>
  RedisManager.getConnection(id.toString(), type);

// =================== END SLOT LIVE LOGIC ===================
// Astrologer end kare / admin / system (cron) - sabke liye same logic
const endPoojaSlotLiveLogic = async (
  poojaTransactionId,
  endedBy,
  endedById,
  reason,
  io,
  socket,
  RedisManager,
) => {
  const baseTx = await PoojaTransaction.findById(poojaTransactionId);
  if (!baseTx) {
    if (socket)
      socket.emit("error", { message: "Pooja transaction not found" });
    return;
  }

  const channelName = baseTx.liveChannelName || getChannelName(baseTx);
  const lockKey = `end:poojaSlotLive:${channelName}`;

  try {
    const locked = await RedisManager.acquireLock(lockKey, 10);
    if (!locked) {
      if (socket) socket.emit("error", { message: "Session is being ended" });
      return;
    }

    const liveTxs = await PoojaTransaction.find({
      ...getSlotQuery(baseTx),
      poojaStatus: "ongoing",
      liveChannelName: channelName,
    }).populate("pooja");

    const astroId = (baseTx.astrologer?._id || baseTx.astrologer).toString();
    const astroSock = await getSock(RedisManager, astroId, "astrologer");

    if (liveTxs.length === 0) {
      const data = {
        poojaTransactionId,
        reason: "Pooja live session already ended.",
        status: false,
      };
      if (astroSock) io.to(astroSock).emit("poojaLiveSessionEnded", data);
      return;
    }

    const now = new Date();
    const finalReason = reason || `Pooja session ended by ${endedBy}`;

    await PoojaTransaction.bulkWrite(
      liveTxs.map((t) => ({
        updateOne: {
          filter: { _id: t._id },
          update: {
            $set: {
              poojaStatus: "complete",
              liveSessionEndedAt: now,
              liveEndedBy: endedBy || "",
              liveEndedReason: finalReason,
              updatedAt: now,
            },
            $push: {
              timeline: {
                action: "live_ended",
                by: endedBy || "system",
                byId: endedById || undefined,
                note: finalReason,
                meta: { channelName },
                at: now,
              },
            },
          },
        },
      })),
    );

    // Har user ko notify
    for (const t of liveTxs) {
      const userSock = await getSock(RedisManager, t.user, "user");
      if (userSock) {
        io.to(userSock).emit("poojaLiveSessionEnded", {
          poojaTransactionId: t._id,
          reason: finalReason,
          status: true,
          endedBy,
          endedAt: now.toISOString(),
          poojaName: t.pooja?.name || "",
          astrologerId: astroId,
          userId: t.user,
        });
      }
    }

    if (astroSock) {
      io.to(astroSock).emit("poojaLiveSessionEnded", {
        poojaTransactionId,
        channelName,
        reason: finalReason,
        status: true,
        endedBy,
        endedAt: now.toISOString(),
        totalUsers: liveTxs.length,
        completedTransactionIds: liveTxs.map((t) => t._id),
      });
    }

    await Astrologer.findByIdAndUpdate(astroId, { isBusy: false });
    await RedisManager.removeSession(`poojaSlotLive:${channelName}`);
    slotParticipants.delete(channelName);

    console.log(
      `✅ Slot live ended — Channel: ${channelName}, Users: ${liveTxs.length}, EndedBy: ${endedBy}`,
    );
  } catch (error) {
    console.error("❌ End pooja slot live error:", error);
    if (socket) socket.emit("error", { message: error.message });
  } finally {
    await RedisManager.releaseLock(lockKey);
  }
};

// =================== EXPORT ===================
module.exports = (io, RedisManager) => (socket) => {
  // Is socket se join hue transactions (disconnect pe cleanup ke liye)
  const joinedByThisSocket = new Map(); // txId -> channelName

  // ── startPoojaSlotLive ────────────────────────────────────────────────────
  // Astrologer apne slot ke kisi bhi ek poojaTransactionId se live start karega.
  // Us slot ke saare online transactions ek saath live ho jaate hain.
  socket.on(
    "startPoojaSlotLive",
    async ({ poojaTransactionId, astrologerId }) => {
      let lockKey;
      try {
        if (!poojaTransactionId || !astrologerId)
          throw new AppError(
            "poojaTransactionId and astrologerId required",
            400,
          );

        const baseTx = await PoojaTransaction.findById(poojaTransactionId);
        if (!baseTx) throw new AppError("Pooja transaction not found", 404);

        if (baseTx.astrologer.toString() !== astrologerId.toString())
          throw new AppError(
            "Unauthorized — you are not the assigned astrologer",
            403,
          );
        if (baseTx.poojaType !== "online")
          throw new AppError("Live session is only for online poojas", 400);
        if (!STARTABLE_STATUSES.includes(baseTx.poojaStatus))
          throw new AppError(
            `Cannot start live session — current status: ${baseTx.poojaStatus}`,
            400,
          );

        const channelName = getChannelName(baseTx);
        lockKey = `start:poojaSlotLive:${channelName}`;
        const locked = await RedisManager.acquireLock(lockKey, 10);
        if (!locked) throw new AppError("Session is being started", 409);

        const slotTxs = await PoojaTransaction.find({
          ...getSlotQuery(baseTx),
          poojaStatus: { $in: STARTABLE_STATUSES },
        }).populate("user pooja");

        const astro = await Astrologer.findById(astrologerId);
        const astroUid = uidFromId(astrologerId, 1001);
        const astroToken = generateAgoraToken(
          channelName,
          astroUid,
          RtcRole.PUBLISHER,
        );

        const alreadyStarted = slotTxs.some(
          (t) =>
            t.poojaStatus === "ongoing" && t.liveChannelName === channelName,
        );
        const now = new Date();

        const prepared = slotTxs.map((t) => {
          const userUid = uidFromId(t.user._id, 2001);
          const userToken = generateAgoraToken(
            channelName,
            userUid,
            RtcRole.SUBSCRIBER, // sirf dekh/sun sakta hai
          );
          return {
            tx: t,
            userUid,
            userToken,
            wasOngoing: t.poojaStatus === "ongoing",
          };
        });

        await PoojaTransaction.bulkWrite(
          prepared.map(({ tx, userUid, userToken, wasOngoing }) => {
            const set = {
              poojaStatus: "ongoing",
              liveChannelName: channelName,
              liveAstroUid: astroUid,
              liveUserUid: userUid,
              liveAstroToken: astroToken,
              liveUserToken: userToken,
              updatedAt: now,
            };
            if (!wasOngoing) {
              set.liveSessionStartedAt = now;
              set.liveEndedBy = "";
              set.liveEndedReason = "";
            }
            const update = { $set: set };
            if (!wasOngoing) {
              update.$unset = { liveSessionEndedAt: "" };
              update.$push = {
                timeline: {
                  action: "live_started",
                  by: "astrologer",
                  byId: astrologerId,
                  note: "Astrologer started pooja live session",
                  meta: { channelName },
                  at: now,
                },
              };
            }
            return { updateOne: { filter: { _id: tx._id }, update } };
          }),
        );

        await Astrologer.findByIdAndUpdate(astrologerId, { isBusy: true });

        await RedisManager.addSession(`poojaSlotLive:${channelName}`, {
          channelName,
          astrologerId: astrologerId.toString(),
          transactionIds: slotTxs.map((t) => t._id.toString()),
          type: "poojaSlotLive",
          startedAt: now.toISOString(),
        });

        // Naye (pehle se ongoing nahi) users ko invite
        for (const { tx, userUid, userToken, wasOngoing } of prepared) {
          if (wasOngoing) continue;
          const user = tx.user;
          const invite = {
            poojaTransactionId: tx._id,
            channelName,
            token: userToken,
            uid: userUid,
            role: "audience",
            astrologerId,
            astrologerUid: astroUid,
            astrologerName: getLocalizedValue(astro?.name),
            astrologerProfileImage: astro?.profileImage || DEFAULT_IMG,
            poojaName: getLocalizedValue(tx.pooja?.name) || "",
            message:
              "Your astrologer has started the pooja. You can join the live session anytime.",
          };
          const userSock = await getSock(RedisManager, user._id, "user");
          if (userSock) io.to(userSock).emit("poojaLiveInvite", invite);

          if (user.fcmToken) {
            try {
              await chatNotificaion(
                user.fcmToken,
                "Pooja Live Started",
                `${getLocalizedValue(astro?.name) || "Your astrologer"} has started the pooja. Join now!`,
                {
                  poojaTransactionId: tx._id.toString(),
                  channelName,
                  type: "poojaLive",
                  notificationType: "poojaLiveInvite",
                  applicationStatus: "inActive",
                },
              );
            } catch (e) {
              console.error("FCM error:", e.message);
            }
          }
        }

        socket.emit("poojaLiveSessionReady", {
          poojaTransactionId,
          channelName,
          token: astroToken,
          uid: astroUid,
          role: "host",
          totalUsers: slotTxs.length,
          users: slotTxs.map((t) => ({
            poojaTransactionId: t._id,
            userId: t.user._id,
            userName: nameOf(t.user),
            // userName: getLocalizedValue(t.user?.name),
            userProfileImage: t.user.profileImage || DEFAULT_IMG,
          })),
          message: alreadyStarted
            ? "Live session already running. Rejoining..."
            : "Live session started. Users can join anytime.",
          alreadyStarted,
        });

        console.log(
          `✅ Slot live started — Channel: ${channelName}, Users: ${slotTxs.length}`,
        );
      } catch (error) {
        console.error("❌ startPoojaSlotLive error:", error);
        socket.emit("error", {
          message: `Failed to start pooja live session: ${error.message}`,
        });
      } finally {
        if (lockKey) await RedisManager.releaseLock(lockKey);
      }
    },
  );

  // ── joinPoojaLiveSession (USER) ───────────────────────────────────────────
  // Sirf wahi user join kar sakta hai jisne is slot ki pooja purchase ki hai.
  // Exit karke jab tak live hai, dobara join kar sakta hai.
  socket.on("joinPoojaLiveSession", async ({ poojaTransactionId, userId }) => {
    try {
      if (!poojaTransactionId || !userId)
        throw new AppError("poojaTransactionId and userId required", 400);

      let tx = await PoojaTransaction.findById(poojaTransactionId).populate(
        "user astrologer pooja",
      );
      if (!tx) throw new AppError("Pooja transaction not found", 404);

      if (tx.user._id.toString() !== userId.toString())
        throw new AppError("Unauthorized — this pooja is not yours", 403);

      if (tx.poojaType !== "online")
        throw new AppError("Live session is only for online poojas", 400);

      // Live shuru hone ke baad purchase kiya ho to sibling se live detect karke activate
      if (tx.poojaStatus !== "ongoing") {
        if (!STARTABLE_STATUSES.includes(tx.poojaStatus))
          throw new AppError(
            "Live session is not active. Current status: " + tx.poojaStatus,
            400,
          );
        const liveSibling = await PoojaTransaction.findOne({
          ...getSlotQuery(tx),
          poojaStatus: "ongoing",
          liveChannelName: { $ne: "" },
        });
        if (!liveSibling)
          throw new AppError("Live session has not started yet", 400);

        const now = new Date();
        tx.poojaStatus = "ongoing";
        tx.liveChannelName = liveSibling.liveChannelName;
        tx.liveAstroUid = liveSibling.liveAstroUid;
        tx.liveUserUid = uidFromId(tx.user._id, 2001);
        tx.liveSessionStartedAt = now;
        tx.timeline.push({
          action: "live_joined_late",
          by: "user",
          byId: userId,
          note: "User joined after live had started",
          meta: { channelName: liveSibling.liveChannelName },
          at: now,
        });
      }

      if (!tx.liveChannelName)
        throw new AppError("Live session data not found", 400);

      const channelName = tx.liveChannelName;
      const uid = tx.liveUserUid || uidFromId(tx.user._id, 2001);
      const token = generateAgoraToken(channelName, uid, RtcRole.SUBSCRIBER);
      tx.liveUserToken = token;
      tx.liveUserUid = uid;
      await tx.save();

      addParticipant(channelName, tx._id, {
        userId: userId.toString(),
        socketId: socket.id,
      });
      joinedByThisSocket.set(tx._id.toString(), channelName);

      socket.emit("poojaLiveSessionJoined", {
        poojaTransactionId,
        channelName,
        token,
        uid,
        role: "audience",
        astrologerId: tx.astrologer._id,
        astrologerUid: tx.liveAstroUid,
        astrologerName: nameOf(tx.astrologer),
        // astrologerName: getLocalizedValue(tx.astrologer?.name),
        astrologerProfileImage: tx.astrologer.profileImage || DEFAULT_IMG,
        poojaName: tx.pooja?.name || "",
        message: "You have joined the pooja live session.",
      });

      // Sirf astrologer ko batao (baaki users ko nahi)
      const astroSock = await getSock(
        RedisManager,
        tx.astrologer._id,
        "astrologer",
      );
      if (astroSock)
        io.to(astroSock).emit("poojaLiveUserJoined", {
          poojaTransactionId,
          userId: tx.user._id,
          userName: nameOf(tx.user),
          // userName: getLocalizedValue(tx.user?.name),
          userProfileImage: tx.user.profileImage || DEFAULT_IMG,
          at: new Date().toISOString(),
        });

      console.log(`✅ User joined pooja live — Tx: ${poojaTransactionId}`);
    } catch (error) {
      console.error("❌ joinPoojaLiveSession error:", error);
      socket.emit("error", {
        message: `Failed to join pooja live session: ${error.message}`,
      });
    }
  });

  // ── rejoinPoojaLiveAstrologer ─────────────────────────────────────────────
  // Astrologer ka app crash/reconnect ho to fresh host token le sake
  socket.on(
    "rejoinPoojaLiveAstrologer",
    async ({ poojaTransactionId, astrologerId }) => {
      try {
        if (!poojaTransactionId || !astrologerId)
          throw new AppError(
            "poojaTransactionId and astrologerId required",
            400,
          );
        const tx = await PoojaTransaction.findById(poojaTransactionId);
        if (!tx) throw new AppError("Pooja transaction not found", 404);
        if (tx.astrologer.toString() !== astrologerId.toString())
          throw new AppError("Unauthorized", 403);
        if (tx.poojaStatus !== "ongoing" || !tx.liveChannelName)
          throw new AppError("Live session is not active", 400);

        const token = generateAgoraToken(
          tx.liveChannelName,
          tx.liveAstroUid,
          RtcRole.PUBLISHER,
        );
        socket.emit("poojaLiveSessionReady", {
          poojaTransactionId,
          channelName: tx.liveChannelName,
          token,
          uid: tx.liveAstroUid,
          role: "host",
          alreadyStarted: true,
          message: "Rejoined live session.",
        });
      } catch (error) {
        socket.emit("error", { message: error.message });
      }
    },
  );

  // ── leavePoojaLiveSession (USER) ──────────────────────────────────────────
  // Sirf exit. Pooja complete nahi hoti, user wapas join kar sakta hai.
  const handleLeave = async (poojaTransactionId, userId, astrologerIdHint) => {
    const channelName = joinedByThisSocket.get(poojaTransactionId.toString());
    if (channelName) {
      removeParticipant(channelName, poojaTransactionId);
      joinedByThisSocket.delete(poojaTransactionId.toString());
    }
    let astroId = astrologerIdHint;
    if (!astroId) {
      const tx =
        await PoojaTransaction.findById(poojaTransactionId).select(
          "astrologer",
        );
      astroId = tx?.astrologer;
    }
    if (astroId) {
      const astroSock = await getSock(RedisManager, astroId, "astrologer");
      if (astroSock)
        io.to(astroSock).emit("poojaLiveUserLeft", {
          poojaTransactionId,
          userId,
          at: new Date().toISOString(),
        });
    }
  };

  socket.on("leavePoojaLiveSession", async ({ poojaTransactionId, userId }) => {
    try {
      if (!poojaTransactionId || !userId)
        throw new AppError("poojaTransactionId and userId required", 400);
      const tx =
        await PoojaTransaction.findById(poojaTransactionId).select(
          "user astrologer",
        );
      if (!tx) throw new AppError("Pooja transaction not found", 404);
      if (tx.user.toString() !== userId.toString())
        throw new AppError("Unauthorized", 403);

      await handleLeave(poojaTransactionId, userId, tx.astrologer);
      socket.emit("poojaLiveSessionLeft", {
        poojaTransactionId,
        message: "You left the live session. You can rejoin while it is live.",
      });
    } catch (error) {
      socket.emit("error", { message: error.message });
    }
  });

  // ── sendPoojaLiveMessage ──────────────────────────────────────────────────
  // senderType "user"      -> message sirf astrologer ko jayega
  // senderType "astrologer"-> message sirf poojaTransactionId wale us ek user ko jayega
  socket.on(
    "sendPoojaLiveMessage",
    async ({ poojaTransactionId, senderId, senderType, message }) => {
      try {
        if (!poojaTransactionId || !senderId || !senderType)
          throw new AppError(
            "poojaTransactionId, senderId and senderType required",
            400,
          );
        if (!["user", "astrologer"].includes(senderType))
          throw new AppError("senderType must be 'user' or 'astrologer'", 400);

        const text = (message || "").toString().trim();
        if (!text) throw new AppError("Message cannot be empty", 400);
        if (text.length > MAX_MESSAGE_LENGTH)
          throw new AppError(
            `Message too long (max ${MAX_MESSAGE_LENGTH} chars)`,
            400,
          );

        const tx = await PoojaTransaction.findById(poojaTransactionId)
          .select("user astrologer poojaStatus")
          .populate("user", "name profileImage");
        if (!tx) throw new AppError("Pooja transaction not found", 404);
        if (tx.poojaStatus !== "ongoing")
          throw new AppError("Live session is not active", 400);

        const ownerId =
          senderType === "user"
            ? tx.user._id.toString()
            : tx.astrologer.toString();
        if (ownerId !== senderId.toString())
          throw new AppError("Unauthorized", 403);

        const payload = {
          messageId: `${poojaTransactionId}_${Date.now()}`,
          poojaTransactionId,
          senderType,
          senderId,
          userId: tx.user._id,
          userName: nameOf(tx.user),
          // userName: getLocalizedValue(tx.user?.name),
          message: text,
          at: new Date().toISOString(),
        };

        // Receiver: sirf ek hi banda
        const receiverSock =
          senderType === "user"
            ? await getSock(RedisManager, tx.astrologer, "astrologer")
            : await getSock(RedisManager, tx.user._id, "user");

        if (receiverSock) io.to(receiverSock).emit("poojaLiveMessage", payload);

        // Sender ko ack (apni screen par dikhane ke liye)
        socket.emit("poojaLiveMessageSent", {
          ...payload,
          delivered: !!receiverSock,
        });
      } catch (error) {
        console.error("❌ sendPoojaLiveMessage error:", error);
        socket.emit("error", {
          message: `Failed to send message: ${error.message}`,
        });
      }
    },
  );

  // ── getPoojaLiveParticipants (ASTROLOGER) ────────────────────────────────
  socket.on(
    "getPoojaLiveParticipants",
    async ({ poojaTransactionId, astrologerId }) => {
      try {
        const tx = await PoojaTransaction.findById(poojaTransactionId);
        if (!tx) throw new AppError("Pooja transaction not found", 404);
        if (tx.astrologer.toString() !== astrologerId?.toString())
          throw new AppError("Unauthorized", 403);

        const slotTxs = await PoojaTransaction.find({
          ...getSlotQuery(tx),
          poojaStatus: { $in: [...STARTABLE_STATUSES, "complete"] },
        }).populate("user", "name profileImage");

        const online = slotParticipants.get(tx.liveChannelName) || new Map();
        socket.emit("poojaLiveParticipants", {
          channelName: tx.liveChannelName,
          total: slotTxs.length,
          joinedCount: online.size,
          users: slotTxs.map((t) => ({
            poojaTransactionId: t._id,
            userId: t.user._id,
            userName: nameOf(t.user),
            // userName: getLocalizedValue(t.user?.name),
            userProfileImage: t.user.profileImage || DEFAULT_IMG,
            isJoined: online.has(t._id.toString()),
          })),
        });
      } catch (error) {
        socket.emit("error", { message: error.message });
      }
    },
  );

  // ── endPoojaLiveSession (ASTROLOGER ONLY) ────────────────────────────────
  // Astrologer end karega -> slot ke saare users ki pooja complete
  socket.on(
    "endPoojaLiveSession",
    async ({ poojaTransactionId, endedById, reason }) => {
      try {
        if (!poojaTransactionId || !endedById)
          throw new AppError("poojaTransactionId and endedById required", 400);

        const tx = await PoojaTransaction.findById(poojaTransactionId);
        if (!tx) throw new AppError("Pooja transaction not found", 404);
        if (tx.astrologer.toString() !== endedById.toString())
          throw new AppError(
            "Only the assigned astrologer can end the pooja",
            403,
          );

        await endPoojaSlotLiveLogic(
          poojaTransactionId,
          "astrologer",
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

  // ── heartbeat ─────────────────────────────────────────────────────────────
  socket.on(
    "poojaLiveHeartbeat",
    async ({ poojaTransactionId, channelName }) => {
      try {
        if (channelName)
          await RedisManager.updateSession(
            `poojaSlotLive:${channelName}`,
            "lastHeartbeat",
            new Date().toISOString(),
          );
        socket.emit("poojaLiveHeartbeatAck", { poojaTransactionId });
      } catch (error) {
        console.error("❌ poojaLiveHeartbeat error:", error.message);
      }
    },
  );

  // ── disconnect: sirf "left" mark hoga, pooja complete nahi hogi ──────────
  socket.on("disconnect", async () => {
    for (const [txId, channelName] of joinedByThisSocket.entries()) {
      try {
        const info = slotParticipants.get(channelName)?.get(txId);
        await handleLeave(txId, info?.userId, null);
      } catch (e) {
        /* ignore */
      }
    }
    joinedByThisSocket.clear();
  });
};

module.exports.endPoojaSlotLiveLogic = endPoojaSlotLiveLogic;
module.exports.generateAgoraToken = generateAgoraToken;
