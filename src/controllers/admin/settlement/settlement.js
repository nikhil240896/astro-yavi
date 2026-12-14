const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const Transaction = require("../../../models/transaction");
const Settlement = require("../../../models/settlement");
const Astrologer = require("../../../models/asteroLogerSchema");
const moment = require("moment-timezone");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const PoojaTransaction = require("../../../models/poojaTransaction");
const ProductTransaction = require("../../../models/productTransaction");
const mongoose = require("mongoose");
const {
  generateSettlementInvoice,
} = require("../../invoice/settlementInvoice");

moment.tz.setDefault("Asia/Kolkata");

exports.getAllSettlements = catchAsync(async (req, res, next) => {
  const {
    startDate,
    endDate,
    astrologerIds,
    settlementType,
    isSettled,
    search,
    page = 1,
    limit = 10,
  } = req.body;

  // Helper function for precise rounding to 2 decimals
  const roundTo2 = (num) => Math.round(num * 100) / 100;

  // Default to current month if no dates provided
  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").tz("Asia/Kolkata").startOf("day")
    : moment().tz("Asia/Kolkata").startOf("month");

  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").tz("Asia/Kolkata").endOf("day")
    : moment().tz("Asia/Kolkata").endOf("month");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  // Build astrologer filter
  let astrologerFilter = {};

  if (search) {
    astrologerFilter.$or = [
      { "name.en": { $regex: search, $options: "i" } },
      { "name.hi": { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { mobile: { $regex: search, $options: "i" } },
    ];
  }

  if (astrologerIds) {
    const ids = Array.isArray(astrologerIds)
      ? astrologerIds
      : astrologerIds.split(",").map((id) => id.trim());
    astrologerFilter._id = { $in: ids };
  }

  console.log(">>>>>>>>>>>>", astrologerFilter, "==========");

  // Get all matching astrologers ONCE
  const astrologers = await Astrologer.find(astrologerFilter)
    .select(
      "name email mobile commission poojaCommission referralCode bankName accountNumber ifscCode giftCommission",
    )
    .lean();

  if (!astrologers.length) {
    return res.status(200).json({
      status: true,
      message: "No astrologers found",
      data: {
        transactions: [],
        summary: {
          totalAmount: 0,
          totalCommission: 0,
          totalEarning: 0,
          totalTds: 0,
        },
      },
      total: 0,
      page: parseInt(page),
      limit: parseInt(limit),
      totalPages: 0,
    });
  }

  // Create astrologer lookup map for O(1) access
  const astrologerMap = new Map();
  const astrologerIdsList = [];
  const referralCodesList = [];

  astrologers.forEach((astro) => {
    astrologerMap.set(astro._id.toString(), astro);
    astrologerIdsList.push(astro._id);
    if (astro.referralCode) {
      referralCodesList.push(astro.referralCode);
    }
  });

  const allTransactions = [];
  let grandTotalAmount = 0;
  let grandTotalCommission = 0;
  let grandTotalEarning = 0;
  let grandTotalTds = 0;

  const settledFilter =
    isSettled === "false" ? false : isSettled === "true" ? true : undefined;
  console.log(settledFilter, "settledFilter", isSettled);
  const types = settlementType
    ? [settlementType]
    : ["service", "product", "pooja", "giftCard"];

  // Fetch all transactions in PARALLEL with Promise.all
  const transactionPromises = [];

  // Service Transactions - Single Query for all astrologers
  if (types.includes("service")) {
    const serviceQuery = {
      astrologer: { $in: astrologerIdsList },
      type: { $in: ["chat", "video", "voice"] },
      status: "success",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    };
    if (settledFilter !== undefined) serviceQuery.isSettled = settledFilter;

    transactionPromises.push(
      Transaction.find(serviceQuery)
        .populate("user", "name email mobile")
        .lean()
        .then((transactions) => ({ type: "service", data: transactions })),
    );
  }

  // Product Transactions - Single Query for all referral codes
  if (types.includes("product") && referralCodesList.length > 0) {
    const productQuery = {
      referralCode: { $in: referralCodesList },
      deliverStatus: "delivered",
      status: "success",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    };
    if (settledFilter !== undefined) productQuery.isSettled = settledFilter;

    transactionPromises.push(
      ProductTransaction.find(productQuery)
        .populate("user", "name email mobile")
        .populate("product", "name")
        .lean()
        .then((transactions) => ({ type: "product", data: transactions })),
    );
  }

  // Pooja Transactions - Single Query for all astrologers
  if (types.includes("pooja")) {
    const poojaQuery = {
      astrologer: { $in: astrologerIdsList },
      status: "success",
      poojaStatus: "complete",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    };
    if (settledFilter !== undefined) poojaQuery.isSettled = settledFilter;

    transactionPromises.push(
      PoojaTransaction.find(poojaQuery)
        .populate("user", "name email mobile")
        .populate("pooja", "name")
        .lean()
        .then((transactions) => ({ type: "pooja", data: transactions })),
    );
  }

  // Gift Card Transactions - Single Query for all astrologers
  if (types.includes("giftCard")) {
    const giftQuery = {
      astrologer: { $in: astrologerIdsList },
      type: "giftCard",
      status: "success",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    };
    if (settledFilter !== undefined) giftQuery.isSettled = settledFilter;

    transactionPromises.push(
      Transaction.find(giftQuery)
        .populate("user", "name email mobile")
        .lean()
        .then((transactions) => ({ type: "giftCard", data: transactions })),
    );
  }

  // Wait for ALL queries to complete in parallel
  const results = await Promise.all(transactionPromises);

  // Process results
  results.forEach((result) => {
    const { type, data: transactions } = result;

    transactions.forEach((txn) => {
      let astrologer;

      // Get astrologer from map
      if (type === "product") {
        astrologer = Array.from(astrologerMap.values()).find(
          (a) => a.referralCode === txn.referralCode,
        );
      } else {
        astrologer = astrologerMap.get(txn.astrologer.toString());
      }

      if (!astrologer) return;

      let amount, commission, tds, earning;

      if (type === "service") {
        const commissionRate = astrologer.commission / 100;
        amount = txn.amount;
        commission = amount * commissionRate;
        const astrologerShare = amount * (1 - commissionRate);
        tds = astrologerShare * 0.1; // Don't use Math.ceil
        earning = astrologerShare - tds;

        allTransactions.push({
          transactionId: txn._id,
          transactionType: txn.type,
          settlementType: "service",
          astrologerId: astrologer._id,
          astrologerName: astrologer.name,
          astrologerEmail: astrologer.email,
          astrologerMobile: astrologer.mobile,
          astrologerBankName: astrologer.bankName,
          astrologerAccountNumber: astrologer.accountNumber,
          astrologerIFSC: astrologer.ifscCode,
          user: txn.user,
          amount: roundTo2(amount),
          commission: roundTo2(commission),
          tds: roundTo2(tds),
          earning: roundTo2(earning),
          isSettled: txn.isSettled,
          duration: txn.duration || 0,
          createdAt: txn.createdAt,
          orderId: txn.orderId,
        });
      } else if (type === "product") {
        amount = txn.referralAmount || 0;
        commission = 0;
        tds = amount * 0.1; // Don't use Math.ceil
        earning = amount - tds;

        allTransactions.push({
          transactionId: txn._id,
          transactionType: "product",
          settlementType: "product",
          astrologerId: astrologer._id,
          astrologerName: astrologer.name,
          astrologerEmail: astrologer.email,
          astrologerMobile: astrologer.mobile,
          astrologerBankName: astrologer.bankName,
          astrologerAccountNumber: astrologer.accountNumber,
          astrologerIFSC: astrologer.ifscCode,
          user: txn.user,
          product: txn.product,
          quantity: txn.quantity,
          amount: roundTo2(amount),
          commission: roundTo2(commission),
          tds: roundTo2(tds),
          earning: roundTo2(earning),
          isSettled: txn.isSettled,
          deliverStatus: txn.deliverStatus,
          createdAt: txn.createdAt,
          orderId: txn.orderId,
        });
      } else if (type === "pooja") {
        const commissionRate = astrologer.poojaCommission / 100;
        amount = txn.amount;
        commission = amount * commissionRate;
        const share = amount * (1 - commissionRate);
        tds = share * 0.1; // Don't use Math.ceil
        earning = share - tds;

        allTransactions.push({
          transactionId: txn._id,
          transactionType: "pooja",
          settlementType: "pooja",
          astrologerId: astrologer._id,
          astrologerName: astrologer.name,
          astrologerEmail: astrologer.email,
          astrologerMobile: astrologer.mobile,
          astrologerBankName: astrologer.bankName,
          astrologerAccountNumber: astrologer.accountNumber,
          astrologerIFSC: astrologer.ifscCode,
          user: txn.user,
          pooja: txn.pooja,
          amount: roundTo2(amount),
          commission: roundTo2(commission),
          tds: roundTo2(tds),
          earning: roundTo2(earning),
          isSettled: txn.isSettled,
          poojaStatus: txn.poojaStatus,
          createdAt: txn.createdAt,
          orderId: txn.orderId,
        });
      } else if (type === "giftCard") {
        console.log(astrologer.giftCommission, "giftCommission");
        // Fixed: Check if giftCommission is defined (not 0 or undefined)
        const giftCommissionRate =
          astrologer.giftCommission != null && astrologer.giftCommission > 0
            ? astrologer.giftCommission / 100
            : 0.5; // Default 50% if not set

        amount = txn.amount;
        commission = amount * giftCommissionRate;
        const astrologerShare = amount - commission; // Changed: amount MINUS commission
        tds = astrologerShare * 0.1;
        earning = astrologerShare - tds;

        allTransactions.push({
          transactionId: txn._id,
          transactionType: "giftCard",
          settlementType: "giftCard",
          astrologerId: astrologer._id,
          astrologerName: astrologer.name,
          astrologerEmail: astrologer.email,
          astrologerMobile: astrologer.mobile,
          astrologerBankName: astrologer.bankName,
          astrologerAccountNumber: astrologer.accountNumber,
          astrologerIFSC: astrologer.ifscCode,
          user: txn.user,
          amount: roundTo2(amount),
          commission: roundTo2(commission),
          tds: roundTo2(tds),
          earning: roundTo2(earning),
          isSettled: txn.isSettled,
          createdAt: txn.createdAt,
          orderId: txn.orderId,
        });
      }

      grandTotalAmount += amount;
      grandTotalCommission += commission;
      grandTotalTds += tds;
      grandTotalEarning += earning;
    });
  });

  // Sort by date (newest first)
  allTransactions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Pagination
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const skip = (pageNum - 1) * limitNum;
  const totalRecords = allTransactions.length;
  const paginatedData = allTransactions.slice(skip, skip + limitNum);

  res.status(200).json({
    status: true,
    message: "Settlement transactions retrieved successfully",
    data: {
      transactions: paginatedData,
      summary: {
        totalAmount: roundTo2(grandTotalAmount),
        totalCommission: roundTo2(grandTotalCommission),
        totalTds: roundTo2(grandTotalTds),
        totalEarning: roundTo2(grandTotalEarning),
      },
    },
    total: totalRecords,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(totalRecords / limitNum),
    filters: {
      startDate: start.format("YYYY-MM-DD"),
      endDate: end.format("YYYY-MM-DD"),
      settlementType: settlementType || "all",
      isSettled: settledFilter !== undefined ? settledFilter : "all",
    },
  });
});

exports.completeSettlement = catchAsync(async (req, res, next) => {
  const { id: settlementId } = req.params;
  const { remark } = req.body;
  let receiptImagePath;

  // Validate settlementId
  if (!settlementId) {
    return next(new AppError("Settlement ID is required", 400));
  }

  // Fetch settlement
  const settlement =
    await Settlement.findById(settlementId).populate("astrologer");
  if (!settlement) {
    return next(new AppError("Settlement not found", 404));
  }

  if (settlement.status === "completed") {
    return next(new AppError("Settlement already completed", 400));
  }

  try {
    // Handle receiptImage upload
    if (req.files && req.files.receiptImage) {
      const url = `${req.files.receiptImage[0].destination}/${req.files.receiptImage[0].filename}`;
      settlement.receiptImage = url;
      receiptImagePath = url;
    }

    // Update remark if provided
    if (remark) {
      settlement.remark = remark;
    }

    // Update wallet: move totalSettlementAmount from lockedBalance to balance
    const astrologer = await Astrologer.findById(settlement.astrologer);
    if (astrologer.wallet.lockedBalance < settlement.totalSettlementAmount) {
      throw new AppError("Insufficient locked balance", 400);
    }
    astrologer.wallet.balance += settlement.totalSettlementAmount;
    astrologer.wallet.lockedBalance -= settlement.totalSettlementAmount;
    await astrologer.save({ validateBeforeSave: false });

    // Update settlement status
    settlement.status = "completed";
    settlement.settledAt = new Date();
    await settlement.save();

    // Generate settlement invoice
    await generateSettlementInvoice(settlementId);

    res.status(200).json({
      status: true,
      message: "Settlement completed and invoice generated successfully",
      data: settlement,
    });
  } catch (error) {
    // Clean up uploaded file if operation fails
    if (receiptImagePath) {
      await deleteOldFiles(receiptImagePath).catch((err) => {
        console.error("Failed to delete receipt image:", err);
      });
    }
    return next(error);
  }
});

exports.getSettlementDetail = catchAsync(async (req, res, next) => {
  const { id: settlementId } = req.params;

  if (!settlementId) {
    return next(new AppError("Settlement ID is required", 400));
  }

  const settlement = await Settlement.findById(settlementId)
    .populate("astrologer", "name email")
    .populate("transactions")
    .lean();

  if (!settlement) {
    return next(new AppError("Settlement not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Settlement details retrieved successfully",
    data: settlement,
  });
});



exports.bulkSettleRecords = catchAsync(async (req, res, next) => {
  const {
    settleAll = false,
    settlements = [], // [{ settlementType, transactionIds }]
    startDate,
    endDate,
    astrologerIds = [],
  } = req.body;

  // ─── Validation ───────────────────────────────────────
  if (!settleAll && (!settlements || settlements.length === 0)) {
    return next(
      new AppError(
        "Either set settleAll to true or provide settlements array",
        400,
      ),
    );
  }

  const createdSettlements = [];
  const errors = [];

  // ─── settleAll = true ─────────────────────────────────
  if (settleAll) {
    const start = startDate
      ? moment(startDate, "YYYY-MM-DD").tz("Asia/Kolkata").startOf("day")
      : moment().tz("Asia/Kolkata").startOf("month");

    const end = endDate
      ? moment(endDate, "YYYY-MM-DD").tz("Asia/Kolkata").endOf("day")
      : moment().tz("Asia/Kolkata").endOf("month");

    if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
      return next(new AppError("Invalid date range", 400));
    }

    // Filter astrologers if IDs provided
    let astrologerQuery = {};
    if (astrologerIds?.length > 0) {
      const invalidIds = astrologerIds.filter(
        (id) => !mongoose.Types.ObjectId.isValid(id),
      );
      if (invalidIds.length > 0) {
        return next(
          new AppError(`Invalid astrologer IDs: ${invalidIds.join(", ")}`, 400),
        );
      }
      astrologerQuery = {
        _id: {
          $in: astrologerIds.map((id) => new mongoose.Types.ObjectId(id)),
        },
      };
    }

    const astrologers = await Astrologer.find(astrologerQuery).select(
      "name email commission poojaCommission referralCode",
    );

    if (astrologers.length === 0) {
      return res.status(200).json({
        status: true,
        message: "No astrologers found",
        data: {
          settled: [],
          errors: [],
          summary: { totalSettled: 0, totalFailed: 0, totalAmount: 0 },
        },
      });
    }

    for (const astrologer of astrologers) {
      for (const type of ["service", "product", "pooja", "giftCard"]) {
        try {
          const settlementData = await prepareSettlementDataByDateRange(
            astrologer._id,
            type,
            start.toDate(),
            end.toDate(),
            astrologer,
          );

          if (settlementData && settlementData.totalAmount > 0) {
            // ──── VERY IMPORTANT ────
            // Log before processing to catch truncation
            console.log(
              `Before processSettlement → ${type} ${astrologer.name}:`,
              {
                totalAmount: settlementData.totalAmount,
                raw: settlementData.totalAmount,
                fixed2: Number(settlementData.totalAmount).toFixed(2),
              },
            );

            const result = await processSettlement(settlementData);

            // Log after
            console.log(
              `After processSettlement → saved amount:`,
              result?.totalAmount,
            );

            createdSettlements.push(result);
          }
        } catch (err) {
          errors.push({
            astrologerId: astrologer._id,
            astrologerName: astrologer.name,
            settlementType: type,
            error: err.message,
          });
        }
      }
    }
  }

  // ─── Specific settlements ─────────────────────────────
  else {
    for (const settlement of settlements) {
      const { settlementType, transactionIds } = settlement;

      if (
        !settlementType ||
        !Array.isArray(transactionIds) ||
        transactionIds.length === 0
      ) {
        errors.push({
          settlementType,
          error: "Missing settlementType or transactionIds array",
        });
        continue;
      }

      if (
        !["service", "product", "pooja", "giftCard"].includes(settlementType)
      ) {
        errors.push({ settlementType, error: "Invalid settlement type" });
        continue;
      }

      try {
        const settlementData = await prepareSettlementDataByIds(
          settlementType,
          transactionIds,
        );

        if (!settlementData || settlementData.totalAmount <= 0) {
          errors.push({
            settlementType,
            transactionIds,
            error: "No valid transactions or amount ≤ 0",
          });
          continue;
        }

        console.log(`Before specific settlement → ${settlementType}:`, {
          totalAmount: settlementData.totalAmount,
          fixed2: Number(settlementData.totalAmount).toFixed(2),
        });

        const result = await processSettlement(settlementData);

        console.log(`After → saved:`, result?.totalAmount);

        createdSettlements.push(result);
      } catch (err) {
        errors.push({
          settlementType,
          transactionIds,
          error: err.message,
        });
      }
    }
  }

  // ─── Summary & Response ───────────────────────────────
  const totalAmount = createdSettlements.reduce(
    (sum, s) => sum + (Number(s?.totalAmount) || 0),
    0,
  );

  res.status(200).json({
    status: true,
    message:
      createdSettlements.length > 0
        ? `Settled ${createdSettlements.length} record(s)`
        : errors.length > 0
          ? "No records settled due to errors"
          : "No records settled",
    data: {
      settled: createdSettlements,
      errors,
      summary: {
        totalSettled: createdSettlements.length,
        totalFailed: errors.length,
        totalAmount: Number(totalAmount.toFixed(2)), // ensure 2 decimals in response
      },
    },
  });
});




exports.getAllSettlementsExcell = catchAsync(async (req, res, next) => {
  const {
    startDate,
    endDate,
    astrologerIds,
    settlementType,
    isSettled,
    search,
  } = req.body;

  // Helper function for precise rounding to 2 decimals
  const roundTo2 = (num) => Math.round(num * 100) / 100;

  // Default to current month if no dates provided
  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").tz("Asia/Kolkata").startOf("day")
    : moment().tz("Asia/Kolkata").startOf("month");

  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").tz("Asia/Kolkata").endOf("day")
    : moment().tz("Asia/Kolkata").endOf("month");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  // Build astrologer filter
  let astrologerFilter = {};

  if (search) {
    astrologerFilter.$or = [
      { name: { $regex: search, $options: "i" } },
      { email: { $regex: search, $options: "i" } },
      { mobile: { $regex: search, $options: "i" } },
    ];
  }

  if (astrologerIds) {
    const ids = Array.isArray(astrologerIds)
      ? astrologerIds
      : astrologerIds.split(",").map((id) => id.trim());
    astrologerFilter._id = { $in: ids };
  }

  // Get all matching astrologers ONCE
  const astrologers = await Astrologer.find(astrologerFilter)
    .select(
      "name email mobile commission poojaCommission referralCode bankName accountNumber ifscCode giftCommission",
    )
    .lean();

  if (!astrologers.length) {
    return res.status(200).json({
      status: true,
      message: "No astrologers found",
      data: {
        transactions: [],
        summary: {
          totalAmount: 0,
          totalCommission: 0,
          totalEarning: 0,
          totalTds: 0,
        },
      },
      total: 0,

      totalPages: 0,
    });
  }

  // Create astrologer lookup map for O(1) access
  const astrologerMap = new Map();
  const astrologerIdsList = [];
  const referralCodesList = [];

  astrologers.forEach((astro) => {
    astrologerMap.set(astro._id.toString(), astro);
    astrologerIdsList.push(astro._id);
    if (astro.referralCode) {
      referralCodesList.push(astro.referralCode);
    }
  });

  const allTransactions = [];
  let grandTotalAmount = 0;
  let grandTotalCommission = 0;
  let grandTotalEarning = 0;
  let grandTotalTds = 0;

  const settledFilter =
    isSettled === "true" ? true : isSettled === "false" ? false : undefined;
  console.log(settledFilter, "settledFilter");
  const types = settlementType
    ? [settlementType]
    : ["service", "product", "pooja", "giftCard"];

  // Fetch all transactions in PARALLEL with Promise.all
  const transactionPromises = [];

  // Service Transactions - Single Query for all astrologers
  if (types.includes("service")) {
    const serviceQuery = {
      astrologer: { $in: astrologerIdsList },
      type: { $in: ["chat", "video", "voice"] },
      status: "success",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    };
    if (settledFilter !== undefined) serviceQuery.isSettled = settledFilter;

    transactionPromises.push(
      Transaction.find(serviceQuery)
        .populate("user", "name email mobile")
        .lean()
        .then((transactions) => ({ type: "service", data: transactions })),
    );
  }

  // Product Transactions - Single Query for all referral codes
  if (types.includes("product") && referralCodesList.length > 0) {
    const productQuery = {
      referralCode: { $in: referralCodesList },
      deliverStatus: "delivered",
      status: "success",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    };
    if (settledFilter !== undefined) productQuery.isSettled = settledFilter;

    transactionPromises.push(
      ProductTransaction.find(productQuery)
        .populate("user", "name email mobile")
        .populate("product", "name")
        .lean()
        .then((transactions) => ({ type: "product", data: transactions })),
    );
  }

  // Pooja Transactions - Single Query for all astrologers
  if (types.includes("pooja")) {
    const poojaQuery = {
      astrologer: { $in: astrologerIdsList },
      status: "success",
      poojaStatus: "complete",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    };
    if (settledFilter !== undefined) poojaQuery.isSettled = settledFilter;

    transactionPromises.push(
      PoojaTransaction.find(poojaQuery)
        .populate("user", "name email mobile")
        .populate("pooja", "name")
        .lean()
        .then((transactions) => ({ type: "pooja", data: transactions })),
    );
  }

  // Gift Card Transactions - Single Query for all astrologers
  if (types.includes("giftCard")) {
    const giftQuery = {
      astrologer: { $in: astrologerIdsList },
      type: "giftCard",
      status: "success",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    };
    if (settledFilter !== undefined) giftQuery.isSettled = settledFilter;

    transactionPromises.push(
      Transaction.find(giftQuery)
        .populate("user", "name email mobile")
        .lean()
        .then((transactions) => ({ type: "giftCard", data: transactions })),
    );
  }

  // Wait for ALL queries to complete in parallel
  const results = await Promise.all(transactionPromises);

  // Process results
  results.forEach((result) => {
    const { type, data: transactions } = result;

    transactions.forEach((txn) => {
      let astrologer;

      // Get astrologer from map
      if (type === "product") {
        astrologer = Array.from(astrologerMap.values()).find(
          (a) => a.referralCode === txn.referralCode,
        );
      } else {
        astrologer = astrologerMap.get(txn.astrologer.toString());
      }

      if (!astrologer) return;

      let amount, commission, tds, earning;

      if (type === "service") {
        const commissionRate = astrologer.commission / 100;
        amount = txn.amount;
        commission = amount * commissionRate;
        const astrologerShare = amount * (1 - commissionRate);
        tds = astrologerShare * 0.1; // Don't use Math.ceil
        earning = astrologerShare - tds;

        allTransactions.push({
          transactionId: txn._id,
          transactionType: txn.type,
          settlementType: "service",
          astrologerId: astrologer._id,
          astrologerName: astrologer.name,
          astrologerEmail: astrologer.email,
          astrologerMobile: astrologer.mobile,
          astrologerBankName: astrologer.bankName,
          astrologerAccountNumber: astrologer.accountNumber,
          astrologerIFSC: astrologer.ifscCode,
          user: txn.user,
          amount: roundTo2(amount),
          commission: roundTo2(commission),
          tds: roundTo2(tds),
          earning: roundTo2(earning),
          isSettled: txn.isSettled,
          duration: txn.duration || 0,
          createdAt: txn.createdAt,
          orderId: txn.orderId,
        });
      } else if (type === "product") {
        amount = txn.referralAmount || 0;
        commission = 0;
        tds = amount * 0.1; // Don't use Math.ceil
        earning = amount - tds;

        allTransactions.push({
          transactionId: txn._id,
          transactionType: "product",
          settlementType: "product",
          astrologerId: astrologer._id,
          astrologerName: astrologer.name,
          astrologerEmail: astrologer.email,
          astrologerMobile: astrologer.mobile,
          astrologerBankName: astrologer.bankName,
          astrologerAccountNumber: astrologer.accountNumber,
          astrologerIFSC: astrologer.ifscCode,
          user: txn.user,
          product: txn.product,
          quantity: txn.quantity,
          amount: roundTo2(amount),
          commission: roundTo2(commission),
          tds: roundTo2(tds),
          earning: roundTo2(earning),
          isSettled: txn.isSettled,
          deliverStatus: txn.deliverStatus,
          createdAt: txn.createdAt,
          orderId: txn.orderId,
        });
      } else if (type === "pooja") {
        const commissionRate = astrologer.poojaCommission / 100;
        amount = txn.amount;
        commission = amount * commissionRate;
        const share = amount * (1 - commissionRate);
        tds = share * 0.1; // Don't use Math.ceil
        earning = share - tds;

        allTransactions.push({
          transactionId: txn._id,
          transactionType: "pooja",
          settlementType: "pooja",
          astrologerId: astrologer._id,
          astrologerName: astrologer.name,
          astrologerEmail: astrologer.email,
          astrologerMobile: astrologer.mobile,
          astrologerBankName: astrologer.bankName,
          astrologerAccountNumber: astrologer.accountNumber,
          astrologerIFSC: astrologer.ifscCode,
          user: txn.user,
          pooja: txn.pooja,
          amount: roundTo2(amount),
          commission: roundTo2(commission),
          tds: roundTo2(tds),
          earning: roundTo2(earning),
          isSettled: txn.isSettled,
          poojaStatus: txn.poojaStatus,
          createdAt: txn.createdAt,
          orderId: txn.orderId,
        });
      } else if (type === "giftCard") {
        console.log(astrologer.giftCommission, "giftCommission");
        // Fixed: Check if giftCommission is defined (not 0 or undefined)
        const giftCommissionRate =
          astrologer.giftCommission != null && astrologer.giftCommission > 0
            ? astrologer.giftCommission / 100
            : 0.5; // Default 50% if not set

        amount = txn.amount;
        commission = amount * giftCommissionRate;
        const astrologerShare = amount - commission; // Changed: amount MINUS commission
        tds = astrologerShare * 0.1;
        earning = astrologerShare - tds;

        allTransactions.push({
          transactionId: txn._id,
          transactionType: "giftCard",
          settlementType: "giftCard",
          astrologerId: astrologer._id,
          astrologerName: astrologer.name,
          astrologerEmail: astrologer.email,
          astrologerMobile: astrologer.mobile,
          astrologerBankName: astrologer.bankName,
          astrologerAccountNumber: astrologer.accountNumber,
          astrologerIFSC: astrologer.ifscCode,
          user: txn.user,
          amount: roundTo2(amount),
          commission: roundTo2(commission),
          tds: roundTo2(tds),
          earning: roundTo2(earning),
          isSettled: txn.isSettled,
          createdAt: txn.createdAt,
          orderId: txn.orderId,
        });
      }

      grandTotalAmount += amount;
      grandTotalCommission += commission;
      grandTotalTds += tds;
      grandTotalEarning += earning;
    });
  });

  // Sort by date (newest first)
  allTransactions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  // Pagination

  const totalRecords = allTransactions.length;

  res.status(200).json({
    status: true,
    message: "Settlement transactions retrieved successfully",
    data: {
      transactions: allTransactions,
      summary: {
        totalAmount: roundTo2(grandTotalAmount),
        totalCommission: roundTo2(grandTotalCommission),
        totalTds: roundTo2(grandTotalTds),
        totalEarning: roundTo2(grandTotalEarning),
      },
    },
    total: totalRecords,

    filters: {
      startDate: start.format("YYYY-MM-DD"),
      endDate: end.format("YYYY-MM-DD"),
      settlementType: settlementType || "all",
      isSettled: settledFilter !== undefined ? settledFilter : "all",
    },
  });
});

// Helper function to prepare settlement data by transaction IDs
// async function prepareSettlementDataByIds(settlementType, transactionIds) {
//   let totalAmount = 0;
//   let totalCommission = 0;
//   let tdsAmount = 0;
//   let totalSettlementAmount = 0;
//   let txnIds = [];
//   let productTxnIds = [];
//   let poojaTxnIds = [];
//   let astrologerId;
//   let astrologer;
//   let description;
//   let startDate;
//   let endDate;

//   if (settlementType === "service") {
//     const transactions = await Transaction.find({
//       _id: { $in: transactionIds },
//       isSettled: false,
//       type: { $in: ["chat", "video", "voice"] },
//       status: "success",
//     }).populate("astrologer");

//     if (transactions.length === 0) return null;

//     // All transactions should be of same astrologer
//     astrologerId = transactions[0].astrologer._id;
//     astrologer = transactions[0].astrologer;

//     // Check if all transactions belong to same astrologer
//     const allSameAstrologer = transactions.every(
//       (txn) => txn.astrologer._id.toString() === astrologerId.toString(),
//     );

//     if (!allSameAstrologer) {
//       throw new Error("All transactions must belong to the same astrologer");
//     }

//     const commissionRate = astrologer.commission / 100;
//     transactions.forEach((txn) => {
//       const gross = txn.amount;
//       totalAmount += gross;
//       const commission = gross * commissionRate;
//       totalCommission += commission;
//       const astrologerShare = gross * (1 - commissionRate);
//       const tds = Math.ceil(astrologerShare * 0.1);
//       tdsAmount += tds;
//       totalSettlementAmount += astrologerShare - tds;
//     });
//     txnIds = transactions.map((txn) => txn._id);

//     // Get date range from transactions
//     const dates = transactions.map((txn) => txn.createdAt);
//     startDate = new Date(Math.min(...dates));
//     endDate = new Date(Math.max(...dates));

//     description = `Service settlement for astrologer ${
//       astrologer.name
//     } from ${moment(startDate).format("YYYY-MM-DD")} to ${moment(
//       endDate,
//     ).format("YYYY-MM-DD")}`;
//   } else if (settlementType === "product") {
//     const productTransactions = await ProductTransaction.find({
//       _id: { $in: transactionIds },
//       isSettled: false,
//       deliverStatus: "delivered",
//       status: "success",
//     });

//     if (productTransactions.length === 0) return null;

//     // Get astrologer by referral code
//     const referralCode = productTransactions[0].referralCode;
//     astrologer = await Astrologer.findOne({ referralCode }).select(
//       "name email commission poojaCommission referralCode",
//     );

//     if (!astrologer) {
//       throw new Error("Astrologer not found for the referral code");
//     }

//     astrologerId = astrologer._id;

//     // Check if all transactions have same referral code
//     const allSameReferral = productTransactions.every(
//       (txn) => txn.referralCode === referralCode,
//     );

//     if (!allSameReferral) {
//       throw new Error("All transactions must have the same referral code");
//     }

//     productTransactions.forEach((txn) => {
//       const gross = txn.referralAmount || 0;
//       totalAmount += gross;
//       const tds = Math.ceil(gross * 0.1);
//       tdsAmount += tds;
//       totalSettlementAmount += gross - tds;
//     });
//     productTxnIds = productTransactions.map((txn) => txn._id);

//     // Get date range from transactions
//     const dates = productTransactions.map((txn) => txn.createdAt);
//     startDate = new Date(Math.min(...dates));
//     endDate = new Date(Math.max(...dates));

//     description = `Product referral settlement for astrologer ${
//       astrologer.name
//     } from ${moment(startDate).format("YYYY-MM-DD")} to ${moment(
//       endDate,
//     ).format("YYYY-MM-DD")}`;
//   } else if (settlementType === "pooja") {
//     const poojaTransactions = await PoojaTransaction.find({
//       _id: { $in: transactionIds },
//       isSettled: false,
//       status: "success",
//       poojaStatus: "complete",
//     }).populate("astrologer");

//     if (poojaTransactions.length === 0) return null;

//     // All transactions should be of same astrologer
//     astrologerId = poojaTransactions[0].astrologer._id;
//     astrologer = poojaTransactions[0].astrologer;

//     const allSameAstrologer = poojaTransactions.every(
//       (txn) => txn.astrologer._id.toString() === astrologerId.toString(),
//     );

//     if (!allSameAstrologer) {
//       throw new Error("All transactions must belong to the same astrologer");
//     }

//     const commissionRate = astrologer.poojaCommission / 100;
//     poojaTransactions.forEach((txn) => {
//       const gross = txn.amount;
//       totalAmount += gross;
//       const commission = gross * commissionRate;
//       totalCommission += commission;
//       const share = gross * (1 - commissionRate);
//       const tds = Math.ceil(share * 0.1);
//       tdsAmount += tds;
//       totalSettlementAmount += share - tds;
//     });
//     poojaTxnIds = poojaTransactions.map((txn) => txn._id);

//     // Get date range from transactions
//     const dates = poojaTransactions.map((txn) => txn.createdAt);
//     startDate = new Date(Math.min(...dates));
//     endDate = new Date(Math.max(...dates));

//     description = `Pooja settlement for astrologer ${
//       astrologer.name
//     } from ${moment(startDate).format("YYYY-MM-DD")} to ${moment(
//       endDate,
//     ).format("YYYY-MM-DD")}`;
//   } else if (settlementType === "giftCard") {
//     const giftCardTransactions = await Transaction.find({
//       _id: { $in: transactionIds },
//       isSettled: false,
//       type: "giftCard",
//       status: "success",
//     }).populate("astrologer");

//     if (giftCardTransactions.length === 0) return null;

//     // All transactions should be of same astrologer
//     astrologerId = giftCardTransactions[0].astrologer._id;
//     astrologer = giftCardTransactions[0].astrologer;

//     const allSameAstrologer = giftCardTransactions.every(
//       (txn) => txn.astrologer._id.toString() === astrologerId.toString(),
//     );

//     if (!allSameAstrologer) {
//       throw new Error("All transactions must belong to the same astrologer");
//     }

//     giftCardTransactions.forEach((txn) => {
//       const gross = txn.referralAmount || 0;
//       totalAmount += gross;
//       const tds = Math.ceil(gross * 0.1);
//       tdsAmount += tds;
//       totalSettlementAmount += gross - tds;
//     });
//     txnIds = giftCardTransactions.map((txn) => txn._id);

//     // Get date range from transactions
//     const dates = giftCardTransactions.map((txn) => txn.createdAt);
//     startDate = new Date(Math.min(...dates));
//     endDate = new Date(Math.max(...dates));

//     description = `Gift card settlement for astrologer ${
//       astrologer.name
//     } from ${moment(startDate).format("YYYY-MM-DD")} to ${moment(
//       endDate,
//     ).format("YYYY-MM-DD")}`;
//   }

//   return {
//     astrologer: astrologerId,
//     astrologerName: astrologer.name,
//     startDate,
//     endDate,
//     transactions: txnIds,
//     productTransaction: productTxnIds,
//     poojaTransaction: poojaTxnIds,
//     totalAmount: Math.round(totalAmount * 100) / 100,
//     totalCommission: Math.round(totalCommission * 100) / 100,
//     tdsAmount: Math.round(tdsAmount * 100) / 100,
//     totalSettlementAmount: Math.round(totalSettlementAmount * 100) / 100,
//     settlementType,
//     status: "pending",
//     description,
//   };
// }

// // Helper function to prepare settlement data by date range (for settleAll)
// async function prepareSettlementDataByDateRange(
//   astrologerId,
//   settlementType,
//   startDate,
//   endDate,
//   astrologer,
// ) {
//   let totalAmount = 0;
//   let totalCommission = 0;
//   let tdsAmount = 0;
//   let totalSettlementAmount = 0;
//   let transactionIds = [];
//   let productTransactionIds = [];
//   let poojaTransactionIds = [];
//   let description;

//   const start = moment(startDate).format("YYYY-MM-DD");
//   const end = moment(endDate).format("YYYY-MM-DD");

//   if (settlementType === "service") {
//     const transactions = await Transaction.find({
//       astrologer: astrologerId,
//       isSettled: false,
//       type: { $in: ["chat", "video", "voice"] },
//       status: "success",
//       createdAt: { $gte: startDate, $lte: endDate },
//     });

//     if (transactions.length === 0) return null;

//     const commissionRate = astrologer.commission / 100;
//     transactions.forEach((txn) => {
//       const gross = txn.amount;
//       totalAmount += gross;
//       const commission = gross * commissionRate;
//       totalCommission += commission;
//       const astrologerShare = gross * (1 - commissionRate);
//       const tds = Math.ceil(astrologerShare * 0.1);
//       tdsAmount += tds;
//       totalSettlementAmount += astrologerShare - tds;
//     });
//     transactionIds = transactions.map((txn) => txn._id);

//     description = `Service settlement for astrologer ${astrologer.name} from ${start} to ${end}`;
//   } else if (settlementType === "product") {
//     const referralCode = astrologer.referralCode;
//     const productTransactions = await ProductTransaction.find({
//       referralCode,
//       isSettled: false,
//       deliverStatus: "delivered",
//       status: "success",
//       createdAt: { $gte: startDate, $lte: endDate },
//     });

//     if (productTransactions.length === 0) return null;

//     productTransactions.forEach((txn) => {
//       const gross = txn.referralAmount || 0;
//       totalAmount += gross;
//       const tds = Math.ceil(gross * 0.1);
//       tdsAmount += tds;
//       totalSettlementAmount += gross - tds;
//     });
//     productTransactionIds = productTransactions.map((txn) => txn._id);

//     description = `Product referral settlement for astrologer ${astrologer.name} from ${start} to ${end}`;
//   } else if (settlementType === "pooja") {
//     const poojaTransactions = await PoojaTransaction.find({
//       astrologer: astrologerId,
//       isSettled: false,
//       status: "success",
//       poojaStatus: "complete",
//       createdAt: { $gte: startDate, $lte: endDate },
//     });

//     if (poojaTransactions.length === 0) return null;

//     const commissionRate = astrologer.poojaCommission / 100;
//     poojaTransactions.forEach((txn) => {
//       const gross = txn.amount;
//       totalAmount += gross;
//       const commission = gross * commissionRate;
//       totalCommission += commission;
//       const share = gross * (1 - commissionRate);
//       const tds = Math.ceil(share * 0.1);
//       tdsAmount += tds;
//       totalSettlementAmount += share - tds;
//     });
//     poojaTransactionIds = poojaTransactions.map((txn) => txn._id);

//     description = `Pooja settlement for astrologer ${astrologer.name} from ${start} to ${end}`;
//   } else if (settlementType === "giftCard") {
//     const giftCardTransactions = await Transaction.find({
//       astrologer: astrologerId,
//       isSettled: false,
//       type: "giftCard",
//       status: "success",
//       createdAt: { $gte: startDate, $lte: endDate },
//     });

//     if (giftCardTransactions.length === 0) return null;

//     giftCardTransactions.forEach((txn) => {
//       const gross = txn.referralAmount || 0;
//       totalAmount += gross;
//       const tds = Math.ceil(gross * 0.1);
//       tdsAmount += tds;
//       totalSettlementAmount += gross - tds;
//     });
//     transactionIds = giftCardTransactions.map((txn) => txn._id);

//     description = `Gift card settlement for astrologer ${astrologer.name} from ${start} to ${end}`;
//   }

//   return {
//     astrologer: astrologerId,
//     astrologerName: astrologer.name,
//     startDate,
//     endDate,
//     transactions: transactionIds,
//     productTransaction: productTransactionIds,
//     poojaTransaction: poojaTransactionIds,
//     totalAmount: Math.round(totalAmount * 100) / 100,
//     totalCommission: Math.round(totalCommission * 100) / 100,
//     tdsAmount: Math.round(tdsAmount * 100) / 100,
//     totalSettlementAmount: Math.round(totalSettlementAmount * 100) / 100,
//     settlementType,
//     status: "pending",
//     description,
//   };
// }

// // Helper function to process settlement (create, update wallet, generate invoice)
// async function processSettlement(settlementData) {
//   // Create settlement record
//   const settlement = new Settlement(settlementData);
//   await settlement.save();

//   // Mark transactions as settled
//   if (settlementData.transactions.length > 0) {
//     await Transaction.updateMany(
//       { _id: { $in: settlementData.transactions } },
//       { isSettled: true, settledDate: new Date() },
//     );
//   }

//   if (settlementData.productTransaction.length > 0) {
//     await ProductTransaction.updateMany(
//       { _id: { $in: settlementData.productTransaction } },
//       { isSettled: true },
//     );
//   }

//   if (settlementData.poojaTransaction.length > 0) {
//     await PoojaTransaction.updateMany(
//       { _id: { $in: settlementData.poojaTransaction } },
//       { isSettled: true },
//     );
//   }

//   // Update astrologer wallet
//   const astrologer = await Astrologer.findById(settlementData.astrologer);
//   if (astrologer) {
//     astrologer.wallet.balance += settlementData.totalSettlementAmount;
//     astrologer.wallet.lockedBalance -= settlementData.totalSettlementAmount;
//     await astrologer.save({ validateBeforeSave: false });
//   }

//   // Mark settlement as completed
//   settlement.status = "completed";
//   settlement.settledAt = new Date();
//   await settlement.save();

//   // Generate invoice
//   try {
//     await generateSettlementInvoice(settlement._id);
//   } catch (invoiceError) {
//     console.error("Invoice generation failed:", invoiceError);
//   }

//   return {
//     settlementId: settlement._id,
//     astrologerId: settlementData.astrologer,
//     astrologerName: settlementData.astrologerName,
//     settlementType: settlementData.settlementType,
//     totalAmount: settlementData.totalSettlementAmount,
//     transactionCount:
//       settlementData.transactions.length +
//       settlementData.productTransaction.length +
//       settlementData.poojaTransaction.length,
//     status: "completed",
//   };
// }


// ─── Helper: safely extract astrologer name string from Map or object ───
function getAstrologerName(astrologer) {
  if (!astrologer?.name) return "Unknown";
  if (typeof astrologer.name === "string") return astrologer.name;
  if (astrologer.name instanceof Map) {
    return astrologer.name.get("en") || astrologer.name.get("hi") || "Unknown";
  }
  if (typeof astrologer.name === "object") {
    return astrologer.name.en || astrologer.name.hi || "Unknown";
  }
  return "Unknown";
}

// ─── prepareSettlementDataByIds ───────────────────────────────────────────────
async function prepareSettlementDataByIds(settlementType, transactionIds) {
  let totalAmount = 0;
  let totalCommission = 0;
  let tdsAmount = 0;
  let totalSettlementAmount = 0;
  let txnIds = [];
  let productTxnIds = [];
  let poojaTxnIds = [];
  let astrologerId;
  let astrologer;
  let description;
  let startDate;
  let endDate;

  if (settlementType === "service") {
    const transactions = await Transaction.find({
      _id: { $in: transactionIds },
      isSettled: false,
      type: { $in: ["chat", "video", "voice"] },
      status: "success",
    }).populate("astrologer");

    if (transactions.length === 0) return null;

    astrologerId = transactions[0].astrologer._id;
    astrologer = transactions[0].astrologer;

    const allSameAstrologer = transactions.every(
      (txn) => txn.astrologer._id.toString() === astrologerId.toString(),
    );
    if (!allSameAstrologer) {
      throw new Error("All transactions must belong to the same astrologer");
    }

    const commissionRate = astrologer.commission / 100;
    transactions.forEach((txn) => {
      const gross = txn.amount;
      totalAmount += gross;
      const commission = gross * commissionRate;
      totalCommission += commission;
      const astrologerShare = gross * (1 - commissionRate);
      const tds = Math.ceil(astrologerShare * 0.1);
      tdsAmount += tds;
      totalSettlementAmount += astrologerShare - tds;
    });
    txnIds = transactions.map((txn) => txn._id);

    const dates = transactions.map((txn) => txn.createdAt);
    startDate = new Date(Math.min(...dates));
    endDate = new Date(Math.max(...dates));

    // ✅ FIX: use getAstrologerName() instead of astrologer.name directly
    description = `Service settlement for astrologer ${getAstrologerName(astrologer)} from ${moment(startDate).format("YYYY-MM-DD")} to ${moment(endDate).format("YYYY-MM-DD")}`;

  } else if (settlementType === "product") {
    const productTransactions = await ProductTransaction.find({
      _id: { $in: transactionIds },
      isSettled: false,
      deliverStatus: "delivered",
      status: "success",
    });

    if (productTransactions.length === 0) return null;

    const referralCode = productTransactions[0].referralCode;
    astrologer = await Astrologer.findOne({ referralCode }).select(
      "name email commission poojaCommission giftCommission referralCode",
    );
    if (!astrologer) {
      throw new Error("Astrologer not found for the referral code");
    }
    astrologerId = astrologer._id;

    const allSameReferral = productTransactions.every(
      (txn) => txn.referralCode === referralCode,
    );
    if (!allSameReferral) {
      throw new Error("All transactions must have the same referral code");
    }

    productTransactions.forEach((txn) => {
      const gross = txn.referralAmount || 0;
      totalAmount += gross;
      const tds = Math.ceil(gross * 0.1);
      tdsAmount += tds;
      totalSettlementAmount += gross - tds;
    });
    productTxnIds = productTransactions.map((txn) => txn._id);

    const dates = productTransactions.map((txn) => txn.createdAt);
    startDate = new Date(Math.min(...dates));
    endDate = new Date(Math.max(...dates));

    // ✅ FIX
    description = `Product referral settlement for astrologer ${getAstrologerName(astrologer)} from ${moment(startDate).format("YYYY-MM-DD")} to ${moment(endDate).format("YYYY-MM-DD")}`;

  } else if (settlementType === "pooja") {
    const poojaTransactions = await PoojaTransaction.find({
      _id: { $in: transactionIds },
      isSettled: false,
      status: "success",
      poojaStatus: "complete",
    }).populate("astrologer");

    if (poojaTransactions.length === 0) return null;

    astrologerId = poojaTransactions[0].astrologer._id;
    astrologer = poojaTransactions[0].astrologer;

    const allSameAstrologer = poojaTransactions.every(
      (txn) => txn.astrologer._id.toString() === astrologerId.toString(),
    );
    if (!allSameAstrologer) {
      throw new Error("All transactions must belong to the same astrologer");
    }

    const commissionRate = astrologer.poojaCommission / 100;
    poojaTransactions.forEach((txn) => {
      const gross = txn.amount;
      totalAmount += gross;
      const commission = gross * commissionRate;
      totalCommission += commission;
      const share = gross * (1 - commissionRate);
      const tds = Math.ceil(share * 0.1);
      tdsAmount += tds;
      totalSettlementAmount += share - tds;
    });
    poojaTxnIds = poojaTransactions.map((txn) => txn._id);

    const dates = poojaTransactions.map((txn) => txn.createdAt);
    startDate = new Date(Math.min(...dates));
    endDate = new Date(Math.max(...dates));

    // ✅ FIX
    description = `Pooja settlement for astrologer ${getAstrologerName(astrologer)} from ${moment(startDate).format("YYYY-MM-DD")} to ${moment(endDate).format("YYYY-MM-DD")}`;

  } else if (settlementType === "giftCard") {
    const giftCardTransactions = await Transaction.find({
      _id: { $in: transactionIds },
      isSettled: false,
      type: "giftCard",
      status: "success",
    }).populate("astrologer");

    if (giftCardTransactions.length === 0) return null;

    astrologerId = giftCardTransactions[0].astrologer._id;
    astrologer = giftCardTransactions[0].astrologer;

    const allSameAstrologer = giftCardTransactions.every(
      (txn) => txn.astrologer._id.toString() === astrologerId.toString(),
    );
    if (!allSameAstrologer) {
      throw new Error("All transactions must belong to the same astrologer");
    }

    const commissionRate = astrologer.giftCommission / 100; // ✅ use giftCommission
    giftCardTransactions.forEach((txn) => {
      const gross = txn.amount;
      totalAmount += gross;
      const commission = gross * commissionRate;
      totalCommission += commission;
      const astrologerShare = gross * (1 - commissionRate);
      const tds = Math.ceil(astrologerShare * 0.1);
      tdsAmount += tds;
      totalSettlementAmount += astrologerShare - tds;
    });
    txnIds = giftCardTransactions.map((txn) => txn._id);

    const dates = giftCardTransactions.map((txn) => txn.createdAt);
    startDate = new Date(Math.min(...dates));
    endDate = new Date(Math.max(...dates));

    // ✅ FIX
    description = `Gift card settlement for astrologer ${getAstrologerName(astrologer)} from ${moment(startDate).format("YYYY-MM-DD")} to ${moment(endDate).format("YYYY-MM-DD")}`;
  }

  return {
    astrologer: astrologerId,
    astrologerName: astrologer.name,
    startDate,
    endDate,
    transactions: txnIds,
    productTransaction: productTxnIds,
    poojaTransaction: poojaTxnIds,
    totalAmount: Math.round(totalAmount * 100) / 100,
    totalCommission: Math.round(totalCommission * 100) / 100,
    tdsAmount: Math.round(tdsAmount * 100) / 100,
    totalSettlementAmount: Math.round(totalSettlementAmount * 100) / 100,
    settlementType,
    status: "pending",
    description,
  };
}

// ─── prepareSettlementDataByDateRange ────────────────────────────────────────
async function prepareSettlementDataByDateRange(
  astrologerId,
  settlementType,
  startDate,
  endDate,
  astrologer,
) {
  let totalAmount = 0;
  let totalCommission = 0;
  let tdsAmount = 0;
  let totalSettlementAmount = 0;
  let transactionIds = [];
  let productTransactionIds = [];
  let poojaTransactionIds = [];
  let description;

  const start = moment(startDate).format("YYYY-MM-DD");
  const end = moment(endDate).format("YYYY-MM-DD");

  // ✅ FIX: extract name string once for use in all descriptions
  const astrologerName = getAstrologerName(astrologer);

  if (settlementType === "service") {
    const transactions = await Transaction.find({
      astrologer: astrologerId,
      isSettled: false,
      type: { $in: ["chat", "video", "voice"] },
      status: "success",
      createdAt: { $gte: startDate, $lte: endDate },
    });

    if (transactions.length === 0) return null;

    const commissionRate = astrologer.commission / 100;
    transactions.forEach((txn) => {
      const gross = txn.amount;
      totalAmount += gross;
      const commission = gross * commissionRate;
      totalCommission += commission;
      const astrologerShare = gross * (1 - commissionRate);
      const tds = Math.ceil(astrologerShare * 0.1);
      tdsAmount += tds;
      totalSettlementAmount += astrologerShare - tds;
    });
    transactionIds = transactions.map((txn) => txn._id);

    // ✅ FIX
    description = `Service settlement for astrologer ${astrologerName} from ${start} to ${end}`;

  } else if (settlementType === "product") {
    const referralCode = astrologer.referralCode;
    const productTransactions = await ProductTransaction.find({
      referralCode,
      isSettled: false,
      deliverStatus: "delivered",
      status: "success",
      createdAt: { $gte: startDate, $lte: endDate },
    });

    if (productTransactions.length === 0) return null;

    productTransactions.forEach((txn) => {
      const gross = txn.referralAmount || 0;
      totalAmount += gross;
      const tds = Math.ceil(gross * 0.1);
      tdsAmount += tds;
      totalSettlementAmount += gross - tds;
    });
    productTransactionIds = productTransactions.map((txn) => txn._id);

    // ✅ FIX
    description = `Product referral settlement for astrologer ${astrologerName} from ${start} to ${end}`;

  } else if (settlementType === "pooja") {
    const poojaTransactions = await PoojaTransaction.find({
      astrologer: astrologerId,
      isSettled: false,
      status: "success",
      poojaStatus: "complete",
      createdAt: { $gte: startDate, $lte: endDate },
    });

    if (poojaTransactions.length === 0) return null;

    const commissionRate = astrologer.poojaCommission / 100;
    poojaTransactions.forEach((txn) => {
      const gross = txn.amount;
      totalAmount += gross;
      const commission = gross * commissionRate;
      totalCommission += commission;
      const share = gross * (1 - commissionRate);
      const tds = Math.ceil(share * 0.1);
      tdsAmount += tds;
      totalSettlementAmount += share - tds;
    });
    poojaTransactionIds = poojaTransactions.map((txn) => txn._id);

    // ✅ FIX
    description = `Pooja settlement for astrologer ${astrologerName} from ${start} to ${end}`;

  } else if (settlementType === "giftCard") {
    const giftCardTransactions = await Transaction.find({
      astrologer: astrologerId,
      isSettled: false,
      type: "giftCard",
      status: "success",
      createdAt: { $gte: startDate, $lte: endDate },
    });

    if (giftCardTransactions.length === 0) return null;

    const commissionRate = astrologer.giftCommission / 100; // ✅ use giftCommission
    giftCardTransactions.forEach((txn) => {
      const gross = txn.amount;
      totalAmount += gross;
      const commission = gross * commissionRate;
      totalCommission += commission;
      const astrologerShare = gross * (1 - commissionRate);
      const tds = Math.ceil(astrologerShare * 0.1);
      tdsAmount += tds;
      totalSettlementAmount += astrologerShare - tds;
    });
    transactionIds = giftCardTransactions.map((txn) => txn._id);

    // ✅ FIX
    description = `Gift card settlement for astrologer ${astrologerName} from ${start} to ${end}`;
  }

  return {
    astrologer: astrologerId,
    astrologerName: astrologer.name,
    startDate,
    endDate,
    transactions: transactionIds,
    productTransaction: productTransactionIds,
    poojaTransaction: poojaTransactionIds,
    totalAmount: Math.round(totalAmount * 100) / 100,
    totalCommission: Math.round(totalCommission * 100) / 100,
    tdsAmount: Math.round(tdsAmount * 100) / 100,
    totalSettlementAmount: Math.round(totalSettlementAmount * 100) / 100,
    settlementType,
    status: "pending",
    description,
  };
}

// ─── processSettlement ────────────────────────────────────────────────────────
async function processSettlement(settlementData) {
  const settlement = new Settlement(settlementData);
  await settlement.save();

  if (settlementData.transactions.length > 0) {
    await Transaction.updateMany(
      { _id: { $in: settlementData.transactions } },
      { isSettled: true, settledDate: new Date() },
    );
  }

  if (settlementData.productTransaction.length > 0) {
    await ProductTransaction.updateMany(
      { _id: { $in: settlementData.productTransaction } },
      { isSettled: true },
    );
  }

  if (settlementData.poojaTransaction.length > 0) {
    await PoojaTransaction.updateMany(
      { _id: { $in: settlementData.poojaTransaction } },
      { isSettled: true },
    );
  }

  const astrologer = await Astrologer.findById(settlementData.astrologer);
  if (astrologer) {
    astrologer.wallet.balance += settlementData.totalSettlementAmount;
    astrologer.wallet.lockedBalance -= settlementData.totalSettlementAmount;
    await astrologer.save({ validateBeforeSave: false });
  }

  settlement.status = "completed";
  settlement.settledAt = new Date();
  await settlement.save();

  try {
    await generateSettlementInvoice(settlement._id);
  } catch (invoiceError) {
    console.error("Invoice generation failed:", invoiceError);
  }

  return {
    settlementId: settlement._id,
    astrologerId: settlementData.astrologer,
    astrologerName: settlementData.astrologerName,
    settlementType: settlementData.settlementType,
    totalAmount: settlementData.totalSettlementAmount,
    transactionCount:
      settlementData.transactions.length +
      settlementData.productTransaction.length +
      settlementData.poojaTransaction.length,
    status: "completed",
  };
}

// ─── bulkSettleRecords ────────────────────────────────────────────────────────
exports.bulkSettleRecords = catchAsync(async (req, res, next) => {
  const {
    settleAll = false,
    settlements = [],
    startDate,
    endDate,
    astrologerIds = [],
  } = req.body;

  if (!settleAll && (!settlements || settlements.length === 0)) {
    return next(
      new AppError(
        "Either set settleAll to true or provide settlements array",
        400,
      ),
    );
  }

  const createdSettlements = [];
  const errors = [];

  if (settleAll) {
    const start = startDate
      ? moment(startDate, "YYYY-MM-DD").tz("Asia/Kolkata").startOf("day")
      : moment().tz("Asia/Kolkata").startOf("month");

    const end = endDate
      ? moment(endDate, "YYYY-MM-DD").tz("Asia/Kolkata").endOf("day")
      : moment().tz("Asia/Kolkata").endOf("month");

    if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
      return next(new AppError("Invalid date range", 400));
    }

    let astrologerQuery = {};
    if (astrologerIds?.length > 0) {
      const invalidIds = astrologerIds.filter(
        (id) => !mongoose.Types.ObjectId.isValid(id),
      );
      if (invalidIds.length > 0) {
        return next(
          new AppError(`Invalid astrologer IDs: ${invalidIds.join(", ")}`, 400),
        );
      }
      astrologerQuery = {
        _id: {
          $in: astrologerIds.map((id) => new mongoose.Types.ObjectId(id)),
        },
      };
    }

    // ✅ FIX: added giftCommission to select
    const astrologers = await Astrologer.find(astrologerQuery).select(
      "name email commission poojaCommission giftCommission referralCode",
    );

    if (astrologers.length === 0) {
      return res.status(200).json({
        status: true,
        message: "No astrologers found",
        data: {
          settled: [],
          errors: [],
          summary: { totalSettled: 0, totalFailed: 0, totalAmount: 0 },
        },
      });
    }

    for (const astrologer of astrologers) {
      for (const type of ["service", "product", "pooja", "giftCard"]) {
        try {
          const settlementData = await prepareSettlementDataByDateRange(
            astrologer._id,
            type,
            start.toDate(),
            end.toDate(),
            astrologer,
          );

          if (settlementData && settlementData.totalAmount > 0) {
            console.log(
              `Before processSettlement → ${type} ${getAstrologerName(astrologer)}:`,
              {
                totalAmount: settlementData.totalAmount,
                fixed2: Number(settlementData.totalAmount).toFixed(2),
              },
            );

            const result = await processSettlement(settlementData);

            console.log(`After processSettlement → saved amount:`, result?.totalAmount);

            createdSettlements.push(result);
          }
        } catch (err) {
          errors.push({
            astrologerId: astrologer._id,
            astrologerName: astrologer.name,
            settlementType: type,
            error: err.message,
          });
        }
      }
    }
  } else {
    for (const settlement of settlements) {
      const { settlementType, transactionIds } = settlement;

      if (
        !settlementType ||
        !Array.isArray(transactionIds) ||
        transactionIds.length === 0
      ) {
        errors.push({
          settlementType,
          error: "Missing settlementType or transactionIds array",
        });
        continue;
      }

      if (!["service", "product", "pooja", "giftCard"].includes(settlementType)) {
        errors.push({ settlementType, error: "Invalid settlement type" });
        continue;
      }

      try {
        const settlementData = await prepareSettlementDataByIds(
          settlementType,
          transactionIds,
        );

        if (!settlementData || settlementData.totalAmount <= 0) {
          errors.push({
            settlementType,
            transactionIds,
            error: "No valid transactions or amount ≤ 0",
          });
          continue;
        }

        console.log(`Before specific settlement → ${settlementType}:`, {
          totalAmount: settlementData.totalAmount,
          fixed2: Number(settlementData.totalAmount).toFixed(2),
        });

        const result = await processSettlement(settlementData);

        console.log(`After → saved:`, result?.totalAmount);

        createdSettlements.push(result);
      } catch (err) {
        errors.push({
          settlementType,
          transactionIds,
          error: err.message,
        });
      }
    }
  }

  const totalAmount = createdSettlements.reduce(
    (sum, s) => sum + (Number(s?.totalAmount) || 0),
    0,
  );

  res.status(200).json({
    status: true,
    message:
      createdSettlements.length > 0
        ? `Settled ${createdSettlements.length} record(s)`
        : errors.length > 0
          ? "No records settled due to errors"
          : "No records settled",
    data: {
      settled: createdSettlements,
      errors,
      summary: {
        totalSettled: createdSettlements.length,
        totalFailed: errors.length,
        totalAmount: Number(totalAmount.toFixed(2)),
      },
    },
  });
});
