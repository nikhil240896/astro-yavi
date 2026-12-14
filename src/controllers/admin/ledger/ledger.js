// controllers/admin/accounts/accountsController.js  (add these)

const mongoose = require("mongoose");
const Astrologer = require("../../../models/asteroLogerSchema");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const WithdrawalRequest = require("../../../models/withdrawalRequest");
const moment = require("moment-timezone");
const PayoutBatch = require("../../../models/payoutBatch");
const Transaction = require("../../../models/transaction");
const PoojaTransaction = require("../../../models/poojaTransaction");
const ProductTransaction = require("../../../models/productTransaction");

moment.tz.setDefault("Asia/Kolkata");
const roundTo2 = (n) => Math.round(Number(n || 0) * 100) / 100;// WithdrawalRequest, moment, roundTo2 already imported

/**
 * GET /api/admin/accounts/gst-tds-ledger
 *
 * Query:
 *   startDate   = YYYY-MM-DD   (default: month start)
 *   endDate     = YYYY-MM-DD   (default: today)
 *   astrologerId = ObjectId | "all"
 *   search      = PAN / requestId / name / mobile
 *   form16aStatus = not_generated | draft | issued | all
 *   page, limit
 *
 * Only status: "paid" withdrawals (actual GST/TDS deducted & paid)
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





/**
 * GET /api/admin/accounts/ledger/accounts
 */
exports.getLedgerAccounts = catchAsync(async (req, res) => {
  const { search = "" } = req.query;

  const astroFilter = { isDeleted: { $ne: true } };
  if (search) {
    astroFilter.$or = [
      { "name.en": { $regex: search, $options: "i" } },
      { "name.hi": { $regex: search, $options: "i" } },
      { mobile: { $regex: search, $options: "i" } },
      { panNumber: { $regex: search, $options: "i" } },
    ];
  }

  const astrologers = await Astrologer.find(astroFilter)
    .select("name panNumber mobile")
    .sort({ "name.en": 1 })
    .limit(100)
    .lean();

  const getName = (n) => {
    if (!n) return "Astrologer";
    if (typeof n === "string") return n;
    return n.en || n.hi || "Astrologer";
  };

  res.status(200).json({
    status: true,
    message: "Ledger accounts fetched",
    data: {
      groups: [
        {
          label: "Astrologer Payable",
          accounts: astrologers.map((a) => ({
            type: "astrologer",
            id: a._id,
            label: `${getName(a.name)} — Astrologer Payable A/c`,
            pan: a.panNumber || "",
          })),
        },
        {
          label: "Statutory",
          accounts: [
            { type: "gst", id: "gst", label: "GST Payable (Output) A/c" },
            { type: "tds", id: "tds", label: "TDS Payable (Sec 194J) A/c" },
          ],
        },
        {
          label: "Bank",
          accounts: [
            { type: "bank", id: "bank", label: "AstroYavi Payout Bank A/c" },
          ],
        },
      ],
    },
  });
});

/**
 * GET /api/admin/accounts/ledger
 * Query: type=astrologer|gst|tds|bank, id=..., startDate, endDate
 */
