// controllers/admin/ops/payoutController.js
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const WithdrawalRequest = require("../../../models/withdrawalRequest");
const PayoutBatch = require("../../../models/payoutBatch");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");
const moment = require("moment-timezone");
const ExcelJS = require("exceljs");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const Astrologer = require("../../../models/asteroLogerSchema");

// Excel files save folder (ensure exists)
const BATCH_EXPORT_DIR = path.join(process.cwd(), "public", "batch-exports");
if (!fs.existsSync(BATCH_EXPORT_DIR)) {
  fs.mkdirSync(BATCH_EXPORT_DIR, { recursive: true });
}

moment.tz.setDefault("Asia/Kolkata");
const roundTo2 = (n) => Math.round(n * 100) / 100;

/**
 * GET /api/admin/ops/dashboard
 * KPIs + Today's requests preview + Recent batches preview
 */
exports.getOpsDashboard = catchAsync(async (req, res) => {
  const todayStart = moment().startOf("day").toDate();
  const todayEnd = moment().endOf("day").toDate();

  const pendingAgg = await WithdrawalRequest.aggregate([
    { $match: { status: "requested" } },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        totalGross: { $sum: "$grossAmount" },
        totalGst: { $sum: "$gstAmount" },
        totalTds: { $sum: "$tdsAmount" },
        totalNet: { $sum: "$netPayable" },
      },
    },
  ]);

  const pending = pendingAgg[0] || {
    count: 0,
    totalGross: 0,
    totalGst: 0,
    totalTds: 0,
    totalNet: 0,
  };

  const batchesAwaitingImport = await PayoutBatch.countDocuments({
    status: { $in: ["exported", "awaiting_import"] },
  });

  const todayRequests = await WithdrawalRequest.find({
    status: "requested",
    requestedAt: { $gte: todayStart, $lte: todayEnd },
  })
    .populate("astrologer", "name email mobile")
    .sort({ requestedAt: -1 })
    .limit(5)
    .lean();

  const recentBatches = await PayoutBatch.find()
    .populate("generatedBy", "name email")
    .sort({ generatedAt: -1 })
    .limit(5)
    .lean();

  res.status(200).json({
    status: true,
    message: "Ops dashboard fetched successfully",
    data: {
      kpis: {
        pendingRequests: pending.count,
        grossAmountPending: roundTo2(pending.totalGross),
        totalGstPending: roundTo2(pending.totalGst || 0),
        totalTdsPending: roundTo2(pending.totalTds || 0),
        netPayableToday: roundTo2(pending.totalNet), // after GST + TDS
        batchesAwaitingImport,
      },
      todayRequests: todayRequests.map((r) => ({
        id: r._id,
        requestId: r.requestId || r._id,
        astrologerName: r.astrologer?.name,
        requestedAt: r.requestedAt,
        grossAmount: r.grossAmount,
        gstAmount: r.gstAmount || 0,
        tdsAmount: r.tdsAmount || 0,
        netPayable: r.netPayable,
        status: r.status,
      })),
      recentBatches: recentBatches.map((b) => ({
        id: b._id,
        batchId: b.batchId,
        generatedAt: b.generatedAt,
        generatedBy: b.generatedBy?.name || "Ops",
        totalRequests: b.totalRequests,
        totalGross: b.totalGross,
        totalGst: b.totalGst || 0,
        totalTds: b.totalTds || 0,
        totalNet: b.totalNet,
        status: b.status,
      })),
    },
  });
});

/**
 * GET /api/admin/ops/withdrawal-requests
 * Full list with filters (matches Withdrawal Requests screen)
 *
 * Query params:
 *   status     = requested | in_batch | awaiting_import | paid | failed | rejected | all
 *   startDate  = YYYY-MM-DD
 *   endDate    = YYYY-MM-DD
 *   search     = name / mobile / requestId
 *   page, limit
 */
