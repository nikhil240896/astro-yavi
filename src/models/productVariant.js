const mongoose = require("mongoose");

const productVariantSchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  description: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  // ─── SKU ───
  sku: {
    type: String,
    unique: true,
    sparse: true, // allows multiple nulls during generation
    trim: true,
    uppercase: true,
  },

  price: {
    type: Number,
    default: 0,
  },
  sellPrice: {
    type: Number,
    default: 0,
  },
  internationalPrice: {
    type: Number,
    default: 0,
  },
  internationalSellPrice: {
    type: Number,
    default: 0,
  },

  // ─── Inventory Management ───
  stock: {
    type: Number,
    default: 0,
    min: 0,
  },

  lowStockThreshold: {
    type: Number,
    default: 5,
  },

  isAvailable: {
    type: Boolean,
    default: true,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// ─── Auto-generate / update SKU ───
function generateSKU() {
  // Example format: VAR-XXXXXXXX (8 random alphanumeric chars)
  const randomPart = Math.random().toString(36).substring(2, 10).toUpperCase();
  return `VAR-${randomPart}`;
}

// Pre-save hook → works for both create & update (when using .save())
productVariantSchema.pre("save", async function (next) {
  // Only generate if sku is missing or empty
  if (!this.sku) {
    let sku;
    let isUnique = false;

    // Keep generating until we get a unique one
    while (!isUnique) {
      sku = generateSKU();
      const existing = await this.constructor.findOne({ sku });
      if (!existing) {
        isUnique = true;
      }
    }
    this.sku = sku;
  }
  next();
});

// Ensure virtuals are included when converting to JSON
productVariantSchema.set("toJSON", { virtuals: true });
productVariantSchema.set("toObject", { virtuals: true });

const ProductVariant = mongoose.model("ProductVariant", productVariantSchema);
module.exports = ProductVariant;