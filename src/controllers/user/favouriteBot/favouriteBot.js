const FavouriteBot = require("../../../models/favouriteBot");
const Bot = require("../../../models/bot");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");


exports.toggleFavouriteBot = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const botId = req.params.id;

  // Check if bot exists
  const bot = await Bot.findById(botId);

  if (!bot) {
    return next(new AppError("Bot not found", 404));
  }

  // Check if bot is already in favourite list
  const favouriteBot = await FavouriteBot.findOne({
    user: userId,
    bot: botId,
  });

  if (favouriteBot) {
    // Already favourite -> remove it
    await FavouriteBot.findByIdAndDelete(favouriteBot._id);

    return res.status(200).json({
      status: true,
      message: "Bot removed from favourites successfully",
      data: {
        isFavourite: false,
      },
    });
  }

  // Not favourite -> add it
  await FavouriteBot.create({
    user: userId,
    bot: botId,
  });

  res.status(200).json({
    status: true,
    message: "Bot added to favourites successfully",
    data: {
      isFavourite: true,
    },
  });
});


exports.getMyFavouriteBots = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const preferredLang = req.user.preferredLanguage || "en";

  const favouriteBots = await FavouriteBot.find({
    user: userId,
  })
    .populate({
      path: "bot",
      select:
        "name about profileImage speciality isNew isLive status isBusy services pricing priority ratingCount ratingAverage",
      populate: {
        path: "speciality",
        select: "name",
      },
    })
    .sort({ createdAt: -1 });

  // ─── Flatten & normalize bot data ───
  const normalizedFavouriteBots = favouriteBots
    .filter((favourite) => favourite.bot)
    .map((favourite) => {
      const bot = favourite.bot;
      const obj = bot.toObject();

      // ─── Localize bot fields ───
      obj.name = getLocalizedValue(bot.name, preferredLang);
      obj.about = getLocalizedValue(bot.about, preferredLang);

      // ─── Localize speciality ───
      if (obj.speciality && Array.isArray(obj.speciality)) {
        obj.speciality = obj.speciality.map((spec) => ({
          ...spec,
          name:
            getLocalizedValue(spec.name, preferredLang) ||
            spec.name?.get("en") ||
            "",
        }));
      }

      return obj;
    });

  res.status(200).json({
    status: true,
    message: "Favourite bots fetched successfully",
    data: normalizedFavouriteBots,
    usedLanguage: preferredLang,
  });
});

