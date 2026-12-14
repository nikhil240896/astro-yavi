const moment = require("moment-timezone");
const ProductTransaction = require("../../../models/productTransaction");
const Astrologer = require("../../../models/asteroLogerSchema");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

moment.tz.setDefault("Asia/Kolkata");


exports.getAllProductTransactions = catchAsync(async (req, res, next) => {
  const {
    page: currentPage,
    limit: currentLimit,
    paymentStatus,
    deliverStatus,
    startDate,
    endDate,
    search,
    lang = "en",
  } = req.query;

  let query = {};

  // ✅ Payment Status Filter
  if (paymentStatus) {
    if (!["pending", "success", "failed"].includes(paymentStatus)) {
      return next(new AppError("Invalid paymentStatus", 400));
    }
    query.paymentStatus = paymentStatus;
  }

  // ✅ Delivery Status Filter
  if (deliverStatus) {
    if (!["pending", "dispatched", "delivered", "cancelled"].includes(deliverStatus)) {
      return next(new AppError("Invalid deliverStatus", 400));
    }
    query.deliverStatus = deliverStatus;
  }

  // ✅ Date Filter (STRICT)
  if (startDate && endDate) {
    const start = moment.tz(startDate, "YYYY-MM-DD", "Asia/Kolkata").startOf("day").utc().toDate();
    const end = moment.tz(endDate, "YYYY-MM-DD", "Asia/Kolkata").endOf("day").utc().toDate();

    query.createdAt = { $gte: start, $lte: end };
  }

  if ((startDate && !endDate) || (!startDate && endDate)) {
    return next(new AppError("Both startDate and endDate are required together", 400));
  }

  // ✅ Search
  if (search?.trim()) {
    query.$or = [
      { orderId: { $regex: search.trim(), $options: "i" } },
      { transactionId: { $regex: search.trim(), $options: "i" } },
    ];
  }

  // ✅ Pagination
  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ProductTransaction,
    null,
    query
  );

  // ✅ Fetch
  const transactions = await ProductTransaction.find(query)
    .populate("user", "name email mobile")
    .populate("shipping")
    .populate({
      path: "items.product",
      select: "name thumbImage",
    })
    .populate({
      path: "items.productVariant",
      select: "name",
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // ✅ 🔥 Localization
  const localizedData = transactions.map((txn) => {
    const obj = txn.toObject();

    // USER
    if (obj.user?.name) {
      obj.user.name = getLocalizedValue(obj.user.name, lang);
    }

    // ITEMS
    obj.items = obj.items.map((item) => {
      if (item.product?.name) {
        item.product.name = getLocalizedValue(item.product.name, lang);
      }

      if (item.productVariant?.name) {
        item.productVariant.name = getLocalizedValue(
          item.productVariant.name,
          lang
        );
      }

      return item;
    });

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Product transactions fetched successfully",
    totalResult,
    totalPage,
    data: localizedData,
  });
});


exports.getSingleProductTransaction = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { lang = "en" } = req.query;

  if (!id) {
    return next(new AppError("Transaction ID is required", 400));
  }

  const transaction = await ProductTransaction.findById(id)
    .populate("user", "name email mobile")
    .populate("shipping")
    .populate({
      path: "items.product",
      select: "name thumbImage",
    })
    .populate({
      path: "items.productVariant",
      select: "name",
    })
    .populate({
      path: "items.productAddons.addon",
      select: "name description image",
    });

  if (!transaction) {
    return next(new AppError("Transaction not found", 404));
  }

  const obj = transaction.toObject();

  // ─── USER ───
  if (obj.user) {
    obj.user.name = getLocalizedValue(transaction.user?.name, lang) || "";
  }

  // ─── ITEMS (product + productVariant + addons) ───
  if (Array.isArray(obj.items)) {
    obj.items = transaction.items.map((item, index) => {
      const itemObj = obj.items[index];

      // Product
      if (itemObj.product) {
        itemObj.product.name =
          getLocalizedValue(item.product?.name, lang) || "";
      }

      // Variant
      if (itemObj.productVariant) {
        itemObj.productVariant.name =
          getLocalizedValue(item.productVariant?.name, lang) || "";
      }

      // Addons
      if (Array.isArray(itemObj.productAddons)) {
        itemObj.productAddons = itemObj.productAddons.map((addonItem, i) => {
          const populatedAddon = item.productAddons?.[i]?.addon;

          // Agar addon delete ho gaya ho (populate null) to bhi price safe rahe
          if (!populatedAddon || !addonItem.addon) {
            return {
              ...addonItem,
              addon: addonItem.addon || null,
            };
          }

          return {
            ...addonItem,
            addon: {
              ...addonItem.addon,
              name: getLocalizedValue(populatedAddon.name, lang) || "",
              description:
                getLocalizedValue(populatedAddon.description, lang) || "",
            },
          };
        });
      } else {
        itemObj.productAddons = [];
      }

      return itemObj;
    });
  } else {
    obj.items = [];
  }

  res.status(200).json({
    status: true,
    message: "Product transaction fetched successfully",
    data: obj,
  });
});