exports.getLedgerBook = catchAsync(async (req, res, next) => {
  const { type = "astrologer" } = req.query;

  const start = req.query.startDate
    ? moment(req.query.startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");
  const end = req.query.endDate
    ? moment(req.query.endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  if (type === "astrologer") {
    return getAstrologerPayableLedger(req, res, next, start, end);
  }
  if (type === "gst") {
    return getGstPayableLedger(req, res, next, start, end);
  }
  if (type === "tds") {
    return getTdsPayableLedger(req, res, next, start, end);
  }
  if (type === "bank") {
    return getBankLedger(req, res, next, start, end);
  }

  return next(new AppError("Invalid ledger type", 400));
});

// ═══════════════════════════════════════════════════
// Astrologer Payable A/c
// ═══════════════════════════════════════════════════
async function getAstrologerPayableLedger(req, res, next, start, end) {
  const { id } = req.query;
  if (!id || !mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Astrologer id is required", 400));
  }

  const astrologer = await Astrologer.findById(id)
    .select("name panNumber email mobile referralCode")
    .lean();
  if (!astrologer) return next(new AppError("Astrologer not found", 404));

  const getName = (n) => {
    if (!n) return "Astrologer";
    if (typeof n === "string") return n;
    return n.en || n.hi || "Astrologer";
  };
  const name = getName(astrologer.name);
  const astroOid = new mongoose.Types.ObjectId(id);
  const earningTypes = ["chat", "video", "voice", "giftCard", "whatsapp"];

  // ─── Opening: credits − debits before start ───
  const productMatchBefore = {
    paymentStatus: "success",
    deliverStatus: "delivered",
    referralAmount: { $gt: 0 },
    createdAt: { $lt: start.toDate() },
  };
  if (astrologer.referralCode) {
    productMatchBefore.$or = [
      { astrologer: astroOid },
      { referralCode: astrologer.referralCode },
    ];
  } else {
    productMatchBefore.astrologer = astroOid;
  }

  const [openTxn, openPooja, openProduct, openWd] = await Promise.all([
    Transaction.aggregate([
      {
        $match: {
          astrologer: astroOid,
          status: "success",
          type: { $in: earningTypes },
          createdAt: { $lt: start.toDate() },
        },
      },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $cond: [
                { $gt: [{ $ifNull: ["$referralAmount", 0] }, 0] },
                "$referralAmount",
                {
                  $subtract: [
                    "$amount",
                    { $ifNull: ["$commissionAmount", 0] },
                  ],
                },
              ],
            },
          },
        },
      },
    ]),
    PoojaTransaction.aggregate([
      {
        $match: {
          astrologer: astroOid,
          status: "success",
          poojaStatus: "complete",
          createdAt: { $lt: start.toDate() },
        },
      },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $cond: [
                { $gt: [{ $ifNull: ["$referralAmount", 0] }, 0] },
                "$referralAmount",
                {
                  $subtract: [
                    "$amount",
                    { $ifNull: ["$commissionAmount", 0] },
                  ],
                },
              ],
            },
          },
        },
      },
    ]),
    ProductTransaction.aggregate([
      { $match: productMatchBefore },
      { $group: { _id: null, total: { $sum: "$referralAmount" } } },
    ]),
    WithdrawalRequest.aggregate([
      {
        $match: {
          astrologer: astroOid,
          status: "paid",
          paidAt: { $lt: start.toDate() },
        },
      },
      { $group: { _id: null, total: { $sum: "$grossAmount" } } },
    ]),
  ]);

  const openingCredit =
    (openTxn[0]?.total || 0) +
    (openPooja[0]?.total || 0) +
    (openProduct[0]?.total || 0);
  const openingDebit = openWd[0]?.total || 0;
  let opening = roundTo2(openingCredit - openingDebit);

  // ─── Period entries ───
  const productMatchPeriod = {
    paymentStatus: "success",
    deliverStatus: "delivered",
    referralAmount: { $gt: 0 },
    createdAt: { $gte: start.toDate(), $lte: end.toDate() },
  };
  if (astrologer.referralCode) {
    productMatchPeriod.$or = [
      { astrologer: astroOid },
      { referralCode: astrologer.referralCode },
    ];
  } else {
    productMatchPeriod.astrologer = astroOid;
  }

  const [txns, poojas, products, withdrawals] = await Promise.all([
    Transaction.find({
      astrologer: id,
      status: "success",
      type: { $in: earningTypes },
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    })
      .sort({ createdAt: 1 })
      .lean(),
    PoojaTransaction.find({
      astrologer: id,
      status: "success",
      poojaStatus: "complete",
      createdAt: { $gte: start.toDate(), $lte: end.toDate() },
    })
      .populate("pooja", "name")
      .sort({ createdAt: 1 })
      .lean(),
    ProductTransaction.find(productMatchPeriod).sort({ createdAt: 1 }).lean(),
    WithdrawalRequest.find({
      astrologer: id,
      status: "paid",
      paidAt: { $gte: start.toDate(), $lte: end.toDate() },
    })
      .sort({ paidAt: 1 })
      .lean(),
  ]);

  const entries = [];

  // Session / gift credits
  txns.forEach((t) => {
    const credit = roundTo2(
      t.referralAmount > 0
        ? t.referralAmount
        : (t.amount || 0) - (t.commissionAmount || 0),
    );
    if (credit <= 0) return;
    const typeLabel =
      t.type === "giftCard"
        ? "Gift Card Earning Credited"
        : `Session Earning Credited — ${t.type}`;
    entries.push({
      date: t.createdAt,
      particulars: typeLabel,
      vchType: "Journal",
      vchNo: t.orderId || String(t._id).slice(-6).toUpperCase(),
      debit: 0,
      credit,
    });
  });

  // Pooja credits (net after commission)
  poojas.forEach((p) => {
    const credit = roundTo2(
      p.referralAmount > 0
        ? p.referralAmount
        : p.commissionAmount != null
          ? (p.amount || 0) - (p.commissionAmount || 0)
          : p.amount || 0,
    );
    if (credit <= 0) return;

    const poojaName =
      typeof p.pooja?.name === "string"
        ? p.pooja.name
        : p.pooja?.name?.en || "Pooja";

    entries.push({
      date: p.createdAt,
      particulars: `Pooja Earning Credited — ${poojaName}`,
      vchType: "Journal",
      vchNo: p.orderId || String(p._id).slice(-6).toUpperCase(),
      debit: 0,
      credit,
    });
  });

  // Product referral credits
  products.forEach((p) => {
    const credit = roundTo2(p.referralAmount || 0);
    if (credit <= 0) return;
    entries.push({
      date: p.createdAt,
      particulars: "Product Referral Credited",
      vchType: "Journal",
      vchNo: p.orderId || String(p._id).slice(-6).toUpperCase(),
      debit: 0,
      credit,
    });
  });

  // Withdrawals (gross debit)
  withdrawals.forEach((w) => {
    const debit = roundTo2(w.grossAmount || 0);
    entries.push({
      date: w.paidAt || w.createdAt,
      particulars: `Withdrawal Settled — Net ₹${roundTo2(w.netPayable)} to bank + GST ₹${roundTo2(w.gstAmount || 0)} + TDS ₹${roundTo2(w.tdsAmount || 0)}`,
      vchType: "Payment",
      vchNo: w.requestId || String(w._id).slice(-6),
      debit,
      credit: 0,
    });
  });

  entries.sort((a, b) => new Date(a.date) - new Date(b.date));

  let bal = opening;
  let totalDebit = 0;
  let totalCredit = 0;
  const rows = entries.map((e) => {
    totalDebit += e.debit;
    totalCredit += e.credit;
    bal = roundTo2(bal + e.credit - e.debit);
    return {
      date: moment(e.date).tz("Asia/Kolkata").format("DD MMM YYYY"),
      particulars: e.particulars,
      vchType: e.vchType,
      vchNo: e.vchNo,
      debit: e.debit || null,
      credit: e.credit || null,
      balance: Math.abs(bal),
      balanceLabel: bal >= 0 ? "Cr" : "Dr",
    };
  });

  res.status(200).json({
    status: true,
    message: "Astrologer payable ledger fetched",
    data: {
      account: {
        type: "astrologer",
        id: astrologer._id,
        name: `${name} — Astrologer Payable A/c`,
        sub: `Nature: Liability (normally Credit balance) · PAN ${astrologer.panNumber || "—"}`,
        nature: "credit",
      },
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
      },
      summary: {
        opening: Math.abs(opening),
        openingLabel: opening >= 0 ? "Cr" : "Dr",
        totalDebit: roundTo2(totalDebit),
        totalCredit: roundTo2(totalCredit),
        closing: Math.abs(bal),
        closingLabel: bal >= 0 ? "Cr" : "Dr",
      },
      entries: rows,
    },
  });
}