exports.getWithdrawalRequests = catchAsync(async (req, res) => {
  const {
    status = "requested",
    startDate,
    endDate,
    search,
    page = 1,
    limit = 20,
  } = req.query;

  const filter = {};

  if (status && status !== "all") {
    filter.status = status;
  }

  if (startDate || endDate) {
    filter.requestedAt = {};
    if (startDate) {
      filter.requestedAt.$gte = moment(startDate, "YYYY-MM-DD")
        .startOf("day")
        .toDate();
    }
    if (endDate) {
      filter.requestedAt.$lte = moment(endDate, "YYYY-MM-DD")
        .endOf("day")
        .toDate();
    }
  }

  if (search) {
    const matchingAstros = await Astrologer.find({
      $or: [
        { "name.en": { $regex: search, $options: "i" } },
        { "name.hi": { $regex: search, $options: "i" } },
        { mobile: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
      ],
    }).select("_id");

    const astrologerIds = matchingAstros.map((a) => a._id);

    filter.$or = [
      { requestId: { $regex: search, $options: "i" } },
      ...(astrologerIds.length ? [{ astrologer: { $in: astrologerIds } }] : []),
    ];
  }

  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const skip = (pageNum - 1) * limitNum;

  const [requests, total] = await Promise.all([
    WithdrawalRequest.find(filter)
      .populate(
        "astrologer",
        "name email mobile bankName accountNumber ifscCode",
      )
      .populate("batch", "batchId status")
      .sort({ requestedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    WithdrawalRequest.countDocuments(filter),
  ]);

  const summaryAgg = await WithdrawalRequest.aggregate([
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
  ]);
  const summary = summaryAgg[0] || {
    totalGross: 0,
    totalGst: 0,
    totalTds: 0,
    totalNet: 0,
    count: 0,
  };

  res.status(200).json({
    status: true,
    message: "Withdrawal requests fetched successfully",
    data: requests.map((r) => ({
      id: r._id,
      requestId: r.requestId || String(r._id).slice(-6),
      astrologer: {
        id: r.astrologer?._id,
        name: r.astrologer?.name,
        email: r.astrologer?.email,
        mobile: r.astrologer?.mobile,
      },
      bankAccount: r.bankDetails
        ? `${r.bankDetails.bankName || ""} ****${(r.bankDetails.accountNumber || "").slice(-4)}`
        : "",
      bankDetails: r.bankDetails,
      grossAmount: r.grossAmount,
      gstAmount: r.gstAmount || 0,
      tdsAmount: r.tdsAmount || 0,
      netPayable: r.netPayable,
      status: r.status,
      requestedAt: r.requestedAt,
      batch: r.batch,
      utr: r.utr,
      failureReason: r.failureReason,
      rejectionReason: r.rejectionReason,
    })),
    summary: {
      count: summary.count,
      totalGross: roundTo2(summary.totalGross),
      totalGst: roundTo2(summary.totalGst || 0),
      totalTds: roundTo2(summary.totalTds || 0),
      totalNet: roundTo2(summary.totalNet),
    },
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  });
});

/**
 * GET /api/admin/ops/withdrawal-requests/:id
 */
exports.getWithdrawalRequestDetail = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const request = await WithdrawalRequest.findById(id)
    .populate(
      "astrologer",
      "name email mobile panNumber bankName accountNumber ifscCode accountHolderName",
    )
    .populate("batch", "batchId status generatedAt importedAt")
    .lean();

  if (!request) return next(new AppError("Withdrawal request not found", 404));

  res.status(200).json({
    status: true,
    message: "Withdrawal request detail fetched",
    data: request,
  });
});

/**
 * GET /api/admin/ops/batches
 * Export Batch History screen
 */
exports.getBatches = catchAsync(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;

  const filter = {};
  if (status && status !== "all") filter.status = status;

  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const skip = (pageNum - 1) * limitNum;

  const [batches, total] = await Promise.all([
    PayoutBatch.find(filter)
      .populate("generatedBy", "name email")
      .sort({ generatedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    PayoutBatch.countDocuments(filter),
  ]);

  res.status(200).json({
    status: true,
    message: "Batches fetched successfully",
    data: batches.map((b) => ({
      id: b._id,
      batchId: b.batchId,
      generatedAt: b.generatedAt,
      generatedBy: b.generatedBy?.name || "Ops",
      totalRequests: b.totalRequests,
      totalGross: b.totalGross,
      totalGst: b.totalGst || 0,
      totalTds: b.totalTds || 0,
      totalNet: b.totalNet,
      status: b.status,
      exportFileUrl: b.exportFileUrl,
      importedAt: b.importedAt,
    })),
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  });
});

/**
 * GET /api/admin/ops/batches/:id
 */
exports.getBatchDetail = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const batch = await PayoutBatch.findById(id)
    .populate("generatedBy", "name email")
    .populate({
      path: "requests",
      populate: { path: "astrologer", select: "name email mobile" },
    })
    .lean();

  if (!batch) return next(new AppError("Batch not found", 404));

  res.status(200).json({
    status: true,
    message: "Batch detail fetched",
    data: batch,
  });
});

