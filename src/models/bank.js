const mongoose = require("mongoose");

const bankSchema = new mongoose.Schema(
  {
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Astrologer",
      required: true,
    },

    accountHolderName: {
      type: String,
      required: true,
    },

    accountNumber: {
      type: String,
      required: true,
    },

    ifscCode: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
    },

    vpa: {
      type: String,
      default: null,
    },

    verificationType: {
      type: String, // e.g. "bank_account"
      default: "bank_account",
    },

    isVerified: {
      type: Boolean,
      default: false,
    },

    verificationReferenceId: {
      type: String,
    },

    indiconnectVerificationId: {
      type: String,
    },

    status: {
      type: Boolean,
      default: true, // active/current bank account
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

const Bank = mongoose.model("Bank", bankSchema);
module.exports = Bank;