// ═══════════════════════════════════════════════════
// GST Payable
// ═══════════════════════════════════════════════════
async function getGstPayableLedger(req, res, next, start, end) {
  const openAgg = await WithdrawalRequest.aggregate([
    { $match: { status: "paid", paidAt: { $lt: start.toDate() } } },
    { $group: { _id: null, total: { $sum: "$gstAmount" } } },
  ]);
  let opening = roundTo2(openAgg[0]?.total || 0);

  const paid = await WithdrawalRequest.find({
    status: "paid",
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
    gstAmount: { $gt: 0 },
  })
    .populate("astrologer", "name")
    .sort({ paidAt: 1 })
    .lean();

  const getName = (n) => {
    if (!n) return "Astrologer";
    if (typeof n === "string") return n;
    return n.en || n.hi || "Astrologer";
  };

  let bal = opening;
  let totalDebit = 0;
  let totalCredit = 0;
  const rows = paid.map((w) => {
    const credit = roundTo2(w.gstAmount || 0);
    totalCredit += credit;
    bal = roundTo2(bal + credit);
    return {
      date: moment(w.paidAt).tz("Asia/Kolkata").format("DD MMM YYYY"),
      particulars: `GST on Withdrawal — ${getName(w.astrologer?.name)}`,
      vchType: "Journal",
      vchNo: w.requestId || "",
      debit: null,
      credit,
      balance: Math.abs(bal),
      balanceLabel: "Cr",
    };
  });

  res.status(200).json({
    status: true,
    message: "GST payable ledger fetched",
    data: {
      account: {
        type: "gst",
        id: "gst",
        name: "GST Payable (Output) A/c",
        sub: "Nature: Statutory Liability",
        nature: "credit",
      },
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
      },
      summary: {
        opening: Math.abs(opening),
        openingLabel: "Cr",
        totalDebit: roundTo2(totalDebit),
        totalCredit: roundTo2(totalCredit),
        closing: Math.abs(bal),
        closingLabel: "Cr",
      },
      entries: rows,
    },
  });
}

// ═══════════════════════════════════════════════════
// TDS Payable
// ═══════════════════════════════════════════════════
async function getTdsPayableLedger(req, res, next, start, end) {
  const openAgg = await WithdrawalRequest.aggregate([
    { $match: { status: "paid", paidAt: { $lt: start.toDate() } } },
    { $group: { _id: null, total: { $sum: "$tdsAmount" } } },
  ]);
  let opening = roundTo2(openAgg[0]?.total || 0);

  const paid = await WithdrawalRequest.find({
    status: "paid",
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
    tdsAmount: { $gt: 0 },
  })
    .populate("astrologer", "name")
    .sort({ paidAt: 1 })
    .lean();

  const getName = (n) => {
    if (!n) return "Astrologer";
    if (typeof n === "string") return n;
    return n.en || n.hi || "Astrologer";
  };

  let bal = opening;
  let totalDebit = 0;
  let totalCredit = 0;
  const rows = paid.map((w) => {
    const credit = roundTo2(w.tdsAmount || 0);
    totalCredit += credit;
    bal = roundTo2(bal + credit);
    return {
      date: moment(w.paidAt).tz("Asia/Kolkata").format("DD MMM YYYY"),
      particulars: `TDS on Withdrawal — ${getName(w.astrologer?.name)}`,
      vchType: "Journal",
      vchNo: w.requestId || "",
      debit: null,
      credit,
      balance: Math.abs(bal),
      balanceLabel: "Cr",
    };
  });

  res.status(200).json({
    status: true,
    message: "TDS payable ledger fetched",
    data: {
      account: {
        type: "tds",
        id: "tds",
        name: "TDS Payable (Sec 194J) A/c",
        sub: "Nature: Statutory Liability",
        nature: "credit",
      },
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
      },
      summary: {
        opening: Math.abs(opening),
        openingLabel: "Cr",
        totalDebit: roundTo2(totalDebit),
        totalCredit: roundTo2(totalCredit),
        closing: Math.abs(bal),
        closingLabel: "Cr",
      },
      entries: rows,
    },
  });
}

