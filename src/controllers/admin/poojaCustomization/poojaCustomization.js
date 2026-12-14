  const PoojaCustomization = require("../../../models/poojaCustomization");
  const AppError = require("../../../utils/AppError");
  const catchAsync = require("../../../utils/catchAsync");
  const deleteOldFiles = require("../../../utils/deleteOldFiles");
  const getLocalizedValue = require("../../../utils/getLocalizedValue");
  const pagination = require("../../../utils/pagination");

  // ====================== CREATE ======================
  exports.createPoojaCustomization = catchAsync(async (req, res, next) => {
    const {
      name,
      description,
      price,
      status = true,
      lang = "en",
    } = req.body;

    if (!name?.trim()) {
      return next(new AppError("Pooja Customization name is required", 400));
    }

    if (price === undefined || price === null || isNaN(Number(price))) {
      return next(new AppError("Valid customization price is required", 400));
    }

    const strToMap = (value) =>
      value && String(value).trim()
        ? new Map([[lang, String(value).trim()]])
        : new Map();

    const customizationData = {
      name: strToMap(name),
      description: strToMap(description),
      price: Number(price),
      status: status === "true" || status === true,
    };

    const cleanupPaths = {};

    try {
      // ====================== IMAGE ======================
      if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
        customizationData.image = req.uploadedFiles.image[0].cdnUrl;
        cleanupPaths.image = customizationData.image;
      } else {
        return next(
          new AppError("Pooja Customization image is required", 400)
        );
      }

      const newCustomization = await PoojaCustomization.create(
        customizationData
      );

      // ====================== FLATTEN RESPONSE ======================
      const responseLang = lang || "en";
      const flat = newCustomization.toObject();

      flat.name =
        getLocalizedValue(newCustomization.name, responseLang) || "";

      flat.description =
        getLocalizedValue(newCustomization.description, responseLang) || "";

      res.status(201).json({
        status: true,
        message: "Pooja Customization created successfully",
        data: flat,
        usedLanguage: responseLang,
      });
    } catch (err) {
      await Promise.all(
        Object.values(cleanupPaths)
          .flat()
          .map((p) => deleteOldFiles(p).catch(console.error))
      );

      return next(err);
    }
  });

  // ====================== UPDATE ======================
  exports.updatePoojaCustomization = catchAsync(async (req, res, next) => {
    const {
      name,
      description,
      price,
      status,
      lang = "en",
    } = req.body;

    const customizationId = req.params.id;

    const customization = await PoojaCustomization.findById(
      customizationId
    );

    if (!customization) {
      return next(new AppError("Pooja Customization not found", 404));
    }

    const customizationData = {};

    // ====================== TRANSLATABLE MAP FIELDS ======================

    const updateMapField = (fieldName, value) => {
      if (value === undefined) return;

      const trimmed = String(value).trim();

      if (!trimmed) return;

      customizationData[fieldName] = new Map(
        customization[fieldName] || []
      );

      customizationData[fieldName].set(lang, trimmed);
    };

    updateMapField("name", name);
    updateMapField("description", description);

    // ====================== PRICE ======================

    if (price !== undefined) {
      if (isNaN(Number(price))) {
        return next(
          new AppError("Valid customization price is required", 400)
        );
      }

      customizationData.price = Number(price);
    }

    // ====================== STATUS ======================

    if (status !== undefined) {
      customizationData.status =
        status === "true" || status === true;
    }

    const cleanupPaths = {};

    try {
      // ====================== UPDATE IMAGE ======================

      if (req.uploadedFiles?.image?.[0]?.cdnUrl) {
        const newImage = req.uploadedFiles.image[0].cdnUrl;

        customizationData.image = newImage;

        // Delete old image after successful DB update
        if (customization.image) {
          cleanupPaths.image = customization.image;
        }
      }

      // ====================== UPDATE ======================

      const updatedCustomization =
        await PoojaCustomization.findByIdAndUpdate(
          customizationId,
          customizationData,
          {
            new: true,
            runValidators: true,
          }
        );

      if (!updatedCustomization) {
        return next(
          new AppError("Pooja Customization not found", 404)
        );
      }

      // ====================== DELETE OLD IMAGE ======================

      if (cleanupPaths.image) {
        await deleteOldFiles(cleanupPaths.image).catch(console.error);
      }

      // ====================== FLATTEN RESPONSE ======================

      const responseLang = lang || "en";
      const flat = updatedCustomization.toObject();

      flat.name =
        getLocalizedValue(
          updatedCustomization.name,
          responseLang
        ) || "";

      flat.description =
        getLocalizedValue(
          updatedCustomization.description,
          responseLang
        ) || "";

      res.status(200).json({
        status: true,
        message: "Pooja Customization updated successfully",
        data: flat,
        usedLanguage: responseLang,
      });
    } catch (err) {
      return next(err);
    }
  });

  // ====================== GET ALL ======================
  exports.getAllPoojaCustomizations = catchAsync(async (req, res) => {
    const {
      search,
      page: currentPage,
      limit: currentLimit,
      lang = "en",
      status,
    } = req.query;

    let query = {};

    // ====================== SEARCH ======================

    if (search?.trim()) {
      const regex = {
        $regex: search.trim(),
        $options: "i",
      };

      query.$or = [
        { "name.en": regex },
        { "name.hi": regex },
        { "name.pa": regex },
        { "name.bn": regex },

        { "description.en": regex },
        { "description.hi": regex },
        { "description.pa": regex },
        { "description.bn": regex },
      ];
    }

    // ====================== STATUS FILTER ======================

    if (status !== undefined) {
      query.status = status === "true" || status === true;
    }

    // ====================== PAGINATION ======================

    const {
      limit,
      skip,
      totalResult,
      totalPage,
    } = await pagination(
      currentPage,
      currentLimit,
      PoojaCustomization,
      null,
      query
    );

    // ====================== FETCH ======================

    const customizations = await PoojaCustomization.find(query)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit);

    const preferredLang = lang || "en";

    // ====================== FLATTEN ======================

    const flattened = customizations.map((customization) => {
      const obj = customization.toObject();

      obj.name =
        getLocalizedValue(
          customization.name,
          preferredLang
        ) || "";

      obj.description =
        getLocalizedValue(
          customization.description,
          preferredLang
        ) || "";

      return obj;
    });

    res.status(200).json({
      status: true,
      totalResult,
      totalPage,
      message: "Pooja Customizations fetched successfully",
      data: flattened,
      usedLanguage: preferredLang,
    });
  });

  // ====================== GET ONE ======================
  exports.getPoojaCustomization = catchAsync(
    async (req, res, next) => {
      const { lang = "en" } = req.query;

      const customization =
        await PoojaCustomization.findById(req.params.id);

      if (!customization) {
        return next(
          new AppError("Pooja Customization not found", 404)
        );
      }

      const obj = customization.toObject();

      const preferredLang = lang || "en";

      obj.name =
        getLocalizedValue(
          customization.name,
          preferredLang
        ) || "";

      obj.description =
        getLocalizedValue(
          customization.description,
          preferredLang
        ) || "";

      res.status(200).json({
        status: true,
        message: "Pooja Customization fetched successfully",
        data: obj,
        usedLanguage: preferredLang,
      });
    }
  );

  // ====================== DELETE ======================
  exports.deletePoojaCustomization = catchAsync(
    async (req, res, next) => {
      const customization =
        await PoojaCustomization.findById(req.params.id);

      if (!customization) {
        return next(
          new AppError("Pooja Customization not found", 404)
        );
      }

      const oldImage = customization.image;

      await PoojaCustomization.findByIdAndDelete(
        req.params.id
      );

      // Delete image from CDN/storage
      if (oldImage) {
        await deleteOldFiles(oldImage).catch(console.error);
      }

      res.status(200).json({
        status: true,
        message: "Pooja Customization deleted successfully",
        data: null,
      });
    }
  );