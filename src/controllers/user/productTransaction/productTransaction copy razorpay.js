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
const Cart = require("../../../models/productCart"); // ✅ Cart import
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

const Razorpay = require("razorpay");
const crypto = require("crypto");

const round2 = (num) => Math.round(num * 100) / 100;


// ====================== HELPER: Payment Success Logic ======================
async function handlePaymentSuccess(transaction) {
  // 1. Deduct stock
  for (const item of transaction.items) {
    await ProductVariant.findByIdAndUpdate(item.productVariant, {
      $inc: { stock: -item.quantity },
    });
  }

  // 2. Clear user's cart
  await Cart.findOneAndUpdate(
    { user: transaction.user },
    { $set: { items: [] } }
  );

  console.log(`✅ Stock deducted + Cart cleared for transaction: ${transaction._id}`);
}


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
    ...new Set(
      arr
        .map((id) => String(id).trim())
        .filter(Boolean)
    ),
  ];

  const invalid = ids.find((id) => !mongoose.isValidObjectId(id));
  if (invalid) {
    throw new AppError(`Invalid ${fieldName} id: ${invalid}`, 400);
  }

  return ids;
};


// ====================== CREATE PRODUCT TRANSACTION (Multiple Items) ======================
// exports.createProductTransaction = catchAsync(async (req, res, next) => {
//   const {
//     astrologer,
//     shipping,
//     items, // Array of { product, productVariant, quantity }
//     PaymentMethod,
//     referralCode,
//     shippingCharge = 0,
//     bagCharge = 0,
//   } = req.body;

//   const userId = req.user._id;

//   console.log("product transaction::::::::::", req.body);

//   if (!shipping || !items || !Array.isArray(items) || items.length === 0) {
//     return next(new AppError("Shipping and items array are required", 400));
//   }

//   if (!["online", "cod"].includes(PaymentMethod)) {
//     return next(new AppError("Payment method must be 'online' or 'cod'", 400));
//   }

//   const user = await User.findById(userId);
//   if (!user) return next(new AppError("User not found", 404));

//   const shippingDoc = await Shipping.findById(shipping);
//   if (!shippingDoc) return next(new AppError("Shipping address not found", 404));
//   if (shippingDoc.user.toString() !== userId.toString()) {
//     return next(new AppError("Unauthorized: Shipping address does not belong to you", 403));
//   }

//   let totalAmount = 0;
//   let totalGstAmount = 0;
//   const orderItems = [];

//   // ─── Validate items + Stock Check ─────────────────────
//   for (const item of items) {
//     const { product, productVariant, quantity = 1 } = item;

//     const productDoc = await Product.findById(product);
//     if (!productDoc) {
//       return next(new AppError(`Product not found: ${product}`, 404));
//     }

//     const variant = await ProductVariant.findById(productVariant);
//     if (!variant) {
//       return next(new AppError(`Variant not found: ${productVariant}`, 404));
//     }

//     if (!variant.isAvailable) {
//       return next(new AppError(`Variant is currently unavailable`, 400));
//     }

//     const qty = Number(quantity);

//     // Soft stock check (Amazon style)
//     if (variant.stock < qty) {
//       return next(
//         new AppError(
//           `Only ${variant.stock} item(s) available for this variant`,
//           400
//         )
//       );
//     }

//     const sellPrice = Number(variant.sellPrice || 0);
//     const itemAmount = qty * sellPrice;

//     // Use product GST if available, otherwise 18%
//     const gstPercent = productDoc.gst ?? 18;
//     const itemGst = Math.round((itemAmount * gstPercent) / 100);

//     totalAmount += itemAmount;
//     totalGstAmount += itemGst;

//     orderItems.push({
//       product,
//       productVariant,
//       quantity: qty,
//       price: Number(variant.price || sellPrice),
//       sellPrice,
//       gstAmount: itemGst,
//     });
//   }

//   const grandTotal =
//     totalAmount + totalGstAmount + Number(shippingCharge) + Number(bagCharge);