// ═══════════════════════════════════════════════════
// Bank Payout A/c
// ═══════════════════════════════════════════════════
async function getBankLedger(req, res, next, start, end) {
  const openAgg = await PayoutBatch.aggregate([
    {
      $match: {
        status: "imported",
        importedAt: { $lt: start.toDate() },
      },
    },
    { $group: { _id: null, total: { $sum: "$totalNet" } } },
  ]);
  const openingPaidOut = roundTo2(openAgg[0]?.total || 0);

  const batches = await PayoutBatch.find({
    status: "imported",
    importedAt: { $gte: start.toDate(), $lte: end.toDate() },
  })
    .sort({ importedAt: 1 })
    .lean();

  let bal = 0;
  let totalDebit = 0;
  let totalCredit = 0;
  const rows = batches.map((b) => {
    const credit = roundTo2(b.totalNet || 0);
    totalCredit += credit;
    bal = roundTo2(bal + credit);
    return {
      date: moment(b.importedAt).tz("Asia/Kolkata").format("DD MMM YYYY"),
      particulars: `Payout Batch Disbursed — ${b.batchId}`,
      vchType: "Payment",
      vchNo: b.batchId,
      debit: null,
      credit,
      balance: bal,
      balanceLabel: "Cr",
    };
  });

  res.status(200).json({
    status: true,
    message: "Bank payout ledger fetched",
    data: {
      account: {
        type: "bank",
        id: "bank",
        name: "AstroYavi Payout Bank A/c",
        sub: "Nature: Payout disbursements (net transferred)",
        nature: "debit",
      },
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
      },
      summary: {
        opening: openingPaidOut,
        openingLabel: "Paid out before period",
        totalDebit: roundTo2(totalDebit),
        totalCredit: roundTo2(totalCredit),
        closing: roundTo2(totalCredit),
        closingLabel: "Net disbursed in period",
      },
      entries: rows,
    },
  });
}








/**
 * GET /api/admin/accounts/ledger/astrologer-payable
 * Query: astrologerId (required), startDate, endDate
 *
 * Returns Tally-style:
 *   account summary + opening + entries + totals + closing
 */
