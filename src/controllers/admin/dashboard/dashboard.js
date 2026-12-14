/* eslint-disable no-dupe-else-if */
const mongoose = require("mongoose");
const moment = require("moment-timezone");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const Transaction = require("../../../models/transaction");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");

moment.tz.setDefault("Asia/Kolkata");

exports.getDashboardStats11 = catchAsync(async (req, res, next) => {
  const {
    dateFilter,           // "today", "yesterday", "dayBeforeYesterday", "thisMonth", "previousMonth"
    startDate,            // YYYY-MM-DD
    endDate,              // YYYY-MM-DD
    astrologerId,         // optional - specific astrologer
    type                  // "services" when filtered by astrologer
  } = req.body;

  let dateStart, dateEnd;

  // ====================== DATE FILTER LOGIC (IST) ======================
  if (startDate && endDate) {
    // Custom date range
    dateStart = moment.tz(startDate, "YYYY-MM-DD", "Asia/Kolkata").startOf("day").toDate();
    dateEnd = moment.tz(endDate, "YYYY-MM-DD", "Asia/Kolkata").endOf("day").toDate();
  }
  else if (dateFilter) {
    const now = moment().tz("Asia/Kolkata");

    switch (dateFilter) {
      case "today":
        dateStart = now.startOf("day").toDate();
        dateEnd = now.endOf("day").toDate();
        break;

      case "yesterday":
        dateStart = now.subtract(1, "day").startOf("day").toDate();
        dateEnd = now.endOf("day").toDate();
        break;

      case "dayBeforeYesterday":
        dateStart = now.subtract(2, "day").startOf("day").toDate();
        dateEnd = now.endOf("day").toDate();
        break;

      case "thisMonth":
        dateStart = now.startOf("month").toDate();
        dateEnd = now.endOf("month").toDate();
        break;

      case "previousMonth":
        dateStart = now.subtract(1, "month").startOf("month").toDate();
        dateEnd = now.subtract(1, "month").endOf("month").toDate();
        break;

      default:
        // Default to last 7 days if nothing specified
        dateStart = moment().subtract(6, "days").startOf("day").toDate();
        dateEnd = moment().endOf("day").toDate();
    }
  }
  else {
    // Default: Last 7 days (as per screenshot behavior)
    dateStart = moment().subtract(6, "days").startOf("day").toDate();
    dateEnd = moment().endOf("day").toDate();
  }

  // ====================== COMMON MATCH OBJECT ======================
  const match = {
    status: "success",
    createdAt: { $gte: dateStart, $lte: dateEnd },
  };

  if (astrologerId) {
    match.astrologer = new mongoose.Types.ObjectId(astrologerId);
  }

  // ====================== TOTAL COUNTS ======================
  const totalUsers = await User.countDocuments();
  const totalActiveUsers = await User.countDocuments({ "wallet.balance": { $gt: 0 } });

  const totalAstrologers = await Astrologer.countDocuments();
  const totalActiveAstrologers = await Astrologer.countDocuments({ isVerify: true });

  // ====================== SERVICES: COUNT + REVENUE ======================
  const services = ["chat", "voice", "video", "remedies", "walletRecharge", "giftCard"];

  const servicesData = {};

  for (const serviceType of services) {
    const count = await Transaction.countDocuments({
      ...match,
      type: serviceType,
    });

    // Revenue = amount + gstAmount
    const revenueResult = await Transaction.aggregate([
      {
        $match: {
          ...match,
          type: serviceType,
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: {
            $sum: {
              $add: ["$amount", { $ifNull: ["$gstAmount", 0] }],
            },
          },
        },
      },
    ]);

    const totalRevenue = revenueResult.length > 0 ? revenueResult[0].totalRevenue : 0;

    servicesData[serviceType] = {
      count,
      revenue: totalRevenue,
    };
  }

  // ====================== ACTIVE USERS / ASTROLOGERS (Last 7 Days or Filtered) ======================
  // For "Active" in last 7 days / filtered period - users who have done any successful transaction
  const activeUsersCount = await Transaction.distinct("user", {
    ...match,
    user: { $exists: true },
  }).then(users => users.length);

  const activeAstrologersCount = await Transaction.distinct("astrologer", {
    ...match,
    astrologer: { $exists: true },
  }).then(astrologers => astrologers.length);

  // ====================== DAY WISE DATA (Last 7 Days or Filtered Period) ======================
  const dayWiseData = await Transaction.aggregate([
    {
      $match: {
        ...match,
        status: "success",
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        userCount: { $addToSet: "$user" },
        astrologerCount: { $addToSet: "$astrologer" },
        transactionCount: { $sum: 1 },
      },
    },
    {
      $project: {
        date: "$_id",
        activeUsers: { $size: "$userCount" },
        activeAstrologers: { $size: "$astrologerCount" },
        totalTransactions: "$transactionCount",
      },
    },
    { $sort: { date: 1 } },
  ]);

  // Format response based on whether astrologer is selected
  const responseData = {
    totalUsers,
    totalActiveUsers,
    totalAstrologers,
    totalActiveAstrologers,
    activeUsersThisPeriod: activeUsersCount,
    activeAstrologersThisPeriod: activeAstrologersCount,
    services: servicesData,
    dayWise: dayWiseData,
  };

  // If filtered by single astrologer, add type: "services" as requested
  if (astrologerId) {
    responseData.type = "services";
  }

  res.status(200).json({
    status: true,
    data: responseData,
  });
});


