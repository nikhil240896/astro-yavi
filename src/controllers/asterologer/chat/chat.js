const Astrologer = require("../../../models/asteroLogerSchema");
const ChatRequest = require("../../../models/chatRequest");
const ChatSession = require("../../../models/chatSession");
const ChatSessionForWhatsapp = require("../../../models/chatSessionForWhatsapp");
const Message = require("../../../models/message");
const PoojaTransaction = require("../../../models/poojaTransaction");
const ProductTransaction = require("../../../models/productTransaction");
const Transaction = require("../../../models/transaction");
const WithdrawalRequest = require("../../../models/withdrawalRequest");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getName = require("../../../utils/getName");
const mongoose = require("mongoose");
const payoutConfig = require("../../../utils/payoutConfig");
const Rating = require("../../../models/rating");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const { settleVoiceCall } = require("../../user/chat/voiceSettlement");

exports.getChatRequests = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id; // Assume astrologer ID from auth middleware
  const chatRequests = await ChatRequest.find({ astrologer: astrologerId })
    .populate("user", "name profileImage")
    .sort({ createdAt: -1 });
  res.status(200).json({
    status: true,
    message: "Chat requests fetched successfully",
    data: chatRequests,
  });
});

exports.getChatSession = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id; // Assume astrologer ID from auth middleware
  const { type = "all" } = req.query;

  const filter = { astrologer: astrologerId };
  
  if (type && type !=  "all") {
    filter.type = type;
  }

  const chatRequests = await ChatSession.find(filter)
    .populate("user")
    .populate({
      path: "suggestedProducts",
      populate: {
        path: "pooja  product",
      },
    })
    .sort({ _id: -1 });
  res.status(200).json({
    status: true,
    message: "Chat session fetched successfully",
    data: chatRequests,
  });
});

exports.getSessionMessage = catchAsync(async (req, res, next) => {
  const userId = req.user._id; // From protect middleware
  const chatSessionId = req.params.id;
  const { type = "chatSession"} = req.query;

  const sessionFilter = 
  type === "chatSession" ? { chatSession: chatSessionId } : { chatSessionForWhatsapp: chatSessionId}

  // Fetch messages for the chat session, excluding deleted messages
  const messages = await Message.find({
    ...sessionFilter,
    $or: [
      // Messages where user is sender and not deleted for sender
      {
        sender: userId,
        deletedForSender: false,
        deletedForEveryone: false,
      },
      // Messages where user is recipient and not deleted for recipient
      {
        recipient: userId,
        deletedForRecipient: false,
        deletedForEveryone: false,
      },
    ],
  })
    .populate("sender", "name profileImage")
    .populate("recipient", "name profileImage")
    .sort({ _id: 1 })
    .lean(); // 👈 important

  // 👉 Add new keys
  const updatedMessages = messages.map((msg) => ({
    ...msg,
    senderName: msg.sender?.name?.en || "",
    recipientName: msg.recipient?.name?.en || "",
  }));

  res.status(200).json({
    status: true,
    message: "Chat messages fetched successfully",
    data: updatedMessages,
  });
});

// exports.getAstrologerActiveChatSession = catchAsync(async (req, res, next) => {
//   const astrologerId = req.user._id; // Assuming astrologer is authenticated

//   // Find active chat session
//   const chatSession = await ChatSession.findOne({
//     astrologer: astrologerId,
//     status: { $in: ["paused", "active"] },
//     type: { $in: ["chat", "video"] },
//     // activeAi: false,
//   })
//     .populate("user")
//     .populate("astrologer", "name profileImage")
//     .populate("chatRequest")
//     .lean();

//   if (!chatSession) {
//     return res.status(200).json({
//       status: true,
//       active: false,
//       message: "No active chat session found",
//     });
//   }

//   // Calculate duration in minutes (from startedAt to now)
//   const currentTime = new Date();
//   const durationMinutes = Math.floor(
//     (currentTime - chatSession.startedAt) / 1000 / 60,
//   );

//   // Calculate remaining time (maxWaitingTime - duration)
//   const maxWaitingTime = parseFloat(chatSession.maxWaitingTime) || 0;
//   const remainingTime = Math.max(0, maxWaitingTime - durationMinutes);

//   res.status(200).json({
//     status: true,
//     active: true,
//     message: "Active chat session found",
//     data: {
//       chatSessionId: chatSession._id,
//       user: chatSession.user,
//       astrologer: {
//         _id: chatSession.astrologer._id,
//         name: chatSession.astrologer.name,
//         profileImage: chatSession.astrologer.profileImage || "",
//       },
//       type: chatSession.type,
//       startedAt: chatSession.startedAt,
//       durationMinutes,
//       remainingTime,
//       chatRequest: chatSession.chatRequest,
//       channelName: chatSession.channelName,
//       token: chatSession.token,
//       uid: chatSession.uid,
//     },
//   });
// });


exports.getAstrologerActiveChatSession = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id; // Assuming astrologer is authenticated

  // =====================================================================
  // STEP 1: Stale VOICE session cleanup (Knowlarity webhook fallback)
  // Knowlarity call in-app nahi hoti. Agar astrologer app khol ke ye API
  // hit kar raha hai aur voice session active/paused hai, to maan lo call
  // khatam ho chuki hai aur settle kar do.
  // =====================================================================
  try {
    const staleVoiceSession = await ChatSession.findOne({
      astrologer: astrologerId,
      type: "voice",
      status: { $in: ["active", "paused"] },
    });

    if (staleVoiceSession) {
      // Duration cap: call maxWaitingTime (seconds) se zyada charge nahi hogi
      const elapsedSec = Math.max(
        0,
        Math.floor((Date.now() - new Date(staleVoiceSession.startedAt)) / 1000),
      );
      const maxSec = Number(staleVoiceSession.maxWaitingTime) || 0;
      const cappedDuration =
        maxSec > 0 ? Math.min(elapsedSec, maxSec) : elapsedSec;

      await settleVoiceCall({
        sessionId: staleVoiceSession._id,
        callDuration: cappedDuration,
        connected: true,
        recordingUrl: "",
        io: req.app.locals.io,
        RedisManager: req.app.locals.RedisManager,
      });
    }
  } catch (err) {
    // Voice settlement fail ho to bhi chat/video flow na ruke
    console.error("Voice fallback settlement failed (astrologer):", err.message);
  }

  // =====================================================================
  // STEP 2: Existing CHAT / VIDEO logic (untouched)
  // =====================================================================
  const chatSession = await ChatSession.findOne({
    astrologer: astrologerId,
    status: { $in: ["paused", "active"] },
    type: { $in: ["chat", "video"] },
    // activeAi: false,
  })
    .populate("user")
    .populate("astrologer", "name profileImage")
    .populate("chatRequest")
    .lean();

  if (!chatSession) {
    return res.status(200).json({
      status: true,
      active: false,
      message: "No active chat session found",
    });
  }

  // Calculate duration in minutes (from startedAt to now)
  const currentTime = new Date();
  const durationMinutes = Math.floor(
    (currentTime - chatSession.startedAt) / 1000 / 60,
  );

  // Calculate remaining time (maxWaitingTime - duration)
  const maxWaitingTime = parseFloat(chatSession.maxWaitingTime) || 0;
  const remainingTime = Math.max(0, maxWaitingTime - durationMinutes);

  res.status(200).json({
    status: true,
    active: true,
    message: "Active chat session found",
    data: {
      chatSessionId: chatSession._id,
      user: chatSession.user,
      astrologer: {
        _id: chatSession.astrologer._id,
        name: chatSession.astrologer.name,
        profileImage: chatSession.astrologer.profileImage || "",
      },
      type: chatSession.type,
      startedAt: chatSession.startedAt,
      durationMinutes,
      remainingTime,
      chatRequest: chatSession.chatRequest,
      channelName: chatSession.channelName,
      token: chatSession.token,
      uid: chatSession.uid,
    },
  });
});


