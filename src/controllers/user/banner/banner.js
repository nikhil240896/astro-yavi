const Banner = require("../../../models/banner");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

exports.getAllBanners = catchAsync(async (req, res) => {
  const { search, platform } = req.query;
  console.log("ladjlsdjf");

  let query = {
    status: true,
  };

  if (platform == "app") {
    query.platform = { $in: ["mobile", "both"] };
  }

  if (platform == "web") {
    query.platform = { $in: ["web", "both"] };
  }

  if (search) {
    query.title = { $regex: search, $options: "i" };
  }

  const banners = await Banner.find(query).sort("priority");

  res.status(200).json({
    status: true,
    message: "Banners fetched successfully",
    data: banners,
  });
});

exports.getBanner = catchAsync(async (req, res, next) => {
  const banner = await Banner.findById(req.params.id);

  if (!banner) {
    return next(new AppError("Banner not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Banner fetched successfully",
    data: banner,
  });
});
