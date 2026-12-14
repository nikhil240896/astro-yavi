const mongoose = require("mongoose");
const ProductTransaction = require("../../../models/productTransaction");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const Product = require("../../../models/product");
const Transaction = require("../../../models/transaction");
const ProductAddon = require("../../../models/productAddon");
const ProductVariant = require("../../../models/productVariant");
const Shipping = require("../../../models/shipping");
const Notification = require("../../../models/notification");
const Cart = require("../../../models/productCart");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

const round2 = (num) => Math.round(num * 100) / 100;

// ─── Helper: ids ko array mein parse karo (array / JSON string / comma separated) ───
const parseIdArray = (value, fieldName) => {
  if (value === undefined || value === null || value === "") return [];

  let arr;

  if (Array.isArray(value)) {
    arr = value;
  } else if (typeof value === "string") {
    const trimmed = value.trim();

    if (trimmed.startsWith("[")) {
      // JSON string
      try {
        arr = JSON.parse(trimmed);
      } catch (err) {
        throw new AppError(`Invalid ${fieldName} format`, 400);
      }
    } else {
      // comma separated OR single id
      arr = trimmed.split(",");
    }
  } else {
    throw new AppError(`Invalid ${fieldName} format`, 400);
  }

  if (!Array.isArray(arr)) {
    throw new AppError(`Invalid ${fieldName} format`, 400);
  }

  // clean + dedupe
  const ids = [
    ...new Set(arr.map((id) => String(id).trim()).filter(Boolean)),
  ];

  const invalid = ids.find((id) => !mongoose.isValidObjectId(id));
  if (invalid) {
    throw new AppError(`Invalid ${fieldName} id: ${invalid}`, 400);
  }

  return ids;
};

// ─── Helper: wallet se amount kaatna (atomic, balance kam hone pe null) ───
const debitWallet = async (userId, amount, session, next) => {
  const updatedUser = await User.findOneAndUpdate(
    { _id: userId, "wallet.balance": { $gte: amount } },
    { $inc: { "wallet.balance": -amount } },
    { new: true, session },
  );

  if (!updatedUser) {
    throw new AppError("Insufficient wallet balance", 400);
  }
  return updatedUser;
};

// ─── Helper: stock minus (atomic, stock kam hone pe error) ───
const deductStock = async (items, session, next) => {
  for (const item of items) {
    const updated = await ProductVariant.findOneAndUpdate(
      { _id: item.productVariant, stock: { $gte: item.quantity } },
      { $inc: { stock: -item.quantity } },
      { new: true, session },
    );

    if (!updated) {
      throw new AppError("Some items just went out of stock", 400);
    }
  }
};