exports.getAstrologerActiveWhatsappChatSession = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;

  const chatSession = await ChatSessionForWhatsapp.findOne({
    astrologer: astrologerId,
    status: "active",
    type: "whatsapp",
  })
    .populate("user", "name profileImage")
    .populate("astrologer", "name profileImage")
    .lean();

  if (!chatSession) {
    return res.status(200).json({
      status: true,
      active: false,
      message: "No active chat session found",
    });
  }

  const currentTime = new Date();
  const durationMinutes = Math.floor(
    (currentTime - new Date(chatSession.startedAt)) / 1000 / 60
  );

  const maxWaitingTime = parseFloat(chatSession.maxWaitingTime) || 0;
  const remainingTime = Math.max(0, maxWaitingTime - durationMinutes);

  res.status(200).json({
    status: true,
    active: true,
    message: "Active chat session found",
    data: {
      chatSessionId: chatSession._id,
      user: {
        ...chatSession.user,
        name: getName(chatSession.user?.name),
      },
      astrologer: {
        _id: chatSession.astrologer._id,
        name: getName(chatSession.astrologer?.name),
        profileImage: chatSession.astrologer.profileImage || "",
      },
      type: chatSession.type,
      startedAt: chatSession.startedAt,
      durationMinutes,
      remainingTime,
    },
  });
});


const resolveMap = (mapField, lang = "en") => {
  if (!mapField) return "";
  if (typeof mapField === "string") return mapField;
  if (typeof mapField.get === "function")
    return mapField.get(lang) || mapField.get("en") || "";
  return mapField[lang] || mapField["en"] || Object.values(mapField)[0] || "";
};

const calculateAstrologerEarning = (
  grossAmount,
  commissionPercent,
  tdsPercent = 10
) => {
  const platformCommission = (grossAmount * commissionPercent) / 100;
  const afterCommission = grossAmount - platformCommission;
  const tdsDeducted = afterCommission * (tdsPercent / 100);
  const netEarning = afterCommission - tdsDeducted;
  return {
    grossAmount: parseFloat(grossAmount.toFixed(2)),
    afterCommission: parseFloat(afterCommission.toFixed(2)),
    tdsDeducted: parseFloat(tdsDeducted.toFixed(2)),
    netEarning: parseFloat(netEarning.toFixed(2)),
  };
};


exports.getAstrologerStats = catchAsync(async (req, res, next) => {
  const id = req.user._id;
  const { startDate, endDate } = req.query;
  const lang = req.query.lang || "en";
 
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid astrologer ID", 400));
  }
 
  const astrologer = await Astrologer.findById(id).lean();
  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }
 
  const chatCommission = astrologer.commission || 0;
  const voiceCommission = astrologer.commission || 0;
  const videoCommission = astrologer.commission || 0;
  const whatsappCommission =
    astrologer.whatsappCommission ?? astrologer.commission ?? 0;
  const giftCommission = astrologer.giftCommission || 0;
  const TDS_PERCENT = 10;
 
  // ── Date filter ──────────────────────────────────────────────────────────
  const dateFilter = {};
  if (startDate || endDate) {
    dateFilter.createdAt = {};
    if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      dateFilter.createdAt.$lte = end;
    }
  }
 
  // ── Fetch success transactions ───────────────────────────────────────────
  const transactions = await Transaction.find({
    astrologer: id,
    status: "success",
    type: { $in: ["chat", "voice", "video", "giftCard", "whatsapp"] },
    ...dateFilter,
  }).lean();
 
  // ── Aggregate from transactions directly ─────────────────────────────────
  // transaction.duration is already in MINUTES — no conversion needed
  const countByType = { chat: 0, voice: 0, video: 0, whatsapp: 0 };
  const durationByType = { chat: 0, voice: 0, video: 0, whatsapp: 0 };
  const earningByType = {
    chat: 0,
    voice: 0,
    video: 0,
    giftCard: 0,
    whatsapp: 0,
  };
 
  transactions.forEach((tx) => {
    if (tx.type === "chat") {
      countByType.chat++;
      durationByType.chat += tx.duration || 0;
      earningByType.chat += tx.amount || 0;
    } else if (tx.type === "voice") {
      countByType.voice++;
      durationByType.voice += tx.duration || 0;
      earningByType.voice += tx.amount || 0;
    } else if (tx.type === "video") {
      countByType.video++;
      durationByType.video += tx.duration || 0;
      earningByType.video += tx.amount || 0;
    } else if (tx.type === "whatsapp") {
      countByType.whatsapp++;
      durationByType.whatsapp += tx.duration || 0;
      earningByType.whatsapp += tx.amount || 0;
    } else if (tx.type === "giftCard") {
      earningByType.giftCard += tx.amount || 0;
    }
  });
 
  // ── Calculate net earnings ───────────────────────────────────────────────
  const chatEarning = calculateAstrologerEarning(
    earningByType.chat,
    chatCommission,
    TDS_PERCENT
  );
  const voiceEarning = calculateAstrologerEarning(
    earningByType.voice,
    voiceCommission,
    TDS_PERCENT
  );
  const videoEarning = calculateAstrologerEarning(
    earningByType.video,
    videoCommission,
    TDS_PERCENT
  );
  const whatsappEarning = calculateAstrologerEarning(
    earningByType.whatsapp,
    whatsappCommission,
    TDS_PERCENT
  );
  const giftEarning = calculateAstrologerEarning(
    earningByType.giftCard,
    giftCommission,
    TDS_PERCENT
  );
 
  // ── Total summary ────────────────────────────────────────────────────────
  const allEarnings = [
    chatEarning,
    voiceEarning,
    videoEarning,
    whatsappEarning,
    giftEarning,
  ];
 
  const totalSummary = allEarnings.reduce(
    (acc, e) => {
      acc.totalUserAmount += e.grossAmount;
      acc.totalAfterCommission += e.afterCommission;
      acc.totalCommission += e.grossAmount - e.afterCommission;
      acc.totalTds += e.tdsDeducted;
      acc.totalNetEarning += e.netEarning;
      return acc;
    },
    {
      totalUserAmount: 0,
      totalAfterCommission: 0,
      totalCommission: 0,
      totalTds: 0,
      totalNetEarning: 0,
    }
  );
 
  Object.keys(totalSummary).forEach((k) => {
    totalSummary[k] = parseFloat(totalSummary[k].toFixed(2));
  });
 
  // ── Build response ───────────────────────────────────────────────────────
  res.status(200).json({
    status: true,
    message: "Astrologer stats fetched successfully",
    data: {
      astrologer: {
        _id: astrologer._id,
        name: resolveMap(astrologer.name, lang),
        profileImage: astrologer.profileImage || "",
        mobile: astrologer.mobile,
      },
      filters: {
        startDate: startDate || null,
        endDate: endDate || null,
      },
 
      // Consultation counts (from transactions)
      consultationCount: {
        chat: countByType.chat,
        voice: countByType.voice,
        video: countByType.video,
        whatsapp: countByType.whatsapp,
        overall:
          countByType.chat +
          countByType.voice +
          countByType.video +
          countByType.whatsapp,
      },
 
      // Duration in minutes (directly from transaction.duration field)
      duration: {
        chatDuration: durationByType.chat,
        voiceCallDuration: durationByType.voice,
        videoDuration: durationByType.video,
        whatsappDuration: durationByType.whatsapp,
        overall:
          durationByType.chat +
          durationByType.voice +
          durationByType.video +
          durationByType.whatsapp,
      },
 
      // Earnings breakdown
      earning: {
        chat: {
          total: chatEarning.grossAmount,
          commission: parseFloat(
            (chatEarning.grossAmount - chatEarning.afterCommission).toFixed(2)
          ),
          afterCommission: chatEarning.afterCommission,
          tds: chatEarning.tdsDeducted,
          netEarning: chatEarning.netEarning,
        },
        voice: {
          total: voiceEarning.grossAmount,
          commission: parseFloat(
            (voiceEarning.grossAmount - voiceEarning.afterCommission).toFixed(2)
          ),
          afterCommission: voiceEarning.afterCommission,
          tds: voiceEarning.tdsDeducted,
          netEarning: voiceEarning.netEarning,
        },
        video: {
          total: videoEarning.grossAmount,
          commission: parseFloat(
            (videoEarning.grossAmount - videoEarning.afterCommission).toFixed(2)
          ),
          afterCommission: videoEarning.afterCommission,
          tds: videoEarning.tdsDeducted,
          netEarning: videoEarning.netEarning,
        },
        whatsapp: {
          total: whatsappEarning.grossAmount,
          commission: parseFloat(
            (whatsappEarning.grossAmount - whatsappEarning.afterCommission).toFixed(2)
          ),
          afterCommission: whatsappEarning.afterCommission,
          tds: whatsappEarning.tdsDeducted,
          netEarning: whatsappEarning.netEarning,
        },
        giftCard: {
          total: giftEarning.grossAmount,
          commission: parseFloat(
            (giftEarning.grossAmount - giftEarning.afterCommission).toFixed(2)
          ),
          afterCommission: giftEarning.afterCommission,
          tds: giftEarning.tdsDeducted,
          netEarning: giftEarning.netEarning,
        },
        totalSummary,
      },
    },
  });
});


