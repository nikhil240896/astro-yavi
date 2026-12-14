const mongoose = require("mongoose");
const taxTransactionSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  type: {
    type: String,
    enum: ["walletRecharge", "product", "pooja"],
  },
  amount: {
    type: Number,
    default: 0,
  },
  gstAmount: {
    type: Number,
    default: 0,
  },
  orderId:String,
  transactionId:String,
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const TaxTransaction = mongoose.model("TaxTransaction", taxTransactionSchema);
module.exports = TaxTransaction;