// ====================== CREATE PRODUCT TRANSACTION (Wallet) ======================
exports.createProductTransaction = catchAsync(async (req, res, next) => {
  const {
    astrologer,
    shipping,
    items, // Array of { product, productVariant, quantity, productAddons: [addonId] }
    referralCode,
    shippingCharge = 0,
    bagCharge = 0,
  } = req.body;

  const userId = req.user._id;

  if (!shipping || !items || !Array.isArray(items) || items.length === 0) {
    return next(new AppError("Shipping and items array are required", 400));
  }

  const user = await User.findById(userId);
  if (!user) return next(new AppError("User not found", 404));

  const shippingDoc = await Shipping.findById(shipping);
  if (!shippingDoc) return next(new AppError("Shipping address not found", 404));
  if (shippingDoc.user.toString() !== userId.toString()) {
    return next(
      new AppError("Unauthorized: Shipping address does not belong to you", 403),
    );
  }

  let totalAmount = 0; // sirf variants ka amount (GST isi pe lagta hai)
  let totalAddonsAmount = 0; // sirf calculation ke liye (grandTotal mein judta hai)
  let totalGstAmount = 0;
  const orderItems = [];

  // ─── Validate items + Addons + Stock Check ─────────────────────
  for (const item of items) {
    const { product, productVariant, quantity = 1 } = item;

    const productDoc = await Product.findById(product);
    if (!productDoc) {
      return next(new AppError(`Product not found: ${product}`, 404));
    }

    const variant = await ProductVariant.findById(productVariant);
    if (!variant) {
      return next(new AppError(`Variant not found: ${productVariant}`, 404));
    }

    if (!variant.isAvailable) {
      return next(new AppError(`Variant is currently unavailable`, 400));
    }

    const qty = Number(quantity);

    if (!qty || qty < 1) {
      return next(new AppError("Quantity must be at least 1", 400));
    }

    // Soft stock check (final atomic check payment ke time hota hai)
    if (variant.stock < qty) {
      return next(
        new AppError(
          `Only ${variant.stock} item(s) available for this variant`,
          400,
        ),
      );
    }

    // ─── Addons validate ───
    const addonIds = parseIdArray(item.productAddons, "productAddons");

    let addonDocs = [];
    if (addonIds.length) {
      addonDocs = await ProductAddon.find({ _id: { $in: addonIds } }).select(
        "price status",
      );

      if (addonDocs.length !== addonIds.length) {
        return next(new AppError("One or more addons not found", 404));
      }

      // Addon us product ka hi hona chahiye
      const allowed = new Set(
        (productDoc.productAddons || []).map((id) => id.toString()),
      );
      if (addonIds.some((id) => !allowed.has(id))) {
        return next(
          new AppError("One or more addons do not belong to this product", 400),
        );
      }

      // Addon active hona chahiye
      if (addonDocs.some((a) => !a.status)) {
        return next(new AppError("One or more addons are unavailable", 400));
      }
    }

    const sellPrice = Number(variant.sellPrice || 0);
    const itemAmount = qty * sellPrice;

    // Addons: har unit ke saath lagte hain, GST nahi
    const addonsPricePerUnit = addonDocs.reduce(
      (sum, a) => sum + Number(a.price || 0),
      0,
    );
    const addonsTotal = round2(addonsPricePerUnit * qty);

    // GST sirf variant amount pe (addons pe nahi)
    // Use product GST if available, otherwise 18%
    const gstPercent = productDoc.gst ?? 18;
    const itemGst = Math.round((itemAmount * gstPercent) / 100);

    totalAmount += itemAmount;
    totalAddonsAmount += addonsTotal;
    totalGstAmount += itemGst;

    orderItems.push({
      product,
      productVariant,
      quantity: qty,
      price: Number(variant.price || sellPrice),
      sellPrice,
      gstAmount: itemGst,

      // Addons: sirf id + price (per unit) store hoga
      productAddons: addonDocs.map((a) => ({
        addon: a._id,
        price: Number(a.price || 0),
      })),
    });
  }

  totalAddonsAmount = round2(totalAddonsAmount);

  const grandTotal = round2(
    totalAmount +
      totalAddonsAmount +
      totalGstAmount +
      Number(shippingCharge) +
      Number(bagCharge),
  );

  // ─── Wallet balance pehle hi check (fast fail) ───
  if ((user.wallet?.balance || 0) < grandTotal) {
    return next(new AppError("Insufficient wallet balance", 400));
  }

  // ─── Astrologer commission (agar astrologer reference hai) ───
  let commission = 0;
  let commissionAmount = 0;

  if (astrologer) {
    const astroDoc = await Astrologer.findById(astrologer)
      .select("commission")
      .lean();
    if (!astroDoc) return next(new AppError("Astrologer not found", 404));

    commission = Number(astroDoc.commission) || 0;
    commissionAmount = round2((grandTotal * commission) / 100);
  }

  const transactionData = {
    user: userId,
    shipping,
    items: orderItems,
    PaymentMethod: "wallet",
    totalAmount,
    totalGstAmount,
    shippingCharge: Number(shippingCharge),
    bagCharge: Number(bagCharge),
    grandTotal,
    deliverStatus: "pending",
    paymentStatus: "success", // wallet se turant paid
    commissionAmount,
  };

  if (astrologer) transactionData.astrologer = astrologer;
  if (referralCode) transactionData.referralCode = referralCode;

  // ─── Sab kuch ek DB transaction mein: wallet, order, stock, cart, ledger ───
  const session = await mongoose.startSession();
  session.startTransaction();

  let newOrder;
  let updatedUser;

  try {
    // 1. Wallet se paisa kaato
    updatedUser = await debitWallet(userId, grandTotal, session, next);

    // 2. Order create
    [newOrder] = await ProductTransaction.create([transactionData], {
      session,
    });

    // 3. Stock minus
    await deductStock(newOrder.items, session, next);

    // 4. Cart clear
    await Cart.findOneAndUpdate(
      { user: userId },
      { $set: { items: [] } },
      { session },
    );

    // 5. Ledger entry (ProductTransaction ka reference ke saath)
    await Transaction.create(
      [
        {
          type: "productOrder",
          entryType: "debit",
          user: userId,
          astrologer: astrologer || undefined,
          productTransaction: newOrder._id,
          amount: grandTotal,
          gstAmount: totalGstAmount,
          commission, // percentage
          commissionAmount, // calculated amount
          status: "success",
          isSettled: false,
          description: "Product order payment successful",
          userDescription: `Product order payment of ₹${grandTotal} from wallet`,
          astroDescription: astrologer
            ? `Product order commission ₹${commissionAmount}`
            : "",
        },
      ],
      { session },
    );

    await session.commitTransaction();
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    return next(
      err instanceof AppError
        ? err
        : new AppError(err.message || "Order failed", 400),
    );
  }
  session.endSession();

  // ─── Notification (fail ho toh order pe asar nahi) ───
  try {
    await Notification.create({
      recipient: userId,
      recipientModel: "User",
      title: "Order Placed Successfully!",
      message: `Your order has been placed successfully. Order ID: ${newOrder._id}`,
      type: "product_purchased",
      referenceId: newOrder._id,
      referenceModel: "ProductTransaction",
    });
  } catch (notifError) {
    console.error("Notification error:", notifError.message);
  }

  res.status(201).json({
    status: true,
    message: "Order placed successfully",
    data: {
      transaction: newOrder,
      walletBalance: updatedUser.wallet?.balance || 0,
      priceBreakdown: {
        totalAmount,
        totalAddonsAmount,
        totalGstAmount,
        shippingCharge: Number(shippingCharge),
        bagCharge: Number(bagCharge),
        grandTotal,
        currency: "INR",
      },
    },
  });
});