// exports.getAstrologerStatsNew = catchAsync(async (req, res, next) => {
//   const id = req.user._id;
//   const { startDate, endDate, period: periodQuery } = req.query;
//   const lang = req.query.lang || "en";

//   if (!mongoose.Types.ObjectId.isValid(id)) {
//     return next(new AppError("Invalid astrologer ID", 400));
//   }

//   const astrologer = await Astrologer.findById(id).lean();
//   if (!astrologer) {
//     return next(new AppError("Astrologer not found", 404));
//   }

//   const moment = require("moment-timezone");
//   const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));

//   const GST_RATE = Number(payoutConfig?.GST_RATE ?? 0);
//   const TDS_RATE = Number(payoutConfig?.TDS_RATE ?? 0);

//   // ── Date filter (overview breakdown) ──
//   const dateFilter = {};
//   if (startDate || endDate) {
//     dateFilter.createdAt = {};
//     if (startDate) dateFilter.createdAt.$gte = new Date(startDate);
//     if (endDate) {
//       const end = new Date(endDate);
//       end.setHours(23, 59, 59, 999);
//       dateFilter.createdAt.$lte = end;
//     }
//   }

//   const paidDateFilter = {};
//   if (startDate || endDate) {
//     paidDateFilter.paidAt = {};
//     if (startDate) paidDateFilter.paidAt.$gte = new Date(startDate);
//     if (endDate) {
//       const end = new Date(endDate);
//       end.setHours(23, 59, 59, 999);
//       paidDateFilter.paidAt.$lte = end;
//     }
//   }

//   const oid = new mongoose.Types.ObjectId(id);

//   const creditedOfTx = (tx) => {
//     if (tx.referralAmount != null && Number(tx.referralAmount) > 0) {
//       return Number(tx.referralAmount);
//     }
//     const amount = Number(tx.amount || 0);
//     const commission = Number(tx.commissionAmount || 0);
//     return Math.max(0, amount - commission);
//   };

//   const creditedOfPooja = (p) => {
//     if (p.referralAmount != null && Number(p.referralAmount) > 0) {
//       return Number(p.referralAmount);
//     }
//     return Math.max(
//       0,
//       Number(p.amount || 0) - Number(p.commissionAmount || 0),
//     );
//   };

//   // ── Parallel fetch (overview period) ──
//   const [transactions, poojas, products, paidWithdrawals] = await Promise.all([
//     Transaction.find({
//       astrologer: id,
//       status: "success",
//       type: { $in: ["chat", "voice", "video", "giftCard", "whatsapp"] },
//       ...dateFilter,
//     }).lean(),

//     PoojaTransaction.find({
//       astrologer: id,
//       status: "success",
//       ...dateFilter,
//     }).lean(),

//     ProductTransaction.find({
//       $or: [
//         { astrologer: oid },
//         ...(astrologer.referralCode
//           ? [{ referralCode: astrologer.referralCode }]
//           : []),
//       ],
//       paymentStatus: "success",
//       referralAmount: { $gt: 0 },
//       ...dateFilter,
//     }).lean(),

//     WithdrawalRequest.find({
//       astrologer: id,
//       status: "paid",
//       ...paidDateFilter,
//     }).lean(),
//   ]);

//   // ── Consultation counts + duration ──
//   const countByType = { chat: 0, voice: 0, video: 0, whatsapp: 0 };
//   const durationByType = { chat: 0, voice: 0, video: 0, whatsapp: 0 };

//   const byType = {
//     chat: { userAmount: 0, commission: 0, credited: 0, count: 0 },
//     voice: { userAmount: 0, commission: 0, credited: 0, count: 0 },
//     video: { userAmount: 0, commission: 0, credited: 0, count: 0 },
//     whatsapp: { userAmount: 0, commission: 0, credited: 0, count: 0 },
//     giftCard: { userAmount: 0, commission: 0, credited: 0, count: 0 },
//   };

//   transactions.forEach((tx) => {
//     const t = tx.type;
//     if (!byType[t]) return;

//     const userAmount = Number(tx.amount || 0);
//     const credited = creditedOfTx(tx);
//     const commission = Number(
//       tx.commissionAmount != null && Number(tx.commissionAmount) > 0
//         ? tx.commissionAmount
//         : Math.max(0, userAmount - credited),
//     );

//     byType[t].userAmount += userAmount;
//     byType[t].commission += commission;
//     byType[t].credited += credited;
//     byType[t].count += 1;

//     if (["chat", "voice", "video", "whatsapp"].includes(t)) {
//       countByType[t] += 1;
//       durationByType[t] += Number(tx.duration || 0);
//     }
//   });

//   // Pooja
//   let poojaUserAmount = 0;
//   let poojaCommission = 0;
//   let poojaCredited = 0;
//   let poojaCount = 0;

//   poojas.forEach((p) => {
//     const amount = Number(p.amount || 0);
//     const commission = Number(p.commissionAmount || 0);
//     const credited = creditedOfPooja(p);

//     poojaUserAmount += amount;
//     poojaCommission += commission;
//     poojaCredited += credited;
//     poojaCount += 1;
//   });

//   // Product referral
//   let productReferral = 0;
//   let productCount = 0;

//   products.forEach((p) => {
//     const ref = Number(p.referralAmount || 0);
//     if (ref <= 0) return;
//     productReferral += ref;
//     productCount += 1;
//   });

