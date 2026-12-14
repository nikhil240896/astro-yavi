const mongoose = require("mongoose");

const couponUsageSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    coupon: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Coupon",
      required: true,
      index: true,
    },
    usedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Ek user ek coupon sirf ek baar use kar sake
couponUsageSchema.index({ user: 1, coupon: 1 }, { unique: true });

const CouponUsage = mongoose.model("CouponUsage", couponUsageSchema);
module.exports = CouponUsage;