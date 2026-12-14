const PricingManagement = require("../../../models/pricingManagement");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

// ===================== HELPERS =====================

const createMap = (value, lang = "en") => {
  if (!value || typeof value !== "string" || !value.trim()) {
    return new Map();
  }

  return new Map([[lang, value.trim()]]);
};

const updateMapField = (existing, value, lang) => {
  if (!value || typeof value !== "string" || !value.trim()) {
    return existing;
  }

  const map = new Map(existing || []);

  map.set(lang, value.trim());

  return map;
};

// ===================== CREATE =====================

exports.createPricingManagement = catchAsync(
  async (req, res, next) => {
    const {
      pricingManagement,
      type,
      lang = "en",
    } = req.body;

    if (!pricingManagement?.trim()) {
      return next(
        new AppError(
          "Pricing management content is required",
          400
        )
      );
    }

    if (!["user", "astrologer"].includes(type)) {
      return next(new AppError("Invalid type", 400));
    }

    const data = {
      pricingManagement: createMap(
        pricingManagement,
        lang
      ),
      type,
    };

    const newDoc = await PricingManagement.create(data);

    const flat = newDoc.toObject();

    flat.pricingManagement =
      getLocalizedValue(
        newDoc.pricingManagement,
        lang
      ) || "";

    res.status(201).json({
      status: true,
      message: "Pricing management created successfully",
      data: flat,
      usedLanguage: lang,
    });
  }
);

// ===================== GET ALL =====================

exports.getAllPricingManagement = catchAsync(
  async (req, res) => {
    const {
      type,
      lang = "en",
      search,
    } = req.query;

    let query = {};

    if (type && ["user", "astrologer"].includes(type)) {
      query.type = type;
    }

    if (search && search.trim()) {
      const regex = {
        $regex: search.trim(),
        $options: "i",
      };

      query.$or = [
        {
          "pricingManagement.en": regex,
        },
        {
          "pricingManagement.hi": regex,
        },
      ];
    }

    const docs = await PricingManagement.find(query)
      .sort({ createdAt: -1 });

    const flattened = docs.map((doc) => {
      const obj = doc.toObject();

      obj.pricingManagement =
        getLocalizedValue(
          doc.pricingManagement,
          lang
        ) || "";

      return obj;
    });

    res.status(200).json({
      status: true,
      message: "Pricing management fetched successfully",
      data: flattened,
      usedLanguage: lang,
    });
  }
);

// ===================== GET SINGLE =====================

exports.getPricingManagement = catchAsync(
  async (req, res, next) => {
    const { lang = "en" } = req.query;

    const doc = await PricingManagement.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Pricing management not found",
          404
        )
      );
    }

    const obj = doc.toObject();

    obj.pricingManagement =
      getLocalizedValue(
        doc.pricingManagement,
        lang
      ) || "";

    res.status(200).json({
      status: true,
      message: "Pricing management fetched successfully",
      data: obj,
      usedLanguage: lang,
    });
  }
);

// ===================== UPDATE =====================

exports.updatePricingManagement = catchAsync(
  async (req, res, next) => {
    const {
      pricingManagement,
      type,
      lang = "en",
    } = req.body;

    const doc = await PricingManagement.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Pricing management not found",
          404
        )
      );
    }

    const updateData = {};

    if (pricingManagement !== undefined) {
      updateData.pricingManagement =
        updateMapField(
          doc.pricingManagement,
          pricingManagement,
          lang
        );
    }

    if (type && ["user", "astrologer"].includes(type)) {
      updateData.type = type;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(200).json({
        status: true,
        message: "No changes provided",
        data: doc,
      });
    }

    const updatedDoc =
      await PricingManagement.findByIdAndUpdate(
        req.params.id,
        updateData,
        {
          new: true,
          runValidators: true,
        }
      );

    const flat = updatedDoc.toObject();

    flat.pricingManagement =
      getLocalizedValue(
        updatedDoc.pricingManagement,
        lang
      ) || "";

    res.status(200).json({
      status: true,
      message: "Pricing management updated successfully",
      data: flat,
      usedLanguage: lang,
    });
  }
);

// ===================== DELETE =====================

exports.deletePricingManagement = catchAsync(
  async (req, res, next) => {
    const doc = await PricingManagement.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Pricing management not found",
          404
        )
      );
    }

    await PricingManagement.findByIdAndDelete(
      req.params.id
    );

    res.status(200).json({
      status: true,
      message: "Pricing management deleted successfully",
      data: null,
    });
  }
);