exports.updateProductDeliveryStatus = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { deliverStatus, lang = "en" } = req.body;

  // ✅ Validate ID
  if (!id) {
    return next(new AppError("Transaction ID is required", 400));
  }

  // ✅ Validate deliverStatus
  const allowedStatus = ["pending", "dispatched", "delivered", "cancelled"];

  if (!deliverStatus || !allowedStatus.includes(deliverStatus)) {
    return next(new AppError("Invalid deliverStatus", 400));
  }

  // First find the transaction
  const transaction = await ProductTransaction.findById(id);

  if (!transaction) {
    return next(new AppError("Transaction not found", 404));
  }

  const updateData = { deliverStatus };

  // ✅ Only when delivered + astrologer exists
  if (deliverStatus === "delivered" && transaction.astrologer) {
    // Double commission prevent
    if (!transaction.commissionAmount || transaction.commissionAmount === 0) {
      const astrologer = await Astrologer.findById(transaction.astrologer).select(
        "referralCommission"
      );

      if (astrologer && astrologer.referralCommission > 0) {
        // percentage calculation
        let commission =
          (transaction.totalAmount * astrologer.referralCommission) / 100;

        // max 2 decimal places (no forced .00)
        commission = Math.round((commission + Number.EPSILON) * 100) / 100;

        // Set in ProductTransaction
        updateData.commissionAmount = commission;

        // Add in Astrologer lockedBalance using $inc
        await Astrologer.findByIdAndUpdate(transaction.astrologer, {
          $inc: { "wallet.lockedBalance": commission },
        });
      }
    }
  }

  // ✅ Update ProductTransaction
  const updatedTransaction = await ProductTransaction.findByIdAndUpdate(
    id,
    updateData,
    { new: true, runValidators: false }
  )
    .populate("user", "name email mobile")
    .populate("shipping")
    .populate({
      path: "items.product",
      select: "name thumbImage",
    })
    .populate({
      path: "items.productVariant",
      select: "name",
    });

  if (!updatedTransaction) {
    return next(new AppError("Transaction not found", 404));
  }

  const obj = updatedTransaction.toObject();

  // ✅ Localization
  if (obj.user?.name) {
    obj.user.name = getLocalizedValue(obj.user.name, lang);
  }

  obj.items = obj.items.map((item) => {
    if (item.product?.name) {
      item.product.name = getLocalizedValue(item.product.name, lang);
    }
    if (item.productVariant?.name) {
      item.productVariant.name = getLocalizedValue(
        item.productVariant.name,
        lang
      );
    }
    return item;
  });

  res.status(200).json({
    status: true,
    message: "Delivery status updated successfully",
    data: obj,
  });
});