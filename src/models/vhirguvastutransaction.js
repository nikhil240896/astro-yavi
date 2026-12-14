const mongoose = require("mongoose");

const vhirguVastuTransactionSchema = new mongoose.Schema({
  transactionId: {
    type: String,
    default: "",
  },
  orderId: {
    type: String,
    default: "",
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  vhirguVastu: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "VhirguVastu",
    required: true,
  },
  PaymentMethod: {
    type: String,
    enum: ["online", "cod"],
    default: "cod",
    required: true,
  },
  quantity: {
    type: Number,
    default: 1,
  },
  price: {
    type: Number,
    required: true,
  },
  totalAmount: {
    type: Number,
    required: true,
  },
  gstAmount: {
    type: Number,
    default: 0,
  },
  
  grandTotal: {
    type: Number,
    required: true,
  },
  referralCode: {
    type: String,
    default: "",
  },
 
  paymentStatus: {
    type: String,
    enum: ["pending", "success", "failed"],
    default: "pending",
  },
  isSettled: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const VhirguVastuTransaction = mongoose.model(
  "VhirguVastuTransaction",
  vhirguVastuTransactionSchema
);
module.exports = VhirguVastuTransaction;