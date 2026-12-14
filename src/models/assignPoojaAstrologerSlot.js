const mongoose = require("mongoose");
const moment = require("moment-timezone");

const assignPoojaAstrologerSlotSchema = new mongoose.Schema(
  {
    pooja: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Pooja",
      required: true,
    },
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Astrologer",
      required: true,
    },
    poojaDate: {
      type: Date,
      required: true,
    },
    poojaStartTime: {
      type: String,
      required: true,
    },
    poojaEndTime: {
      type: String,
      required: true,
    },
    muhuratName: {
      type: Map,
      of: String,
      default: () => new Map(),
      required: true,
    },
    status: {
      type: Boolean,
      default: true,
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
        if (ret.poojaDate) {
          ret.poojaDate = moment(ret.poojaDate)
            .tz("Asia/Kolkata")
            .format("YYYY-MM-DD");
        }
        return ret;
      },
    },
    toJSON: {
      virtuals: true,
      transform: function (doc, ret) {
        if (ret.poojaDate) {
          ret.poojaDate = moment(ret.poojaDate)
            .tz("Asia/Kolkata")
            .format("YYYY-MM-DD");
        }
        return ret;
      },
    },
  },
);

assignPoojaAstrologerSlotSchema.virtual("poojaDateIST").get(function () {
  if (!this.poojaDate) return null;
  return moment(this.poojaDate)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD");
});

assignPoojaAstrologerSlotSchema.index({
  astrologer: 1,
  poojaDate: 1,
  poojaStartTime: 1,
  poojaEndTime: 1,
});

const AssignPoojaAstrologerSlot = mongoose.model(
  "AssignPoojaAstrologerSlot",
  assignPoojaAstrologerSlotSchema,
);

module.exports = AssignPoojaAstrologerSlot;