//   // ─── Currency ────────────────────────────────────────
//   const isIndianUser = user.countryCode === "+91";
//   const currency = isIndianUser ? "INR" : "USD";

//   const transactionData = {
//     user: userId,
//     shipping,
//     items: orderItems,
//     PaymentMethod,
//     totalAmount,
//     totalGstAmount,
//     shippingCharge: Number(shippingCharge),
//     bagCharge: Number(bagCharge),
//     grandTotal,
//     deliverStatus: "pending",
//     paymentStatus: PaymentMethod === "cod" ? "success" : "pending", // COD → success
//   };

//   if (astrologer) transactionData.astrologer = astrologer;
//   if (referralCode) transactionData.referralCode = referralCode;

//   try {
//     let razorpayOrder = null;

//     // ─── Razorpay ──────────────────────────────────────
//     if (PaymentMethod === "online") {
//       const razorpay = new Razorpay({
//         key_id: process.env.RAZOR_KEY_ID_TEST,
//         key_secret: process.env.RAZOR_KEY_SECRET_TEST,
//       });

//       razorpayOrder = await razorpay.orders.create({
//         amount: Math.round(grandTotal * 100),
//         currency,
//         receipt: `product_txn_${Date.now()}`,
//       });

//       transactionData.orderId = razorpayOrder.id;
//     }

//     // ─── Create Transaction ────────────────────────────
//     const newTransaction = await ProductTransaction.create(transactionData);

//     console.log(`✅ new Transaction created========== ${newTransaction}`);

//     // ─── COD: Payment success maana → Stock minus + Cart clear ───
//     if (PaymentMethod === "cod") {
//       await handlePaymentSuccess(newTransaction);
//     }

//     // Send Notification
//     try {
//       await Notification.create({
//         recipient: userId,
//         recipientModel: "User",
//         title: "Order Placed Successfully!",
//         message: `Your order has been placed successfully. Order ID: ${newTransaction.orderId || newTransaction._id}`,
//         type: "product_purchased",
//         referenceId: newTransaction._id,
//         referenceModel: "ProductTransaction",
//       });
//     } catch (notifError) {
//       console.error("Notification error:", notifError.message);
//     }

//     res.status(201).json({
//       status: true,
//       message:
//         PaymentMethod === "online"
//           ? "Order created successfully. Please proceed to payment."
//           : "Order placed successfully (COD)",

//       data: {
//         transaction: newTransaction,
//         razorpayOrder:
//           PaymentMethod === "online"
//             ? {
//                 orderId: razorpayOrder.id,
//                 amount: Math.round(grandTotal * 100),
//                 currency,
//                 key: process.env.RAZOR_KEY_ID_TEST,
//               }
//             : null,

//         priceBreakdown: {
//           totalAmount,
//           totalGstAmount,
//           shippingCharge: Number(shippingCharge),
//           bagCharge: Number(bagCharge),
//           grandTotal,
//           currency,
//         },
//       },
//     });
//   } catch (error) {
//     return next(error);
//   }
// });