exports.getAstrologerPayableLedgerApi = catchAsync(async (req, res, next) => {
  const { astrologerId, startDate, endDate } = req.query;

  if (!astrologerId ) {
    return next(new AppError("Valid astrologerId is required", 400));
  }

  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");
  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const astrologer = await Astrologer.findById(astrologerId)
    .select("name panNumber email mobile referralCode wallet")
    .lean();
  if (!astrologer) return next(new AppError("Astrologer not found", 404));

  const getName = (n) => {
    if (!n) return "Astrologer";
    if (typeof n === "string") return n;
    return n.en || n.hi || "Astrologer";
  };
  const name = getName(astrologer.name);
  const oid = new mongoose.Types.ObjectId(astrologerId);
  const earningTypes = ["chat", "video", "voice", "giftCard", "whatsapp"];

  // credit amount helper (net to lockedBalance)
  const creditExpr = {
    $cond: [
      { $gt: [{ $ifNull: ["$referralAmount", 0] }, 0] },
      "$referralAmount",
      {
        $subtract: ["$amount", { $ifNull: ["$commissionAmount", 0] }],
      },
    ],
  };

  // ═══════════════════════════════════
  // OPENING = credits before start − paid withdrawals gross before start
  // ═══════════════════════════════════
  const productOpenMatch = {
    paymentStatus: "success",
    deliverStatus: "delivered",
    referralAmount: { $gt: 0 },
    createdAt: { $lt: start.toDate() },
  };
  if (astrologer.referralCode) {
    productOpenMatch.$or = [
      { astrologer: oid },
      { referralCode: astrologer.referralCode },
    ];
  } else {
    productOpenMatch.astrologer = oid;
  }

  const [openTxn, openPooja, openProduct, openWd] = await Promise.all([
    Transaction.aggregate([
      {
        $match: {
          astrologer: oid,
          status: "success",
          type: { $in: earningTypes },
          createdAt: { $lt: start.toDate() },
        },
      },
      { $group: { _id: null, total: { $sum: creditExpr } } },
    ]),
    PoojaTransaction.aggregate([
      {
        $match: {
          astrologer: oid,
          status: "success",
          poojaStatus: "complete",
          createdAt: { $lt: start.toDate() },
        },
      },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $cond: [
                { $gt: [{ $ifNull: ["$referralAmount", 0] }, 0] },
                "$referralAmount",
                {
                  $subtract: [
                    "$amount",
                    { $ifNull: ["$commissionAmount", 0] },
                  ],
                },
              ],
            },
          },
        },
      },
    ]),
    ProductTransaction.aggregate([
      { $match: productOpenMatch },
      { $group: { _id: null, total: { $sum: "$referralAmount" } } },
    ]),
    WithdrawalRequest.aggregate([
      {
        $match: {
          astrologer: oid,
          status: "paid",
          paidAt: { $lt: start.toDate() },
        },
      },
      { $group: { _id: null, total: { $sum: "$grossAmount" } } },
    ]),
  ]);

  const openingCredit =
    (openTxn[0]?.total || 0) +
    (openPooja[0]?.total || 0) +
    (openProduct[0]?.total || 0);
  const openingDebit = openWd[0]?.total || 0;
  let opening = roundTo2(openingCredit - openingDebit);

  // ═══════════════════════════════════
  // PERIOD: daily aggregated session/gift earnings
  // ═══════════════════════════════════
  const dailyEarnings = await Transaction.aggregate([
    {
      $match: {
        astrologer: oid,
        status: "success",
        type: { $in: earningTypes },
        createdAt: { $gte: start.toDate(), $lte: end.toDate() },
      },
    },
    {
      $addFields: {
        creditAmt: creditExpr,
        day: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: "$createdAt",
            timezone: "Asia/Kolkata",
          },
        },
      },
    },
    {
      $group: {
        _id: "$day",
        credit: { $sum: "$creditAmt" },
        sessionCount: {
          $sum: {
            $cond: [{ $in: ["$type", ["chat", "video", "voice", "whatsapp"]] }, 1, 0],
          },
        },
        giftCount: {
          $sum: { $cond: [{ $eq: ["$type", "giftCard"] }, 1, 0] },
        },
      },
    },
    { $sort: { _id: 1 } },
  ]);

  // Pooja in period
  const poojas = await PoojaTransaction.find({
    astrologer: oid,
    status: "success",
    poojaStatus: "complete",
    createdAt: { $gte: start.toDate(), $lte: end.toDate() },
  })
    .populate("pooja", "name")
    .sort({ createdAt: 1 })
    .lean();

  // Product referrals in period
  const productPeriodMatch = {
    paymentStatus: "success",
    deliverStatus: "delivered",
    referralAmount: { $gt: 0 },
    createdAt: { $gte: start.toDate(), $lte: end.toDate() },
  };
  if (astrologer.referralCode) {
    productPeriodMatch.$or = [
      { astrologer: oid },
      { referralCode: astrologer.referralCode },
    ];
  } else {
    productPeriodMatch.astrologer = oid;
  }
  const products = await ProductTransaction.find(productPeriodMatch)
    .sort({ createdAt: 1 })
    .lean();

  // Paid withdrawals in period
  const withdrawals = await WithdrawalRequest.find({
    astrologer: oid,
    status: "paid",
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
  })
    .sort({ paidAt: 1 })
    .lean();

  // ─── Build entries ───
  const entries = [];

  dailyEarnings.forEach((d, idx) => {
    const credit = roundTo2(d.credit);
    if (credit <= 0) return;

    let particulars = "Earnings Credited";
    if (d.sessionCount > 0 && d.giftCount > 0) {
      particulars = `Session & Gift Earnings — ${d.sessionCount} sessions, ${d.giftCount} gifts`;
    } else if (d.sessionCount > 0) {
      particulars = `Session Earnings Credited — ${d.sessionCount} sessions`;
    } else if (d.giftCount > 0) {
      particulars = `Gift Card Earnings Credited — ${d.giftCount} gifts`;
    }

    entries.push({
      date: d._id, // YYYY-MM-DD
      sortAt: moment.tz(d._id, "Asia/Kolkata").toDate(),
      particulars,
      vchType: "Journal",
      vchNo: `JV-${moment(d._id).format("MMDD")}${String(idx + 1).padStart(2, "0")}`,
      debit: 0,
      credit,
    });
  });

  poojas.forEach((p) => {
    const credit = roundTo2(
      p.referralAmount > 0
        ? p.referralAmount
        : p.commissionAmount != null
          ? (p.amount || 0) - (p.commissionAmount || 0)
          : p.amount || 0,
    );
    if (credit <= 0) return;
    const poojaName =
      typeof p.pooja?.name === "string"
        ? p.pooja.name
        : p.pooja?.name?.en || "Pooja";
    entries.push({
      date: moment(p.createdAt).tz("Asia/Kolkata").format("YYYY-MM-DD"),
      sortAt: p.createdAt,
      particulars: `Pooja Earning Credited — ${poojaName}`,
      vchType: "Journal",
      vchNo: p.orderId || `PJ-${String(p._id).slice(-6).toUpperCase()}`,
      debit: 0,
      credit,
    });
  });

  products.forEach((p) => {
    const credit = roundTo2(p.referralAmount || 0);
    if (credit <= 0) return;
    entries.push({
      date: moment(p.createdAt).tz("Asia/Kolkata").format("YYYY-MM-DD"),
      sortAt: p.createdAt,
      particulars: "Product Referral Credited",
      vchType: "Journal",
      vchNo: p.orderId || `PR-${String(p._id).slice(-6).toUpperCase()}`,
      debit: 0,
      credit,
    });
  });

  withdrawals.forEach((w) => {
    entries.push({
      date: moment(w.paidAt).tz("Asia/Kolkata").format("YYYY-MM-DD"),
      sortAt: w.paidAt,
      particulars: `Withdrawal Settled — Net ₹${roundTo2(w.netPayable)} to bank + GST ₹${roundTo2(w.gstAmount || 0)} + TDS ₹${roundTo2(w.tdsAmount || 0)}`,
      vchType: "Payment",
      vchNo: w.requestId || String(w._id).slice(-6),
      debit: roundTo2(w.grossAmount || 0),
      credit: 0,
    });
  });

  entries.sort((a, b) => new Date(a.sortAt) - new Date(b.sortAt));

  // ─── Running balance ───
  let bal = opening;
  let totalDebit = 0;
  let totalCredit = 0;

  const tableRows = [
    {
      isOpening: true,
      date: "",
      particulars: "Opening Balance b/f",
      vchType: "",
      vchNo: "",
      debit: null,
      credit: null,
      balance: Math.abs(opening),
      balanceLabel: opening >= 0 ? "Cr" : "Dr",
    },
  ];

  entries.forEach((e) => {
    totalDebit += e.debit;
    totalCredit += e.credit;
    bal = roundTo2(bal + e.credit - e.debit);
    tableRows.push({
      isOpening: false,
      isClosing: false,
      date: moment(e.date, "YYYY-MM-DD").format("DD MMM YYYY"),
      particulars: e.particulars,
      vchType: e.vchType,
      vchNo: e.vchNo,
      debit: e.debit || null,
      credit: e.credit || null,
      balance: Math.abs(bal),
      balanceLabel: bal >= 0 ? "Cr" : "Dr",
    });
  });

  tableRows.push({
    isClosing: true,
    date: "",
    particulars: "Closing Balance c/f",
    vchType: "",
    vchNo: "",
    debit: roundTo2(totalDebit),
    credit: roundTo2(totalCredit),
    balance: Math.abs(bal),
    balanceLabel: bal >= 0 ? "Cr" : "Dr",
  });

  res.status(200).json({
    status: true,
    message: "Astrologer payable ledger fetched",
    data: {
      account: {
        type: "astrologer",
        id: astrologer._id,
        name: `${name} — Astrologer Payable A/c`,
        sub: `Nature: Liability (normally Credit balance) · PAN ${astrologer.panNumber || "—"}`,
        nature: "credit",
        pan: astrologer.panNumber || "",
      },
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
      },
      // ─── header summary (image top right) ───
      summary: {
        opening: Math.abs(opening),
        openingLabel: opening >= 0 ? "Cr" : "Dr",
        totalDebit: roundTo2(totalDebit),
        totalCredit: roundTo2(totalCredit),
        closing: Math.abs(bal),
        closingLabel: bal >= 0 ? "Cr" : "Dr",
      },
      // live wallet (cross-check)
      currentLockedBalance: roundTo2(astrologer.wallet?.lockedBalance || 0),
      // ─── full table ───
      entries: tableRows,
    },
  });
});



