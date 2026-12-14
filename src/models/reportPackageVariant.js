const mongoose = require("mongoose");

const reportPackageVariantSchema = new mongoose.Schema({
  reportPackage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ReportPackage",
    required: true,
  },

  // "Default" ya "5 Year" / "10 Year" / "15 Year"
  variantName: { type: Map, of: String, default: () => new Map() },

  // Divine API ko bhejne wala duration param, e.g. "5", "10", "15"
  // duration: { type: Map, of: String, default: () => new Map() },

  pages: { type: String, default: "10" },

  url: { type: String, required: true }, // sample/demo pdf url

  price: { type: Number, required: true },
  sellPrice: { type: Number, required: true },

  // baaki sab reports mein sirf ek variant hoga -> wahi default
  isDefault: { type: Boolean, default: true },

  status: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
});

reportPackageVariantSchema.index({ reportPackage: 1 });

const ReportPackageVariant = mongoose.model("ReportPackageVariant", reportPackageVariantSchema);
module.exports = ReportPackageVariant;