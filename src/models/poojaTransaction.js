const mongoose = require("mongoose");

const timelineSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    by: {
      type: String,
      enum: ["user", "astrologer", "admin", "system"],
    },
    byId: { type: mongoose.Schema.Types.ObjectId },
    note: { type: String, default: "" },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const poojaTransactionSchema = new mongoose.Schema({
  transactionId: { type: String, default: "" },
  orderId: { type: String, default: "" },

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  pooja: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Pooja",
    required: true,
  },
  poojaCustomization: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PoojaCustomization",
    },
  ],
  poojaType: {
    type: String,
    enum: ["online", "offline", "group"],
    default: "online",
  },
  poojaRequestForm: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PoojaRequestForm",
    required: true,
  },
  city: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "City",
  },
  address : { type: String, default: "" },

  PaymentMethod: {
    type: String,
    enum: ["wallet", "online"],
    default: "online",
  },

  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  previousAstrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
  },

  // ─── Flow status ───
  poojaStatus: {
    type: String,
    enum: [
      "confirmation_pending",
      "confirmed",
      "booked",
      "ongoing",
      "completed",
      "cancelled",
    ],
    default: "confirmation_pending",
  },

  pendingActionType: {
    type: String,
    enum: ["", "reschedule", "reassign", "reject_request"],
    default: "",
  },

  // Money
  amount: { type: Number, required: true },
  gstAmount: { type: Number, default: 0 },
  totalAmount: { type: Number, default: 0 },
  cancelCharge: { type: Number, default: 0 },
  refundAmount: { type: Number, default: 0 },

  // Schedule
  poojaDate: { type: Date },
  startTime: { type: String },
  endTime: { type: String },
  ratingCount: { type: Number, default: 0 },
  ratingAverage: { type: Number, default: 0 },

  // Proposed change
  proposedPoojaDate: { type: Date },
  proposedStartTime: { type: String },
  proposedEndTime: { type: String },
  proposedAstrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
  },
  proposedBy: {
    type: String,
    enum: ["", "astrologer", "admin"],
    default: "",
  },
  proposedNote: { type: String, default: "" },

  rejectReason: { type: String, default: "" },
  cancelReason: { type: String, default: "" },
  cancelBy: {
    type: String,
    enum: ["", "user", "astrologer", "admin", "system"],
    default: "",
  },

  isSettled: { type: Boolean, default: false },

  status: {
    type: String,
    enum: ["pending", "success", "failed", "refunded"],
    default: "pending",
  },

  // ──────────────────────────────────────────────
  // ─── LIVE SESSION (Agora) — NEW FIELDS ───
  // ──────────────────────────────────────────────
  liveChannelName: { type: String, default: "" },
  liveAstroUid: { type: Number, default: 0 },
  liveUserUid: { type: Number, default: 0 },
  liveAstroToken: { type: String, default: "" },
  liveUserToken: { type: String, default: "" },
  liveSessionStartedAt: { type: Date },
  liveSessionEndedAt: { type: Date },
  liveEndedBy: {
    type: String,
    enum: ["", "user", "astrologer", "admin", "system"],
    default: "",
  },
  liveEndedReason: { type: String, default: "" },

  // Optional: linked chat session
  chatSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSession",
  },

  timeline: { type: [timelineSchema], default: [] },

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

poojaTransactionSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

poojaTransactionSchema.virtual("poojaDateIST").get(function () {
  return require("moment-timezone")(this.poojaDate)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

poojaTransactionSchema.set("toJSON", { virtuals: true });
poojaTransactionSchema.set("toObject", { virtuals: true });

poojaTransactionSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

poojaTransactionSchema.index({ user: 1, createdAt: -1 });
poojaTransactionSchema.index({ astrologer: 1, poojaStatus: 1 });
poojaTransactionSchema.index({ poojaStatus: 1 });

const PoojaTransaction = mongoose.model(
  "PoojaTransaction",
  poojaTransactionSchema,
);
module.exports = PoojaTransaction;