/**
 * GET /api/admin/accounts/ledger/gst-payable
 * Query:
 *   startDate, endDate
 *   astrologerId (optional) — agar diya to sirf uska GST
 *
 * Default: ALL paid withdrawals ka GST (image jaisa)
 */
exports.getGstPayableLedgerApi = catchAsync(async (req, res, next) => {
  const { startDate, endDate, astrologerId } = req.query;

  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");
  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  if (astrologerId && !mongoose.Types.ObjectId.isValid(astrologerId)) {
    return next(new AppError("Invalid astrologerId", 400));
  }

  const baseMatch = { status: "paid" };
  if (astrologerId) {
    baseMatch.astrologer = new mongoose.Types.ObjectId(astrologerId);
  }

  // ─── Opening = GST on all paid withdrawals before start ───
  const openAgg = await WithdrawalRequest.aggregate([
    {
      $match: {
        ...baseMatch,
        paidAt: { $lt: start.toDate() },
        gstAmount: { $gt: 0 },
      },
    },
    { $group: { _id: null, total: { $sum: "$gstAmount" } } },
  ]);
  let opening = roundTo2(openAgg[0]?.total || 0);

  // ─── Period entries ───
  const paid = await WithdrawalRequest.find({
    ...baseMatch,
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
    gstAmount: { $gt: 0 },
  })
    .populate("astrologer", "name panNumber")
    .sort({ paidAt: 1 })
    .lean();

  const getName = (n) => {
    if (!n) return "Astrologer";
    if (typeof n === "string") return n;
    return n.en || n.hi || "Astrologer";
  };

  let bal = opening;
  let totalDebit = 0;
  let totalCredit = 0;

  const tableRows = [
    {
      isOpening: true,
      date: "",
      particulars: "Opening Balance b/f",
      vchType: "",
      vchNo: "",
      debit: null,
      credit: null,
      balance: Math.abs(opening),
      balanceLabel: opening >= 0 ? "Cr" : "Dr",
    },
  ];

  paid.forEach((w) => {
    const credit = roundTo2(w.gstAmount || 0);
    if (credit <= 0) return;

    totalCredit += credit;
    bal = roundTo2(bal + credit);

    tableRows.push({
      isOpening: false,
      isClosing: false,
      date: moment(w.paidAt).tz("Asia/Kolkata").format("DD MMM YYYY"),
      particulars: `GST on Withdrawal — ${getName(w.astrologer?.name)}`,
      vchType: "Journal",
      vchNo: w.requestId || "",
      debit: null,
      credit,
      balance: Math.abs(bal),
      balanceLabel: bal >= 0 ? "Cr" : "Dr",
      astrologerId: w.astrologer?._id || null,
      requestId: w.requestId || "",
    });
  });

  // Note: "GST Remitted — GSTR-3B" (Debit) abhi DB me nahi —
  // jab challan/remittance model add hoga tab yahan entries aayengi.

  tableRows.push({
    isClosing: true,
    date: "",
    particulars: "Closing Balance c/f",
    vchType: "",
    vchNo: "",
    debit: roundTo2(totalDebit),
    credit: roundTo2(totalCredit),
    balance: Math.abs(bal),
    balanceLabel: bal >= 0 ? "Cr" : "Dr",
  });

  res.status(200).json({
    status: true,
    message: "GST payable ledger fetched",
    data: {
      account: {
        type: "gst",
        id: "gst",
        name: "GST Payable (Output) A/c",
        sub: "Nature: Statutory Liability",
        nature: "credit",
      },
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
      },
      filter: {
        astrologerId: astrologerId || "all",
      },
      summary: {
        opening: Math.abs(opening),
        openingLabel: opening >= 0 ? "Cr" : "Dr",
        totalDebit: roundTo2(totalDebit),
        totalCredit: roundTo2(totalCredit),
        closing: Math.abs(bal),
        closingLabel: bal >= 0 ? "Cr" : "Dr",
      },
      entries: tableRows,
    },
  });
});


