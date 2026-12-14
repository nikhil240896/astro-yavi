const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema({
  amount: {
    type: Number, // INR
    required: true,
  },
  gstAmount: {
    type: Number,
    default: 0,
  },
  internationalAmount: {
    type: Number,
    default: 0,
  },
  internationalGstAmount: {
    type: Number,
    default: 0,
  },
  currency: {
    type: String,
    enum: ["INR", "USD"],
    default: "INR",
  },

  orderId: {
    type: String,
    default: "",
  },
  transactionId: {
    type: String,
    default: "",
  },

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
  },
  bot: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Bot",
  },
  chatSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSession",
  },
  chatSessionForWhatsapp: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSessionForWhatsapp",
  },
  virtualTemple: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "VirtualTemple",
  },

  // ─── Coupon (wallet recharge ke time apply hua coupon) ───
  coupon: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Coupon",
  },
  couponBonusAmount: {
    type: Number,
    default: 0,
  },

  // ─── Pooja link ───
  poojaTransaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PoojaTransaction",
  },
  pooja: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Pooja",
  },

  // ─── Product order link ───
  productTransaction: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ProductTransaction",
  },

  description: { type: String, default: "" },
  userDescription: { type: String, default: "" },
  astrolgerDescription: { type: String, default: "" },
  astroDescription: { type: String, default: "" },

  status: {
    type: String,
    enum: ["pending", "success", "failed"],
    default: "pending",
  },

  invoice: {
    type: String,
    default: "",
  },

  type: {
    type: String,
    enum: [
      // existing
      "walletRecharge",
      "chat",
      "video",
      "voice",
      "debt",
      "giftCard",
      "whatsapp",
      "templeGiftCard",
      "botChat",
      "botVoice",

      // ─── Pooja ───
      "poojaBooking", // user wallet se cut + lock
      "poojaRefund", // locked → balance (user credit)
      "poojaCancelCharge", // cancel pe user se jo charge kata
      "poojaCancelChargeEarning", // cancel charge me se astro ko mila
      "poojaEarning", // pooja complete → astro wallet credit

      // ─── Product ───
      "productOrder",

      // ─── report ───
      "reportPurchase",
    ],
    required: true,
  },

  // Wallet direction helper (reporting ke liye)
  // debit  = user/astro balance kam
  // credit = user/astro balance badha
  entryType: {
    type: String,
    enum: ["debit", "credit"],
    default: "debit",
  },

  tdsAmount: {
    type: Number,
    default: 0,
  },
  commission: {
    type: Number,
    default: 0,
  },
  platFormCommissionPercent: {
    type: Number,
    default: 0,
  },
  astrologerCommissionPercent: {
    type: Number,
    default: 0,
  },
  commissionAmount: {
    type: Number,
    default: 0,
  },
  platFormCommissionAmount: {
    type: Number,
    default: 0,
  },
  astrologerCommissionAmount: {
    type: Number,
    default: 0,
  },

  // Cancel charge breakdown (optional, pooja cancel pe useful)
  cancelChargeAmount: {
    type: Number,
    default: 0,
  },
  refundAmount: {
    type: Number,
    default: 0,
  },

  duration: { type: Number, default: 0 }, // sec
  isSettled: { type: Boolean, default: false },

  consultationBooking: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ConsultationBooking",
  },

  consultMode: String,
  userTransactionType: String, // chat/video/voice
  astrologerTransactionType: String, // chat/video/voice
  astrologerDescription: String, // chat/video/voice

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

transactionSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

transactionSchema.set("toJSON", { virtuals: true });
transactionSchema.set("toObject", { virtuals: true });

transactionSchema.index({ user: 1, createdAt: -1 });
transactionSchema.index({ astrologer: 1, createdAt: -1 });
transactionSchema.index({ poojaTransaction: 1 });
transactionSchema.index({ type: 1, status: 1 });

const Transaction = mongoose.model("Transaction", transactionSchema);
module.exports = Transaction;
