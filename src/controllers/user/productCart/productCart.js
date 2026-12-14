const mongoose = require("mongoose");
const Cart = require("../../../models/productCart");
const Product = require("../../../models/product");
const ProductVariant = require("../../../models/productVariant"); // path check kar lena
const ProductAddon = require("../../../models/productAddon");
const getName = require("../../../utils/getName");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

const round = (num) => Math.round(num * 100) / 100;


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

// Same product + same variant + same addons set = same cart line.
// Addon order matter nahi karta, isliye sort karke key banate hain.
const addonKey = (ids = []) =>
  [...ids].map((id) => id.toString()).sort().join(",");

const findCartItemIndex = (cart, productId, variantId, addonIds) => {
  const key = addonKey(addonIds);
  return cart.items.findIndex(
    (item) =>
      item.product.toString() === productId &&
      item.productVariant.toString() === variantId &&
      addonKey(item.productAddons) === key
  );
};

/*
{
  "productId": "665f1c2a9b1e8a0012a3b001",
  "variantId": "665f1c2a9b1e8a0012a3b101",
  "quantity": 3,
  "productAddons": ["665f1c2a9b1e8a0012a3b201", "665f1c2a9b1e8a0012a3b202"]
}
*/

// ====================== ADD TO CART ======================
exports.addToCart = catchAsync(async (req, res, next) => {
  const { productId, variantId, quantity = 1, productAddons } = req.body;
  const userId = req.user._id;
  const qty = Number(quantity);

  if (!productId || !variantId) {
    return next(new AppError("Product ID and Variant ID are required", 400));
  }

  if (!qty || qty < 1) {
    return next(new AppError("Quantity must be at least 1", 400));
  }

  // 0. Parse addons (array / JSON string / comma separated sab chalega)
  const addonIds = parseIdArray(productAddons, "productAddons");

  // 1. Fetch variant
  const variant = await ProductVariant.findById(variantId);
  if (!variant) {
    return next(new AppError("Product variant not found", 404));
  }

  // 2. Check if variant is available for sale
  if (!variant.isAvailable) {
    return next(new AppError("This variant is currently unavailable", 400));
  }

  // 3. Validate addons (product ke hi hone chahiye + active hone chahiye)
  if (addonIds.length) {
    const product = await Product.findById(productId).select("productAddons");
    if (!product) {
      return next(new AppError("Product not found", 404));
    }

    const allowed = new Set(
      (product.productAddons || []).map((id) => id.toString())
    );
    const notAllowed = addonIds.find((id) => !allowed.has(id));
    if (notAllowed) {
      return next(
        new AppError("One or more addons do not belong to this product", 400)
      );
    }

    const activeCount = await ProductAddon.countDocuments({
      _id: { $in: addonIds },
      status: true,
    });
    if (activeCount !== addonIds.length) {
      return next(new AppError("One or more addons are unavailable", 400));
    }
  }

  // 4. Find or create cart
  let cart = await Cart.findOne({ user: userId });
  if (!cart) {
    cart = await Cart.create({ user: userId, items: [] });
  }

  // 5. Check existing quantity in cart (same product + variant + addons)
  const existingIndex = findCartItemIndex(cart, productId, variantId, addonIds);

  // Stock variant level pe hai, isliye same variant ki saari lines ki qty jodni hai
  const sameVariantQty = cart.items
    .filter(
      (item) =>
        item.product.toString() === productId &&
        item.productVariant.toString() === variantId
    )
    .reduce((sum, item) => sum + item.quantity, 0);

  const totalRequiredQty = sameVariantQty + qty;

  // 6. Soft stock check (Amazon style)
  if (variant.stock < totalRequiredQty) {
    return next(
      new AppError(`Only ${variant.stock} item(s) available in stock`, 400)
    );
  }

  // 7. Update cart
  if (existingIndex > -1) {
    cart.items[existingIndex].quantity += qty;
  } else {
    cart.items.push({
      product: productId,
      productVariant: variantId,
      quantity: qty,
      productAddons: addonIds,
    });
  }

  await cart.save();

  res.status(200).json({
    status: true,
    message: "Product added to cart successfully",
    data: cart,
  });
});

// ====================== UPDATE QUANTITY ======================
exports.updateCartQuantity = catchAsync(async (req, res, next) => {
  const { productId, variantId, quantity, productAddons } = req.body;
  const userId = req.user._id;
  const newQty = Number(quantity);

  if (!productId || !variantId || quantity === undefined) {
    return next(
      new AppError("Product ID, Variant ID and Quantity are required", 400)
    );
  }

  if (!newQty || newQty < 1) {
    return next(new AppError("Quantity must be at least 1", 400));
  }

  const addonIds = parseIdArray(productAddons, "productAddons");

  const cart = await Cart.findOne({ user: userId });
  if (!cart) return next(new AppError("Cart not found", 404));

  const itemIndex = findCartItemIndex(cart, productId, variantId, addonIds);

  if (itemIndex === -1) {
    return next(new AppError("Item not found in cart", 404));
  }

  // Fetch variant for stock check
  const variant = await ProductVariant.findById(variantId);
  if (!variant) {
    return next(new AppError("Product variant not found", 404));
  }

  if (!variant.isAvailable) {
    return next(new AppError("This variant is currently unavailable", 400));
  }

  // Same variant ki baaki lines (different addons) ki qty + nayi qty
  const otherLinesQty = cart.items
    .filter(
      (item, idx) =>
        idx !== itemIndex &&
        item.product.toString() === productId &&
        item.productVariant.toString() === variantId
    )
    .reduce((sum, item) => sum + item.quantity, 0);

  // Soft stock check
  if (variant.stock < otherLinesQty + newQty) {
    return next(
      new AppError(`Only ${variant.stock} item(s) available in stock`, 400)
    );
  }

  // Update quantity
  cart.items[itemIndex].quantity = newQty;
  await cart.save();

  res.status(200).json({
    status: true,
    message: "Cart quantity updated successfully",
    data: cart,
  });
});

