const Service = require("../../../models/service");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

exports.getAllServices = catchAsync(async (req, res) => {
  const {
    search,
    page: currentPage,
    limit: currentLimit,
    serviceType,
  } = req.query;

  let query = { status: true };
  if(serviceType) query.serviceType = serviceType;
  const lang = req.user?.preferredLanguage || "en";

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.pa": regex },
      { "name.bn": regex },
    ];
  }


  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Service,
    null,
    query,
  );

  const services = await Service.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = services.map((service) => {
    const obj = service.toObject();
    obj.name = getLocalizedValue(service.name, preferredLang) || "";
    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Services fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});
// exports.getService = catchAsync(async (req, res, next) => {
//   const service = await Service.findById(req.params.id);

//   if (!service) {
//     return next(new AppError("Service not found", 404));
//   }

//   res.status(200).json({
//     status: true,
//     message: "Service fetched successfully",
//     data: service,
//   });
// });