//   Object.keys(byType).forEach((k) => {
//     byType[k].userAmount = round2(byType[k].userAmount);
//     byType[k].commission = round2(byType[k].commission);
//     byType[k].credited = round2(byType[k].credited);
//   });
//   poojaUserAmount = round2(poojaUserAmount);
//   poojaCommission = round2(poojaCommission);
//   poojaCredited = round2(poojaCredited);
//   productReferral = round2(productReferral);

//   const totalCredited =
//     byType.chat.credited +
//     byType.voice.credited +
//     byType.video.credited +
//     byType.whatsapp.credited +
//     byType.giftCard.credited +
//     poojaCredited +
//     productReferral;

//   const totalUserAmount =
//     byType.chat.userAmount +
//     byType.voice.userAmount +
//     byType.video.userAmount +
//     byType.whatsapp.userAmount +
//     byType.giftCard.userAmount +
//     poojaUserAmount;

//   const totalPlatformCommission =
//     byType.chat.commission +
//     byType.voice.commission +
//     byType.video.commission +
//     byType.whatsapp.commission +
//     byType.giftCard.commission +
//     poojaCommission;

//   // Withdrawals
//   let settledGross = 0;
//   let settledNet = 0;
//   let settledGst = 0;
//   let settledTds = 0;
//   let settledCount = 0;

//   paidWithdrawals.forEach((w) => {
//     settledGross += Number(w.grossAmount || 0);
//     settledNet += Number(w.netPayable || 0);
//     settledGst += Number(w.gstAmount || 0);
//     settledTds += Number(w.tdsAmount || 0);
//     settledCount += 1;
//   });

//   settledGross = round2(settledGross);
//   settledNet = round2(settledNet);
//   settledGst = round2(settledGst);
//   settledTds = round2(settledTds);

//   const currentWallet = round2(astrologer.wallet?.lockedBalance || 0);

//   // ═══════════════════════════════════════════
//   // TODAY'S EARNING
//   // ═══════════════════════════════════════════
//   const todayStart = moment.tz("Asia/Kolkata").startOf("day").toDate();
//   const todayEnd = moment.tz("Asia/Kolkata").endOf("day").toDate();

//   const [todayTx, todayPooja, todayProduct] = await Promise.all([
//     Transaction.find({
//       astrologer: id,
//       status: "success",
//       type: { $in: ["chat", "voice", "video", "giftCard", "whatsapp"] },
//       createdAt: { $gte: todayStart, $lte: todayEnd },
//     }).lean(),
//     PoojaTransaction.find({
//       astrologer: id,
//       status: "success",
//       createdAt: { $gte: todayStart, $lte: todayEnd },
//     }).lean(),
//     ProductTransaction.find({
//       $or: [
//         { astrologer: oid },
//         ...(astrologer.referralCode
//           ? [{ referralCode: astrologer.referralCode }]
//           : []),
//       ],
//       paymentStatus: "success",
//       referralAmount: { $gt: 0 },
//       createdAt: { $gte: todayStart, $lte: todayEnd },
//     }).lean(),
//   ]);

//   let todayEarning = 0;
//   todayTx.forEach((tx) => {
//     todayEarning += creditedOfTx(tx);
//   });
//   todayPooja.forEach((p) => {
//     todayEarning += creditedOfPooja(p);
//   });
//   todayProduct.forEach((p) => {
//     todayEarning += Number(p.referralAmount || 0);
//   });
//   todayEarning = round2(todayEarning);

//   // ═══════════════════════════════════════════
//   // RATINGS (approved only)
//   // ═══════════════════════════════════════════
//   const ratingAgg = await Rating.aggregate([
//     {
//       $match: {
//         astrologer: oid,
//         status: "approved",
//       },
//     },
//     {
//       $group: {
//         _id: null,
//         count: { $sum: 1 },
//         avg: { $avg: "$rating" },
//       },
//     },
//   ]);

//   const ratingCount = ratingAgg[0]?.count || 0;
//   const ratingAverage = ratingCount ? round2(ratingAgg[0].avg) : 0;

//   // ═══════════════════════════════════════════
//   // CHART
//   // weekly  → last 7 days (Mon..Sun style labels)
//   // monthly → current year Jan..Dec
//   // ═══════════════════════════════════════════
//   const period =
//     String(periodQuery || "weekly").toLowerCase() === "monthly"
//       ? "monthly"
//       : "weekly";

//   let chartSeries = [];
//   let chartStart;
//   let chartEnd;

//   if (period === "weekly") {
//     const daysBack = 7;
//     chartEnd = moment.tz("Asia/Kolkata").endOf("day");
//     chartStart = moment
//       .tz("Asia/Kolkata")
//       .subtract(daysBack - 1, "days")
//       .startOf("day");

//     const dayMap = {};
//     for (let i = 0; i < daysBack; i++) {
//       const d = moment(chartStart).add(i, "days");
//       const key = d.format("YYYY-MM-DD");
//       dayMap[key] = {
//         date: key,
//         label: d.format("ddd"),
//         earning: 0,
//         consultations: 0,
//       };
//     }

//     const chartDateFilter = {
//       createdAt: { $gte: chartStart.toDate(), $lte: chartEnd.toDate() },
//     };

//     const [chartTx, chartPooja, chartProduct] = await Promise.all([
//       Transaction.find({
//         astrologer: id,
//         status: "success",
//         type: { $in: ["chat", "voice", "video", "giftCard", "whatsapp"] },
//         ...chartDateFilter,
//       }).lean(),
//       PoojaTransaction.find({
//         astrologer: id,
//         status: "success",
//         ...chartDateFilter,
//       }).lean(),
//       ProductTransaction.find({
//         $or: [
//           { astrologer: oid },
//           ...(astrologer.referralCode
//             ? [{ referralCode: astrologer.referralCode }]
//             : []),
//         ],
//         paymentStatus: "success",
//         referralAmount: { $gt: 0 },
//         ...chartDateFilter,
//       }).lean(),
//     ]);

//     const addToDay = (date, earning, isConsultation = false) => {
//       const key = moment(date).tz("Asia/Kolkata").format("YYYY-MM-DD");
//       if (!dayMap[key]) return;
//       dayMap[key].earning = round2(
//         dayMap[key].earning + Number(earning || 0),
//       );
//       if (isConsultation) dayMap[key].consultations += 1;
//     };

//     chartTx.forEach((tx) => {
//       addToDay(
//         tx.createdAt,
//         creditedOfTx(tx),
//         ["chat", "voice", "video", "whatsapp"].includes(tx.type),
//       );
//     });
//     chartPooja.forEach((p) => {
//       addToDay(p.createdAt, creditedOfPooja(p), false);
//     });
//     chartProduct.forEach((p) => {
//       addToDay(p.createdAt, Number(p.referralAmount || 0), false);
//     });

//     chartSeries = Object.values(dayMap);
//   } else {
//     // Current calendar year → Jan, Feb, ... Dec
//     const year = moment.tz("Asia/Kolkata").year();
//     chartStart = moment
//       .tz("Asia/Kolkata")
//       .year(year)
//       .month(0)
//       .startOf("month");
//     chartEnd = moment.tz("Asia/Kolkata").year(year).month(11).endOf("month");

//     const monthMap = {};
//     for (let m = 0; m < 12; m++) {
//       const d = moment.tz("Asia/Kolkata").year(year).month(m).startOf("month");
//       const key = d.format("YYYY-MM");
//       monthMap[key] = {
//         date: key,
//         label: d.format("MMM"),
//         month: m + 1,
//         earning: 0,
//         consultations: 0,
//       };
//     }

