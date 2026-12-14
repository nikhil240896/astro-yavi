const mongoose = require("mongoose");
const moment = require("moment-timezone");

const supportSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null, // ✅ true tha, ObjectId mein cast nahi hota
  },

  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    default: null,
  },

  ticketId: {
    type: String,
    unique: true,
    // ✅ required: true hata diya — pre-save mein generate hoga
  },

  subject: {
    type: String,
    required: true,
    trim: true,
  },

  description: {
    type: String,
    required: true,
  },

  images: [{ type: String }],

  category: {
    type: String,
    enum: ["technical", "payment", "account", "session", "pooja", "product", "refund", "other"],
    default: "other",
  },

  status: {
    type: String,
    enum: ["open", "in-progress", "resolved", "closed"],
    default: "open",
  },

  priority: {
    type: String,
    enum: ["low", "medium", "high"],
    default: "medium",
  },

  replies: [
    {
      sender: { type: mongoose.Schema.Types.ObjectId, refPath: "replies.senderModel" },
      senderModel: { type: String, enum: ["User", "Astrologer", "Admin"] },
      message: String,
      images: [String],
      createdAt: { type: Date, default: Date.now },
    },
  ],

  resolvedAt: Date,
  closedAt: Date,

  createdAt: { type: Date, default: Date.now },
  updatedAt: Date,
});

// ==================== VIRTUAL FIELDS ====================
supportSchema.virtual("createdAtIST").get(function () {
  return moment(this.createdAt).tz("Asia/Kolkata").format("YYYY-MM-DD HH:mm:ss");
});

supportSchema.virtual("updatedAtIST").get(function () {
  return this.updatedAt
    ? moment(this.updatedAt).tz("Asia/Kolkata").format("YYYY-MM-DD HH:mm:ss")
    : null;
});

supportSchema.set("toJSON", { virtuals: true });
supportSchema.set("toObject", { virtuals: true });

// ✅ Auto generate Ticket ID — controller se ticketId mat bhejo
supportSchema.pre("save", async function (next) {
  if (!this.ticketId) {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const count = await mongoose.model("Support").countDocuments({
      createdAt: { $gte: startOfDay },
    });

    this.ticketId = `TKT-${year}${month}${day}-${String(count + 1).padStart(3, "0")}`;
  }
  this.updatedAt = Date.now();
  next();
});

const Support = mongoose.model("Support", supportSchema);
module.exports = Support;