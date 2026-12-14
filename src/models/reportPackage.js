const mongoose = require("mongoose");

const reportPackageSchema = new mongoose.Schema({
  category: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ReportCategory",
    required: true,
  },

  title: { type: Map, of: String, default: () => new Map() },
  shortTitle: { type: Map, of: String, default: () => new Map() },
  thumbImage: { type: String, required: true },
  description: { type: Map, of: String, default: () => new Map() },
  benefits: [String],

  // Divine API ka identifier - jis se pata chale ye kaunsa report hai
  // e.g. "kundali_sampoorna", "kundali_ananta", "kundali_prakash",
  // "match_making", "govt_job_report", "foreign_travel_settlement",
  // "vedic_yearly_prediction", "natal_report", "natal_couple_report",
  // "prediction_report", "numerology_report", "vedic_numerology_v2", "western_v2"
  reportType: { type: String, required: true },

  // true sirf "Vedic Yearly Prediction" ke liye (kyunki uske 3 duration variants hain)
  hasVariants: { type: Boolean, default: false },
  hasSubTypes: { type: Boolean, default: false },
  personCount: { type: Number, enum: [1, 2], default: 1 },

  status: { type: Boolean, default: true },
  priority: { type: Number, default: 1 },
  isPopular: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
});

reportPackageSchema.virtual("variants", {
  ref: "ReportPackageVariant",
  localField: "_id",
  foreignField: "reportPackage",
});

reportPackageSchema.virtual("subTypes", {
  ref: "ReportSubType",
  localField: "_id",
  foreignField: "reportPackage",
});

reportPackageSchema.set("toJSON", { virtuals: true });
reportPackageSchema.set("toObject", { virtuals: true });

const ReportPackage = mongoose.model("ReportPackage", reportPackageSchema);
module.exports = ReportPackage;