/**
 * POST /api/admin/ops/batches/generate
 * Body: { requestIds: ["6a69a161...", ...] }  // WithdrawalRequest _ids
 *
 * - Only status "requested" allowed
 * - Creates PayoutBatch
 * - Updates requests → in_batch
 * - Generates Excel for bank portal
 * - Returns batch + download URL
 */
// exports.generateBankExcel = catchAsync(async (req, res, next) => {
//   const { requestIds } = req.body;
//   const adminId = req.user?._id; // ops admin from auth middleware

//   if (!Array.isArray(requestIds) || requestIds.length === 0) {
//     return next(new AppError("Select at least one withdrawal request", 400));
//   }

//   // Validate ObjectIds
//   const invalid = requestIds.filter(
//     (id) => !mongoose.Types.ObjectId.isValid(id),
//   );
//   if (invalid.length) {
//     return next(
//       new AppError(`Invalid request IDs: ${invalid.join(", ")}`, 400),
//     );
//   }

//   const session = await mongoose.startSession();
//   let batch;
//   let excelFileName;
//   let excelFilePath;

//   try {
//     await session.withTransaction(async () => {
//       // ─── Fetch only "requested" ───
//       const requests = await WithdrawalRequest.find({
//         _id: { $in: requestIds },
//         status: "requested",
//       })
//         .populate("astrologer", "name email mobile panNumber accountHolderName")
//         .session(session);

//       if (requests.length === 0) {
//         throw new AppError(
//           "No valid pending (requested) withdrawal requests found",
//           400,
//         );
//       }

//       if (requests.length !== requestIds.length) {
//         throw new AppError(
//           "Some selected requests are not in 'requested' status or not found. Only pending requests can be batched.",
//           400,
//         );
//       }

//       // ─── Generate batchId: BATCH-YYYYMMDD-01 ───
//       const dateStr = moment().format("YYYYMMDD");
//       const todayPrefix = `BATCH-${dateStr}-`;

//       const lastBatch = await PayoutBatch.findOne({
//         batchId: { $regex: `^${todayPrefix}` },
//       })
//         .sort({ batchId: -1 })
//         .session(session);

//       let seq = 1;
//       if (lastBatch) {
//         const parts = lastBatch.batchId.split("-");
//         const lastSeq = parseInt(parts[parts.length - 1], 10);
//         if (!isNaN(lastSeq)) seq = lastSeq + 1;
//       }
//       const batchId = `${todayPrefix}${String(seq).padStart(2, "0")}`;

//       // ─── Totals ───
//       let totalGross = 0;
//       let totalNet = 0;
//       requests.forEach((r) => {
//         totalGross += r.grossAmount || 0;
//         totalNet += r.netPayable || 0;
//       });
//       totalGross = roundTo2(totalGross);
//       totalNet = roundTo2(totalNet);

//       // ─── Create batch ───
//       const created = await PayoutBatch.create(
//         [
//           {
//             batchId,
//             requests: requests.map((r) => r._id),
//             totalRequests: requests.length,
//             totalGross,
//             totalGst: 0, // already deducted at earning time
//             totalTds: 0,
//             totalNet,
//             status: "exported",
//             generatedBy: adminId || null,
//             generatedAt: new Date(),
//           },
//         ],
//         { session },
//       );
//       batch = created[0];

//       // ─── Update requests → in_batch ───
//       await WithdrawalRequest.updateMany(
//         { _id: { $in: requests.map((r) => r._id) } },
//         {
//           $set: {
//             status: "in_batch",
//             batch: batch._id,
//             batchedAt: new Date(),
//           },
//         },
//         { session },
//       );

//       // ─── Generate Excel ───
//       excelFileName = `bank_refund_batch_${dateStr}_${String(seq).padStart(2, "0")}.xlsx`;
//       excelFilePath = path.join(BATCH_EXPORT_DIR, excelFileName);

//       const workbook = new ExcelJS.Workbook();
//       workbook.creator = "AstroYavi Ops";
//       workbook.created = new Date();

//       const sheet = workbook.addWorksheet("Bank Refund", {
//         views: [{ state: "frozen", ySplit: 1 }],
//       });

//       // Columns for bank portal upload
//       sheet.columns = [
//         { header: "Request ID", key: "requestId", width: 14 },
//         { header: "Beneficiary Name", key: "accountHolderName", width: 24 },
//         { header: "Account Number", key: "accountNumber", width: 18 },
//         { header: "IFSC Code", key: "ifscCode", width: 14 },
//         { header: "Bank Name", key: "bankName", width: 22 },
//         { header: "Amount", key: "amount", width: 12 },
//         { header: "Payment Type", key: "paymentType", width: 12 },
//         { header: "Remarks", key: "remarks", width: 28 },
//         { header: "Astrologer Name", key: "astrologerName", width: 22 },
//         { header: "Mobile", key: "mobile", width: 14 },
//       ];

