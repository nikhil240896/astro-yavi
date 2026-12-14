const mongoose = require("mongoose");

const payoutBatchSchema = new mongoose.Schema(
  {
    batchId: { type: String, required: true, unique: true }, // e.g. BATCH-20260722-01

    requests: [
      { type: mongoose.Schema.Types.ObjectId, ref: "WithdrawalRequest" },
    ],

    totalRequests: { type: Number, default: 0 },
    totalGross: { type: Number, default: 0 },
    totalGst: { type: Number, default: 0 },
    totalTds: { type: Number, default: 0 },
    totalNet: { type: Number, default: 0 },

    status: {
      type: String,
      enum: ["exported", "awaiting_import", "imported"],
      default: "exported",
    },

    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },
    exportFileUrl: { type: String, default: "" }, // excel sent to bank portal
    importFileUrl: { type: String, default: "" }, // bank's confirmation excel

    generatedAt: { type: Date, default: Date.now },
    importedAt: Date,
    // PayoutBatch schema me add karo
    reconStatus: {
      type: String,
      enum: ["pending", "closed"],
      default: "pending",
    },
    reconClosedAt: Date,
    reconRemark: { type: String, default: "" },
  },
  { timestamps: true },
);

const PayoutBatch = mongoose.model("PayoutBatch", payoutBatchSchema);
module.exports = PayoutBatch;