exports.getDashboardStats = catchAsync(async (req, res, next) => {
  const {
    dateFilter, // "today", "yesterday", "dayBeforeYesterday", "thisMonth", "previousMonth"
    startDate, // YYYY-MM-DD
    endDate, // YYYY-MM-DD
    astrologerId,
  } = req.body;   // or req.query as per your route

  let dateStart, dateEnd;

  // ====================== DATE FILTER LOGIC (IST) ======================
  if (startDate && endDate) {
    dateStart = moment.tz(startDate, "YYYY-MM-DD", "Asia/Kolkata").startOf("day").toDate();
    dateEnd = moment.tz(endDate, "YYYY-MM-DD", "Asia/Kolkata").endOf("day").toDate();
  }
  else if (dateFilter) {
    const now = moment().tz("Asia/Kolkata");

    switch (dateFilter.toLowerCase()) {
      case "today":
        dateStart = now.startOf("day").toDate();
        dateEnd = now.endOf("day").toDate();
        break;

      case "yesterday":
        dateStart = now.subtract(1, "day").startOf("day").toDate();
        dateEnd = now.endOf("day").toDate();
        break;

      case "dayBeforeYesterday":
        dateStart = now.subtract(2, "day").startOf("day").toDate();
        dateEnd = now.endOf("day").toDate();
        break;

      case "thismonth":
        dateStart = now.startOf("month").toDate();
        dateEnd = now.endOf("month").toDate();
        break;

      case "previousmonth":
        dateStart = now.subtract(1, "month").startOf("month").toDate();
        dateEnd = now.subtract(1, "month").endOf("month").toDate();
        break;

      default:
        dateStart = moment().subtract(6, "days").startOf("day").toDate();
        dateEnd = moment().endOf("day").toDate();
    }
  }
  else {
    // Default: Last 7 days
    dateStart = moment().subtract(6, "days").startOf("day").toDate();
    dateEnd = moment().endOf("day").toDate();
  }

  // ====================== COMMON MATCH ======================
  const match = {
    status: "success",
    createdAt: { $gte: dateStart, $lte: dateEnd },
  };

  if (astrologerId) {
    match.astrologer = new mongoose.Types.ObjectId(astrologerId);
  }

  // ====================== TOTAL COUNTS ======================
  const totalUsers = await User.countDocuments();
  const totalActiveUsers = await User.countDocuments({ "wallet.balance": { $gt: 0 } });

  const totalAstrologers = await Astrologer.countDocuments();
  const totalActiveAstrologers = await Astrologer.countDocuments({ isVerify: true });

  // ====================== SERVICES: COUNT + REVENUE ======================
  const services = ["chat", "voice", "video", "remedies", "walletRecharge", "giftCard"];
  const servicesData = {};

  for (const serviceType of services) {
    const count = await Transaction.countDocuments({
      ...match,
      type: serviceType,
    });

    const revenueResult = await Transaction.aggregate([
      {
        $match: { ...match, type: serviceType }
      },
      {
        $group: {
          _id: null,
          totalRevenue: {
            $sum: { $add: ["$amount", { $ifNull: ["$gstAmount", 0] }] }
          }
        }
      }
    ]);

    servicesData[serviceType] = {
      count,
      revenue: revenueResult[0]?.totalRevenue || 0,
    };
  }

  // ====================== DAY WISE ACTIVE USERS & ASTROLOGERS ======================
  // Generate all dates in range (to show 0 counts as well)
  const daysInRange = [];
  let current = moment(dateStart);
  const end = moment(dateEnd);

  while (current <= end) {
    daysInRange.push(current.format("YYYY-MM-DD"));
    current.add(1, "day");
  }

  // Get active users and astrologers per day
  const dayWiseActive = await Transaction.aggregate([
    {
      $match: {
        ...match,
        status: "success",
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        activeUsers: { $addToSet: "$user" },
        activeAstrologers: { $addToSet: "$astrologer" },
      },
    },
    {
      $project: {
        date: "$_id",
        activeUsers: { $size: "$activeUsers" },
        activeAstrologers: { $size: "$activeAstrologers" },
      },
    },
  ]);

  // Create final day-wise array with 0s where no data
  const dayWiseData = daysInRange.map(date => {
    const existing = dayWiseActive.find(item => item.date === date);
    return {
      date,
      activeUsers: existing ? existing.activeUsers : 0,
      activeAstrologers: existing ? existing.activeAstrologers : 0,
    };
  });

  // ====================== RESPONSE ======================
  const responseData = {
    totalUsers,
    totalActiveUsers,
    totalAstrologers,
    totalActiveAstrologers,
    services: servicesData,
    dayWiseActive: dayWiseData,        // ← New field as per your request
  };

  if (astrologerId) {
    responseData.type = "services";
  }

  res.status(200).json({
    status: true,
    data: responseData,
  });
});