/**
 * GET /api/admin/accounts/ledger/tds-payable
 * Query:
 *   startDate, endDate
 *   astrologerId (optional) — default ALL
 */
exports.getTdsPayableLedgerApi = catchAsync(async (req, res, next) => {
  const { startDate, endDate, astrologerId } = req.query;

  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");
  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  if (astrologerId && !mongoose.Types.ObjectId.isValid(astrologerId)) {
    return next(new AppError("Invalid astrologerId", 400));
  }

  const baseMatch = { status: "paid" };
  if (astrologerId) {
    baseMatch.astrologer = new mongoose.Types.ObjectId(astrologerId);
  }

  // Opening = TDS on paid withdrawals before start
  const openAgg = await WithdrawalRequest.aggregate([
    {
      $match: {
        ...baseMatch,
        paidAt: { $lt: start.toDate() },
        tdsAmount: { $gt: 0 },
      },
    },
    { $group: { _id: null, total: { $sum: "$tdsAmount" } } },
  ]);
  let opening = roundTo2(openAgg[0]?.total || 0);

  const paid = await WithdrawalRequest.find({
    ...baseMatch,
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
    tdsAmount: { $gt: 0 },
  })
    .populate("astrologer", "name panNumber")
    .sort({ paidAt: 1 })
    .lean();

  const getName = (n) => {
    if (!n) return "Astrologer";
    if (typeof n === "string") return n;
    return n.en || n.hi || "Astrologer";
  };

  let bal = opening;
  let totalDebit = 0;
  let totalCredit = 0;

  const tableRows = [
    {
      isOpening: true,
      date: "",
      particulars: "Opening Balance b/f",
      vchType: "",
      vchNo: "",
      debit: null,
      credit: null,
      balance: Math.abs(opening),
      balanceLabel: opening >= 0 ? "Cr" : "Dr",
    },
  ];

  paid.forEach((w) => {
    const credit = roundTo2(w.tdsAmount || 0);
    if (credit <= 0) return;

    totalCredit += credit;
    bal = roundTo2(bal + credit);

    tableRows.push({
      isOpening: false,
      isClosing: false,
      date: moment(w.paidAt).tz("Asia/Kolkata").format("DD MMM YYYY"),
      particulars: `TDS on Withdrawal — ${getName(w.astrologer?.name)}`,
      vchType: "Journal",
      vchNo: w.requestId || "",
      debit: null,
      credit,
      balance: Math.abs(bal),
      balanceLabel: bal >= 0 ? "Cr" : "Dr",
      astrologerId: w.astrologer?._id || null,
      requestId: w.requestId || "",
      pan: w.astrologer?.panNumber || "",
    });
  });

  // "TDS Remitted — Challan" (Debit) abhi DB me nahi —
  // remittance model add hone pe yahan aayega.

  tableRows.push({
    isClosing: true,
    date: "",
    particulars: "Closing Balance c/f",
    vchType: "",
    vchNo: "",
    debit: roundTo2(totalDebit),
    credit: roundTo2(totalCredit),
    balance: Math.abs(bal),
    balanceLabel: bal >= 0 ? "Cr" : "Dr",
  });

  res.status(200).json({
    status: true,
    message: "TDS payable ledger fetched",
    data: {
      account: {
        type: "tds",
        id: "tds",
        name: "TDS Payable (Sec 194J) A/c",
        sub: "Nature: Statutory Liability",
        nature: "credit",
      },
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
      },
      filter: {
        astrologerId: astrologerId || "all",
      },
      summary: {
        opening: Math.abs(opening),
        openingLabel: opening >= 0 ? "Cr" : "Dr",
        totalDebit: roundTo2(totalDebit),
        totalCredit: roundTo2(totalCredit),
        closing: Math.abs(bal),
        closingLabel: bal >= 0 ? "Cr" : "Dr",
      },
      entries: tableRows,
    },
  });
});