//     const chartDateFilter = {
//       createdAt: { $gte: chartStart.toDate(), $lte: chartEnd.toDate() },
//     };

//     const [chartTx, chartPooja, chartProduct] = await Promise.all([
//       Transaction.find({
//         astrologer: id,
//         status: "success",
//         type: { $in: ["chat", "voice", "video", "giftCard", "whatsapp"] },
//         ...chartDateFilter,
//       }).lean(),
//       PoojaTransaction.find({
//         astrologer: id,
//         status: "success",
//         ...chartDateFilter,
//       }).lean(),
//       ProductTransaction.find({
//         $or: [
//           { astrologer: oid },
//           ...(astrologer.referralCode
//             ? [{ referralCode: astrologer.referralCode }]
//             : []),
//         ],
//         paymentStatus: "success",
//         referralAmount: { $gt: 0 },
//         ...chartDateFilter,
//       }).lean(),
//     ]);

//     const addToMonth = (date, earning, isConsultation = false) => {
//       const key = moment(date).tz("Asia/Kolkata").format("YYYY-MM");
//       if (!monthMap[key]) return;
//       monthMap[key].earning = round2(
//         monthMap[key].earning + Number(earning || 0),
//       );
//       if (isConsultation) monthMap[key].consultations += 1;
//     };

//     chartTx.forEach((tx) => {
//       addToMonth(
//         tx.createdAt,
//         creditedOfTx(tx),
//         ["chat", "voice", "video", "whatsapp"].includes(tx.type),
//       );
//     });
//     chartPooja.forEach((p) => {
//       addToMonth(p.createdAt, creditedOfPooja(p), false);
//     });
//     chartProduct.forEach((p) => {
//       addToMonth(p.createdAt, Number(p.referralAmount || 0), false);
//     });

//     chartSeries = Object.values(monthMap);
//   }

//   const chartTotalEarning = round2(
//     chartSeries.reduce((s, d) => s + d.earning, 0),
//   );

//   const typeRow = (row) => ({
//     count: row.count,
//     userAmount: row.userAmount,
//     platformCommission: row.commission,
//     credited: row.credited,
//     note: "GST & TDS deducted only at withdrawal",
//   });

//   res.status(200).json({
//     status: true,
//     message: "Astrologer stats fetched successfully",
//     data: {
//       astrologer: {
//         _id: astrologer._id,
//         name: resolveMap(astrologer.name, lang),
//         profileImage: astrologer.profileImage || "",
//         mobile: astrologer.mobile,
//       },
//       filters: {
//         startDate: startDate || null,
//         endDate: endDate || null,
//         period,
//       },

//       todayEarning,
//       wallet: {
//         currentBalance: currentWallet,
//         label:
//           "Available credit (after platform commission; GST/TDS at payout)",
//       },
//       rating: {
//         average: ratingAverage,
//         count: ratingCount,
//         label: `${ratingAverage} (${ratingCount} Reviews)`,
//       },

//       overview: {
//         totalUserSpend: round2(totalUserAmount),
//         totalPlatformCommission: round2(totalPlatformCommission),
//         totalCreditedToWallet: round2(totalCredited),
//         currentUnsettledBalance: currentWallet,
//         totalSettledGross: settledGross,
//         totalSettledNetToBank: settledNet,
//         totalGstOnPayouts: settledGst,
//         totalTdsOnPayouts: settledTds,
//         settledWithdrawalCount: settledCount,
//         payoutTaxRates: {
//           gstPercent: GST_RATE,
//           tdsPercent: TDS_RATE,
//           note: "Applied on withdrawal gross amount, not at earning time",
//         },
//       },

//       consultationCount: {
//         chat: countByType.chat,
//         voice: countByType.voice,
//         video: countByType.video,
//         whatsapp: countByType.whatsapp,
//         overall:
//           countByType.chat +
//           countByType.voice +
//           countByType.video +
//           countByType.whatsapp,
//       },

//       duration: {
//         chatDuration: durationByType.chat,
//         voiceCallDuration: durationByType.voice,
//         videoDuration: durationByType.video,
//         whatsappDuration: durationByType.whatsapp,
//         overall:
//           durationByType.chat +
//           durationByType.voice +
//           durationByType.video +
//           durationByType.whatsapp,
//       },

//       chart: {
//         period,
//         startDate: chartStart.format("YYYY-MM-DD"),
//         endDate: chartEnd.format("YYYY-MM-DD"),
//         totalEarning: chartTotalEarning,
//         series: chartSeries,
//       },

//       earning: {
//         chat: typeRow(byType.chat),
//         voice: typeRow(byType.voice),
//         video: typeRow(byType.video),
//         whatsapp: typeRow(byType.whatsapp),
//         giftCard: typeRow(byType.giftCard),
//         pooja: {
//           count: poojaCount,
//           userAmount: poojaUserAmount,
//           platformCommission: poojaCommission,
//           credited: poojaCredited,
//           note: "GST & TDS deducted only at withdrawal",
//         },
//         productReferral: {
//           count: productCount,
//           credited: productReferral,
//           note: "Product referral credit to wallet",
//         },
//         totalSummary: {
//           totalUserAmount: round2(totalUserAmount),
//           totalPlatformCommission: round2(totalPlatformCommission),
//           totalCredited: round2(totalCredited),
//           totalAfterCommission: round2(totalCredited),
//           totalCommission: round2(totalPlatformCommission),
//           totalTds: 0,
//           totalNetEarning: round2(totalCredited),
//           note: "totalCredited = amount added to wallet. Final bank credit = after GST+TDS on withdrawal.",
//         },
//       },
//     },
//   });
// });

