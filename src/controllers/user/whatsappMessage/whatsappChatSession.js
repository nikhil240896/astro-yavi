const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const Platform = require("../../../models/platformSetting");
const ChatSessionForWhatsapp = require("../../../models/chatSessionForWhatsapp");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const parseWhatsappMessage = require("../../../utils/parseWhatsappMessage");
const { isInternationalUser } = require("../../../utils/pricingHelper");



exports.createChatSessionForWhatsapp = catchAsync(async (req, res, next) => {
  const userId = req.user._id; 
  const { astrologerId, appState = "active" } = req.body;

  const astrologer = await Astrologer.findById(astrologerId);

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  if (astrologer.isBusy) {
    return next(new AppError("Astrologer is busy", 400));
  }

  const user = await User.findById(userId);

  // const platform = await Platform.findOne().lean();

  // First chat free logic (same as socket)
  // const existingSessions = await ChatSessionForWhatsapp.countDocuments({ user: user._id});

  // const isFree = existingSessions === 0 ? true : false && platform?.isFreeService === true;

  // const freeMinutes = isFree ? platform?.freeChatMinute || 0 : 0;

  // Pricing
  const isInternational = isInternationalUser(user.countryCode);

  const chatPrice = isInternational
    ? astrologer.internationalPricing.chat
    : astrologer.pricing.chat;

  const paidBalance = user.wallet.balance || 0;

  const paidMinutes = Math.floor(paidBalance / chatPrice);

  // const maxWaitingTimeSeconds = (freeMinutes + paidMinutes) * 60;
  const maxWaitingTimeSeconds = (paidMinutes) * 60;

  if (maxWaitingTimeSeconds <= 0) {
    return next(
      new AppError(
        `Insufficient balance. Required balance for ₹${chatPrice}/min`,
        400
      )
    );
  }


  const chatSessionForWhatsapp = await ChatSessionForWhatsapp.create({
    user: user._id,
    astrologer: astrologer._id,
    type: "chat",
    status: "active",
    startedAt: new Date(),
    maxWaitingTime: maxWaitingTimeSeconds,
    initialMaxWaitingTime: maxWaitingTimeSeconds,
    totalActiveDuration: 0,
    appState,
  });

  // Redis session (optional but recommended if socket flow uses it)
  // await RedisManager.addSession(chatSession._id.toString(), {
  //   userId: user._id.toString(),
  //   astrologerId: astrologer._id.toString(),
  //   type: "chat",
  //   startedAt: chatSession.startedAt.toISOString(),
  //   maxWaitingTime: maxWaitingTimeSeconds.toString(),
  //   isFree: isFree.toString(),
  //   freeMinutes: freeMinutes.toString(),
  // });

  // const sessionTTL = maxWaitingTimeSeconds + 60;

  // await redisClient.setEx(
  //   `session:expire:${chatSession._id}`,
  //   sessionTTL,
  //   "pending"
  // );

  astrologer.isBusy = true;
  astrologer.maxWaitingTime = maxWaitingTimeSeconds;

  await astrologer.save();

  res.status(201).json({
    status: true,
    message: "Chat session created successfully",
    data: {
      chatSessionId: chatSessionForWhatsapp._id,
      maxWaitingTime: maxWaitingTimeSeconds,
      totalActiveDuration: 0,
      balance: user.wallet.balance,
      price: chatPrice,
      appState: chatSessionForWhatsapp.appState,
      chatLink: `https://wa.me/7028157100`
    },
  });
});