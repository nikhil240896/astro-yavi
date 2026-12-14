const Tarrot = require("../../../models/tarrot");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");
const axios = require("axios");

// ====================== GET ALL ======================
exports.getAllTarrots = catchAsync(async (req, res) => {
  const { search, page, limit, status, tarrotCategory } = req.query;

  const lang = req.user.preferredLang || "en";
  let query = {};

  if (tarrotCategory) {
    query.tarrotCategory = tarrotCategory;
  }

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "name.en": regex },
      { "name.hi": regex },
      { "name.bn": regex },
    ];
  }

  if (status !== undefined) {
    query.status = status === "true" || status === true;
  }

  const {
    limit: l,
    skip,
    totalResult,
    totalPage,
  } = await pagination(page, limit, Tarrot, null, query);

  const tarrots = await Tarrot.find(query)
    .populate("tarrotCategory")
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(l);

  const flattened = tarrots.map((item) => {
    const obj = item.toObject();
    obj.name = getLocalizedValue(item.name, lang) || "";

    // ✅ Localize category name after populate
    if (obj.tarrotCategory && item.tarrotCategory?.name) {
      obj.tarrotCategory.name =
        getLocalizedValue(item.tarrotCategory.name, lang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Tarrots fetched successfully",
    data: flattened,
    usedLanguage: lang,
  });
});

// ====================== GET ONE (with Divine API) ======================
exports.getTarrot = catchAsync(async (req, res, next) => {
  const lang = req.user.preferredLang || "en";

  // 1. Fetch tarrot record from DB
  const tarrot = await Tarrot.findById(req.params.id).populate(
    "tarrotCategory",
  );
  if (!tarrot) return next(new AppError("Tarrot not found", 404));

  // 2. Hit the Divine API using apiUrl stored in DB record
  let divineData = null;
  try {
    const formData = new URLSearchParams();
    formData.append("api_key", process.env.DEVINE_API_KEY);
    formData.append("lan", lang);

    const divineResponse = await axios.post(tarrot.apiUrl, formData, {
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Authorization: `Bearer ${process.env.DEVINE_ACCESS_TOKEN}`,
      },
      timeout: 10000, // 10s timeout
    });

    divineData = divineResponse.data;
  } catch (err) {
    // Log but don't crash — still return tarrot meta if Divine API fails
    console.error("Divine API error:", err?.response?.data || err.message);
    divineData = null;
  }

  // 3. Build localized tarrot object
  const obj = tarrot.toObject();
  obj.name = getLocalizedValue(tarrot.name, lang) || "";

  // 4. Send combined response
  res.status(200).json({
    status: true,
    message: "Tarrot fetched successfully",
    data: {
      ...obj,
      divineApiResponse: divineData,
    },
    usedLanguage: lang,
  });
});
