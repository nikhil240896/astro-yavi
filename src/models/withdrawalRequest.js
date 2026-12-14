const mongoose = require("mongoose");

const withdrawalRequestSchema = new mongoose.Schema(
  {
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Astrologer",
      required: true,
      index: true,
    },
    requestId: {
      type: String,
      unique: true,
      sparse: true, // purane docs bina requestId ke bhi allow
      index: true,
    },

    // ─── Amount (INR, snapshot at the time of request) ───
    // NOTE: Both GST and TDS are already deducted per-earning at credit
    // time (see sendGiftCard / endChatSessionLogic — GST first on the
    // astrologer's commissioned share, then TDS on the post-GST amount;
    // lockedBalance holds the resulting NET amount). So there is nothing
    // further to deduct here: netPayable is always equal to grossAmount.
    grossAmount: { type: Number, required: true }, // amount requested from lockedBalance
    netPayable: { type: Number, required: true },
    gstAmount: { type: Number, required: true, default: 0 },
    tdsAmount: { type: Number, required: true, default: 0 },

    // ─── Bank details snapshot (astrologer may edit bank details later — this stays fixed) ───
    bankDetails: {
      bankName: String,
      accountNumber: String,
      ifscCode: String,
      accountHolderName: String,
    },

    // ─── Lifecycle (matches the Ops/Accounts console prototypes) ───
    status: {
      type: String,
      enum: [
        "requested", // submitted by astrologer, not yet in a batch
        "in_batch", // included in an export batch (excel sent to bank portal)
        "awaiting_import", // bank portal has processed, waiting for confirmation import
        "paid", // import confirmed transfer, UTR captured
        "failed", // bank rejected, net amount auto-reverted to astrologer credit balance
        "rejected", // rejected by ops before batching (e.g. bad bank details)
      ],
      default: "requested",
      index: true,
    },

    batch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PayoutBatch",
      default: null,
    },

    utr: { type: String, default: "" },
    failureReason: { type: String, default: "" },
    rejectionReason: { type: String, default: "" },
    remark: { type: String, default: "" },

    requestedAt: { type: Date, default: Date.now },
    batchedAt: Date,
    paidAt: Date,
    failedAt: Date,

    // ─── TDS certificate tracking (Accounts console → Form 16A) ───
    form16aStatus: {
      type: String,
      enum: ["not_generated", "draft", "issued"],
      default: "not_generated",
    },
  },
  { timestamps: true },
);

withdrawalRequestSchema.index({ astrologer: 1, createdAt: -1 });

const WithdrawalRequest = mongoose.model(
  "WithdrawalRequest",
  withdrawalRequestSchema,
);
module.exports = WithdrawalRequest;