exports.getDashboardTrends = catchAsync(async (req, res, next) => {
  const {
    startDate, 
    endDate,        
    astrologerId,
  } = req.body;

  let dateStart, dateEnd;

  const now = moment().tz("Asia/Kolkata");

  // ====================== DATE LOGIC AS PER FIGMA ======================
  if (startDate && endDate) {
    // Custom Range - Priority 1
    dateStart = moment.tz(startDate, "YYYY-MM-DD", "Asia/Kolkata").startOf("day").toDate();
    dateEnd = moment.tz(endDate, "YYYY-MM-DD", "Asia/Kolkata").endOf("day").toDate();
  }
  else if (startDate) {
    // Single Date → Last 7 days including selected date
    const selected = moment.tz(startDate, "YYYY-MM-DD", "Asia/Kolkata").startOf("day");

    dateStart = selected.clone().subtract(6, "days").toDate();
    dateEnd = selected.clone().endOf("day").toDate();
  }
  else {
    // Default: Last 7 days (from today)
    const today = now.clone().endOf("day");
    dateStart = today.clone().subtract(6, "days").startOf("day").toDate();
    dateEnd = today.toDate();
  }

  // ====================== COMMON MATCH ======================
  const match = {
    status: "success",
    createdAt: { $gte: dateStart, $lte: dateEnd },
  };

  if (astrologerId) {
    match.astrologer = new mongoose.Types.ObjectId(astrologerId);
  }

  // Generate all dates in range (for consistent chart)
  const daysInRange = [];
  let current = moment(dateStart);
  const endMoment = moment(dateEnd);

  while (current <= endMoment) {
    daysInRange.push(current.format("YYYY-MM-DD"));
    current.add(1, "day");
  }

  // ====================== DAY WISE TRENDS (Active Users & Astrologers) ======================
  const dayWiseActiveAgg = await Transaction.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        activeUsers: { $addToSet: "$user" },
        activeAstrologers: { $addToSet: "$astrologer" },
      },
    },
    {
      $project: {
        date: "$_id",
        activeUsers: { $size: "$activeUsers" },
        activeAstrologers: { $size: "$activeAstrologers" },
      },
    },
  ]);

  const dayWiseTrends = daysInRange.map(date => {
    const existing = dayWiseActiveAgg.find(item => item.date === date);
    return {
      date,
      activeUsers: existing ? existing.activeUsers : 0,
      activeAstrologers: existing ? existing.activeAstrologers : 0,
    };
  });

  // ====================== DAY WISE REVENUE ======================
  const dayWiseRevenueAgg = await Transaction.aggregate([
    { $match: match },
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
        revenue: {
          $sum: { $add: ["$amount", { $ifNull: ["$gstAmount", 0] }] }
        }
      },
    },
  ]);

  const dayWiseRevenue = daysInRange.map(date => {
    const existing = dayWiseRevenueAgg.find(item => item._id === date);
    return {
      date,
      revenue: existing ? existing.revenue : 0,
    };
  });

  // ====================== RESPONSE ======================
  res.status(200).json({
    status: true,
    data: {
      dayWiseTrends,
      dayWiseRevenue
    }
  });
});



