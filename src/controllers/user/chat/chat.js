const ChatRequest = require("../../../models/chatRequest");
const ChatSession = require("../../../models/chatSession");
const Message = require("../../../models/message");
const SuggestedProduct = require("../../../models/suggestedProduct");
const ChatSessionForWhatsapp = require("../../../models/chatSessionForWhatsapp");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const Rating = require("../../../models/rating");
const { settleVoiceCall } = require("./voiceSettlement");

// exports.getChatSession = catchAsync(async (req, res, next) => {
//   const user = req.user._id; // Assume astrologer ID from auth middleware
//   const { type = "all", page: currentPage, limit: currentLimit } = req.query; // Get type from query params
//   const query = { user: user };

//   if (type && type !== "all") {
//     query.type = type;
//   }

//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     ChatSession,
//     null,
//     query,
//   );
//   const chatRequests = await ChatSession.find(query)
//     .populate("user", "name ")
//     .populate("astrologer", "name profileImage referralCode")
//     .populate({
//       path: "suggestedProducts",
//       populate: {
//         path: "item",
//         strictPopulate: false,
//       },
//     }) // Populate suggested products
//     .sort({ startedAt: -1 });
//   res.status(200).json({
//     status: true,
//     totalResult,
//     totalPage,
//     message: "Chat session fetched successfully",
//     data: chatRequests,
//   });
// });

exports.getChatSession = catchAsync(async (req, res, next) => {
  const user = req.user._id;
  const {
    type = "all",
    page: currentPage,
    limit: currentLimit,
    lang = "en",
  } = req.query;

  const page = parseInt(currentPage, 10) || 1;
  const limit = parseInt(currentLimit, 10) || 10;
  const skip = (page - 1) * limit;

  const wantsRegularTypes = ["all", "chat", "video", "voice"].includes(type);
  const wantsWhatsapp = type === "all" || type === "whatsapp";

  let combined = [];

  // 1. Regular ChatSession (chat/video/voice)
  if (wantsRegularTypes) {
    const chatQuery = { user };
    if (type !== "all") {
      chatQuery.type = type;
    }

    const chatSessions = await ChatSession.find(chatQuery)
      .populate("user", "name")
      .populate("astrologer", "name profileImage referralCode")
      .populate({
        path: "suggestedProducts",
        populate: { path: "item", strictPopulate: false },
      });

    combined = combined.concat(
      chatSessions.map((doc) => {
        const userName = getLocalizedValue(doc.user?.name, lang);
        const astrologerName = getLocalizedValue(doc.astrologer?.name, lang);

        const plainDoc = doc.toObject({ virtuals: true });

        if (plainDoc.user) plainDoc.user.name = userName;
        if (plainDoc.astrologer) plainDoc.astrologer.name = astrologerName;

        return { ...plainDoc, sessionSource: "chatSession" };
      }),
    );
  }

  // 2. WhatsApp ChatSession
  if (wantsWhatsapp) {
    const whatsappSessions = await ChatSessionForWhatsapp.find({ user })
      .populate("user", "name")
      .populate("astrologer", "name profileImage referralCode")
      .populate({
        path: "suggestedProducts",
        populate: { path: "item", strictPopulate: false },
      });

    combined = combined.concat(
      whatsappSessions.map((doc) => {
        const userName = getLocalizedValue(doc.user?.name, lang);
        const astrologerName = getLocalizedValue(doc.astrologer?.name, lang);

        const plainDoc = doc.toObject({ virtuals: true });

        if (plainDoc.user) plainDoc.user.name = userName;
        if (plainDoc.astrologer) plainDoc.astrologer.name = astrologerName;

        return {
          ...plainDoc,
          type: "whatsappChat",
          sessionSource: "chatSessionForWhatsapp",
        };
      }),
    );
  }

  // 3. Sort merged results by startedAt (newest first)
  combined.sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));

  // 4. Manual pagination over merged array
  const totalResult = combined.length;
  const totalPage = Math.max(Math.ceil(totalResult / limit), 1);
  const paginatedData = combined.slice(skip, skip + limit);

  // 5. Fetch ratings for paginated sessions (only ChatSession IDs — Rating.chatSession ref)
  const sessionIds = paginatedData
    .filter((s) => s.sessionSource === "chatSession")
    .map((s) => s._id);

  let ratingMap = {};

  if (sessionIds.length > 0) {
    const ratings = await Rating.find({
      chatSession: { $in: sessionIds },
      user, // same user ke reviews
    }).lean();

    for (const r of ratings) {
      const key = String(r.chatSession);
      // agar multiple ho to latest rakhne ke liye
      if (
        !ratingMap[key] ||
        new Date(r.createdAt) > new Date(ratingMap[key].createdAt)
      ) {
        ratingMap[key] = r;
      }
    }
  }

  // 6. Attach isReview + review on each session
  const dataWithReview = paginatedData.map((session) => {
    const rating = ratingMap[String(session._id)] || null;

    let review = null;
    if (rating) {
      review = {
        _id: rating._id,
        rating: rating.rating,
        selectedTags: rating.selectedTags || [],
        comment: getLocalizedValue(rating.comment, lang) || "",
        status: rating.status,
        createdAt: rating.createdAt,
      };
    }

    return {
      ...session,
      isReview: !!rating,
      review, // null if not reviewed
    };
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Chat session fetched successfully",
    data: dataWithReview,
  });
});