exports.createProductTransaction = catchAsync(async (req, res, next) => {
  const {
    astrologer,
    shipping,
    items, // Array of { product, productVariant, quantity, productAddons: [addonId] }
    PaymentMethod,
    referralCode,
    shippingCharge = 0,
    bagCharge = 0,
  } = req.body;

  const userId = req.user._id;

  console.log("product transaction::::::::::", req.body);

  if (!shipping || !items || !Array.isArray(items) || items.length === 0) {
    return next(new AppError("Shipping and items array are required", 400));
  }

  if (!["online", "cod"].includes(PaymentMethod)) {
    return next(new AppError("Payment method must be 'online' or 'cod'", 400));
  }

  const user = await User.findById(userId);
  if (!user) return next(new AppError("User not found", 404));

  const shippingDoc = await Shipping.findById(shipping);
  if (!shippingDoc) return next(new AppError("Shipping address not found", 404));
  if (shippingDoc.user.toString() !== userId.toString()) {
    return next(new AppError("Unauthorized: Shipping address does not belong to you", 403));
  }

  let totalAmount = 0; // sirf variants ka amount (GST isi pe lagta hai)
  let totalAddonsAmount = 0; // sirf calculation ke liye, DB mein store nahi hota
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

    // Soft stock check (Amazon style)
    if (variant.stock < qty) {
      return next(
        new AppError(
          `Only ${variant.stock} item(s) available for this variant`,
          400
        )
      );
    }

    // ─── Addons validate (array / JSON string / comma separated sab chalega) ───
    const addonIds = parseIdArray(item.productAddons, "productAddons");

    let addonDocs = [];
    if (addonIds.length) {
      addonDocs = await ProductAddon.find({ _id: { $in: addonIds } }).select(
        "price status"
      );

      if (addonDocs.length !== addonIds.length) {
        return next(new AppError("One or more addons not found", 404));
      }

      // Addon us product ka hi hona chahiye
      const allowed = new Set(
        (productDoc.productAddons || []).map((id) => id.toString())
      );
      if (addonIds.some((id) => !allowed.has(id))) {
        return next(
          new AppError("One or more addons do not belong to this product", 400)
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
      0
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

  const grandTotal =
    totalAmount +
    totalAddonsAmount +
    totalGstAmount +
    Number(shippingCharge) +
    Number(bagCharge);

  // ─── Currency ────────────────────────────────────────
  const isIndianUser = user.countryCode === "+91";
  const currency = isIndianUser ? "INR" : "USD";

  const transactionData = {
    user: userId,
    shipping,
    items: orderItems,
    PaymentMethod,
    totalAmount,
    totalGstAmount,
    shippingCharge: Number(shippingCharge),
    bagCharge: Number(bagCharge),
    grandTotal,
    deliverStatus: "pending",
    paymentStatus: PaymentMethod === "cod" ? "success" : "pending", // COD → success
  };

  if (astrologer) transactionData.astrologer = astrologer;
  if (referralCode) transactionData.referralCode = referralCode;

  try {
    let razorpayOrder = null;

    // ─── Razorpay ──────────────────────────────────────
    if (PaymentMethod === "online") {
      const razorpay = new Razorpay({
        key_id: process.env.RAZOR_KEY_ID_TEST,
        key_secret: process.env.RAZOR_KEY_SECRET_TEST,
      });

      razorpayOrder = await razorpay.orders.create({
        amount: Math.round(grandTotal * 100),
        currency,
        receipt: `product_txn_${Date.now()}`,
      });

      transactionData.orderId = razorpayOrder.id;
    }

    // ─── Create Transaction ────────────────────────────
    const newTransaction = await ProductTransaction.create(transactionData);

    console.log(`✅ new Transaction created========== ${newTransaction}`);

    // ─── Transaction entry (ProductTransaction ka reference store hoga) ───
    await Transaction.create({
      user: userId,
      type: "productOrder",
      entryType: "debit",
      amount: grandTotal,
      gstAmount: totalGstAmount,
      currency,
      orderId: newTransaction.orderId || "",
      status: PaymentMethod === "cod" ? "success" : "pending",
      productTransaction: newTransaction._id,
      description: "Product order",
    });

    // ─── COD: Payment success maana → Stock minus + Cart clear ───
    if (PaymentMethod === "cod") {
      await handlePaymentSuccess(newTransaction);
    }

    // Send Notification
    try {
      await Notification.create({
        recipient: userId,
        recipientModel: "User",
        title: "Order Placed Successfully!",
        message: `Your order has been placed successfully. Order ID: ${newTransaction.orderId || newTransaction._id}`,
        type: "product_purchased",
        referenceId: newTransaction._id,
        referenceModel: "ProductTransaction",
      });
    } catch (notifError) {
      console.error("Notification error:", notifError.message);
    }

    res.status(201).json({
      status: true,
      message:
        PaymentMethod === "online"
          ? "Order created successfully. Please proceed to payment."
          : "Order placed successfully (COD)",

      data: {
        transaction: newTransaction,
        razorpayOrder:
          PaymentMethod === "online"
            ? {
              orderId: razorpayOrder.id,
              amount: Math.round(grandTotal * 100),
              currency,
              key: process.env.RAZOR_KEY_ID_TEST,
            }
            : null,

        priceBreakdown: {
          totalAmount,
          totalAddonsAmount,
          totalGstAmount,
          shippingCharge: Number(shippingCharge),
          bagCharge: Number(bagCharge),
          grandTotal,
          currency,
        },
      },
    });
  } catch (error) {
    return next(error);
  }
});



// ====================== PRODUCT TRANSACTION WEBHOOK ======================
// exports.productTransactionWebhook = async (req, res) => {
//   const secret = process.env.PRODUCT_RAZORPAY_WEBHOOK_SECRET;

//   try {
//     const bodyString = JSON.stringify(req.body);
//     const shasum = crypto.createHmac("sha256", secret);
//     shasum.update(bodyString);
//     const digest = shasum.digest("hex");

//     if (digest === req.headers["x-razorpay-signature"]) {
//       const event = req.body;
//       const paymentEntity = event.payload.payment.entity;
//       const orderId = paymentEntity.order_id;

//       if (!orderId) {
//         console.warn("Order ID not found in this webhook, ignoring.");
//         return res.status(200).json({ status: "ignored" });
//       }

//       const isSuccess = event.event === "payment.captured";

//       // Update transaction
//       const transaction = await ProductTransaction.findOneAndUpdate(
//         { orderId },
//         {
//           paymentStatus: isSuccess ? "success" : "failed",
//           transactionId: paymentEntity.id,
//         },
//         { new: true }
//       );

//       if (!transaction) {
//         console.log("Product transaction not found for orderId:", orderId);
//         return res.status(200).json({ status: "ignored" });
//       }

//       // ─── Only on SUCCESS: Stock minus + Cart clear ───
//       if (isSuccess) {
//         await handlePaymentSuccess(transaction);
//       }

//       return res.status(200).json({ status: "ok" });
//     // eslint-disable-next-line no-else-return
//     } else {
//       return res
//         .status(400)
//         .json({ status: "error", message: "Invalid signature" });
//     }
//   } catch (error) {
//     console.error("Error processing webhook:", error.message);
//     return res.status(500).json({ status: "error", message: error.message });
//   }
// };

exports.productTransactionWebhook = async (req, res) => {
  const secret = process.env.PRODUCT_RAZORPAY_WEBHOOK_SECRET;

  try {
    const bodyString = JSON.stringify(req.body);
    const shasum = crypto.createHmac("sha256", secret);
    shasum.update(bodyString);
    const digest = shasum.digest("hex");

    if (digest === req.headers["x-razorpay-signature"]) {
      const event = req.body;
      const paymentEntity = event.payload.payment.entity;
      const orderId = paymentEntity.order_id;

      if (!orderId) {
        console.warn("Order ID not found in this webhook, ignoring.");
        return res.status(200).json({ status: "ignored" });
      }

      const isSuccess = event.event === "payment.captured";

      // Update transaction
      const transaction = await ProductTransaction.findOneAndUpdate(
        { orderId },
        {
          paymentStatus: isSuccess ? "success" : "failed",
          transactionId: paymentEntity.id,
        },
        { new: true }
      );

      if (!transaction) {
        console.log("Product transaction not found for orderId:", orderId);
        return res.status(200).json({ status: "ignored" });
      }

      // ─── Only on SUCCESS: Stock minus + Cart clear ───
      if (isSuccess) {
        await handlePaymentSuccess(transaction);

        let commission = 0;
        let commissionAmount = 0;

        // Agar astrologer reference hai to commission nikaalo
        if (transaction.astrologer) {
          const astrologer = await Astrologer.findById(transaction.astrologer)
            .select("commission")
            .lean();

          if (astrologer) {
            commission = Number(astrologer.commission) || 0;
            commissionAmount =
              Math.round(
                ((transaction.grandTotal * commission) / 100) * 100,
              ) / 100;
          }

          // ProductTransaction mein bhi save kar do
          await ProductTransaction.findByIdAndUpdate(transaction._id, {
            commissionAmount,
          });
        }

        // ─── Ledger Entry ───
        await Transaction.create({
          type: "productOrder", // enum mein add karna mat bhoolna
          entryType: "debit",
          user: transaction.user,
          astrologer: transaction.astrologer || undefined,
          amount: transaction.grandTotal,
          gstAmount: transaction.totalGstAmount || 0,
          commission,           // ← percentage
          commissionAmount,     // ← calculated amount
          orderId: transaction.orderId,
          transactionId: paymentEntity.id,
          status: "success",
          isSettled: false,
          description: "Product order payment successful",
          userDescription: `Product order payment of ₹${transaction.grandTotal}`,
          astroDescription: transaction.astrologer
            ? `Product order commission ₹${commissionAmount}`
            : "",
        });
      }

      return res.status(200).json({ status: "ok" });
      // eslint-disable-next-line no-else-return
    } else {
      return res
        .status(400)
        .json({ status: "error", message: "Invalid signature" });
    }
  } catch (error) {
    console.error("Error processing webhook:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};


// exports.handleManualOrderSuccess = async (req, res) => {
//   const { orderId } = req.body;

//   try {
//     if (!orderId) {
//       return res.status(400).json({ status: "error", message: "Order ID is required" });
//     }

//     // 1. Find and update transaction
//     const transaction = await ProductTransaction.findOneAndUpdate(
//       { orderId },
//       {
//         paymentStatus: "success",
//       },
//       { new: true }
//     );

//     if (!transaction) {
//       return res.status(404).json({ status: "error", message: "Product transaction not found for this orderId" });
//     }

//     // 2. Run stock reduction and cart clearance logic
//     await handlePaymentSuccess(transaction);

//     return res.status(200).json({ status: "ok", message: "Transaction processed successfully" });
//   } catch (error) {
//     console.error("Error processing manual order success:", error.message);
//     return res.status(500).json({ status: "error", message: error.message });
//   }
// };

exports.handleManualOrderSuccess = async (req, res) => {
  const { orderId } = req.body;

  try {
    if (!orderId) {
      return res
        .status(400)
        .json({ status: "error", message: "Order ID is required" });
    }

    // 1. Find and update transaction
    const transaction = await ProductTransaction.findOneAndUpdate(
      { orderId },
      {
        paymentStatus: "success",
      },
      { new: true },
    );

    if (!transaction) {
      return res.status(404).json({
        status: "error",
        message: "Product transaction not found for this orderId",
      });
    }

    // 2. Stock reduction + cart clear
    await handlePaymentSuccess(transaction);

    // 3. Commission calculate (only if astrologer exists)
    let commission = 0;
    let commissionAmount = 0;

    if (transaction.astrologer) {
      const astrologer = await Astrologer.findById(transaction.astrologer)
        .select("commission")
        .lean();

      if (astrologer) {
        commission = Number(astrologer.commission) || 0;
        commissionAmount =
          Math.round(((transaction.grandTotal * commission) / 100) * 100) /
          100;
      }

      // ProductTransaction mein bhi save kar do
      await ProductTransaction.findByIdAndUpdate(transaction._id, {
        commissionAmount,
      });
    }

    // 4. Ledger Entry
    await Transaction.create({
      type: "productOrder", // enum mein add karna mat bhoolna
      entryType: "debit",
      user: transaction.user,
      astrologer: transaction.astrologer || undefined,
      amount: transaction.grandTotal,
      gstAmount: transaction.totalGstAmount || 0,
      commission, // percentage
      commissionAmount, // calculated amount
      orderId: transaction.orderId,
      // transactionId: nahi set kar rahe (manual success)
      status: "success",
      isSettled: false,
      description: "Product order payment successful (manual)",
      userDescription: `Product order payment of ₹${transaction.grandTotal}`,
      astroDescription: transaction.astrologer
        ? `Product order commission ₹${commissionAmount}`
        : "",
    });

    return res
      .status(200)
      .json({ status: "ok", message: "Transaction processed successfully" });
  } catch (error) {
    console.error("Error processing manual order success:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};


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