//       // Header style
//       sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
//       sheet.getRow(1).fill = {
//         type: "pattern",
//         pattern: "solid",
//         fgColor: { argb: "FF5B3A9B" },
//       };
//       sheet.getRow(1).alignment = { horizontal: "center" };

//       // ─── rows ───
//       requests.forEach((r) => {
//         const preferredLang = r.astrologer?.preferredLanguage || "en";
//         const astroName = getLocalizedValue(
//           r.astrologer?.name,
//           preferredLang,
//           "en",
//         );

//         const beneficiaryName =
//           r.bankDetails?.accountHolderName ||
//           r.astrologer?.accountHolderName ||
//           astroName ||
//           "";
//         sheet.addRow({
//           requestId: r.requestId ? String(r.requestId) : String(r._id),
//           accountHolderName: beneficiaryName,
//           accountNumber: r.bankDetails?.accountNumber || "",
//           ifscCode: r.bankDetails?.ifscCode || "",
//           bankName: r.bankDetails?.bankName || "",
//           amount: roundTo2(r.netPayable),
//           paymentType: "NEFT",
//           remarks: `AstroYavi Payout ${r.requestId || r._id}`,
//           astrologerName: astroName,
//           mobile: r.astrologer?.mobile || "",
//         });
//       });

//       // Amount column format
//       sheet.getColumn("amount").numFmt = "0.00";

//       await workbook.xlsx.writeFile(excelFilePath);

//       // Save relative path / URL on batch
//       // Agar aap CDN use karte ho to yahan upload karke cdnUrl set karo
//       batch.exportFileUrl = `/public/batch-exports/${excelFileName}`;
//       await batch.save({ session });
//     });
//   } catch (err) {
//     // cleanup excel if created outside txn failure edge cases
//     if (excelFilePath && fs.existsSync(excelFilePath)) {
//       try {
//         fs.unlinkSync(excelFilePath);
//       } catch (err) {
//         console.log(err);
//       }
//     }
//     return next(err);
//   } finally {
//     session.endSession();
//   }

//   // Re-fetch populated
//   const result = await PayoutBatch.findById(batch._id)
//     .populate("generatedBy", "name email")
//     .lean();

//   res.status(201).json({
//     status: true,
//     message: `Batch ${result.batchId} generated with ${result.totalRequests} request(s)`,
//     data: {
//       batch: result,
//       downloadUrl: result.exportFileUrl,
//       // Frontend is URL se file download kar sakta hai
//       // Ya GET /batches/:id/download use kare
//     },
//   });
// });