exports.getWalletStats = catchAsync(async (req, res, next) => {
  const {
    userId,
    astrologerId,
    startDate,
    endDate
  } = req.body;

  // ====================== DATE FILTER (IST) ======================
  let dateMatch = {};

  if (startDate) {
    const start = moment.tz(startDate, "YYYY-MM-DD", "Asia/Kolkata").startOf("day").toDate();
    const end = endDate
      ? moment.tz(endDate, "YYYY-MM-DD", "Asia/Kolkata").endOf("day").toDate()
      : moment().tz("Asia/Kolkata").endOf("day").toDate();

    dateMatch = { createdAt: { $gte: start, $lte: end } };
  }

  // ====================== USER SECTION ======================
  let totalRecharges = 0;
  let totalRechargeAmount = 0;
  let totalUserWalletBalance = 0;

  if (userId) {
    // Single User
    const user = await User.findById(userId).select("wallet.balance");
    totalUserWalletBalance = Math.round((user?.wallet?.balance || 0) * 100) / 100;

    const rechargeMatch = {
      user: new mongoose.Types.ObjectId(userId),
      type: "walletRecharge",
      status: "success",
      ...dateMatch,
    };

    totalRecharges = await Transaction.countDocuments(rechargeMatch);

    const revenueResult = await Transaction.aggregate([
      { $match: rechargeMatch },
      {
        $group: {
          _id: null,
          total: {
            $sum: { $add: ["$amount", { $ifNull: ["$gstAmount", 0] }] }
          }
        }
      }
    ]);

    totalRechargeAmount = Math.round((revenueResult[0]?.total || 0) * 100) / 100;

  } else {
    // All Users
    const rechargeMatch = {
      type: "walletRecharge",
      status: "success",
      ...dateMatch,
    };

    totalRecharges = await Transaction.countDocuments(rechargeMatch);

    const revenueResult = await Transaction.aggregate([
      { $match: rechargeMatch },
      {
        $group: {
          _id: null,
          total: {
            $sum: { $add: ["$amount", { $ifNull: ["$gstAmount", 0] }] }
          }
        }
      }
    ]);

    totalRechargeAmount = Math.round((revenueResult[0]?.total || 0) * 100) / 100;

    // Total Wallet Balance of all users
    const usersWallet = await User.aggregate([
      {
        $group: {
          _id: null,
          totalBalance: { $sum: "$wallet.balance" }
        }
      }
    ]);

    totalUserWalletBalance = Math.round((usersWallet[0]?.totalBalance || 0) * 100) / 100;
  }

  // ====================== ASTROLOGER SECTION ======================
  let totalWithdrawals = 0;
  let totalEarnings = 0;
  let totalAstroWalletBalance = 0;

  if (astrologerId) {
    const astro = await Astrologer.findById(astrologerId).select("wallet.balance wallet.lockedBalance");

    const balance = astro?.wallet?.balance || 0;
    const locked = astro?.wallet?.lockedBalance || 0;

    totalWithdrawals = Math.round(balance * 100) / 100;
    totalEarnings = Math.round((balance + locked) * 100) / 100;
    totalAstroWalletBalance = Math.round(locked * 100) / 100;

  } else {
    // All Astrologers
    const astrologersWallet = await Astrologer.aggregate([
      {
        $group: {
          _id: null,
          totalBalance: { $sum: "$wallet.balance" },
          totalLockedBalance: { $sum: "$wallet.lockedBalance" }
        }
      }
    ]);

    const stats = astrologersWallet[0] || { totalBalance: 0, totalLockedBalance: 0 };

    totalWithdrawals = Math.round((stats.totalBalance || 0) * 100) / 100;
    totalEarnings = Math.round((stats.totalBalance + stats.totalLockedBalance) * 100) / 100;
    totalAstroWalletBalance = Math.round((stats.totalLockedBalance || 0) * 100) / 100;
  }

  // ====================== FINAL RESPONSE ======================
  const responseData = {
    users: {
      totalRecharges,
      rechargeAmount: totalRechargeAmount,
      walletBalance: totalUserWalletBalance
    },
    astrologers: {
      totalWithdrawals,
      totalEarnings,
      walletBalance: totalAstroWalletBalance
    }
  };

  res.status(200).json({
    status: true,
    data: responseData
  });
});