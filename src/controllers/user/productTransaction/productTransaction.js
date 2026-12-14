const Razorpay = require("razorpay");
const mongoose = require("mongoose");
const crypto = require("crypto");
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

const {
  getShiprocketToken,
  createShiprocketOrder,
  cancelShiprocketOrder,
  assignAWB,
  generatePickup,
  trackShipmentByAWB,
  trackShipmentById,
} = require("../../../utils/shiprocket");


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

  // ─── Referral commission split ───────────────────────
  // Astrologer: body se aaya ho ya referralCode se dhundo
  let resolvedAstrologerId = astrologer || null;
  let astroDoc = null;

  if (resolvedAstrologerId) {
    astroDoc = await Astrologer.findById(resolvedAstrologerId)
      .select("referralCommission")
      .lean();
  } else if (referralCode) {
    astroDoc = await Astrologer.findOne({ referralCode })
      .select("referralCommission")
      .lean();
    if (astroDoc) resolvedAstrologerId = astroDoc._id;
  }

  const astroCommissionPercent = Number(astroDoc?.referralCommission) || 0;
  // Astrologer ka hissa: totalAmount (GST/addons ke bina) par (Haan, bilkul sahi, abhi astrologer ke commission mein addon amount aur GST nahi judte.)
  const astrologerCommissionAmount = round2((totalAmount * astroCommissionPercent) / 100);
  // Platform ka hissa: grandTotal - astrologer ka hissa
  const platFormCommissionAmount = astroDoc ? round2(grandTotal - astrologerCommissionAmount) : 0;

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

  if (resolvedAstrologerId) {
    transactionData.astrologer = resolvedAstrologerId;
    transactionData.referralAmount = astrologerCommissionAmount;
    transactionData.commissionAmount = astrologerCommissionAmount;
  }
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
      platFormCommissionPercent: astroDoc ? round2(100 - astroCommissionPercent) : 0,
      astrologerCommissionPercent: astroCommissionPercent,
      platFormCommissionAmount,
      astrologerCommissionAmount,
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
exports.productTransactionWebhook = async (req, res) => {
  const secret = process.env.PRODUCT_RAZORPAY_WEBHOOK_SECRET;

  try {
    const bodyString = JSON.stringify(req.body);
    const shasum = crypto.createHmac("sha256", secret);
    shasum.update(bodyString);
    const digest = shasum.digest("hex");

    if (digest !== req.headers["x-razorpay-signature"]) {
      return res
        .status(400)
        .json({ status: "error", message: "Invalid signature" });
    }

    const event = req.body;

    // Sirf captured / failed handle karenge
    if (!["payment.captured", "payment.failed"].includes(event.event)) {
      return res.status(200).json({ status: "ignored" });
    }

    const paymentEntity = event.payload.payment.entity;
    const orderId = paymentEntity.order_id;

    if (!orderId) {
      console.warn("Order ID not found in this webhook, ignoring.");
      return res.status(200).json({ status: "ignored" });
    }

    const isSuccess = event.event === "payment.captured";

    // ─────────────── FAILED ───────────────
    if (!isSuccess) {
      const failed = await ProductTransaction.findOneAndUpdate(
        { orderId, paymentStatus: "pending" },
        { $set: { paymentStatus: "failed", transactionId: paymentEntity.id } },
        { new: true }
      );

      if (failed) {
        await Transaction.findOneAndUpdate(
          { productTransaction: failed._id, type: "productOrder" },
          {
            $set: {
              status: "failed",
              transactionId: paymentEntity.id,
              userDescription: "Product order - payment failed",
            },
          }
        );
      }
      return res.status(200).json({ status: "ok" });
    }

    // ─────────────── SUCCESS ───────────────
    // 1) Atomic + idempotent
    const transaction = await ProductTransaction.findOneAndUpdate(
      { orderId, paymentStatus: { $in: ["pending", "failed"] } },
      {
        $set: {
          paymentStatus: "success",
          transactionId: paymentEntity.id,
        },
      },
      { new: true }
    );

    if (!transaction) {
      console.log("Product transaction not found / already processed:", orderId);
      return res.status(200).json({ status: "duplicate" });
    }

    // 2) Stock minus + cart clear
    await handlePaymentSuccess(transaction);

    // 3) Ledger update
    const ledger = await Transaction.findOneAndUpdate(
      { productTransaction: transaction._id, type: "productOrder" },
      {
        $set: {
          status: "success",
          transactionId: paymentEntity.id,
          orderId: transaction.orderId,
          isSettled: false,
          userDescription: `Product order payment of ₹${transaction.grandTotal}`,
          astrologerDescription: transaction.astrologer
            ? "Product referral commission credited"
            : "",
        },
      },
      { new: true }
    ).lean();

    if (!ledger) {
      console.error("Product webhook: productOrder ledger missing", {
        productTransaction: transaction._id,
        orderId,
      });
    }

    // 4) Astrologer wallet credit
    const astrologerCommissionAmount =
      Number(ledger?.astrologerCommissionAmount ?? transaction.referralAmount) ||
      0;

    if (transaction.astrologer && astrologerCommissionAmount > 0) {
      await Astrologer.updateOne(
        { _id: transaction.astrologer },
        { $inc: { "wallet.lockedBalance": astrologerCommissionAmount } }
      );
    }

    // 5) Shiprocket flow
    try {
      if (transaction.shiprocketShipmentId) {
        console.log(
          "Shiprocket already created for transaction:",
          transaction._id
        );
      } else {
        const [shippingDoc, userDoc] = await Promise.all([
          Shipping.findById(transaction.shipping).lean(),
          User.findById(transaction.user)
            .select("email name preferredLanguage")
            .lean(),
        ]);

        const lang = userDoc?.preferredLanguage || "en";

        if (!shippingDoc) {
          throw new Error("Shipping address not found for Shiprocket");
        }

        // Variant + Addons dono
        const shiprocketItems = [];

        for (const item of transaction.items) {
          const qty = Number(item.quantity) || 1;

          // ─── Variant line item ───
          const variantDoc = await ProductVariant.findById(item.productVariant)
            .select("sku name")
            .lean();

          const variantName =
            getLocalizedValue(variantDoc?.name, lang) || "Product";
          const variantSku = variantDoc?.sku
            ? String(variantDoc.sku)
            : `VAR-${item.productVariant}`;

          shiprocketItems.push({
            name: variantName,
            sku: variantSku,
            quantity: qty,
            price: Number(item.sellPrice) || 0,
          });

          // ─── Addon line items ───
          const addonEntries = Array.isArray(item.productAddons)
            ? item.productAddons
            : [];

          if (addonEntries.length > 0) {
            const addonIds = addonEntries.map((a) => a.addon).filter(Boolean);

            const addonDocs = await ProductAddon.find({
              _id: { $in: addonIds },
            })
              .select("sku name")
              .lean();

            const addonMap = new Map(
              addonDocs.map((doc) => [String(doc._id), doc])
            );

            for (const addonEntry of addonEntries) {
              const addonId = String(addonEntry.addon);
              const addonDoc = addonMap.get(addonId);

              const addonName =
                getLocalizedValue(addonDoc?.name, lang) || "Addon";
              const addonSku = addonDoc?.sku
                ? String(addonDoc.sku)
                : `ADD-${addonId}`;

              const addonPrice = Number(addonEntry.price) || 0;

              shiprocketItems.push({
                name: addonName,
                sku: addonSku,
                quantity: qty,
                price: addonPrice,
              });
            }
          }
        }

        if (shiprocketItems.length === 0) {
          throw new Error("No items found to create Shiprocket order");
        }

        const token = await getShiprocketToken();

        const shiprocketOrderRes = await createShiprocketOrder(
          {
            orderId: transaction._id.toString(),
            orderDate: new Date()
              .toISOString()
              .slice(0, 19)
              .replace("T", " "),
            pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION || "work",
            customerName: shippingDoc.name || userDoc?.name || "Customer",
            customerLastName: "",
            address: shippingDoc.address,
            address2: shippingDoc.landmark || "",
            city: shippingDoc.city,
            pincode: String(shippingDoc.pincode),
            state: shippingDoc.state,
            country: shippingDoc.country || "India",
            email: userDoc?.email || "customer@example.com",
            phone: String(shippingDoc.mobile),
            items: shiprocketItems,
            paymentMethod: "Prepaid",
            subTotal: transaction.grandTotal,
            length: Number(process.env.SHIPROCKET_DEFAULT_LENGTH) || 10,
            breadth: Number(process.env.SHIPROCKET_DEFAULT_BREADTH) || 10,
            height: Number(process.env.SHIPROCKET_DEFAULT_HEIGHT) || 5,
            weight: Number(process.env.SHIPROCKET_DEFAULT_WEIGHT) || 0.5,
          },
          token
        );

        const shiprocketOrderId = shiprocketOrderRes.order_id;
        const shiprocketShipmentId = shiprocketOrderRes.shipment_id;

        const awbRes = await assignAWB(shiprocketShipmentId, token);
        const awbData = awbRes?.response?.data || {};
        const awbCode = awbData.awb_code || null;
        const courierName = awbData.courier_name || null;
        const courierCompanyId = awbData.courier_company_id || null;

        const pickupRes = await generatePickup(shiprocketShipmentId, token);
        const pickupScheduledDate =
          pickupRes?.response?.pickup_scheduled_date || null;

        await ProductTransaction.findByIdAndUpdate(transaction._id, {
          shiprocketOrderId,
          shiprocketShipmentId,
          awbCode,
          courierName,
          courierCompanyId,
          shippingStatus: awbCode ? "AWB_ASSIGNED" : "NEW",
          pickupScheduledDate: pickupScheduledDate
            ? new Date(pickupScheduledDate)
            : null,
          deliverStatus: "dispatched",
        });

        console.log("✅ Shiprocket success:", {
          transactionId: transaction._id,
          shiprocketOrderId,
          shiprocketShipmentId,
          awbCode,
          itemsCount: shiprocketItems.length,
        });
      }
    } catch (shipErr) {
      console.error(
        "❌ Shiprocket integration failed:",
        shipErr.response?.data || shipErr.message
      );
    }

    return res.status(200).json({ status: "ok" });
  } catch (error) {
    console.error("Error processing webhook:", error.message);
    return res.status(500).json({ status: "error", message: error.message });
  }
};


