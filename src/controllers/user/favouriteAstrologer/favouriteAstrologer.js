const FavouriteAstrologer = require("../../../models/favouriteAstrologer");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

/**
 * Add/Remove Favourite Astrologer
 */
exports.createOrRemoveFavouriteAstrologer = catchAsync(async (req, res, next) => {
  const { astrologer } = req.body;

  if (!astrologer) {
    return next(new AppError("Astrologer is required", 400));
  }

  // Check if already favourite
  const existingFavourite = await FavouriteAstrologer.findOne({
    user: req.user._id,
    astrologer,
  });

  if (existingFavourite) {
    // Remove from favourites
    await FavouriteAstrologer.findOneAndDelete({
      user: req.user._id,
      astrologer,
    });

    return res.status(200).json({
      status: true,
      message: "Astrologer removed from favourites successfully",
    });
  }

  await FavouriteAstrologer.create({ user: req.user._id, astrologer });

  res.status(201).json({
    status: true,
    message: "Astrologer added to favourites successfully",
  });
});

/**
 * Get Favourite Astrologers
 */
exports.getFavouriteAstrologers = catchAsync(async (req, res, next) => {
  const preferredLang = req.user?.preferredLanguage || "en";

  const favourites = await FavouriteAstrologer.find({
    user: req.user._id,
  })
    .populate({
      path: "astrologer",
      populate: {
        path: "speciality",
      },
    });

  const data = favourites
    .filter((item) => item.astrologer)
    .map((item) => {
      const astro = item.astrologer;
      const obj = astro.toObject();

      // Localized fields
      obj.name = getLocalizedValue(astro.name, preferredLang) || "";
      obj.displayName =
        getLocalizedValue(astro.displayName, preferredLang) || "";
      obj.about = getLocalizedValue(astro.about, preferredLang) || "";
      obj.qualification =
        getLocalizedValue(astro.qualification, preferredLang) || "";
      obj.city = getLocalizedValue(astro.city, preferredLang) || "";
      obj.state = getLocalizedValue(astro.state, preferredLang) || "";
      obj.address = getLocalizedValue(astro.address, preferredLang) || "";
      obj.gender = getLocalizedValue(astro.gender, preferredLang) || "";

      obj.language =
        astro.language?.get(preferredLang) ||
        astro.language?.get("en") ||
        [];

      // Speciality
      obj.speciality = (obj.speciality || []).map((spec) => ({
        specialityId: spec._id,
        name: getLocalizedValue(spec.name, preferredLang) || "",
      }));

      // Always favourite
      obj.isFavoriteAstrologer = true;

      // Favourite document id (optional)
      obj.favouriteId = item._id;

      return {
        _id: obj._id,
        favouriteId: obj.favouriteId,
        name: obj.name,
        profileImage: obj.profileImage,
        speciality: obj.speciality,
        pricing: obj.pricing,
        ratingAverage: obj.ratingAverage,
        ratingCount: obj.ratingCount,
        experience: obj.experience,
        isFavoriteAstrologer: true,
      };
    });

  res.status(200).json({
    status: true,
    results: data.length,
    message: "Favourite astrologers fetched successfully",
    data,
    usedLanguage: preferredLang,
  });
});