exports.getAstrologerStatsNew = catchAsync(async (req, res, next) => {
  const id = req.user._id;
  const { startDate, endDate, period: periodQuery } = req.query;
  const lang = req.query.lang || "en";

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid astrologer ID", 400));
  }

  const astrologer = await Astrologer.findById(id).lean();
  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  const moment = require("moment-timezone");
  const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
  const TZ = "Asia/Kolkata";

  const oid = new mongoose.Types.ObjectId(id);

  // GST / TDS ab is controller mein use nahi hote
  const GST_RATE = 0;
  const TDS_RATE = 0;

  // ── Types ──
  const CONSULT_TYPES = ["chat", "voice", "video", "whatsapp"];
  const TX_TYPES = [...CONSULT_TYPES, "giftCard"];
  // Pooja ki earning Transaction table mein in types se aati hai
  const POOJA_TYPES = ["poojaEarning", "poojaCancelChargeEarning"];
  const ALL_TX_TYPES = [...TX_TYPES, ...POOJA_TYPES];

  // ── Field helpers (Transaction table) ──
  // Astrologer ki earning  → astrologerCommissionAmount
  // Platform ka commission → platFormCommissionAmount
  const earnedOfTx = (tx) => Number(tx.astrologerCommissionAmount || 0);
  const platformOfTx = (tx) => Number(tx.platFormCommissionAmount || 0);

  // ── Date range builder ──
  const buildRange = (field, from, to) => {
    if (!from && !to) return {};
    const r = {};
    if (from) r.$gte = new Date(from);
    if (to) {
      const end = new Date(to);
      end.setHours(23, 59, 59, 999);
      r.$lte = end;
    }
    return { [field]: r };
  };

  const dateFilter = buildRange("createdAt", startDate, endDate);
  const paidDateFilter = buildRange("paidAt", startDate, endDate);

  const productMatch = {
    $or: [
      { astrologer: oid },
      ...(astrologer.referralCode
        ? [{ referralCode: astrologer.referralCode }]
        : []),
    ],
    paymentStatus: "success",
    referralAmount: { $gt: 0 },
  };

  // ── Common fetcher (overview / today / chart sab yahi use karte hain) ──
  const fetchEarningDocs = async (rangeFilter = {}) => {
    const [txs, products] = await Promise.all([
      Transaction.find({
        astrologer: id,
        status: "success",
        type: { $in: ALL_TX_TYPES },
        ...rangeFilter,
      }).lean(),
      ProductTransaction.find({
        ...productMatch,
        ...rangeFilter,
      }).lean(),
    ]);
    return { txs, products };
  };

  // ═══════════════════════════════════════════
  // OVERVIEW (optional startDate/endDate filter)
  // ═══════════════════════════════════════════
  const [{ txs: transactions, products }, paidWithdrawals] = await Promise.all([
    fetchEarningDocs(dateFilter),
    WithdrawalRequest.find({
      astrologer: id,
      status: "paid",
      ...paidDateFilter,
    }).lean(),
  ]);

  const countByType = { chat: 0, voice: 0, video: 0, whatsapp: 0 };
  const durationByType = { chat: 0, voice: 0, video: 0, whatsapp: 0 };

  const byType = {
    chat: { userAmount: 0, commission: 0, credited: 0, count: 0 },
    voice: { userAmount: 0, commission: 0, credited: 0, count: 0 },
    video: { userAmount: 0, commission: 0, credited: 0, count: 0 },
    whatsapp: { userAmount: 0, commission: 0, credited: 0, count: 0 },
    giftCard: { userAmount: 0, commission: 0, credited: 0, count: 0 },
  };

  let poojaUserAmount = 0;
  let poojaCommission = 0;
  let poojaCredited = 0;
  let poojaCount = 0;

  transactions.forEach((tx) => {
    const t = tx.type;
    const userAmount = Number(tx.amount || 0);
    const credited = earnedOfTx(tx);
    const commission = platformOfTx(tx);

    // Pooja
    if (POOJA_TYPES.includes(t)) {
      poojaUserAmount += userAmount;
      poojaCommission += commission;
      poojaCredited += credited;
      if (t === "poojaEarning") poojaCount += 1;
      return;
    }

    if (!byType[t]) return;

    byType[t].userAmount += userAmount;
    byType[t].commission += commission;
    byType[t].credited += credited;
    byType[t].count += 1;

    if (CONSULT_TYPES.includes(t)) {
      countByType[t] += 1;
      durationByType[t] += Number(tx.duration || 0);
    }
  });

  // Product referral
  let productReferral = 0;
  let productCount = 0;
  products.forEach((p) => {
    const ref = Number(p.referralAmount || 0);
    if (ref <= 0) return;
    productReferral += ref;
    productCount += 1;
  });

  Object.keys(byType).forEach((k) => {
    byType[k].userAmount = round2(byType[k].userAmount);
    byType[k].commission = round2(byType[k].commission);
    byType[k].credited = round2(byType[k].credited);
  });
  poojaUserAmount = round2(poojaUserAmount);
  poojaCommission = round2(poojaCommission);
  poojaCredited = round2(poojaCredited);
  productReferral = round2(productReferral);

  const totalCredited =
    byType.chat.credited +
    byType.voice.credited +
    byType.video.credited +
    byType.whatsapp.credited +
    byType.giftCard.credited +
    poojaCredited +
    productReferral;

  const totalUserAmount =
    byType.chat.userAmount +
    byType.voice.userAmount +
    byType.video.userAmount +
    byType.whatsapp.userAmount +
    byType.giftCard.userAmount +
    poojaUserAmount;

  const totalPlatformCommission =
    byType.chat.commission +
    byType.voice.commission +
    byType.video.commission +
    byType.whatsapp.commission +
    byType.giftCard.commission +
    poojaCommission;

  // Withdrawals (GST / TDS hamesha 0)
  let settledGross = 0;
  let settledNet = 0;
  let settledCount = 0;

  paidWithdrawals.forEach((w) => {
    settledGross += Number(w.grossAmount || 0);
    settledNet += Number(w.netPayable || 0);
    settledCount += 1;
  });

  settledGross = round2(settledGross);
  settledNet = round2(settledNet);
  const settledGst = 0;
  const settledTds = 0;

  const currentWallet = round2(astrologer.wallet?.lockedBalance || 0);

  // ═══════════════════════════════════════════
  // TODAY'S EARNING (IST) → astrologerCommissionAmount
  // ═══════════════════════════════════════════
  const todayStart = moment.tz(TZ).startOf("day").toDate();
  const todayEnd = moment.tz(TZ).endOf("day").toDate();

  const { txs: todayTx, products: todayProduct } = await fetchEarningDocs({
    createdAt: { $gte: todayStart, $lte: todayEnd },
  });

  let todayEarning = 0;
  todayTx.forEach((tx) => {
    todayEarning += earnedOfTx(tx);
  });
  todayProduct.forEach((p) => {
    todayEarning += Number(p.referralAmount || 0);
  });
  todayEarning = round2(todayEarning);

  // ═══════════════════════════════════════════
  // RATINGS (approved only)
  // ═══════════════════════════════════════════
  const ratingAgg = await Rating.aggregate([
    { $match: { astrologer: oid, status: "approved" } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        avg: { $avg: "$rating" },
      },
    },
  ]);

  const ratingCount = ratingAgg[0]?.count || 0;
  const ratingAverage = ratingCount ? round2(ratingAgg[0].avg) : 0;

  // ═══════════════════════════════════════════
  // CHART
  // weekly  → last 7 days (default)
  // monthly → current year Jan..Dec
  // ═══════════════════════════════════════════
  const period =
    String(periodQuery || "weekly").toLowerCase() === "monthly"
      ? "monthly"
      : "weekly";

  let chartStart;
  let chartEnd;
  let keyFormat;
  const bucketMap = {};

  if (period === "weekly") {
    const daysBack = 7;
    keyFormat = "YYYY-MM-DD";
    chartEnd = moment.tz(TZ).endOf("day");
    chartStart = moment
      .tz(TZ)
      .subtract(daysBack - 1, "days")
      .startOf("day");

    for (let i = 0; i < daysBack; i++) {
      const d = moment(chartStart).add(i, "days");
      const key = d.format(keyFormat);
      bucketMap[key] = {
        date: key,
        label: d.format("ddd"),
        earning: 0,
        consultations: 0,
      };
    }
  } else {
    const year = moment.tz(TZ).year();
    keyFormat = "YYYY-MM";
    chartStart = moment.tz(TZ).year(year).month(0).startOf("month");
    chartEnd = moment.tz(TZ).year(year).month(11).endOf("month");

    for (let m = 0; m < 12; m++) {
      const d = moment.tz(TZ).year(year).month(m).startOf("month");
      const key = d.format(keyFormat);
      bucketMap[key] = {
        date: key,
        label: d.format("MMM"),
        month: m + 1,
        earning: 0,
        consultations: 0,
      };
    }
  }

  const { txs: chartTx, products: chartProduct } = await fetchEarningDocs({
    createdAt: { $gte: chartStart.toDate(), $lte: chartEnd.toDate() },
  });

  const addToBucket = (date, earning, isConsultation = false) => {
    const key = moment(date).tz(TZ).format(keyFormat);
    if (!bucketMap[key]) return;
    bucketMap[key].earning = round2(
      bucketMap[key].earning + Number(earning || 0),
    );
    if (isConsultation) bucketMap[key].consultations += 1;
  };

  chartTx.forEach((tx) => {
    addToBucket(tx.createdAt, earnedOfTx(tx), CONSULT_TYPES.includes(tx.type));
  });
  chartProduct.forEach((p) => {
    addToBucket(p.createdAt, Number(p.referralAmount || 0), false);
  });

  const chartSeries = Object.values(bucketMap);
  const chartTotalEarning = round2(
    chartSeries.reduce((s, d) => s + d.earning, 0),
  );

  const typeRow = (row) => ({
    count: row.count,
    userAmount: row.userAmount,
    platformCommission: row.commission,
    credited: row.credited,
    note: "GST & TDS deducted only at withdrawal",
  });

  res.status(200).json({
    status: true,
    message: "Astrologer stats fetched successfully",
    data: {
      astrologer: {
        _id: astrologer._id,
        name: resolveMap(astrologer.name, lang),
        profileImage: astrologer.profileImage || "",
        mobile: astrologer.mobile,
      },
      filters: {
        startDate: startDate || null,
        endDate: endDate || null,
        period,
      },

      todayEarning,
      wallet: {
        currentBalance: currentWallet,
        label:
          "Available credit (after platform commission; GST/TDS at payout)",
      },
      rating: {
        average: ratingAverage,
        count: ratingCount,
        label: `${ratingAverage} (${ratingCount} Reviews)`,
      },

      overview: {
        totalUserSpend: round2(totalUserAmount),
        totalPlatformCommission: round2(totalPlatformCommission),
        totalCreditedToWallet: round2(totalCredited),
        currentUnsettledBalance: currentWallet,
        totalSettledGross: settledGross,
        totalSettledNetToBank: settledNet,
        totalGstOnPayouts: settledGst,
        totalTdsOnPayouts: settledTds,
        settledWithdrawalCount: settledCount,
        payoutTaxRates: {
          gstPercent: GST_RATE,
          tdsPercent: TDS_RATE,
          note: "Applied on withdrawal gross amount, not at earning time",
        },
      },

      consultationCount: {
        chat: countByType.chat,
        voice: countByType.voice,
        video: countByType.video,
        whatsapp: countByType.whatsapp,
        overall:
          countByType.chat +
          countByType.voice +
          countByType.video +
          countByType.whatsapp,
      },

      duration: {
        chatDuration: durationByType.chat,
        voiceCallDuration: durationByType.voice,
        videoDuration: durationByType.video,
        whatsappDuration: durationByType.whatsapp,
        overall:
          durationByType.chat +
          durationByType.voice +
          durationByType.video +
          durationByType.whatsapp,
      },

      chart: {
        period,
        startDate: chartStart.format("YYYY-MM-DD"),
        endDate: chartEnd.format("YYYY-MM-DD"),
        totalEarning: chartTotalEarning,
        series: chartSeries,
      },

      earning: {
        chat: typeRow(byType.chat),
        voice: typeRow(byType.voice),
        video: typeRow(byType.video),
        whatsapp: typeRow(byType.whatsapp),
        giftCard: typeRow(byType.giftCard),
        pooja: {
          count: poojaCount,
          userAmount: poojaUserAmount,
          platformCommission: poojaCommission,
          credited: poojaCredited,
          note: "GST & TDS deducted only at withdrawal",
        },
        productReferral: {
          count: productCount,
          credited: productReferral,
          note: "Product referral credit to wallet",
        },
        totalSummary: {
          totalUserAmount: round2(totalUserAmount),
          totalPlatformCommission: round2(totalPlatformCommission),
          totalCredited: round2(totalCredited),
          totalAfterCommission: round2(totalCredited),
          totalCommission: round2(totalPlatformCommission),
          totalTds: 0,
          totalNetEarning: round2(totalCredited),
          note: "totalCredited = amount added to wallet (astrologerCommissionAmount). GST & TDS are not applied.",
        },
      },
    },
  });
});

