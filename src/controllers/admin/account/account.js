// controllers/admin/accounts/accountsController.js
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const WithdrawalRequest = require("../../../models/withdrawalRequest");
const PayoutBatch = require("../../../models/payoutBatch");
const moment = require("moment-timezone");

moment.tz.setDefault("Asia/Kolkata");
const roundTo2 = (n) => Math.round(Number(n || 0) * 100) / 100;

/**
 * GET /api/admin/accounts/dashboard
 * Query (optional):
 *   startDate=YYYY-MM-DD
 *   endDate=YYYY-MM-DD
 * Default: current month start → today
 */
exports.getAccountsDashboard = catchAsync(async (req, res) => {
  const start = req.query.startDate
    ? moment(req.query.startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");

  const end = req.query.endDate
    ? moment(req.query.endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return res.status(400).json({
      status: false,
      message: "Invalid date range",
    });
  }

  // ─── KPIs: paid withdrawals in period ───
  const mtdAgg = await WithdrawalRequest.aggregate([
    {
      $match: {
        status: "paid",
        paidAt: { $gte: start.toDate(), $lte: end.toDate() },
      },
    },
    {
      $group: {
        _id: null,
        grossPayouts: { $sum: "$grossAmount" },
        gstDeducted: { $sum: "$gstAmount" },
        tdsDeducted: { $sum: "$tdsAmount" },
        netDisbursed: { $sum: "$netPayable" },
        count: { $sum: 1 },
      },
    },
  ]);

  const mtd = mtdAgg[0] || {
    grossPayouts: 0,
    gstDeducted: 0,
    tdsDeducted: 0,
    netDisbursed: 0,
    count: 0,
  };

  // ─── Last 6 batches (payout composition chart) ───
  const lastBatches = await PayoutBatch.find({
    status: { $in: ["imported", "exported", "awaiting_import"] },
  })
    .sort({ generatedAt: -1 })
    .limit(6)
    .select(
      "batchId generatedAt importedAt totalRequests totalGross totalGst totalTds totalNet status",
    )
    .lean();

  // Chart: oldest → newest for UI bars
  const chartBatches = [...lastBatches].reverse().map((b) => {
    const gross = b.totalGross || 0;
    const net = b.totalNet || 0;
    const gst = b.totalGst || 0;
    const tds = b.totalTds || 0;
    return {
      batchId: b.batchId,
      label: moment(b.generatedAt).format("DD MMM"),
      generatedAt: b.generatedAt,
      totalGross: roundTo2(gross),
      totalGst: roundTo2(gst),
      totalTds: roundTo2(tds),
      totalNet: roundTo2(net),
      // percentages for stacked bar (avoid div by 0)
      pctNet: gross > 0 ? roundTo2((net / gross) * 100) : 0,
      pctGst: gross > 0 ? roundTo2((gst / gross) * 100) : 0,
      pctTds: gross > 0 ? roundTo2((tds / gross) * 100) : 0,
      status: b.status,
    };
  });

  // ─── Batches needing reconciliation ───
  // imported + recon still pending
  const reconFilter = {
    status: "imported",
    $or: [
      { reconStatus: "pending" },
      { reconStatus: { $exists: false } }, // old batches without field
    ],
  };

  const batchesNeedingRecon = await PayoutBatch.find(reconFilter)
    .sort({ importedAt: -1 })
    .limit(10)
    .select(
      "batchId importedAt totalRequests totalNet totalGross totalGst totalTds reconStatus status",
    )
    .lean();

  res.status(200).json({
    status: true,
    message: "Accounts dashboard fetched successfully",
    data: {
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
        label: `${start.format("D MMM YYYY")} – ${end.format("D MMM YYYY")}`,
      },
      kpis: {
        grossPayouts: roundTo2(mtd.grossPayouts),
        gstDeducted: roundTo2(mtd.gstDeducted),
        tdsDeducted: roundTo2(mtd.tdsDeducted),
        netDisbursed: roundTo2(mtd.netDisbursed),
        paidCount: mtd.count,
      },
      payoutComposition: chartBatches,
      batchesNeedingReconciliation: batchesNeedingRecon.map((b) => ({
        id: b._id,
        batchId: b.batchId,
        importedAt: b.importedAt,
        totalRequests: b.totalRequests,
        totalNet: roundTo2(b.totalNet),
        totalGross: roundTo2(b.totalGross),
        reconStatus: b.reconStatus || "pending",
        // UI chip: Pending Review (mismatch logic later on recon page)
        displayStatus: "Pending Review",
      })),
    },
  });
});