exports.generateBankExcel = catchAsync(async (req, res, next) => {
  const { requestIds } = req.body;
  const adminId = req.user?._id;

  if (!Array.isArray(requestIds) || requestIds.length === 0) {
    return next(new AppError("Select at least one withdrawal request", 400));
  }

  const invalid = requestIds.filter(
    (id) => !mongoose.Types.ObjectId.isValid(id),
  );
  if (invalid.length) {
    return next(
      new AppError(`Invalid request IDs: ${invalid.join(", ")}`, 400),
    );
  }

  const session = await mongoose.startSession();
  let batch;
  let excelFileName;
  let excelFilePath;

  try {
    await session.withTransaction(async () => {
      const requests = await WithdrawalRequest.find({
        _id: { $in: requestIds },
        status: "requested",
      })
        .populate(
          "astrologer",
          "name email mobile panNumber accountHolderName preferredLanguage",
        )
        .session(session);

      if (requests.length === 0) {
        throw new AppError(
          "No valid pending (requested) withdrawal requests found",
          400,
        );
      }

      if (requests.length !== requestIds.length) {
        throw new AppError(
          "Some selected requests are not in 'requested' status or not found. Only pending requests can be batched.",
          400,
        );
      }

      // ─── batchId: BATCH-YYYYMMDD-01 ───
      const dateStr = moment().format("YYYYMMDD");
      const todayPrefix = `BATCH-${dateStr}-`;

      const lastBatch = await PayoutBatch.findOne({
        batchId: { $regex: `^${todayPrefix}` },
      })
        .sort({ batchId: -1 })
        .session(session);

      let seq = 1;
      if (lastBatch) {
        const parts = lastBatch.batchId.split("-");
        const lastSeq = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(lastSeq)) seq = lastSeq + 1;
      }
      const batchId = `${todayPrefix}${String(seq).padStart(2, "0")}`;

      // ─── Totals (GST/TDS at withdrawal time — from each request) ───
      let totalGross = 0;
      let totalGst = 0;
      let totalTds = 0;
      let totalNet = 0;

      requests.forEach((r) => {
        totalGross += r.grossAmount || 0;
        totalGst += r.gstAmount || 0;
        totalTds += r.tdsAmount || 0;
        totalNet += r.netPayable || 0;
      });

      totalGross = roundTo2(totalGross);
      totalGst = roundTo2(totalGst);
      totalTds = roundTo2(totalTds);
      totalNet = roundTo2(totalNet);

      const created = await PayoutBatch.create(
        [
          {
            batchId,
            requests: requests.map((r) => r._id),
            totalRequests: requests.length,
            totalGross,
            totalGst,
            totalTds,
            totalNet,
            status: "exported",
            generatedBy: adminId || null,
            generatedAt: new Date(),
          },
        ],
        { session },
      );
      batch = created[0];

      await WithdrawalRequest.updateMany(
        { _id: { $in: requests.map((r) => r._id) } },
        {
          $set: {
            status: "in_batch",
            batch: batch._id,
            batchedAt: new Date(),
          },
        },
        { session },
      );

      // ─── Excel (bank portal — Amount = netPayable) ───
      excelFileName = `bank_refund_batch_${dateStr}_${String(seq).padStart(2, "0")}.xlsx`;
      excelFilePath = path.join(BATCH_EXPORT_DIR, excelFileName);

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "AstroYavi Ops";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet("Bank Refund", {
        views: [{ state: "frozen", ySplit: 1 }],
      });

      sheet.columns = [
        { header: "Request ID", key: "requestId", width: 14 },
        { header: "Beneficiary Name", key: "accountHolderName", width: 24 },
        { header: "Account Number", key: "accountNumber", width: 18 },
        { header: "IFSC Code", key: "ifscCode", width: 14 },
        { header: "Bank Name", key: "bankName", width: 22 },
        { header: "Amount", key: "amount", width: 12 },
        { header: "Payment Type", key: "paymentType", width: 12 },
        { header: "Remarks", key: "remarks", width: 28 },
        { header: "Astrologer Name", key: "astrologerName", width: 22 },
        { header: "Mobile", key: "mobile", width: 14 },
      ];

      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF5B3A9B" },
      };
      sheet.getRow(1).alignment = { horizontal: "center" };

      requests.forEach((r) => {
        const preferredLang = r.astrologer?.preferredLanguage || "en";
        const astroName = getLocalizedValue(
          r.astrologer?.name,
          preferredLang,
          "en",
        );

        const beneficiaryName =
          r.bankDetails?.accountHolderName ||
          r.astrologer?.accountHolderName ||
          astroName ||
          "";

        sheet.addRow({
          requestId: r.requestId ? String(r.requestId) : String(r._id),
          accountHolderName: beneficiaryName,
          accountNumber: r.bankDetails?.accountNumber || "",
          ifscCode: r.bankDetails?.ifscCode || "",
          bankName: r.bankDetails?.bankName || "",
          amount: roundTo2(r.netPayable),
          paymentType: "NEFT",
          remarks: `AstroYavi Payout ${r.requestId || r._id}`,
          astrologerName: astroName,
          mobile: r.astrologer?.mobile || "",
        });
      });

      sheet.getColumn("amount").numFmt = "0.00";

      await workbook.xlsx.writeFile(excelFilePath);

      batch.exportFileUrl = `/public/batch-exports/${excelFileName}`;
      await batch.save({ session });
    });
  } catch (err) {
    if (excelFilePath && fs.existsSync(excelFilePath)) {
      try {
        fs.unlinkSync(excelFilePath);
      } catch (e) {
        console.log(e);
      }
    }
    return next(err);
  } finally {
    session.endSession();
  }

  const result = await PayoutBatch.findById(batch._id)
    .populate("generatedBy", "name email")
    .lean();

  res.status(201).json({
    status: true,
    message: `Batch ${result.batchId} generated with ${result.totalRequests} request(s)`,
    data: {
      batch: result,
      downloadUrl: result.exportFileUrl,
    },
  });
});

/**
 * GET /api/admin/ops/batches/:id/download
 * Direct file download (attachment)
 */