exports.getAstrologerEarningTransactions = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const {
    type = "all",
    startDate,
    endDate,
    page = 1,
    limit = 20,
  } = req.query;

  if (!mongoose.Types.ObjectId.isValid(astrologerId)) {
    return next(new AppError("Invalid astrologer", 400));
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, parseInt(limit, 10) || 20));
  const skip = (pageNum - 1) * limitNum;
  const lang = req.user?.preferredLanguage || "en";

  const round2 = (n) => parseFloat(Number(n || 0).toFixed(2));
  const GST_RATE = Number(payoutConfig?.GST_RATE ?? 18);
  const TDS_RATE = Number(payoutConfig?.TDS_RATE ?? 10);

  const oid = new mongoose.Types.ObjectId(astrologerId);

  let start = null;
  let end = null;
  if (startDate) start = new Date(startDate);
  if (endDate) {
    end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
  }

  const dateMatch = {};
  if (start || end) {
    dateMatch.createdAt = {};
    if (start) dateMatch.createdAt.$gte = start;
    if (end) dateMatch.createdAt.$lte = end;
  }

  const allowedTypes = [
    "chat",
    "voice",
    "video",
    "whatsapp",
    "giftCard",
    "pooja",
    "product",
  ];
  const typeFilter = type && type !== "all" ? String(type) : "all";
  if (typeFilter !== "all" && !allowedTypes.includes(typeFilter)) {
    return next(new AppError("Invalid type filter", 400));
  }

  const wantSession = [
    "all",
    "chat",
    "voice",
    "video",
    "whatsapp",
    "giftCard",
  ].includes(typeFilter);
  const wantPooja = typeFilter === "all" || typeFilter === "pooja";
  const wantProduct = typeFilter === "all" || typeFilter === "product";

  const sessionTypes =
    typeFilter === "all"
      ? ["chat", "voice", "video", "whatsapp", "giftCard"]
      : ["chat", "voice", "video", "whatsapp", "giftCard"].includes(typeFilter)
        ? [typeFilter]
        : [];

  // ── 1) Session / gift ──
  let sessionRows = [];
  if (wantSession && sessionTypes.length) {
    const txs = await Transaction.find({
      astrologer: oid,
      status: "success",
      type: { $in: sessionTypes },
      ...dateMatch,
    })
      .populate("user", "name mobile profileImage")
      .sort({ createdAt: -1 })
      .lean();

    sessionRows = txs.map((tx) => {
      const amount = round2(tx.amount);
      const commission = round2(
        tx.commissionAmount > 0
          ? tx.commissionAmount
          : amount - (tx.referralAmount || 0),
      );
      const credited = round2(
        tx.referralAmount > 0
          ? tx.referralAmount
          : Math.max(0, amount - commission),
      );

      const estimatedGst = round2((credited * GST_RATE) / 100);
      const estimatedTds = round2((credited * TDS_RATE) / 100);
      const estimatedNet = round2(credited - estimatedGst - estimatedTds);

      const userName = resolveUserName(tx.user?.name, lang);

      return {
        id: tx._id,
        source: "transaction",
        type: tx.type,
        title: buildTitle(tx.type, userName), // ✅
        createdAt: tx.createdAt,
        user: tx.user
          ? {
              id: tx.user._id,
              name: userName, // ✅ string
              mobile: tx.user.mobile,
              profileImage: tx.user.profileImage || "",
            }
          : null,
        duration: tx.duration || 0,
        orderId: tx.orderId || "",
        breakup: {
          userPaid: amount,
          platformCommission: commission,
          creditedToWallet: credited,
          gstAtEarning: 0,
          tdsAtEarning: 0,
          estimatedGstOnWithdraw: estimatedGst,
          estimatedTdsOnWithdraw: estimatedTds,
          estimatedNetIfWithdrawn: estimatedNet,
        },
        gstRate: GST_RATE,
        tdsRate: TDS_RATE,
      };
    });
  }

  // ── 2) Pooja ──
  let poojaRows = [];
  if (wantPooja) {
    const list = await PoojaTransaction.find({
      astrologer: oid,
      status: "success",
      ...dateMatch,
    })
      .populate("user", "name mobile profileImage")
      .populate("pooja", "name")
      .sort({ createdAt: -1 })
      .lean();

    poojaRows = list.map((p) => {
      const amount = round2(p.amount);
      const commission = round2(p.commissionAmount || 0);
      const credited = round2(
        p.referralAmount > 0
          ? p.referralAmount
          : Math.max(0, amount - commission),
      );
      const estimatedGst = round2((credited * GST_RATE) / 100);
      const estimatedTds = round2((credited * TDS_RATE) / 100);

      const userName = resolveUserName(p.user?.name, lang);

      let poojaName = "Pooja";
      if (typeof p.pooja?.name === "string") poojaName = p.pooja.name;
      else if (p.pooja?.name?.en) poojaName = p.pooja.name.en;
      else if (p.pooja?.name) {
        poojaName = resolveUserName(p.pooja.name, lang) || "Pooja";
      }

      return {
        id: p._id,
        source: "pooja",
        type: "pooja",
        title: buildTitle("pooja", userName, poojaName), // ✅
        createdAt: p.createdAt,
        user: p.user
          ? {
              id: p.user._id,
              name: userName, // ✅
              mobile: p.user.mobile,
              profileImage: p.user.profileImage || "",
            }
          : null,
        duration: 0,
        orderId: p.orderId || "",
        poojaStatus: p.poojaStatus,
        breakup: {
          userPaid: amount,
          platformCommission: commission,
          creditedToWallet: credited,
          gstAtEarning: 0,
          tdsAtEarning: 0,
          estimatedGstOnWithdraw: estimatedGst,
          estimatedTdsOnWithdraw: estimatedTds,
          estimatedNetIfWithdrawn: round2(
            credited - estimatedGst - estimatedTds,
          ),
        },
        gstRate: GST_RATE,
        tdsRate: TDS_RATE,
      };
    });
  }

  // ── 3) Product ──
  let productRows = [];
  if (wantProduct) {
    const astrologer = await Astrologer.findById(oid)
      .select("referralCode")
      .lean();
    const productQuery = {
      paymentStatus: "success",
      referralAmount: { $gt: 0 },
      ...dateMatch,
      $or: [{ astrologer: oid }],
    };
    if (astrologer?.referralCode) {
      productQuery.$or.push({ referralCode: astrologer.referralCode });
    }

    const list = await ProductTransaction.find(productQuery)
      .populate("user", "name mobile profileImage")
      .sort({ createdAt: -1 })
      .lean();

    productRows = list.map((p) => {
      const credited = round2(p.referralAmount || 0);
      const commission = round2(p.commissionAmount || 0);
      const userPaid = round2(p.grandTotal || p.totalAmount || 0);
      const estimatedGst = round2((credited * GST_RATE) / 100);
      const estimatedTds = round2((credited * TDS_RATE) / 100);

      const userName = resolveUserName(p.user?.name, lang);

      return {
        id: p._id,
        source: "product",
        type: "product",
        title: buildTitle("product", userName), // ✅
        createdAt: p.createdAt,
        user: p.user
          ? {
              id: p.user._id,
              name: userName, // ✅
              mobile: p.user.mobile,
              profileImage: p.user.profileImage || "",
            }
          : null,
        duration: 0,
        orderId: p.orderId || "",
        deliverStatus: p.deliverStatus,
        breakup: {
          userPaid,
          platformCommission: commission,
          creditedToWallet: credited,
          gstAtEarning: 0,
          tdsAtEarning: 0,
          estimatedGstOnWithdraw: estimatedGst,
          estimatedTdsOnWithdraw: estimatedTds,
          estimatedNetIfWithdrawn: round2(
            credited - estimatedGst - estimatedTds,
          ),
        },
        gstRate: GST_RATE,
        tdsRate: TDS_RATE,
      };
    });
  }

  const merged = [...sessionRows, ...poojaRows, ...productRows].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  );

  const totalDocs = merged.length;
  const totalPages = Math.ceil(totalDocs / limitNum) || 1;
  const data = merged.slice(skip, skip + limitNum);

  const pageCredited = round2(
    data.reduce((s, r) => s + (r.breakup?.creditedToWallet || 0), 0),
  );
  const pageCommission = round2(
    data.reduce((s, r) => s + (r.breakup?.platformCommission || 0), 0),
  );

  res.status(200).json({
    status: true,
    message: "Earning transactions fetched successfully",
    filters: {
      type: typeFilter,
      startDate: startDate || null,
      endDate: endDate || null,
    },
    taxNote:
      "Platform commission is cut at earning time. GST and TDS are deducted only when you withdraw (shown as estimates per row).",
    pagination: {
      totalDocs,
      totalPages,
      currentPage: pageNum,
      limit: limitNum,
      hasNextPage: pageNum < totalPages,
      hasPrevPage: pageNum > 1,
    },
    pageSummary: {
      creditedToWallet: pageCredited,
      platformCommission: pageCommission,
    },
    data,
  });
});

