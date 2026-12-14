const mongoose = require("mongoose");

const virtualTempleSchema = new mongoose.Schema(
  {
    name: {
      type: Map,
      of: String,
      required: true,
    },

    description: {
      type: Map,
      of: String,
    },

    city: {
      type: String,
    },

    image: {
      type: String,
      required: true,
    },

    virtualTempleCategories: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: "VirtualTempleCategory",
      required: true,
    }],

    liveUrl: {
      type: String, // optional: stream or redirect URL
      required: true
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    isPopular: {
      type: Boolean,
      default: false,
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
);

const VirtualTemple = mongoose.model("VirtualTemple", virtualTempleSchema);
module.exports = VirtualTemple;