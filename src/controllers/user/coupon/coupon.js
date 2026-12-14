const moment = require("moment-timezone");
const Coupon = require("../../../models/coupon");
const CouponUsage = require("../../../models/couponUsage");
const User = require("../../../models/user");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

// Birthday coupon config (adjust as needed)
const BIRTHDAY_COUPON_CONFIG = {
  offerType: "fixed",
  offerValue: 50,
  minRechargeAmount: 100,
  codePrefix: "BDAY",
};

// GET ALL COUPONS WITH SEARCH AND PAGINATION
exports.getAllCoupons = catchAsync(async (req, res) => {
  const userId = req.user._id;
  const nowIST = moment().tz("Asia/Kolkata");

  // ─────────────── Birthday coupon logic ───────────────
  const user = await User.findById(userId).select("dob").lean();

  if (user && user.dob) {
    const dobIST = moment(user.dob).tz("Asia/Kolkata");

    const isTodayBirthday =
      dobIST.date() === nowIST.date() && dobIST.month() === nowIST.month();

    if (isTodayBirthday) {
      // Check if a birthday coupon has already been created for this user
      const existingBirthdayCoupon = await Coupon.findOne({
        user: userId,
        code: { $regex: `^${BIRTHDAY_COUPON_CONFIG.codePrefix}`, $options: "i" },
      }).lean();

      if (!existingBirthdayCoupon) {
        // Create a birthday coupon valid for today only (00:00:00 → 23:59:59 IST)
        const startOfDay = nowIST.clone().startOf("day").toDate();
        const endOfDay = nowIST.clone().endOf("day").toDate();

        // Unique-ish code so multiple users don't collide
        const uniqueCode = `${BIRTHDAY_COUPON_CONFIG.codePrefix}-${userId
          .toString()
          .slice(-6)
          .toUpperCase()}-${nowIST.format("DDMM")}`;

        try {
          await Coupon.create({
            user: userId,
            code: uniqueCode,
            minRechargeAmount: BIRTHDAY_COUPON_CONFIG.minRechargeAmount,
            offerType: BIRTHDAY_COUPON_CONFIG.offerType,
            offerValue: BIRTHDAY_COUPON_CONFIG.offerValue,
            startDate: startOfDay,
            endDate: endOfDay,
            isActive: true,
          });
        } catch (err) {
          // Handle race condition: unique index on code (if any) or duplicate call
          if (err.code !== 11000) throw err;
        }
      }
    }
  }
  // ─────────────── End birthday coupon logic ───────────────

  // Pehle user ne kaunse coupons use kar liye hain
  const usedCouponIds = await CouponUsage.find({ user: userId }).distinct(
    "coupon"
  );

  const query = {
    isActive: true,
    $or: [
      { user: null }, // Open for all
      { user: userId }, // User specific (includes birthday coupon)
    ],
    startDate: { $lte: nowIST.toDate() },
    endDate: { $gte: nowIST.toDate() },
    _id: { $nin: usedCouponIds }, // Already used hide
  };

  const plans = await Coupon.find(query).sort({ minRechargeAmount: -1 }).lean();

  const plansWithIST = plans.map((plan) => ({
    ...plan,
    startDateIST: moment(plan.startDate).tz("Asia/Kolkata").format("DD/MM/YYYY"),
    endDateIST: moment(plan.endDate).tz("Asia/Kolkata").format("DD/MM/YYYY"),
  }));

  res.status(200).json({
    status: true,
    message: "Available plans fetched successfully",
    data: plansWithIST,
  });
});