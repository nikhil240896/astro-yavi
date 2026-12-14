const ProductAndServices = require("../../../models/productAndServices");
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

exports.createProductAndServices = catchAsync(
  async (req, res, next) => {
    const {
      productAndServices,
      type,
      lang = "en",
    } = req.body;

    if (!productAndServices?.trim()) {
      return next(
        new AppError(
          "Product & services content is required",
          400
        )
      );
    }

    if (!["user", "astrologer"].includes(type)) {
      return next(new AppError("Invalid type", 400));
    }

    const data = {
      productAndServices: createMap(
        productAndServices,
        lang
      ),
      type,
    };

    const newDoc = await ProductAndServices.create(data);

    const flat = newDoc.toObject();

    flat.productAndServices =
      getLocalizedValue(
        newDoc.productAndServices,
        lang
      ) || "";

    res.status(201).json({
      status: true,
      message: "Product & services created successfully",
      data: flat,
      usedLanguage: lang,
    });
  }
);

// ===================== GET ALL =====================

exports.getAllProductAndServices = catchAsync(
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
          "productAndServices.en": regex,
        },
        {
          "productAndServices.hi": regex,
        },
      ];
    }

    const docs = await ProductAndServices.find(query)
      .sort({ createdAt: -1 });

    const flattened = docs.map((doc) => {
      const obj = doc.toObject();

      obj.productAndServices =
        getLocalizedValue(
          doc.productAndServices,
          lang
        ) || "";

      return obj;
    });

    res.status(200).json({
      status: true,
      message: "Product & services fetched successfully",
      data: flattened,
      usedLanguage: lang,
    });
  }
);

// ===================== GET SINGLE =====================

exports.getProductAndServices = catchAsync(
  async (req, res, next) => {
    const { lang = "en" } = req.query;

    const doc = await ProductAndServices.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Product & services not found",
          404
        )
      );
    }

    const obj = doc.toObject();

    obj.productAndServices =
      getLocalizedValue(
        doc.productAndServices,
        lang
      ) || "";

    res.status(200).json({
      status: true,
      message: "Product & services fetched successfully",
      data: obj,
      usedLanguage: lang,
    });
  }
);

// ===================== UPDATE =====================

exports.updateProductAndServices = catchAsync(
  async (req, res, next) => {
    const {
      productAndServices,
      type,
      lang = "en",
    } = req.body;

    const doc = await ProductAndServices.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Product & services not found",
          404
        )
      );
    }

    const updateData = {};

    if (productAndServices !== undefined) {
      updateData.productAndServices =
        updateMapField(
          doc.productAndServices,
          productAndServices,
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
      await ProductAndServices.findByIdAndUpdate(
        req.params.id,
        updateData,
        {
          new: true,
          runValidators: true,
        }
      );

    const flat = updatedDoc.toObject();

    flat.productAndServices =
      getLocalizedValue(
        updatedDoc.productAndServices,
        lang
      ) || "";

    res.status(200).json({
      status: true,
      message: "Product & services updated successfully",
      data: flat,
      usedLanguage: lang,
    });
  }
);

// ===================== DELETE =====================

exports.deleteProductAndServices = catchAsync(
  async (req, res, next) => {
    const doc = await ProductAndServices.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Product & services not found",
          404
        )
      );
    }

    await ProductAndServices.findByIdAndDelete(
      req.params.id
    );

    res.status(200).json({
      status: true,
      message: "Product & services deleted successfully",
      data: null,
    });
  }
);