// ====================== GET ALL TRANSACTIONS (User) ======================
exports.getAllProductTransactions = catchAsync(async (req, res) => {
  const { page: currentPage, limit: currentLimit } = req.query;
  const userId = req.user._id;
  const lang = req.user.preferredLanguage || "en";

  let query = { user: userId };

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    ProductTransaction,
    null,
    query
  );

  const transactions = await ProductTransaction.find(query)
    .populate("user", "name email")
    .populate("shipping")
    .populate("items.product", "name thumbImage")
    .populate("items.productVariant", "name")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  // ─── NORMALIZE ALL MAP FIELDS ───
  const normalized = transactions.map((t) => {
    const obj = t.toObject();

    // ─── Normalize User ───
    if (obj.user) {
      obj.user.name = getLocalizedValue(t.user.name, lang) || "";
    }

    // ─── Normalize Items (product + productVariant) ───
    if (Array.isArray(obj.items)) {
      obj.items = t.items.map((item, index) => {
        const itemObj = obj.items[index];

        if (itemObj.product) {
          itemObj.product.name = getLocalizedValue(item.product?.name, lang) || "";
        }

        if (itemObj.productVariant) {
          itemObj.productVariant.name = getLocalizedValue(item.productVariant?.name, lang) || "";
        }

        return itemObj;
      });
    } else {
      obj.items = [];
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Transactions fetched successfully",
    data: normalized,
  });
});

// ====================== GET SINGLE TRANSACTION ======================
exports.getProductTransaction = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const lang = req.user.preferredLanguage || "en";

  const transaction = await ProductTransaction.findById(req.params.id)
    .populate("user", "name email")
    .populate("shipping")
    .populate("items.product", "name thumbImage")
    .populate("items.productVariant", "name");

  if (!transaction) return next(new AppError("Transaction not found", 404));

  // ─── NORMALIZE ALL MAP FIELDS ───
  const obj = transaction.toObject();

  // ─── Normalize User ───
  if (obj.user) {
    obj.user.name = getLocalizedValue(transaction.user.name, lang) || "";
  }

  // ─── Normalize Items (product + productVariant) ───
  if (Array.isArray(obj.items)) {
    obj.items = transaction.items.map((item, index) => {
      const itemObj = obj.items[index];

      if (itemObj.product) {
        itemObj.product.name = getLocalizedValue(item.product?.name, lang) || "";
      }

      if (itemObj.productVariant) {
        itemObj.productVariant.name = getLocalizedValue(item.productVariant?.name, lang) || "";
      }

      return itemObj;
    });
  } else {
    obj.items = [];
  }

  res.status(200).json({
    status: true,
    message: "Transaction fetched successfully",
    data: obj,
  });
});

// ====================== UPDATE (Cancel / Status) ======================
exports.updateProductTransaction = catchAsync(async (req, res, next) => {
  const { deliverStatus, paymentStatus } = req.body;
  const userId = req.user._id;

  const transaction = await ProductTransaction.findById(req.params.id);
  if (!transaction) return next(new AppError("Transaction not found", 404));

  if (transaction.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized", 403));
  }

  const updateData = {};
  if (deliverStatus) updateData.deliverStatus = deliverStatus;
  if (paymentStatus) updateData.paymentStatus = paymentStatus;

  const updated = await ProductTransaction.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true }
  ).populate("items.product", "name");

  res.status(200).json({
    status: true,
    message: "Transaction updated successfully",
    data: updated,
  });
});