exports.getAllChatSession = catchAsync(async (req, res, next) => {
  const user = req.user._id; // Assume astrologer ID from auth middleware
  const { page: currentPage, limit: currentLimit } = req.query; // Get type from query params
  const query = { user: user };

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ChatSession,
    null,
    query,
  );
  const chatRequests = await ChatSession.find(query)
    .populate("user", "name ")
    .populate("astrologer", "name profileImage referralCode")
    .populate({
      path: "suggestedProducts",
      populate: {
        path: "pooja  product",
      },
    }) // Populate suggested products
    .sort({ startedAt: -1 });
  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Chat session fetched successfully",
    data: chatRequests,
  });
});

exports.getChatRequests = catchAsync(async (req, res, next) => {
  const user = req.user._id; // Assume astrologer ID from auth middleware
  const chatRequests = await ChatRequest.find({ user: user })
    .populate("user", "name profileImage")
    .populate("astrologer", "name profileImage")
    .sort({ createdAt: -1 });
  res.status(200).json({
    status: true,
    message: "Chat requests fetched successfully",
    data: chatRequests,
  });
});

exports.mySession = catchAsync(async (req, res, next) => {
  const user = req.user._id; // Assume astrologer ID from auth middleware
  const chatRequests = await ChatSession.find({ user: user })
    .populate("user", "name ")
    .populate("astrologer")
    .sort({ startedAt: -1 });
  res.status(200).json({
    status: true,
    message: "Chat session fetched successfully",
    data: chatRequests,
  });
});

// exports.getSessionMessage = catchAsync(async (req, res, next) => {
//   const userId = req.user._id; // From protect middleware
//   const chatSessionId = req.params.id;

//   // Fetch messages for the chat session, excluding deleted messages
//   const messages = await Message.find({
//     chatSession: chatSessionId,
//     $or: [
//       // Messages where user is sender and not deleted for sender
//       {
//         sender: userId,
//         deletedForSender: false,
//         deletedForEveryone: false,
//       },
//       // Messages where user is recipient and not deleted for recipient
//       {
//         recipient: userId,
//         deletedForRecipient: false,
//         deletedForEveryone: false,
//       },
//     ],
//   })
//     .populate("sender", "name profileImage")
//     .populate("recipient", "name profileImage")
//     .sort({ _id: 1 })
//     // .lean();

//   res.status(200).json({
//     status: true,
//     message: "Chat messages fetched successfully",
//     data: messages,
//   });
// });

exports.getSessionMessage = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const chatSessionId = req.params.id;

  const messages = await Message.find({
    chatSession: chatSessionId,
    $or: [
      {
        sender: userId,
        deletedForSender: false,
        deletedForEveryone: false,
      },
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

exports.setNotRespond = catchAsync(async (req, res, next) => {
  const userId = req.user._id; // From protect middleware// Assume astrologer ID from auth middleware
  const chatRequestId = req.params.id; // Chat request ID from URL params

  // Find and update the chat request
  const chatRequest = await ChatRequest.findOne({
    _id: chatRequestId,
    status: "pending",
  });

  console.log(userId, chatRequestId, "log");

  if (!chatRequest) {
    return res.status(404).json({
      status: false,
      message: "Chat request not found or not in pending status",
    });
  }
  chatRequest.status = "notRespond";
  chatRequest.respondedAt = Date.now();
  await chatRequest.save();

  res.status(200).json({
    status: true,
    message: "Chat request marked as not responded",
    data: chatRequest,
  });
});

exports.getUserActiveChatSession = catchAsync(async (req, res, next) => {
  const userId = req.user?._id;

  // =====================================================================
  // STEP 1: Stale VOICE session cleanup (Knowlarity webhook fallback)
  // Knowlarity call in-app nahi hoti. Agar user app khol ke ye API hit
  // kar raha hai aur voice session active/paused hai, to maan lo call
  // khatam ho chuki hai aur settle kar do.
  // =====================================================================
  try {
    const staleVoiceSession = await ChatSession.findOne({
      user: userId,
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
    console.error("Voice fallback settlement failed:", err.message);
  }

  // =====================================================================
  // STEP 2: Existing CHAT / VIDEO logic (untouched)
  // =====================================================================
  const chatSession = await ChatSession.findOne({
    user: userId,
    status: { $in: ["paused", "active"] },
    type: { $in: ["chat", "video"] },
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

// exports.getUserActiveChatSession = catchAsync(async (req, res, next) => {
//   const userId = req.user?._id; // Assuming astrologer is authenticated

//   // Find active chat session
//   const chatSession = await ChatSession.findOne({
//     user: userId,
//     status: { $in: ["paused", "active"] },
//     type: { $in: ["chat", "video"] },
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