exports.handleManualOrderSuccess = async (req, res) => {
  const { orderId } = req.body;

  try {
    if (!orderId) {
      return res
        .status(400)
        .json({ status: "error", message: "Order ID is required" });
    }

    const existing = await ProductTransaction.findOne({ orderId }).select("_id");
    if (!existing) {
      return res.status(404).json({
        status: "error",
        message: "Product transaction not found for this orderId",
      });
    }

    const paymentId = `pay_test_${Date.now()}`;

    // 1) Atomic + idempotent: sirf pending/failed se success hoga, ek hi baar
    const transaction = await ProductTransaction.findOneAndUpdate(
      { _id: existing._id, paymentStatus: { $in: ["pending", "failed"] } },
      {
        $set: {
          paymentStatus: "success",
          transactionId: paymentId,
        },
      },
      { new: true }
    );

    if (!transaction) {
      return res
        .status(200)
        .json({ status: "duplicate", message: "Already processed" });
    }

    // 2) Stock reduction + cart clear
    await handlePaymentSuccess(transaction);

    // 3) Ledger: same productOrder doc update karo (naya doc nahi)
    const ledger = await Transaction.findOneAndUpdate(
      { productTransaction: transaction._id, type: "productOrder" },
      {
        $set: {
          status: "success",
          transactionId: paymentId,
          orderId: transaction.orderId,
          isSettled: false,
          userDescription: `Product order payment of ₹${transaction.grandTotal}`,
          astrologerDescription: transaction.astrologer
            ? "Product referral commission credited"
            : "",
        },
      },
      { new: true }
    ).lean();

    if (!ledger) {
      console.error("Manual product success: productOrder ledger missing", {
        productTransaction: transaction._id,
        orderId,
      });
    }

    // 4) Astrologer wallet credit (sirf lockedBalance)
    const astrologerCommissionAmount =
      Number(ledger?.astrologerCommissionAmount ?? transaction.referralAmount) ||
      0;

    if (transaction.astrologer && astrologerCommissionAmount > 0) {
      await Astrologer.updateOne(
        { _id: transaction.astrologer },
        { $inc: { "wallet.lockedBalance": astrologerCommissionAmount } }
      );
    }

    // 5) Shiprocket flow (alag try-catch)
    try {
      // already ship ho chuka ho toh dubara mat bhejo
      if (transaction.shiprocketShipmentId) {
        console.log(
          "Shiprocket already created for transaction:",
          transaction._id
        );
      } else {
        const [shippingDoc, userDoc] = await Promise.all([
          Shipping.findById(transaction.shipping).lean(),
          User.findById(transaction.user)
            .select("email name preferredLanguage")
            .lean(),
        ]);

        const lang = userDoc?.preferredLanguage || "en";

        if (!shippingDoc) {
          throw new Error("Shipping address not found for Shiprocket");
        }

        // Variant + Addons dono Shiprocket items me
        const shiprocketItems = [];

        for (const item of transaction.items) {
          const qty = Number(item.quantity) || 1;

          // ─── Variant line item ───
          const variantDoc = await ProductVariant.findById(item.productVariant)
            .select("sku name")
            .lean();

          const variantName =
            getLocalizedValue(variantDoc?.name, lang) || "Product";
          const variantSku = variantDoc?.sku
            ? String(variantDoc.sku)
            : `VAR-${item.productVariant}`;

          shiprocketItems.push({
            name: variantName,
            sku: variantSku,
            quantity: qty,
            price: Number(item.sellPrice) || 0,
          });

          // ─── Addon line items (agar hain) ───
          const addonEntries = Array.isArray(item.productAddons)
            ? item.productAddons
            : [];

          if (addonEntries.length > 0) {
            const addonIds = addonEntries
              .map((a) => a.addon)
              .filter(Boolean);

            const addonDocs = await ProductAddon.find({
              _id: { $in: addonIds },
            })
              .select("sku name")
              .lean();

            const addonMap = new Map(
              addonDocs.map((doc) => [String(doc._id), doc])
            );

            for (const addonEntry of addonEntries) {
              const addonId = String(addonEntry.addon);
              const addonDoc = addonMap.get(addonId);

              const addonName =
                getLocalizedValue(addonDoc?.name, lang) || "Addon";
              const addonSku = addonDoc?.sku
                ? String(addonDoc.sku)
                : `ADD-${addonId}`;

              // Order time ki price use karo (snapshot)
              const addonPrice = Number(addonEntry.price) || 0;

              // Addon har unit ke saath lagta hai → quantity = product qty
              shiprocketItems.push({
                name: addonName,
                sku: addonSku,
                quantity: qty,
                price: addonPrice,
              });
            }
          }
        }

        if (shiprocketItems.length === 0) {
          throw new Error("No items found to create Shiprocket order");
        }

        // Shiprocket token
        const token = await getShiprocketToken();

        // Create order on Shiprocket
        const shiprocketOrderRes = await createShiprocketOrder(
          {
            orderId: transaction._id.toString(),
            orderDate: new Date()
              .toISOString()
              .slice(0, 19)
              .replace("T", " "),
            pickupLocation: process.env.SHIPROCKET_PICKUP_LOCATION || "work",
            customerName: shippingDoc.name || userDoc?.name || "Customer",
            customerLastName: "",
            address: shippingDoc.address,
            address2: shippingDoc.landmark || "",
            city: shippingDoc.city,
            pincode: String(shippingDoc.pincode),
            state: shippingDoc.state,
            country: shippingDoc.country || "India",
            email: userDoc?.email || "customer@example.com",
            phone: String(shippingDoc.mobile),
            items: shiprocketItems,
            paymentMethod: "Prepaid",
            subTotal: transaction.grandTotal,
            length: Number(process.env.SHIPROCKET_DEFAULT_LENGTH) || 10,
            breadth: Number(process.env.SHIPROCKET_DEFAULT_BREADTH) || 10,
            height: Number(process.env.SHIPROCKET_DEFAULT_HEIGHT) || 5,
            weight: Number(process.env.SHIPROCKET_DEFAULT_WEIGHT) || 0.5,
          },
          token
        );

        const shiprocketOrderId = shiprocketOrderRes.order_id;
        const shiprocketShipmentId = shiprocketOrderRes.shipment_id;

        // Assign AWB
        const awbRes = await assignAWB(shiprocketShipmentId, token);
        const awbData = awbRes?.response?.data || {};
        const awbCode = awbData.awb_code || null;
        const courierName = awbData.courier_name || null;
        const courierCompanyId = awbData.courier_company_id || null;

        // Generate Pickup
        const pickupRes = await generatePickup(shiprocketShipmentId, token);
        const pickupScheduledDate =
          pickupRes?.response?.pickup_scheduled_date || null;

        // DB update
        await ProductTransaction.findByIdAndUpdate(transaction._id, {
          shiprocketOrderId,
          shiprocketShipmentId,
          awbCode,
          courierName,
          courierCompanyId,
          shippingStatus: awbCode ? "AWB_ASSIGNED" : "NEW",
          pickupScheduledDate: pickupScheduledDate
            ? new Date(pickupScheduledDate)
            : null,
          deliverStatus: "dispatched",
        });

        console.log("✅ Shiprocket success (manual):", {
          transactionId: transaction._id,
          shiprocketOrderId,
          shiprocketShipmentId,
          awbCode,
          itemsCount: shiprocketItems.length,
        });
      }
    } catch (shipErr) {
      // Payment already success hai — Shiprocket fail hone pe response mat todna
      console.error(
        "❌ Shiprocket integration failed (manual):",
        shipErr.response?.data || shipErr.message
      );
    }

    return res.status(200).json({
      status: "ok",
      message: "Transaction processed successfully",
      data: {
        orderId,
        paymentId,
        grandTotal: transaction.grandTotal,
        astrologerCredited: astrologerCommissionAmount,
        platformCommission: ledger?.platFormCommissionAmount || 0,
      },
    });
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
  const lang = req.user.preferredLanguage || "en";

  const transaction = await ProductTransaction.findById(req.params.id)
    .populate("user", "name email")
    .populate("shipping")
    .populate("items.product", "name thumbImage")
    .populate("items.productVariant", "name")
    .populate("items.productAddons.addon", "name description image");

  if (!transaction) return next(new AppError("Transaction not found", 404));

  // ─── NORMALIZE ALL MAP FIELDS ───
  const obj = transaction.toObject();

  // ─── Normalize User ───
  if (obj.user) {
    obj.user.name = getLocalizedValue(transaction.user?.name, lang) || "";
  }

  // ─── Normalize Items (product + productVariant + addons) ───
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


exports.trackOrder = catchAsync(async (req, res, next) => {
  const { id: orderId } = req.params;

  const order = await ProductTransaction.findById(orderId).select(
    "awbCode shiprocketShipmentId shippingStatus deliverStatus courierName estimatedDelivery"
  );

  if (!order) {
    return next(new AppError("Order not found", 404));
  }

  if (!order.awbCode && !order.shiprocketShipmentId) {
    return next(new AppError("Shipping not initiated yet", 400));
  }

  const token = await getShiprocketToken();
  let trackingData = null;
  let trackedBy = null;

  // Prefer AWB
  if (order.awbCode) {
    trackingData = await trackShipmentByAWB(order.awbCode, token);
    trackedBy = "awb";
  } else {
    trackingData = await trackShipmentById(order.shiprocketShipmentId, token);
    trackedBy = "shipment_id";
  }

  // Optional: latest status DB mein update
  const currentStatus =
    trackingData?.tracking_data?.shipment_track?.[0]?.current_status ||
    trackingData?.tracking_data?.shipment_status ||
    null;

  if (currentStatus) {
    await ProductTransaction.findByIdAndUpdate(orderId, {
      shippingStatus: currentStatus,
    });
  }

  res.status(200).json({
    status: true,
    message: "Tracking fetched successfully",
    trackedBy,
    orderMeta: {
      awbCode: order.awbCode,
      shiprocketShipmentId: order.shiprocketShipmentId,
      courierName: order.courierName,
      estimatedDelivery: order.estimatedDelivery,
      shippingStatus: currentStatus || order.shippingStatus,
      deliverStatus: order.deliverStatus,
    },
    data: trackingData,
  });
});


exports.shiprocketWebhook = async (req, res) => {
  try {
    // Optional security token check
    // const incomingToken = req.headers["x-api-key"];
    // if (incomingToken !== process.env.SHIPROCKET_WEBHOOK_TOKEN) {
    //   return res.status(401).json({ status: false, message: "Unauthorized" });
    // }

    const payload = req.body || {};

    const {
      awb,
      courier_name,
      current_status,
      current_status_id,
      shipment_status,
      shipment_status_id,
      current_timestamp,
      order_id, // aapka channel/order id (create order me jo order_id bheja tha)
      sr_order_id, // shiprocket order id
      awb_assigned_date,
      pickup_scheduled_date,
      etd,
      scans,
      is_return,
    } = payload;

    // Order identify: pehle AWB se, warna shiprocketOrderId / apna orderId se
    let order = null;

    if (awb) {
      order = await ProductTransaction.findOne({ awbCode: String(awb) });
    }

    if (!order && sr_order_id) {
      order = await ProductTransaction.findOne({
        shiprocketOrderId: Number(sr_order_id),
      });
    }

    if (!order && order_id) {
      // create order me agar order_id = ProductTransaction._id bheja tha
      order = await ProductTransaction.findById(order_id).catch(() => null);

      // ya aapne razorpay/orderId bheja ho toh:
      if (!order) {
        order = await ProductTransaction.findOne({ orderId: String(order_id) });
      }
    }

    if (!order) {
      console.log("Shiprocket webhook: order not found", {
        awb,
        sr_order_id,
        order_id,
      });
      // Shiprocket ko hamesha 200 do
      return res.status(200).json({ status: true, message: "Order not found" });
    }

    // Status mapping (optional but useful)
    const statusText = current_status || shipment_status || order.shippingStatus;

    // deliverStatus ko simple enum me map karo
    let deliverStatus = order.deliverStatus;
    const normalized = String(statusText || "").toUpperCase();

    if (
      normalized.includes("PICKED") ||
      normalized.includes("IN TRANSIT") ||
      normalized.includes("SHIPPED") ||
      normalized.includes("OUT FOR DELIVERY")
    ) {
      deliverStatus = "dispatched";
    }

    if (normalized.includes("DELIVERED")) {
      deliverStatus = "delivered";
    }

    if (
      normalized.includes("CANCEL") ||
      normalized.includes("RTO") ||
      normalized.includes("RETURN")
    ) {
      deliverStatus = "cancelled";
    }

    // MongoDB update
    const updateData = {
      shippingStatus: statusText || order.shippingStatus,
      deliverStatus,
    };

    if (awb) updateData.awbCode = String(awb);
    if (courier_name) updateData.courierName = courier_name;
    if (sr_order_id) updateData.shiprocketOrderId = Number(sr_order_id);
    if (etd) updateData.estimatedDelivery = new Date(etd);
    if (pickup_scheduled_date) {
      updateData.pickupScheduledDate = new Date(pickup_scheduled_date);
    }
    if (Array.isArray(scans)) {
      updateData.trackingHistory = scans;
    }

    await ProductTransaction.findByIdAndUpdate(order._id, updateData, {
      new: true,
    });

    console.log("Shiprocket webhook updated:", {
      orderId: order._id,
      awb,
      status: statusText,
      deliverStatus,
    });

    // IMPORTANT: always 200
    return res.status(200).json({ status: true, message: "Webhook processed" });
  } catch (error) {
    console.error("Shiprocket webhook error:", error.message);
    // phir bhi 200, warna Shiprocket retry karta rahega
    return res.status(200).json({ status: true, message: "Webhook received" });
  }
};


exports.cancelProductTransaction = catchAsync(async (req, res, next) => {
  const { id } = req.params; // ProductTransaction _id
  const userId = req.user._id;

  // 1. Validate ID
  if (!mongoose.isValidObjectId(id)) {
    return next(new AppError("Invalid order ID", 400));
  }

  // 2. Find order
  const transaction = await ProductTransaction.findById(id);

  if (!transaction) {
    return next(new AppError("Order not found", 404));
  }

  // 3. Ownership check
  if (transaction.user.toString() !== userId.toString()) {
    return next(new AppError("You are not authorized to cancel this order", 403));
  }

  // 4. Only allow cancel if payment is success
  if (transaction.paymentStatus !== "success") {
    return next(
      new AppError("Only orders with successful payment can be cancelled", 400)
    );
  }

  // 5. Already cancelled check
  if (transaction.deliverStatus === "cancelled") {
    return next(new AppError("Order is already cancelled", 400));
  }

  // 6. Optional: Don't allow cancel if already delivered
  if (transaction.deliverStatus === "delivered") {
    return next(new AppError("Delivered orders cannot be cancelled", 400));
  }

  // 7. Cancel on Shiprocket (if order exists there)
  if (transaction.shiprocketOrderId) {
    try {
      const token = await getShiprocketToken();

      await cancelShiprocketOrder(transaction.shiprocketOrderId, token);

      console.log(
        `✅ Shiprocket order cancelled: ${transaction.shiprocketOrderId}`
      );
    } catch (shipErr) {
      console.error(
        "❌ Shiprocket cancel failed:",
        shipErr.response?.data || shipErr.message
      );

      // Important: Shiprocket fail hone pe bhi local cancel allow karna hai ya nahi?
      // Agar strict chahiye toh yahan return next() kar do.
      // Abhi main allow kar raha hoon local cancel.
    }
  }

  // 8. Restore stock
  for (const item of transaction.items) {
    await ProductVariant.findByIdAndUpdate(item.productVariant, {
      $inc: { stock: item.quantity },
    });
  }

  // 9. Update local order status
  transaction.deliverStatus = "cancelled";
  transaction.shippingStatus = "CANCELLED";
  await transaction.save();

  // 10. Optional: Create a ledger entry for refund (agar chahiye)
  await Transaction.create({
    user: transaction.user,
    orderId: transaction.orderId,
    productTransaction: transaction._id,
    amount: transaction.grandTotal,
    type: "productOrder",
    entryType: "credit",
  });

  res.status(200).json({
    status: true,
    message: "Order cancelled successfully",
    data: {
      orderId: transaction._id,
      deliverStatus: transaction.deliverStatus,
      shippingStatus: transaction.shippingStatus,
    },
  });
});


/*
{
  "awb": "19041424751540",
  "courier_name": "Delhivery Surface",
  "current_status": "IN TRANSIT",
  "current_status_id": 20,
  "shipment_status": "IN TRANSIT",
  "shipment_status_id": 18,
  "current_timestamp": "23 05 2023 11:43:52",
  "order_id": "1373900_150876814",          // aapka order id (jo aapne create kiya tha)
  "sr_order_id": 348456385,                 // Shiprocket ka internal order id
  "awb_assigned_date": "2023-05-19 11:59:16",
  "pickup_scheduled_date": "2023-05-19 11:59:17",
  "etd": "2023-05-23 15:40:19",
  "scans": [
    {
      "date": "2023-05-19 11:59:16",
      "status": "X-UCI",
      "activity": "Manifested - Manifest uploaded",
      "location": "Chomu_SamodRd_D (Rajasthan)",
      "sr-status": "5",
      "sr-status-label": "MANIFEST GENERATED"
    },
    {
      "date": "2023-05-19 15:32:17",
      "status": "X-PPOM",
      "activity": "In Transit - Shipment picked up",
      "location": "Chomu_SamodRd_D (Rajasthan)",
      "sr-status": "42",
      "sr-status-label": "PICKED UP"
    }
  ],
  "is_return": 0,
  "channel_id": 3422553,
  "pod_status": "OTP Based Delivery",
  "pod": "Not Available",
  "qc_image": "",
  "qc_failure_reason": ""
}
*/