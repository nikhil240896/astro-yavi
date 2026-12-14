const RefundCancellationPolicy = require("../../../models/refundCancellationPolicy");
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

exports.createRefundCancellationPolicy = catchAsync(
  async (req, res, next) => {
    const {
      refundCancellationPolicy,
      type,
      lang = "en",
    } = req.body;

    if (!refundCancellationPolicy?.trim()) {
      return next(
        new AppError(
          "Refund / cancellation policy content is required",
          400
        )
      );
    }

    if (!["user", "astrologer"].includes(type)) {
      return next(new AppError("Invalid type", 400));
    }

    const data = {
      refundCancellationPolicy: createMap(
        refundCancellationPolicy,
        lang
      ),
      type,
    };

    const newDoc = await RefundCancellationPolicy.create(data);

    const flat = newDoc.toObject();

    flat.refundCancellationPolicy =
      getLocalizedValue(
        newDoc.refundCancellationPolicy,
        lang
      ) || "";

    res.status(201).json({
      status: true,
      message: "Refund / cancellation policy created successfully",
      data: flat,
      usedLanguage: lang,
    });
  }
);

// ===================== GET ALL =====================

exports.getAllRefundCancellationPolicies = catchAsync(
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
          "refundCancellationPolicy.en": regex,
        },
        {
          "refundCancellationPolicy.hi": regex,
        },
      ];
    }

    const docs = await RefundCancellationPolicy.find(query)
      .sort({ createdAt: -1 });

    const flattened = docs.map((doc) => {
      const obj = doc.toObject();

      obj.refundCancellationPolicy =
        getLocalizedValue(
          doc.refundCancellationPolicy,
          lang
        ) || "";

      return obj;
    });

    res.status(200).json({
      status: true,
      message: "Refund / cancellation policies fetched successfully",
      data: flattened,
      usedLanguage: lang,
    });
  }
);

// ===================== GET SINGLE =====================

exports.getRefundCancellationPolicy = catchAsync(
  async (req, res, next) => {
    const { lang = "en" } = req.query;

    const doc = await RefundCancellationPolicy.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Refund / cancellation policy not found",
          404
        )
      );
    }

    const obj = doc.toObject();

    obj.refundCancellationPolicy =
      getLocalizedValue(
        doc.refundCancellationPolicy,
        lang
      ) || "";

    res.status(200).json({
      status: true,
      message: "Refund / cancellation policy fetched successfully",
      data: obj,
      usedLanguage: lang,
    });
  }
);

// ===================== UPDATE =====================

exports.updateRefundCancellationPolicy = catchAsync(
  async (req, res, next) => {
    const {
      refundCancellationPolicy,
      type,
      lang = "en",
    } = req.body;

    const doc = await RefundCancellationPolicy.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Refund / cancellation policy not found",
          404
        )
      );
    }

    const updateData = {};

    if (refundCancellationPolicy !== undefined) {
      updateData.refundCancellationPolicy =
        updateMapField(
          doc.refundCancellationPolicy,
          refundCancellationPolicy,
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
      await RefundCancellationPolicy.findByIdAndUpdate(
        req.params.id,
        updateData,
        {
          new: true,
          runValidators: true,
        }
      );

    const flat = updatedDoc.toObject();

    flat.refundCancellationPolicy =
      getLocalizedValue(
        updatedDoc.refundCancellationPolicy,
        lang
      ) || "";

    res.status(200).json({
      status: true,
      message: "Refund / cancellation policy updated successfully",
      data: flat,
      usedLanguage: lang,
    });
  }
);

// ===================== DELETE =====================

exports.deleteRefundCancellationPolicy = catchAsync(
  async (req, res, next) => {
    const doc = await RefundCancellationPolicy.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Refund / cancellation policy not found",
          404
        )
      );
    }

    await RefundCancellationPolicy.findByIdAndDelete(
      req.params.id
    );

    res.status(200).json({
      status: true,
      message: "Refund / cancellation policy deleted successfully",
      data: null,
    });
  }
);