const mongoose = require("mongoose");

const productSchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  benefits: {
    type: Map,
    of: [String],           // Changed to Array (as per image: Spiritual Benefits)
    default: () => new Map(),
  },

  // New: Better structure for Specifications (Key-Value)
 specification: {
  type: Map,
  of: {
    type: Map,
    of: String,
  },
  default: () => new Map(),
},

  // Alternative (More Structured) - Recommended for future
  // specifications: {
  //   origin: { type: Map, of: String, default: () => new Map() },
  //   weight: { type: Map, of: String, default: () => new Map() },
  //   dimensions: { type: Map, of: String, default: () => new Map() },
  //   chakra: { type: Map, of: [String], default: () => new Map() },
  // },

  gst: {
    type: Number,
    default: 18,
  },
  shippingCharge: {
    type: Number,
    default: 0,
  },
  bagCharge: {
    type: Number,
    default: 0,
  },

  description: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  thumbImage: {
    type: String,
    required: true,
  },

  image: [String],

  productVariant: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductVariant",
    },
  ],

  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Category",
    required: true,
  },

  subCategory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "SubCategory",
    required: true,
  },

  productAddons: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ProductAddon",
    },
  ],

  priority: {
    type: Number,
    default: 1,
  },

  status: {
    type: Boolean,
    default: true,
  },

  isFeatured: {
    type: Boolean,
    default: false,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Product = mongoose.model("Product", productSchema);
module.exports = Product;