/**
 * GET /api/admin/accounts/ledger/bank-payable
 * Query:
 *   startDate, endDate
 *   openingBalance (optional) — period start pe bank me kitna tha
 *
 * Asset A/c:
 *   Debit  = money IN  (fund transfer — abhi optional / future)
 *   Credit = money OUT (payout batch imported)
 */
exports.getBankPayableLedgerApi = catchAsync(async (req, res, next) => {
  const { startDate, endDate, openingBalance } = req.query;

  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");
  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  // Opening: manual override OR 0
  // (Full image parity ke liye fund-in + prior closing track karna hoga)
  let opening = roundTo2(Number(openingBalance) || 0);

  // Period: imported batches = money left the payout bank
  const batches = await PayoutBatch.find({
    status: "imported",
    importedAt: { $gte: start.toDate(), $lte: end.toDate() },
  })
    .sort({ importedAt: 1 })
    .lean();

  // Asset nature: Debit increases balance, Credit decreases
  // bal starts as opening (Dr side positive)
  let bal = opening;
  let totalDebit = 0;
  let totalCredit = 0;

  const tableRows = [
    {
      isOpening: true,
      date: "",
      particulars: "Opening Balance b/f",
      vchType: "",
      vchNo: "",
      debit: null,
      credit: null,
      balance: Math.abs(opening),
      balanceLabel: opening >= 0 ? "Dr" : "Cr",
    },
  ];

  batches.forEach((b) => {
    const credit = roundTo2(b.totalNet || 0); // outflow
    if (credit <= 0) return;

    totalCredit += credit;
    bal = roundTo2(bal - credit); // asset down

    tableRows.push({
      isOpening: false,
      isClosing: false,
      date: moment(b.importedAt).tz("Asia/Kolkata").format("DD MMM YYYY"),
      particulars: `Payout Batch Disbursed — ${b.batchId}`,
      vchType: "Payment",
      vchNo: b.batchId,
      debit: null,
      credit,
      balance: Math.abs(bal),
      balanceLabel: bal >= 0 ? "Dr" : "Cr",
      batchDbId: b._id,
      totalRequests: b.totalRequests,
      totalGross: roundTo2(b.totalGross || 0),
      totalNet: credit,
    });
  });

  tableRows.push({
    isClosing: true,
    date: "",
    particulars: "Closing Balance c/f",
    vchType: "",
    vchNo: "",
    debit: roundTo2(totalDebit),
    credit: roundTo2(totalCredit),
    balance: Math.abs(bal),
    balanceLabel: bal >= 0 ? "Dr" : "Cr",
  });

  res.status(200).json({
    status: true,
    message: "Bank payout ledger fetched",
    data: {
      account: {
        type: "bank",
        id: "bank",
        name: "AstroYavi Payout Bank A/c",
        sub: "Nature: Asset (normally Debit balance)",
        nature: "debit",
      },
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
      },
      summary: {
        opening: Math.abs(opening),
        openingLabel: opening >= 0 ? "Dr" : "Cr",
        totalDebit: roundTo2(totalDebit),
        totalCredit: roundTo2(totalCredit),
        closing: Math.abs(bal),
        closingLabel: bal >= 0 ? "Dr" : "Cr",
      },
      entries: tableRows,
      note: "Fund transfers (Contra Debit) are not tracked yet. Pass openingBalance for period start cash. Batch disbursements appear as Credit (outflow).",
    },
  });
});