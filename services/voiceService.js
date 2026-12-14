const axios = require("axios");
const ChatRequest = require("../src/models/chatRequest");
const ChatSession = require("../src/models/chatSession");
const User = require("../src/models/user");
const Astrologer = require("../src/models/asteroLogerSchema");
const Platform = require("../src/models/platformSetting");
const AppError = require("../src/utils/AppError");


const initiateKnowlarityCall = async (userNum, astroNum, balance, maxDur) => {
  try {

    const {
      KNOWLARITY_CALLER_ID,
      KNOWLARITY_AUTH_TOKEN,
      KNOWLARITY_API_KEY,
      KNOWLARITY_K_NUMBER,
    } = process.env;
    console.log(userNum, astroNum, balance, maxDur);
    console.log(KNOWLARITY_CALLER_ID, "callerid")
    console.log(KNOWLARITY_AUTH_TOKEN, "auth")
    console.log(KNOWLARITY_API_KEY, "api key")
    console.log(KNOWLARITY_K_NUMBER, "k number")
    const res = await axios.post(
      "https://kpi.knowlarity.com/Basic/v1/account/call/makecall",
      {
        k_number: KNOWLARITY_K_NUMBER,
        agent_number: "+91" + astroNum,
        customer_number: "+91" + userNum,
        caller_id: KNOWLARITY_CALLER_ID,
        additional_params: { timeout: maxDur },
      },
      {
        headers: {
          authorization: KNOWLARITY_AUTH_TOKEN,
          "x-api-key": KNOWLARITY_API_KEY,
          "Content-Type": "application/json",
        },
      }
    );
    console.log("Knowlarity call initiated:", res.data);
    return res.data;
  } catch (error) {
    console.error("Knowlarity error:", error.response?.data || error.message);
    throw new AppError("Failed to initiate voice call", 500);
  }
};

module.exports = (io, RedisManager) => (socket) => {

  socket.on("sendVoiceCallRequest", async ({ userId, astrologerId }) => {
    try {
      console.log("Voice call request received");

      if (!userId || !astrologerId) throw new AppError("User ID and Astrologer ID required", 400);

      const astro = await Astrologer.findById(astrologerId);
      if (!astro) throw new AppError("Astrologer not found", 404);
      if (astro.isBusy || astro.status === "offline" || !astro.services.voice)
        throw new AppError("Astrologer busy/offline or voice unavailable", 400);

      const user = await User.findById(userId);
      if (!user) throw new AppError("User not found", 404);

      let platform = await RedisManager.getCached("platform:settings");
      if (!platform) {
        platform = await Platform.findOne().lean();
        if (platform) await RedisManager.cacheData("platform:settings", platform);
      }

      const isFree = false;
      const freeMins = isFree ? platform?.freeChatMinute || 2 : 0;
      const voicePrice = astro.pricing.voice;

      if (freeMins <= 0 && +user.wallet.balance < +voicePrice)
        throw new AppError(`Insufficient balance. Required: ${voicePrice}`, 400);

      const paidBal = user.wallet.balance;
      const paidMins = Math.floor(paidBal / voicePrice);
      const paidSecs = paidMins * 60;
      const freeSecs = freeMins * 60;
      const maxWait = Math.ceil(freeSecs + paidSecs);

      const voiceReq = await ChatRequest.create({
        user: userId, astrologer: astrologerId, status: "pending", type: "voice",
        maxWaitingTime: maxWait, totalActiveDuration: 0,
        isFree, freeMinutes: freeMins, freeAmountAccrued: 0,
      });

      // Notify astrologer
      const astroSock = await RedisManager.getConnection(astrologerId, "astrologer");
      if (astroSock) {
        io.to(astroSock).emit("voiceCallRequestReceived", {
          voiceCallRequestId: voiceReq._id, userId,
          userName: user.name || "Unknown", createdAt: voiceReq.createdAt,
        });
      }

      // Notify user about wallet (balance unchanged but keep UI in sync)
      const userSock = await RedisManager.getConnection(userId.toString(), "user");
      if (userSock) {
        io.to(userSock).emit("walletUpdate", {
          balance: user.wallet.balance,
          lockedBalance: user.wallet.lockedBalance,
        });
      }

      // Initiate Knowlarity call
      await initiateKnowlarityCall(user.mobile, astro.mobile, user.wallet.balance + voicePrice, maxWait);

      // Create session
      const voiceSess = await ChatSession.create({
        user: userId, astrologer: astrologerId, chatRequest: voiceReq._id,
        status: "active", startedAt: new Date(), type: "voice",
        maxWaitingTime: maxWait, initialMaxWaitingTime: maxWait, totalActiveDuration: 0,
      });

      // Mark astrologer busy
      astro.isBusy = true;
      astro.maxWaitingTime = maxWait;
      await astro.save();

      // Notify user
      if (userSock) {
        io.to(userSock).emit("voiceCallRequestAccepted", {
          voiceCallSessionId: voiceSess._id, astrologerId,
          astrologerName: astro.name, maxWaitingTime: maxWait,
        });
      }

      // Notify caller (astrologer socket)
      socket.emit("voiceCallSessionStarted", {
        voiceCallSessionId: voiceSess._id, userId, userName: user.name,
        astrologerName: astro.name, maxWaitingTime: maxWait,
      });

      io.emit("astrologerStatus", { astrologerId, status: astro.status, isBusy: true });

      socket.emit("voiceCallRequestSent", {
        voiceCallRequestId: voiceReq._id, astrologerId, status: "pending",
      });

    } catch (error) {
      console.error("Voice call error:", error);
      socket.emit("error", { status: false, message: `Failed to send voice request: ${error.message}` });
    }
  });

};