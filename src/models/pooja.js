const mongoose = require("mongoose");
const moment = require("moment-timezone");

const poojaSchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  poojaCategory: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PoojaCategory",
    required: true,
  },
  groupPoojaDate: {
    type: Date,
  },
  groupPoojaStartTime: {
    type: String, 
  },
  poojaDuration: {
    type: String, //eg. 30 in minutes
    default: "120",
  },
  shortDescription: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  about: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  purpose: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  isOnlinePooja: {
    type: Boolean,
    default: false,
  },
  isOfflinePooja: {
    type: Boolean,
    default: false,
  },

  basePriceOnline: {
    type: Number,
    default: 0,
  },
  basePriceOffline: {
    type: Number,
    default: 0,
  },

  gstPercentage: {
    type: Number,
    default: 18,
  },
  benefits: {
    type: Map,
    of: [String], // Map<lang, Array<String>>
    default: () => new Map(),
  },

  priority: {
    type: Number,
    default: 100,
  },

  image: {
    type: String,
    required: true,
  },

  gallery: [String], // multiple images

  poojaCustomizations: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PoojaCustomization",
    },
  ],

  status: {
    type: Boolean,
    default: true,
  },

  isGroupPooja: {
    type: Boolean,
    default: false,
  },

  isFaturedPooja: {
    type: Boolean,
    default: false,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
},
{
    toObject: {
      virtuals: true,
      transform: function (doc, ret) {
        if (ret.groupPoojaDate) {
          // Indian Timezone (Asia/Kolkata) ke hisab se date return karega
          ret.groupPoojaDate = moment(ret.groupPoojaDate)
            .tz("Asia/Kolkata")
            .format("YYYY-MM-DD");
        }
        return ret;
      },
    },
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        if (ret.groupPoojaDate) {
          ret.groupPoojaDate = moment(ret.groupPoojaDate)
            .tz("Asia/Kolkata")
            .format("YYYY-MM-DD");
        }
        return ret;
      },
    },
  },
);

// Virtual field (agar readable Indian date format bhi chahiye ho e.g. "07 Dec 2026")
poojaSchema.virtual("groupPoojaDateIST").get(function () {
  if (!this.groupPoojaDate) return null;
  return moment(this.groupPoojaDate).tz("Asia/Kolkata").format("DD MMM YYYY");
});

const Pooja = mongoose.model("Pooja", poojaSchema);
module.exports = Pooja;
