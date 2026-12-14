const mongoose = require("mongoose");

const reportSubTypeSchema = new mongoose.Schema({
  reportPackage: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ReportPackage",
    required: true,
  },

  // User ko dikhne wala naam, e.g. "Career Report"
  title: { type: Map, of: String, default: () => new Map() },
  description: { type: Map, of: String, default: () => new Map() },

  // Divine API ko jaane wala slug, e.g. "vedic-career-report"
  reportType: { type: String, required: true, trim: true },

  status: { type: Boolean, default: true },
  priority: { type: Number, default: 1 },
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("ReportSubType", reportSubTypeSchema);