const mongoose = require("mongoose");

const reportCategorySchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
    enum: [
      "vedic_reports",
      "natal_report",
      "natal_couple_report",
      "prediction_report",
      "numerology_report",
      "vedic_numerology_v2",
      "western_reports_v2",
      "test"
    ],
  },
  title: { type: Map, of: String, default: () => new Map() },
  shortTitle: { type: Map, of: String, default: () => new Map() },
  // thumbImage: { type: String, required: true },
  description: { type: Map, of: String, default: () => new Map() },

  // Vedic Reports = true (has subtypes), baaki sab false
  hasSubtypes: { type: Boolean, default: false },

  status: { type: Boolean, default: true },
  priority: { type: Number, default: 1 },
  createdAt: { type: Date, default: Date.now },
});

reportCategorySchema.virtual("packages", {
  ref: "ReportPackage",
  localField: "_id",
  foreignField: "category",
});

reportCategorySchema.set("toJSON", { virtuals: true });
reportCategorySchema.set("toObject", { virtuals: true });

const ReportCategory = mongoose.model("ReportCategory", reportCategorySchema);
module.exports = ReportCategory;