// ====================== REMOVE SINGLE ITEM ======================
exports.removeFromCart = catchAsync(async (req, res, next) => {
  const { productId, variantId } = req.body;
  const userId = req.user._id;

  if (!productId || !variantId) {
    return next(new AppError("Product ID and Variant ID are required", 400));
  }

  const cart = await Cart.findOne({ user: userId });
  if (!cart) return next(new AppError("Cart not found", 404));

  const initialLength = cart.items.length;

  cart.items = cart.items.filter(
    (item) =>
      !(
        item.product.toString() === productId &&
        item.productVariant.toString() === variantId
      )
  );

  if (cart.items.length === initialLength) {
    return next(new AppError("Item not found in cart", 404));
  }

  await cart.save();

  res.status(200).json({
    status: true,
    message: "Item removed from cart successfully",
    data: cart,
  });
});

// ====================== CLEAR ENTIRE CART ======================
exports.clearCart = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  const cart = await Cart.findOne({ user: userId });
  if (!cart || cart.items.length === 0) {
    return res.status(200).json({
      status: true,
      message: "Cart is already empty",
    });
  }

  cart.items = [];
  await cart.save();

  res.status(200).json({
    status: true,
    message: "Cart cleared successfully",
    data: cart,
  });
});

// ====================== GET CART ======================
exports.getCart = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const lang = req.user.preferredLanguage || "en";

  const cart = await Cart.findOne({ user: userId })
    .populate("items.product", "name thumbImage gst shippingCharge bagCharge")
    .populate(
      "items.productVariant",
      "name price sellPrice stock lowStockThreshold isAvailable"
    )
    .populate("items.productAddons", "name description image price status");

  if (!cart || cart.items.length === 0) {
    return res.status(200).json({
      status: true,
      message: "Cart is empty",
      data: { items: [], totalAmount: 0, totalGst: 0 },
    });
  }

  let totalAmount = 0;
  let totalGst = 0;

  const updatedItems = cart.items.map((item) => {
    const product = item.product;
    const variant = item.productVariant;
    const addons = item.productAddons || [];

    const sellPrice = variant?.sellPrice || 0;
    const quantity = item.quantity;

    // Addons: sirf active addons ka price lagega (har unit ke saath)
    const addonsPricePerUnit = addons
      .filter((a) => a.status)
      .reduce((sum, a) => sum + (a.price || 0), 0);

    const variantTotal = sellPrice * quantity;
    const addonsTotal = addonsPricePerUnit * quantity;
    const baseTotal = variantTotal + addonsTotal;

    // GST sirf variant amount pe (addons pe nahi) - order controller jaisa
    const gstAmount = (variantTotal * (product?.gst || 0)) / 100;
    const shipping = product?.shippingCharge || 0;
    const bag = product?.bagCharge || 0;
    const totalItemPrice = baseTotal + gstAmount + shipping + bag;

    totalAmount += totalItemPrice;
    totalGst += gstAmount;

    // Frontend ke liye useful flags
    const availableStock = variant?.stock || 0;
    const isOutOfStock = availableStock <= 0 || !variant?.isAvailable;
    const isQuantityAvailable = availableStock >= quantity;

    // Har addon ka full data (language ke hisaab se)
    const addonList = addons.map((a) => ({
      _id: a._id,
      name: getName(a.name, lang),
      description: getName(a.description, lang),
      image: a.image,
      price: a.price,
      isAvailable: a.status,
    }));

    return {
      product: {
        _id: product?._id,
        name: getName(product?.name, lang),
        thumbImage: product?.thumbImage,
        gst: product?.gst,
        shippingCharge: shipping,
        bagCharge: bag,
      },

      productVariant: {
        _id: variant?._id,
        name: getName(variant?.name, lang),
        price: variant?.price,
        sellPrice: variant?.sellPrice,
        stock: availableStock,
        isAvailable: variant?.isAvailable,
      },

      productAddons: addonList,

      quantity,
      sellPrice: round(sellPrice),
      variantTotal: round(variantTotal),
      addonsPricePerUnit: round(addonsPricePerUnit),
      addonsTotal: round(addonsTotal),
      baseTotal: round(baseTotal),
      gstAmount: round(gstAmount),
      shippingCharge: shipping,
      bagCharge: bag,
      totalItemPrice: round(totalItemPrice),

      // Frontend helpers
      isOutOfStock,
      isQuantityAvailable,
    };
  });

  res.status(200).json({
    status: true,
    message: "Cart fetched successfully",
    data: {
      items: updatedItems,
      totalAmount: round(totalAmount),
      totalGst: round(totalGst),
    },
  });
});