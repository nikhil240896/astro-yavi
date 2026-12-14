const axios = require("axios");
const ChatbotConversation = require("../../../models/chatbotConversation");
const Bot = require("../../../models/bot");
const FavouriteBot = require("../../../models/favouriteBot");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const getZodiacSignFromDOB = require("../../../utils/getZodiacSignFromDOB");
const { formatDateOfBirth, formatTimeOfBirth } = require("../../../utils/formatUserData")


exports.getAllBots = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    speciality,
    startDate,
    endDate,
    lang = "en",
  } = req.query;

  let query = { isDeleted: false };

  if (search && search.trim()) {
    query[`name.${lang}`] = {
      $regex: search.trim(),
      $options: "i",
    };
  }

  // ─── Date filter ───
  if (startDate || endDate) {
    query.createdAt = {};

    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      query.createdAt.$gte = start;
    }

    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      query.createdAt.$lte = end;
    }
  }

  // ─── Other filters ───
  if (speciality) {
    query.speciality = {
      $in: speciality.split(",").map((id) => id.trim()),
    };
  }

  // ─── Pagination ───
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Bot,
    null,
    query,
  );

  // ─── Fetch bots ───
  const bots = await Bot.find(query)
    .populate("speciality")
    .sort({ priority: 1 })
    .skip(skip)
    .limit(limit);

  // ─── Get user's favourite bots ───
  let favoriteBotIds = new Set();

  if (req.user?._id) {
    const favorites = await FavouriteBot.find({
      user: req.user._id,
      bot: { $in: bots.map((bot) => bot._id) },
    }).select("bot");

    favoriteBotIds = new Set(
      favorites.map((favorite) => favorite.bot.toString())
    );
  }

  // ─── Flatten translatable fields + favourite status ───
  const preferredLang = lang || "en";

  const flattenedBots = bots.map((bot) => {
    const obj = bot.toObject();

    obj.name = getLocalizedValue(bot.name, preferredLang);
    obj.about = getLocalizedValue(bot.about, preferredLang);

    if (obj.speciality && Array.isArray(obj.speciality)) {
      obj.speciality = obj.speciality.map((spec) => ({
        ...spec,
        name:
          getLocalizedValue(spec.name, preferredLang) ||
          spec.name?.get("en") ||
          "",
      }));
    }

    obj.isFavoriteBot = favoriteBotIds.has(bot._id.toString());

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Bots fetched successfully",
    data: flattenedBots,
    usedLanguage: preferredLang,
  });
});



