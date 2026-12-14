const mongoose = require("mongoose");

const tarrotSchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  tarrotCategory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "TarrotCategory",
  },
  thumbImage: {
    type: String,
    required: true,
  },
  apiUrl: {
    type: String,
    required: true,
  },
  priority: {
    type: Number,
    default: 1,
  },

  status: {
    type: Boolean,
    default: true,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Tarrot = mongoose.model("Tarrot", tarrotSchema);

module.exports = Tarrot;
