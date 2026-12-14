const mongoose = require("mongoose");

const productAddonSchema = new mongoose.Schema(
  {
    // ─── Translatable fields ───
    name: {
      type: Map,
      of: String,
      default: () => new Map(),
    },

    // Short line, e.g. "Handcrafted sacred silk pouch with embroidered Om"
    description: {
      type: Map,
      of: String,
      default: () => new Map(),
    },

    // ─── Media ───
    image: {
      type: String,
      required: true,
    },

    // ─── Pricing ───
    price: {
      type: Number,
      required: true,
      min: 0,
    },

    // ─── SKU ───
    sku: {
      type: String,
      unique: true,
      sparse: true, // allows multiple nulls during generation
      trim: true,
      uppercase: true,
    },

    status: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

// ─── Auto-generate / update SKU ───
function generateSKU() {
  // Example format: ADD-XXXXXXXX (8 random alphanumeric chars)
  const randomPart = Math.random().toString(36).substring(2, 10).toUpperCase();
  return `ADD-${randomPart}`;
}

// Pre-save hook → works for both create & update (when using .save())
productAddonSchema.pre("save", async function (next) {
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
productAddonSchema.set("toJSON", { virtuals: true });
productAddonSchema.set("toObject", { virtuals: true });

const ProductAddon = mongoose.model("ProductAddon", productAddonSchema);
module.exports = ProductAddon;