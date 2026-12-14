const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
  {
    // null → available for ALL users
    // ObjectId → only for that specific user
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    code: {
      type: String,
      uppercase: true,
      trim: true,
      required: true,
    },

    minRechargeAmount: {
      type: Number,
      required: true,
      default: 0,
    },

    offerType: {
      type: String,
      enum: ["fixed", "percentage"],
      default: "fixed",
    },

    offerValue: {
      type: Number,
      required: true,
    },

    startDate: {
      type: Date,
      required: true,
    },

    endDate: {
      type: Date,
      required: true,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

// Virtuals - IST
couponSchema.virtual("startDateIST").get(function () {
  if (!this.startDate) return null;
  return require("moment-timezone")(this.startDate)
    .tz("Asia/Kolkata")
    .format("DD/MM/YYYY");
});

couponSchema.virtual("endDateIST").get(function () {
  if (!this.endDate) return null;
  return require("moment-timezone")(this.endDate)
    .tz("Asia/Kolkata")
    .format("DD/MM/YYYY");
});

couponSchema.set("toJSON", { virtuals: true });
couponSchema.set("toObject", { virtuals: true });

// Indexes
couponSchema.index({ user: 1 });
couponSchema.index({ endDate: 1 });
couponSchema.index({ isActive: 1 });
couponSchema.index({ minRechargeAmount: 1 });

const Coupon = mongoose.model("Coupon", couponSchema);
module.exports = Coupon;