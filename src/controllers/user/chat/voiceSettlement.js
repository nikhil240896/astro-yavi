const Transaction = require("../../../models/transaction");
const Platform = require("../../../models/platformSetting");
const Astrologer = require("../../../models/asteroLogerSchema");
const User = require("../../../models/user");
const ChatSession = require("../../../models/chatSession");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

/**
 * Voice call ko settle karta hai (session end + wallet + transaction).
 * Idempotent: agar session pehle hi "ended" hai to dobara kuch nahi karega.
 *
 * @param {Object} opts
 * @param {String} opts.sessionId        - ChatSession _id
 * @param {Number} opts.callDuration     - seconds (webhook se aaya ho to wahi, warna null)
 * @param {Boolean} opts.connected       - call connect hui thi ya nahi
 * @param {String} opts.recordingUrl
 * @param {Object} opts.io / opts.RedisManager
 */
exports.settleVoiceCall = async ({
  sessionId,
  callDuration = null,
  connected = true,
  recordingUrl = "",
  io,
  RedisManager,
}) => {
  // ---- ATOMIC LOCK: sirf ek hi caller (webhook ya app) session ko "ended" kar paayega ----
  const session = await ChatSession.findOneAndUpdate(
    { _id: sessionId, type: "voice", status: { $in: ["active", "paused"] } },
    { $set: { status: "ended", endedAt: new Date() } },
    { new: true },
  );

  if (!session) {
    return { alreadySettled: true };
  }

  const user = await User.findById(session.user);
  const astrologer = await Astrologer.findById(session.astrologer);
  if (!user || !astrologer) return { error: "User or Astrologer not found" };

  // Duration: webhook se aaya to wahi, warna startedAt se nikaalo
  let durationSec = callDuration;
  if (durationSec === null || durationSec === undefined) {
    durationSec = Math.max(
      0,
      Math.floor((session.endedAt - session.startedAt) / 1000),
    );
  }

  const userName = getLocalizedValue(user.name, "en") || "User";
  const astrologerName =
    getLocalizedValue(astrologer.name, "en") || "Astrologer";

  const platform = await Platform.findOne();
  const existingSessions = await ChatSession.countDocuments({ user: user._id });
  const isFree = existingSessions === 1;
  const freeMinutesTotal = isFree ? platform?.freeChatMinute || 2 : 0;
  const voicePrice = astrologer.pricing.voice;
  const freePrice = astrologer.freeChatPrice;
  const minutes = Math.ceil(durationSec / 60) || 1;
  const freeMinutesUsed = isFree ? Math.min(freeMinutesTotal, minutes) : 0;
  const paidMinutes = minutes - freeMinutesUsed;
  const totalAmount = voicePrice * paidMinutes;
  const freeAmountAccrued =
    isFree && freePrice > 0 ? freeMinutesUsed * freePrice : 0;

  session.totalActiveDuration = durationSec;
  session.recordingUrl = recordingUrl;
  session.isFree = isFree;
  session.freeMinutes = freeMinutesTotal;
  session.freeAmountAccrued = freeAmountAccrued;
  await session.save();

  let sessionCommission = 0;

  if (connected) {
    // Free call: initial lock refund
    if (isFree && freeMinutesUsed > 0 && durationSec <= freeMinutesTotal * 60) {
      if (user.wallet.lockedBalance > 0) {
        user.wallet.balance += voicePrice;
        user.wallet.lockedBalance = Math.max(
          0,
          user.wallet.lockedBalance - voicePrice,
        );
        await user.save({ validateBeforeSave: false });
      }
    }

    if (paidMinutes > 0) {
      const paidAmount = voicePrice * paidMinutes;
      if (user.wallet.balance < paidAmount) {
        // Throw nahi kar rahe, warna session ended ho chuka hai aur settle adhoora rahega.
        // Yahan jitna balance hai utna hi charge karo (ya apni policy lagao).
        console.error("Insufficient balance for voice settlement", sessionId);
      }
      const chargeable = Math.min(paidAmount, user.wallet.balance);
      user.wallet.balance -= chargeable;
      sessionCommission = parseFloat(
        (chargeable * (astrologer.commission / 100)).toFixed(2),
      );
      await Astrologer.findByIdAndUpdate(astrologer._id, {
        $inc: { "wallet.lockedBalance": sessionCommission },
      });
      user.wallet.lockedBalance = 0;
      await user.save({ validateBeforeSave: false });
    }

    if (freeAmountAccrued > 0) {
      await Astrologer.findByIdAndUpdate(astrologer._id, {
        $inc: { "wallet.lockedBalance": freeAmountAccrued },
      });
    }

    const transaction = await Transaction.create({
      amount: totalAmount,
      user: user._id,
      astrologer: astrologer._id,
      description: `Voice call with ${astrologerName} for ${minutes} minute${minutes > 1 ? "s" : ""}`,
      astroDescription: `Voice call with ${userName} for ${minutes} minute${minutes > 1 ? "s" : ""}`,
      status: "success",
      type: "voice",
      duration: minutes,
      commission: astrologer.commission || 0,
      commissionAmount: sessionCommission,
      gstAmount: 0,
      tdsAmount: 0,
    });

    session.transaction = transaction._id;
    await session.save();
  } else {
    // Not connected: locked amount wapas
    if (user.wallet.lockedBalance > 0) {
      user.wallet.balance += user.wallet.lockedBalance;
      user.wallet.lockedBalance = 0;
      await user.save({ validateBeforeSave: false });
    }
  }

  // Astrologer free karo
  astrologer.isBusy = false;
  astrologer.maxWaitingTime = 0;
  await astrologer.save();

  // Sockets
  if (io && RedisManager) {
    const userSocket = await RedisManager.getConnection(
      user._id.toString(),
      "user",
    );
    const astroSocket = await RedisManager.getConnection(
      astrologer._id.toString(),
      "astrologer",
    );
    const reason = connected ? "Call ended" : "Call not connected";

    if (connected) {
      [userSocket, astroSocket].forEach((s) => {
        if (s)
          io.to(s).emit("voiceCallCompleted", {
            message: "Voice call session has been completed",
            voiceCallSessionId: session._id,
          });
      });
    } else if (userSocket) {
      io.to(userSocket).emit("walletUpdate", {
        balance: user.wallet.balance,
        lockedBalance: user.wallet.lockedBalance,
      });
    }

    [userSocket, astroSocket].forEach((s) => {
      if (s)
        io.to(s).emit("voiceCallSessionEnded", {
          voiceCallSessionId: session._id,
          reason,
        });
    });

    io.emit("astrologerStatus", {
      astrologerId: astrologer._id,
      status: astrologer.status,
      isBusy: false,
    });
  }

  return { settled: true, session };
};
