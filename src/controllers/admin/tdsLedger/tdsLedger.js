const mongoose = require("mongoose");
const moment = require("moment-timezone");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const WithdrawalRequest = require("../../../models/withdrawalRequest");
const Astrologer = require("../../../models/asteroLogerSchema");

moment.tz.setDefault("Asia/Kolkata");
const roundTo2 = (n) => Math.round(Number(n || 0) * 100) / 100;

/**
 * GET /api/admin/accounts/gst-tds-ledger
 *
 * Query:
 *   startDate      YYYY-MM-DD  (default month start)
 *   endDate        YYYY-MM-DD  (default today)
 *   astrologerId   ObjectId | all
 *   search         PAN / requestId / name / mobile
 *   form16aStatus  not_generated | draft | issued | all
 *   page, limit
 */
exports.getGstTdsLedger = catchAsync(async (req, res, next) => {
  const {
    startDate,
    endDate,
    astrologerId,
    search,
    form16aStatus,
    page = 1,
    limit = 20,
  } = req.query;

  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");

  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const filter = {
    status: "paid",
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
  };

  if (astrologerId && astrologerId !== "all") {
    if (!mongoose.Types.ObjectId.isValid(astrologerId)) {
      return next(new AppError("Invalid astrologerId", 400));
    }
    filter.astrologer = new mongoose.Types.ObjectId(astrologerId);
  }

  if (form16aStatus && form16aStatus !== "all") {
    filter.form16aStatus = form16aStatus;
  }

  if (search && String(search).trim()) {
    const q = String(search).trim();
    const matchingAstros = await Astrologer.find({
      $or: [
        { panNumber: { $regex: q, $options: "i" } },
        { mobile: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
        { "name.en": { $regex: q, $options: "i" } },
        { "name.hi": { $regex: q, $options: "i" } },
      ],
    }).select("_id");

    const astroIds = matchingAstros.map((a) => a._id);

    filter.$or = [
      { requestId: { $regex: q, $options: "i" } },
      ...(astroIds.length ? [{ astrologer: { $in: astroIds } }] : []),
    ];
  }

  const pageNum = parseInt(page, 10) || 1;
  const limitNum = parseInt(limit, 10) || 20;
  const skip = (pageNum - 1) * limitNum;

  const [rows, total, totalsAgg] = await Promise.all([
    WithdrawalRequest.find(filter)
      .populate("astrologer", "name email mobile panNumber gstNumber")
      .populate("batch", "batchId")
      .sort({ paidAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    WithdrawalRequest.countDocuments(filter),
    WithdrawalRequest.aggregate([
      { $match: filter },
      {
        $group: {
          _id: null,
          totalGross: { $sum: "$grossAmount" },
          totalGst: { $sum: "$gstAmount" },
          totalTds: { $sum: "$tdsAmount" },
          totalNet: { $sum: "$netPayable" },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const totals = totalsAgg[0] || {
    totalGross: 0,
    totalGst: 0,
    totalTds: 0,
    totalNet: 0,
    count: 0,
  };

  const certificateLabel = (status) => {
    switch (status) {
      case "issued":
        return "Issued";
      case "draft":
        return "Form 16A — Draft";
      default:
        return "Not Generated";
    }
  };

  res.status(200).json({
    status: true,
    message: "GST / TDS ledger fetched successfully",
    data: rows.map((r) => ({
      id: r._id,
      requestId: r.requestId || String(r._id),
      astrologer: {
        id: r.astrologer?._id,
        name: r.astrologer?.name,
        email: r.astrologer?.email,
        mobile: r.astrologer?.mobile,
      },
      pan: r.astrologer?.panNumber || "",
      gstNumber: r.astrologer?.gstNumber || "",
      grossAmount: roundTo2(r.grossAmount),
      gstAmount: roundTo2(r.gstAmount || 0),
      tdsAmount: roundTo2(r.tdsAmount || 0),
      netPayable: roundTo2(r.netPayable),
      paidAt: r.paidAt,
      paidOn: r.paidAt
        ? moment(r.paidAt).tz("Asia/Kolkata").format("DD MMM YYYY")
        : "",
      utr: r.utr || "",
      batchId: r.batch?.batchId || null,
      form16aStatus: r.form16aStatus || "not_generated",
      certificateLabel: certificateLabel(r.form16aStatus),
    })),
    totals: {
      count: totals.count,
      totalGross: roundTo2(totals.totalGross),
      totalGst: roundTo2(totals.totalGst),
      totalTds: roundTo2(totals.totalTds),
      totalNet: roundTo2(totals.totalNet),
    },
    filters: {
      startDate: start.format("YYYY-MM-DD"),
      endDate: end.format("YYYY-MM-DD"),
      astrologerId: astrologerId || "all",
      search: search || "",
      form16aStatus: form16aStatus || "all",
    },
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  });
});

/**
 * GET /api/admin/accounts/gst-tds-ledger/export
 * Same filters → CSV download
 */
exports.exportGstTdsLedgerCsv = catchAsync(async (req, res, next) => {
  const { startDate, endDate, astrologerId, search, form16aStatus } = req.query;

  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");

  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const filter = {
    status: "paid",
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
  };

  if (astrologerId && astrologerId !== "all") {
    if (!mongoose.Types.ObjectId.isValid(astrologerId)) {
      return next(new AppError("Invalid astrologerId", 400));
    }
    filter.astrologer = new mongoose.Types.ObjectId(astrologerId);
  }

  if (form16aStatus && form16aStatus !== "all") {
    filter.form16aStatus = form16aStatus;
  }

  if (search && String(search).trim()) {
    const q = String(search).trim();
    const matchingAstros = await Astrologer.find({
      $or: [
        { panNumber: { $regex: q, $options: "i" } },
        { mobile: { $regex: q, $options: "i" } },
        { "name.en": { $regex: q, $options: "i" } },
        { "name.hi": { $regex: q, $options: "i" } },
      ],
    }).select("_id");

    const astroIds = matchingAstros.map((a) => a._id);
    filter.$or = [
      { requestId: { $regex: q, $options: "i" } },
      ...(astroIds.length ? [{ astrologer: { $in: astroIds } }] : []),
    ];
  }

  const rows = await WithdrawalRequest.find(filter)
    .populate("astrologer", "name email mobile panNumber")
    .sort({ paidAt: -1 })
    .lean();

  const getName = (name) => {
    if (!name) return "";
    if (typeof name === "string") return name;
    return name.en || name.hi || "";
  };

  const header = [
    "Request ID",
    "Astrologer",
    "PAN",
    "Gross",
    "GST (18%)",
    "TDS (10%)",
    "Net Paid",
    "Paid On",
    "UTR",
    "Form 16A Status",
  ];

  const lines = [header.join(",")];

  rows.forEach((r) => {
    const paidOn = r.paidAt
      ? moment(r.paidAt).tz("Asia/Kolkata").format("YYYY-MM-DD HH:mm")
      : "";
    lines.push(
      [
        r.requestId || "",
        `"${getName(r.astrologer?.name).replace(/"/g, '""')}"`,
        r.astrologer?.panNumber || "",
        roundTo2(r.grossAmount),
        roundTo2(r.gstAmount || 0),
        roundTo2(r.tdsAmount || 0),
        roundTo2(r.netPayable),
        paidOn,
        r.utr || "",
        r.form16aStatus || "not_generated",
      ].join(","),
    );
  });

  const csv = lines.join("\n");
  const fileName = `gst_tds_ledger_${start.format("YYYYMMDD")}_${end.format("YYYYMMDD")}.csv`;

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.status(200).send(csv);
});