exports.downloadBatchExcel = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const batch = await PayoutBatch.findById(id);
  if (!batch) return next(new AppError("Batch not found", 404));

  if (!batch.exportFileUrl) {
    return next(new AppError("Export file not found for this batch", 404));
  }

  // Local path resolve
  const fileName = path.basename(batch.exportFileUrl);
  const filePath = path.join(BATCH_EXPORT_DIR, fileName);

  if (!fs.existsSync(filePath)) {
    return next(new AppError("Excel file missing on server", 404));
  }

  res.download(filePath, fileName, (err) => {
    if (err) {
      console.error("Download error:", err);
      if (!res.headersSent) {
        return next(new AppError("Failed to download file", 500));
      }
    }
  });
});














/**
 * GET /api/admin/accounts/reports/summary
 * Cards pe period totals + eligible count
 * Query: startDate, endDate (optional; default current month)
 */
exports.getReportsSummary = catchAsync(async (req, res, next) => {
  const start = req.query.startDate
    ? moment(req.query.startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");
  const end = req.query.endDate
    ? moment(req.query.endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const [agg, form16aEligible] = await Promise.all([
    WithdrawalRequest.aggregate([
      {
        $match: {
          status: "paid",
          paidAt: { $gte: start.toDate(), $lte: end.toDate() },
        },
      },
      {
        $group: {
          _id: null,
          totalGst: { $sum: "$gstAmount" },
          totalTds: { $sum: "$tdsAmount" },
          totalGross: { $sum: "$grossAmount" },
          totalNet: { $sum: "$netPayable" },
          count: { $sum: 1 },
        },
      },
    ]),
    WithdrawalRequest.distinct("astrologer", {
      status: "paid",
      paidAt: { $gte: start.toDate(), $lte: end.toDate() },
      form16aStatus: { $in: ["not_generated", "draft"] },
    }),
  ]);

  const t = agg[0] || {
    totalGst: 0,
    totalTds: 0,
    totalGross: 0,
    totalNet: 0,
    count: 0,
  };

  res.status(200).json({
    status: true,
    message: "Reports summary fetched",
    data: {
      period: {
        startDate: start.format("YYYY-MM-DD"),
        endDate: end.format("YYYY-MM-DD"),
        label: `${start.format("MMM YYYY")}`,
      },
      gstr: {
        totalGst: roundTo2(t.totalGst),
        label: `Period: ${start.format("MMM YYYY")} · ₹${roundTo2(t.totalGst).toLocaleString("en-IN")} total`,
      },
      form26q: {
        totalTds: roundTo2(t.totalTds),
        label: `Period: ${start.format("MMM YYYY")} · ₹${roundTo2(t.totalTds).toLocaleString("en-IN")} total`,
      },
      form16a: {
        eligibleAstrologers: form16aEligible.length,
        label: `${form16aEligible.length} astrologers eligible`,
      },
      payoutLedger: {
        totalGross: roundTo2(t.totalGross),
        totalNet: roundTo2(t.totalNet),
        count: t.count,
      },
    },
  });
});

/**
 * GET /api/admin/accounts/reports/gstr-summary
 * Astrologer-wise GST for period → CSV
 * Query: startDate, endDate
 */
exports.exportGstrSummary = catchAsync(async (req, res, next) => {
  const start = req.query.startDate
    ? moment(req.query.startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");
  const end = req.query.endDate
    ? moment(req.query.endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const rows = await WithdrawalRequest.aggregate([
    {
      $match: {
        status: "paid",
        paidAt: { $gte: start.toDate(), $lte: end.toDate() },
      },
    },
    {
      $group: {
        _id: "$astrologer",
        totalGross: { $sum: "$grossAmount" },
        totalGst: { $sum: "$gstAmount" },
        totalTds: { $sum: "$tdsAmount" },
        totalNet: { $sum: "$netPayable" },
        payoutCount: { $sum: 1 },
      },
    },
    {
      $lookup: {
        from: "astrologers",
        localField: "_id",
        foreignField: "_id",
        as: "astro",
      },
    },
    { $unwind: { path: "$astro", preserveNullAndEmptyArrays: true } },
    { $sort: { totalGst: -1 } },
  ]);

  const getName = (n) => {
    if (!n) return "";
    if (typeof n === "string") return n;
    return n.en || n.hi || "";
  };

  const header = [
    "Astrologer",
    "PAN",
    "GSTIN",
    "Payout Count",
    "Gross",
    "GST (18%)",
    "TDS (10%)",
    "Net Paid",
  ];
  const lines = [header.join(",")];

  rows.forEach((r) => {
    lines.push(
      [
        `"${getName(r.astro?.name).replace(/"/g, '""')}"`,
        r.astro?.panNumber || "",
        r.astro?.gstNumber || "",
        r.payoutCount,
        roundTo2(r.totalGross),
        roundTo2(r.totalGst),
        roundTo2(r.totalTds),
        roundTo2(r.totalNet),
      ].join(","),
    );
  });

  const fileName = `GSTR_input_summary_${start.format("YYYYMM")}.csv`;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.status(200).send(lines.join("\n"));
});

/**
 * GET /api/admin/accounts/reports/form-26q
 * Quarterly TDS data (PAN-wise) → CSV
 * Query: startDate, endDate (use quarter range)
 */
exports.exportForm26Q = catchAsync(async (req, res, next) => {
  const start = req.query.startDate
    ? moment(req.query.startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("quarter");
  const end = req.query.endDate
    ? moment(req.query.endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("quarter");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const rows = await WithdrawalRequest.aggregate([
    {
      $match: {
        status: "paid",
        paidAt: { $gte: start.toDate(), $lte: end.toDate() },
        tdsAmount: { $gt: 0 },
      },
    },
    {
      $group: {
        _id: "$astrologer",
        totalGross: { $sum: "$grossAmount" },
        totalTds: { $sum: "$tdsAmount" },
        totalNet: { $sum: "$netPayable" },
        payoutCount: { $sum: 1 },
      },
    },
    {
      $lookup: {
        from: "astrologers",
        localField: "_id",
        foreignField: "_id",
        as: "astro",
      },
    },
    { $unwind: { path: "$astro", preserveNullAndEmptyArrays: true } },
    { $sort: { totalTds: -1 } },
  ]);

  const getName = (n) => {
    if (!n) return "";
    if (typeof n === "string") return n;
    return n.en || n.hi || "";
  };

  // Columns useful for 26Q prep (CA will map to exact utility format)
  const header = [
    "Deductee Name",
    "PAN",
    "Section",
    "Payout Count",
    "Amount Paid / Credited (Gross)",
    "TDS Amount",
    "Net Paid",
    "Challan No",
    "Challan Date",
  ];
  const lines = [header.join(",")];

  rows.forEach((r) => {
    lines.push(
      [
        `"${getName(r.astro?.name).replace(/"/g, '""')}"`,
        r.astro?.panNumber || "",
        "194J",
        r.payoutCount,
        roundTo2(r.totalGross),
        roundTo2(r.totalTds),
        roundTo2(r.totalNet),
        "", // challan — fill when remitted
        "",
      ].join(","),
    );
  });

  const fileName = `Form26Q_${start.format("YYYYMMDD")}_${end.format("YYYYMMDD")}.csv`;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.status(200).send(lines.join("\n"));
});

/**
 * GET /api/admin/accounts/reports/form-16a
 * List eligible astrologers for Form 16A in period
 */
exports.getForm16AEligible = catchAsync(async (req, res, next) => {
  const start = req.query.startDate
    ? moment(req.query.startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("quarter");
  const end = req.query.endDate
    ? moment(req.query.endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("quarter");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const rows = await WithdrawalRequest.aggregate([
    {
      $match: {
        status: "paid",
        paidAt: { $gte: start.toDate(), $lte: end.toDate() },
        tdsAmount: { $gt: 0 },
      },
    },
    {
      $group: {
        _id: "$astrologer",
        totalGross: { $sum: "$grossAmount" },
        totalTds: { $sum: "$tdsAmount" },
        totalNet: { $sum: "$netPayable" },
        payoutCount: { $sum: 1 },
        form16aStatuses: { $addToSet: "$form16aStatus" },
      },
    },
    {
      $lookup: {
        from: "astrologers",
        localField: "_id",
        foreignField: "_id",
        as: "astro",
      },
    },
    { $unwind: { path: "$astro", preserveNullAndEmptyArrays: true } },
    { $sort: { totalTds: -1 } },
  ]);

  const getName = (n) => {
    if (!n) return "";
    if (typeof n === "string") return n;
    return n.en || n.hi || "";
  };

  res.status(200).json({
    status: true,
    message: "Form 16A eligible list fetched",
    data: rows.map((r) => {
      const statuses = r.form16aStatuses || [];
      let certificateStatus = "not_generated";
      if (statuses.includes("issued")) certificateStatus = "issued";
      else if (statuses.includes("draft")) certificateStatus = "draft";

      return {
        astrologerId: r._id,
        name: getName(r.astro?.name),
        pan: r.astro?.panNumber || "",
        email: r.astro?.email || "",
        mobile: r.astro?.mobile || "",
        payoutCount: r.payoutCount,
        totalGross: roundTo2(r.totalGross),
        totalTds: roundTo2(r.totalTds),
        totalNet: roundTo2(r.totalNet),
        form16aStatus: certificateStatus,
      };
    }),
    total: rows.length,
    period: {
      startDate: start.format("YYYY-MM-DD"),
      endDate: end.format("YYYY-MM-DD"),
    },
  });
});

/**
 * POST /api/admin/accounts/reports/form-16a/generate
 * Body: { startDate, endDate, astrologerIds?: [] }  // empty = all eligible
 * Marks related paid withdrawals form16aStatus → draft
 * (Actual PDF generation can be plugged later)
 */
exports.generateForm16A = catchAsync(async (req, res, next) => {
  const { startDate, endDate, astrologerIds } = req.body;

  const start = startDate
    ? moment(startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("quarter");
  const end = endDate
    ? moment(endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("quarter");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const filter = {
    status: "paid",
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
    tdsAmount: { $gt: 0 },
    form16aStatus: { $in: ["not_generated", "draft"] },
  };

  if (Array.isArray(astrologerIds) && astrologerIds.length > 0) {
    const valid = astrologerIds.filter((id) =>
      mongoose.Types.ObjectId.isValid(id),
    );
    filter.astrologer = {
      $in: valid.map((id) => new mongoose.Types.ObjectId(id)),
    };
  }

  const result = await WithdrawalRequest.updateMany(filter, {
    $set: { form16aStatus: "draft" },
  });

  const distinctAstros = await WithdrawalRequest.distinct("astrologer", {
    ...filter,
    form16aStatus: "draft",
  });

  res.status(200).json({
    status: true,
    message: `${distinctAstros.length} Form 16A certificate(s) marked as draft`,
    data: {
      astrologersUpdated: distinctAstros.length,
      withdrawalsUpdated: result.modifiedCount,
      // PDF queue can be added here later
    },
  });
});

/**
 * GET /api/admin/accounts/reports/payout-ledger
 * Full transaction-level export → CSV
 * Query: startDate, endDate
 */
exports.exportPayoutLedger = catchAsync(async (req, res, next) => {
  const start = req.query.startDate
    ? moment(req.query.startDate, "YYYY-MM-DD").startOf("day")
    : moment().startOf("month");
  const end = req.query.endDate
    ? moment(req.query.endDate, "YYYY-MM-DD").endOf("day")
    : moment().endOf("day");

  if (!start.isValid() || !end.isValid() || start.isAfter(end)) {
    return next(new AppError("Invalid date range", 400));
  }

  const rows = await WithdrawalRequest.find({
    status: "paid",
    paidAt: { $gte: start.toDate(), $lte: end.toDate() },
  })
    .populate("astrologer", "name email mobile panNumber gstNumber")
    .populate("batch", "batchId")
    .sort({ paidAt: -1 })
    .lean();

  const getName = (n) => {
    if (!n) return "";
    if (typeof n === "string") return n;
    return n.en || n.hi || "";
  };

  const header = [
    "Request ID",
    "Batch ID",
    "Astrologer",
    "PAN",
    "GSTIN",
    "Mobile",
    "Gross",
    "GST (18%)",
    "TDS (10%)",
    "Net Paid",
    "UTR",
    "Paid On",
    "Form 16A Status",
  ];
  const lines = [header.join(",")];

  rows.forEach((r) => {
    lines.push(
      [
        r.requestId || "",
        r.batch?.batchId || "",
        `"${getName(r.astrologer?.name).replace(/"/g, '""')}"`,
        r.astrologer?.panNumber || "",
        r.astrologer?.gstNumber || "",
        r.astrologer?.mobile || "",
        roundTo2(r.grossAmount),
        roundTo2(r.gstAmount || 0),
        roundTo2(r.tdsAmount || 0),
        roundTo2(r.netPayable),
        r.utr || "",
        r.paidAt
          ? moment(r.paidAt).tz("Asia/Kolkata").format("YYYY-MM-DD HH:mm")
          : "",
        r.form16aStatus || "not_generated",
      ].join(","),
    );
  });

  const fileName = `payout_ledger_${start.format("YYYYMMDD")}_${end.format("YYYYMMDD")}.csv`;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
  res.status(200).send(lines.join("\n"));
});