exports.getBotById = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const lang = req.user?.preferredLang || "en";

  if (!id) {
    return next(new AppError("Bot ID is required", 400));
  }

  const bot = await Bot.findOne({
    _id: id,
    isDeleted: false,
  }).populate("speciality");

  if (!bot) {
    return next(new AppError("Bot not found", 404));
  }

  // ─── Flatten / Normalize translatable fields ───
  const preferredLang = lang || "en";

  const obj = bot.toObject();

  obj.name = getLocalizedValue(bot.name, preferredLang);
  obj.about = getLocalizedValue(bot.about, preferredLang);

  if (obj.speciality && Array.isArray(obj.speciality)) {
    obj.speciality = obj.speciality.map((spec) => ({
      ...spec,
      name:
        getLocalizedValue(spec.name, preferredLang) ||
        spec.name?.get?.("en") ||
        "",
    }));
  }

  // ─── Check if bot is favourited by current user ───
  let isFavoriteBot = false;

  if (req.user?._id) {
    const favorite = await FavouriteBot.findOne({
      user: req.user._id,
      bot: bot._id,
    }).select("_id");

    isFavoriteBot = !!favorite;
  }

  obj.isFavoriteBot = isFavoriteBot;

  res.status(200).json({
    status: true,
    message: "Bot fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});




exports.initEmbed = catchAsync(async (req, res, next) => {
  const { context_variables } = req.body;

  const token = process.env.BOT_TOKEN;

  if (!token) {
    return next(new AppError("Token is required", 400));
  }

  const url = "https://voice.exoq.ai/api/v1/public/embed/init";

  const headers = {
    "Content-Type": "application/json",
  };

  // context_variables optional hai
  const data = {
    token,
    context_variables: context_variables && typeof context_variables === "object"
      ? {
        name: context_variables.name || null,
        city: context_variables.city || null,
        placeOfBirth: context_variables.placeOfBirth || null,
        zodiacSign: context_variables.zodiacSign || null,
        lang: context_variables.lang || "en",
      }
      : {}, // agar nahi aaya to empty object bhej do
  };

  try {
    const response = await axios.post(url, data, { headers });
    const result = response.data || {};

    console.log("✅ Embed init response:", result);

    res.status(200).json({
      status: true,
      message: "Embed initialized successfully",
      data: result,
    });
  } catch (error) {
    console.error("❌ Error initializing embed:", error.message);

    if (error.response) {
      return next(
        new AppError(
          error.response.data?.message || "Embed initialization failed",
          error.response.status || 500
        )
      );
    }

    return next(new AppError(error.message || "Embed initialization failed", 500));
  }
});



exports.getTurnCredentials = catchAsync(async (req, res, next) => {
  const { session_token } = req.params;

  if (!session_token) {
    return next(new AppError("session_token is required", 400));
  }

  const url = `https://voice.exoq.ai/api/v1/public/embed/turn-credentials/${session_token}`;

  const headers = {
    "Content-Type": "application/json",
  };

  try {
    const response = await axios.get(url, { headers });
    const result = response.data || {};

    console.log("✅ Turn credentials response:", result);

    res.status(200).json({
      status: true,
      message: "Turn credentials fetched successfully",
      data: result,
    });
  } catch (error) {
    console.error("❌ Error fetching turn credentials:", error.message);

    if (error.response) {
      return next(
        new AppError(
          error.response.data?.message || "Failed to fetch turn credentials",
          error.response.status || 500
        )
      );
    }

    return next(new AppError(error.message || "Failed to fetch turn credentials", 500));
  }
});


// 3 (combined)
exports.initEmbedWithCredentials = catchAsync(async (req, res, next) => {
  const { bot } = req.body;
  const { name, city, placeOfBirth, dob, birthTime, preferredLanguage } = req.user;

  const zodiacSign = getZodiacSignFromDOB(dob);

  const dateOfBirth = formatDateOfBirth(dob);
  const timeOfBirth = formatTimeOfBirth(birthTime);

  const token = process.env.BOT_TOKEN;

  if (!token) {
    return next(new AppError("Token is required", 400));
  }

  const botData = await Bot.findById(bot);

  if (!botData) {
    return next(new AppError("Bot not found", 404));
  }

  // ========== Step 1: Initialize Embed ==========
  const initUrl = "https://voice.exoq.ai/api/v1/public/embed/init";

  const headers = {
    "Content-Type": "application/json",
  };

  const context_variables = {
    name: getLocalizedValue(name, preferredLanguage || "en") || null,
    city: getLocalizedValue(placeOfBirth, preferredLanguage || "en") || null,
    placeOfBirth: getLocalizedValue(placeOfBirth, preferredLanguage || "en") || null,
    zodiacSign: zodiacSign || null,
    dateOfBirth: dateOfBirth || null,
    timeOfBirth:  timeOfBirth || null,
    lang: preferredLanguage || "en",
  }

  const initData = {
    token,
    context_variables:
      context_variables && typeof context_variables === "object"
        ? context_variables
        : {},
  };

  let session_token;
  let initResult;

  try {
    const initResponse = await axios.post(initUrl, initData, { headers });
    initResult = initResponse.data || {};

    session_token = initResult.session_token;

    if (!session_token) {
      return next(new AppError("session_token not received from init API", 500));
    }

    console.log("✅ Embed init success. session_token:", session_token);
  } catch (error) {
    console.error("❌ Error initializing embed:", error.message);

    if (error.response) {
      return next(
        new AppError(
          error.response.data?.message || "Embed initialization failed",
          error.response.status || 500
        )
      );
    }

    return next(new AppError(error.message || "Embed initialization failed", 500));
  }

  // ========== Step 2: Get Turn Credentials ==========
  const credentialsUrl = `https://voice.exoq.ai/api/v1/public/embed/turn-credentials/${encodeURIComponent(session_token)}`;

  let credentialsResult;

  try {
    const credentialsResponse = await axios.get(credentialsUrl, { headers });
    credentialsResult = credentialsResponse.data || {};

    console.log("✅ Turn credentials fetched successfully");
  } catch (error) {
    console.error("❌ Error fetching turn credentials:", error.message);

    if (error.response) {
      return next(
        new AppError(
          error.response.data?.message || "Failed to fetch turn credentials",
          error.response.status || 500
        )
      );
    }

    return next(new AppError(error.message || "Failed to fetch turn credentials", 500));
  }

  // ========== Final Combined Response ==========
  const signalingUrl = `wss://voice.exoq.ai/api/v1/ws/public/signaling/${encodeURIComponent(session_token)}`;

  res.status(200).json({
    status: true,
    message: "Embed initialized and turn credentials fetched successfully",
    data: {
      bot: {
        _id: botData._id,
        name: getLocalizedValue(botData.name, preferredLanguage || "en") || null,
        profileImage: botData.profileImage || null,
      },
      session_token,
      workflow_run_id: initResult.workflow_run_id || null,
      config: initResult.config || null,
      signaling_url: signalingUrl,
      turn_credentials: {
        username: credentialsResult.username || null,
        password: credentialsResult.password || null,
        ttl: credentialsResult.ttl || null,
        uris: credentialsResult.uris || [],
      },
    },
  });
});



// 4
exports.sendChatbotMessage = catchAsync(async (req, res, next) => {
  const { message } = req.body;
  const userId = req.user?._id;

  if (!userId) {
    return next(new AppError("User authentication required", 401));
  }

  if (!message || typeof message !== "string" || !message.trim()) {
    return next(new AppError("message is required", 400));
  }

  const chatbotId = process.env.CHATBOT_ID;

  if (!chatbotId) {
    return next(new AppError("CHATBOT_ID is not configured", 500));
  }

  if (!process.env.BOT_API_KEY) {
    return next(new AppError("BOT_API_KEY is not configured", 500));
  }

  const url = `https://app.exoq.ai/api/chatbot/public/${chatbotId}/message`;

  const headers = {
    "Content-Type": "application/json",
    "X-API-Key": process.env.BOT_API_KEY,
  };

  const data = {
    external_user_id: String(userId),
    message: message.trim(),
  };

  try {
    const response = await axios.post(url, data, {
      headers,
      timeout: 15000,
    });

    const result = response.data || {};

    const reply = result.reply || "";
    const conversationId = result.conversation_id || null;

    // Save BOTH messages — user's question and bot's reply
    await ChatbotConversation.insertMany([
      {
        conversationId,
        user: userId,
        message: message.trim(),
        sender: "user",
      },
      {
        conversationId,
        user: userId,
        message: reply,
        sender: "bot",
      },
    ]);

    return res.status(200).json({
      status: true,
      message: "Message sent successfully",
      data: [{
        message: result.reply || null,
        conversation_id: result.conversation_id || null,
      }],
    });
  } catch (error) {
    console.error(
      "Error sending chatbot message:",
      error.response?.data || error.message
    );

    if (error.response) {
      const status = error.response.status;

      if (status === 401) {
        return next(new AppError("Invalid or missing X-API-Key", 401));
      }

      if (status === 403) {
        return next(new AppError("Chatbot is disabled for this agent", 403));
      }

      if (status >= 500) {
        return next(
          new AppError("Upstream ExoQ error — safe to retry", status)
        );
      }

      return next(
        new AppError(
          error.response.data?.message ||
          "Failed to send message to chatbot",
          status
        )
      );
    }

    return next(
      new AppError(
        error.message || "Failed to reach chatbot service",
        500
      )
    );
  }
});

// exports.sendChatbotMessage = catchAsync(async (req, res, next) => {
//   const { message } = req.body;
//   const userId = req.user?._id;

//   if (!userId) {
//     return next(new AppError("User authentication required", 401));
//   }

//   if (!message || typeof message !== "string" || !message.trim()) {
//     return next(new AppError("message is required", 400));
//   }

//   const chatbotId = process.env.CHATBOT_ID;

//   if (!chatbotId) {
//     return next(new AppError("CHATBOT_ID is not configured", 500));
//   }

//   if (!process.env.BOT_API_KEY) {
//     return next(new AppError("BOT_API_KEY is not configured", 500));
//   }

//   const url = `https://app.exoq.ai/api/chatbot/public/${chatbotId}/message`;

//   const headers = {
//     "Content-Type": "application/json",
//     "X-API-Key": process.env.BOT_API_KEY,
//   };

//   const data = {
//     external_user_id: String(userId),
//     message: message.trim(),
//   };

//   try {
//     const response = await axios.post(url, data, {
//       headers,
//       timeout: 15000,
//     });

//     const result = response.data || {};

//     const reply = result.reply || "";

//     const chatbotConversation = await ChatbotConversation.create({
//       user: userId,
//       question: message.trim(),
//       answer: reply,
//     });

//     return res.status(200).json({
//       status: true,
//       message: "Message sent successfully",
//       data: {
//         id: chatbotConversation._id,
//         message: result.reply || null,
//         conversation_id: result.conversation_id || null,
//       },
//     });
//   } catch (error) {
//     console.error(
//       "Error sending chatbot message:",
//       error.response?.data || error.message
//     );

//     if (error.response) {
//       const status = error.response.status;

//       if (status === 401) {
//         return next(new AppError("Invalid or missing X-API-Key", 401));
//       }

//       if (status === 403) {
//         return next(new AppError("Chatbot is disabled for this agent", 403));
//       }

//       if (status >= 500) {
//         return next(
//           new AppError("Upstream ExoQ error — safe to retry", status)
//         );
//       }

//       return next(
//         new AppError(
//           error.response.data?.message ||
//           "Failed to send message to chatbot",
//           status
//         )
//       );
//     }

//     return next(
//       new AppError(
//         error.message || "Failed to reach chatbot service",
//         500
//       )
//     );
//   }
// });


// 5
exports.getUserChatbotMessages = catchAsync(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;

  const userId = req.user._id;

  const { skip, totalResult, totalPage } = await pagination(
    page,
    limit,
    ChatbotConversation,
    null,
    { user: userId }
  );

  const messages = await ChatbotConversation.find({ user: userId })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit))
    .lean();

  res.status(200).json({
    status: true,
    message: "Chatbot messages fetched successfully",
    data: messages,
    pagination: {
      currentPage: Number(page),
      limit: Number(limit),
      totalResult,
      totalPage,
    },
  });
});