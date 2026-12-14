const mongoose = require("mongoose");

const bankRequestSchema = new mongoose.Schema({
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  bankName: String,
  ifscCode: String,
  accountNumber: String,
  accountHolderName: String,

  bankPassbookImage: { type: String, default: "" },
  status: {
    type: String,
    enum: ["pending", "approved", "rejected"],
    default: "pending",
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const BankRequest = mongoose.model("BankRequest", bankRequestSchema);
module.exports = BankRequest;
