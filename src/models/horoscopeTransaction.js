const mongoose = require("mongoose");

const horoscopeTransactionSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    horoscopePlan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "HoroscopePlan",
      required: true,
    },

    orderId: {
      type: String,
    },

    transactionId: {
      type: String,
    },

    amount: {
      type: Number,
      required: true,
    },

    gstAmount: {
      type: Number,
      default: 0,
    },

    currency: {
      type: String,
      default: "INR",
    },

    status: {
      type: String,
      enum: ["pending", "success", "failed"],
      default: "pending",
    },

    expiryDate: {
      type: Date,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  }
);

const HoroscopeTransaction = mongoose.model(
  "HoroscopeTransaction",
  horoscopeTransactionSchema
);

module.exports = HoroscopeTransaction;