function resolveUserName(name, lang = "en") {
  if (!name) return "User";
  if (typeof name === "string") return name.trim() || "User";

  // Mongoose Map
  if (typeof name.get === "function") {
    return (
      name.get(lang) ||
      name.get("en") ||
      name.get("hi") ||
      "User"
    );
  }

  // Plain object after .lean()  ← yahi case hai
  if (typeof name === "object") {
    return (
      name[lang] ||
      name.en ||
      name.hi ||
      Object.values(name).find((v) => typeof v === "string" && v.trim()) ||
      "User"
    );
  }

  return "User";
}

function buildTitle(type, userName, extraName = "") {
  const u = userName || "User";
  switch (type) {
    case "chat":
      return `Chat Consultation with ${u}`;
    case "voice":
      return `Voice Call with ${u}`;
    case "video":
      return `Video Call with ${u}`;
    case "whatsapp":
      return `WhatsApp Consultation with ${u}`;
    case "giftCard":
      return `${u} sent a Gift Card`;
    case "pooja":
      return extraName
        ? `${extraName} — booked by ${u}`
        : `Pooja booked by ${u}`;
    case "product":
      return `Product Referral from ${u}`;
    default:
      return typeTitle(type);
  }
}

function typeTitle(type) {
  const map = {
    chat: "Chat Consultation",
    voice: "Voice Call",
    video: "Video Call",
    whatsapp: "WhatsApp Consultation",
    giftCard: "Gift Card",
    pooja: "Pooja",
    product: "Product Referral",
  };
  return map[type] || type;
}

// function typeTitle(type) {
//   const map = {
//     chat: "Chat Consultation",
//     voice: "Voice Call",
//     video: "Video Call",
//     whatsapp: "WhatsApp Consultation",
//     giftCard: "Gift Card",
//     pooja: "Pooja",
//     product: "Product Referral",
//   };
//   return map[type] || type;
// }