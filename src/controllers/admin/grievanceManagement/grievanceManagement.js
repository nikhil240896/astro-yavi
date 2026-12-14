const GrievanceManagement = require("../../../models/grievanceManagement");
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

exports.createGrievanceManagement = catchAsync(
  async (req, res, next) => {
    const {
      grievanceManagement,
      type,
      lang = "en",
    } = req.body;

    if (!grievanceManagement?.trim()) {
      return next(
        new AppError(
          "Grievance management content is required",
          400
        )
      );
    }

    if (!["user", "astrologer"].includes(type)) {
      return next(new AppError("Invalid type", 400));
    }

    const data = {
      grievanceManagement: createMap(
        grievanceManagement,
        lang
      ),
      type,
    };

    const newDoc = await GrievanceManagement.create(data);

    const flat = newDoc.toObject();

    flat.grievanceManagement =
      getLocalizedValue(
        newDoc.grievanceManagement,
        lang
      ) || "";

    res.status(201).json({
      status: true,
      message: "Grievance management created successfully",
      data: flat,
      usedLanguage: lang,
    });
  }
);

// ===================== GET ALL =====================

exports.getAllGrievanceManagement = catchAsync(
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
          "grievanceManagement.en": regex,
        },
        {
          "grievanceManagement.hi": regex,
        },
      ];
    }

    const docs = await GrievanceManagement.find(query)
      .sort({ createdAt: -1 });

    const flattened = docs.map((doc) => {
      const obj = doc.toObject();

      obj.grievanceManagement =
        getLocalizedValue(
          doc.grievanceManagement,
          lang
        ) || "";

      return obj;
    });

    res.status(200).json({
      status: true,
      message: "Grievance management fetched successfully",
      data: flattened,
      usedLanguage: lang,
    });
  }
);

// ===================== GET SINGLE =====================

exports.getGrievanceManagement = catchAsync(
  async (req, res, next) => {
    const { lang = "en" } = req.query;

    const doc = await GrievanceManagement.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Grievance management not found",
          404
        )
      );
    }

    const obj = doc.toObject();

    obj.grievanceManagement =
      getLocalizedValue(
        doc.grievanceManagement,
        lang
      ) || "";

    res.status(200).json({
      status: true,
      message: "Grievance management fetched successfully",
      data: obj,
      usedLanguage: lang,
    });
  }
);

// ===================== UPDATE =====================

exports.updateGrievanceManagement = catchAsync(
  async (req, res, next) => {
    const {
      grievanceManagement,
      type,
      lang = "en",
    } = req.body;

    const doc = await GrievanceManagement.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Grievance management not found",
          404
        )
      );
    }

    const updateData = {};

    if (grievanceManagement !== undefined) {
      updateData.grievanceManagement =
        updateMapField(
          doc.grievanceManagement,
          grievanceManagement,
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
      await GrievanceManagement.findByIdAndUpdate(
        req.params.id,
        updateData,
        {
          new: true,
          runValidators: true,
        }
      );

    const flat = updatedDoc.toObject();

    flat.grievanceManagement =
      getLocalizedValue(
        updatedDoc.grievanceManagement,
        lang
      ) || "";

    res.status(200).json({
      status: true,
      message: "Grievance management updated successfully",
      data: flat,
      usedLanguage: lang,
    });
  }
);

// ===================== DELETE =====================

exports.deleteGrievanceManagement = catchAsync(
  async (req, res, next) => {
    const doc = await GrievanceManagement.findById(
      req.params.id
    );

    if (!doc) {
      return next(
        new AppError(
          "Grievance management not found",
          404
        )
      );
    }

    await GrievanceManagement.findByIdAndDelete(
      req.params.id
    );

    res.status(200).json({
      status: true,
      message: "Grievance management deleted successfully",
      data: null,
    });
  }
);