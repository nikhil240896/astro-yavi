const XLSX = require("xlsx");
const axios = require("axios"); // agar CDN se file padhni ho
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const PayoutBatch = require("../../../models/payoutBatch");
const WithdrawalRequest = require("../../../models/withdrawalRequest");
const Astrologer = require("../../../models/asteroLogerSchema");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");

const roundTo2 = (n) => Math.round(Number(n) * 100) / 100;

/**
 * GET /api/admin/ops/import/batches
 * Dropdown: batches jo import ke liye ready hain
 */
exports.getImportableBatches = catchAsync(async (req, res) => {
  const batches = await PayoutBatch.find({
    status: { $in: ["exported", "awaiting_import"] },
  })
    .sort({ generatedAt: -1 })
    .select("batchId totalRequests totalNet status generatedAt")
    .lean();

  res.status(200).json({
    status: true,
    message: "Importable batches fetched",
    data: batches.map((b) => ({
      id: b._id,
      batchId: b.batchId,
      label: `${b.batchId} — ${b.totalRequests} requests · ₹${Number(b.totalNet).toLocaleString("en-IN")}`,
      totalRequests: b.totalRequests,
      totalNet: b.totalNet,
      status: b.status,
    })),
  });
});

/**
 * POST /api/admin/ops/import/:batchId/preview
 * Upload bank excel → parse → match with requests → return preview (NO DB update yet)
 *
 * Expected Excel columns (flexible header names):
 *   Request ID / requestId / Reference
 *   Status / Bank Status
 *   UTR / UTR No. / Transaction Ref
 *   Amount (optional)
 *   Reason / Failure Reason (optional)
 */
exports.previewBankImport = catchAsync(async (req, res, next) => {
  const { batchId } = req.params;

  const batch = await PayoutBatch.findById(batchId);
  if (!batch) return next(new AppError("Batch not found", 404));

  if (!["exported", "awaiting_import"].includes(batch.status)) {
    return next(new AppError("This batch is not open for import", 400));
  }

  if (!req.uploadedFiles?.file?.[0]?.cdnUrl && !req.file) {
    return next(new AppError("Bank refund excel file is required", 400));
  }

  // ─── Read Excel ───
  // Option A: local multer file
  // Option B: CDN url (download temp)
  let workbook;
  if (req.file?.path) {
    workbook = XLSX.readFile(req.file.path);
  } else {
    const fileUrl = req.uploadedFiles.file[0].cdnUrl;
    // Agar CDN public hai:
    const response = await axios.get(fileUrl, { responseType: "arraybuffer" });
    workbook = XLSX.read(response.data, { type: "buffer" });
  }

  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: "" });

  if (!rows.length) {
    return next(new AppError("Excel file is empty", 400));
  }

  // ─── Normalize header keys ───
  const normalize = (obj) => {
    const map = {};
    Object.keys(obj).forEach((k) => {
      const key = String(k).toLowerCase().trim();
      map[key] = obj[k];
    });
    return map;
  };

  const getVal = (row, possibleKeys) => {
    for (const k of possibleKeys) {
      if (row[k] !== undefined && row[k] !== "") return String(row[k]).trim();
    }
    return "";
  };

  // Load all requests of this batch
  const batchRequests = await WithdrawalRequest.find({
    batch: batch._id,
    status: { $in: ["in_batch", "awaiting_import"] },
  })
    .populate("astrologer", "name")
    .lean();

  const requestMap = new Map();
  batchRequests.forEach((r) => {
    const rid = r.requestId || String(r._id);
    requestMap.set(rid.toUpperCase(), r);
  });

  const preview = [];
  let successCount = 0;
  let failedCount = 0;
  let unmatchedCount = 0;

  for (const raw of rows) {
    const row = normalize(raw);

    const requestId = getVal(row, [
      "request id",
      "requestid",
      "reference",
      "ref",
      "wd id",
      "withdrawal id",
    ]);

    const bankStatusRaw = getVal(row, [
      "status",
      "bank status",
      "payment status",
      "result",
    ]).toLowerCase();

    const utr = getVal(row, [
      "utr",
      "utr no",
      "utr no.",
      "utr number",
      "transaction ref",
      "txn id",
      "reference no",
    ]);

    const failureReason = getVal(row, [
      "reason",
      "failure reason",
      "remarks",
      "remark",
      "error",
    ]);

    const bankAmount = getVal(row, ["amount", "net amount", "net payable"]);

    // Determine success / failed
    let bankStatus = "unknown";
    if (["success", "paid", "processed", "completed", "ok"].includes(bankStatusRaw)) {
      bankStatus = "success";
    } else if (
      ["failed", "failure", "rejected", "returned", "error"].includes(bankStatusRaw)
    ) {
      bankStatus = "failed";
    }

    const matched = requestMap.get(requestId.toUpperCase());

    if (!matched) {
      unmatchedCount++;
      preview.push({
        requestId: requestId || "—",
        matched: false,
        astrologerName: null,
        netAmount: null,
        bankStatus,
        utr: utr || "—",
        failureReason: failureReason || (bankStatus === "failed" ? "Failed by bank" : ""),
        warning: "Request ID not found in this batch",
      });
      continue;
    }

    // Amount mismatch warning (optional)
    let warning = "";
    if (bankAmount && Math.abs(Number(bankAmount) - matched.netPayable) > 0.5) {
      warning = `Amount mismatch: system ₹${matched.netPayable} vs bank ₹${bankAmount}`;
    }

    if (bankStatus === "success") successCount++;
    else if (bankStatus === "failed") failedCount++;

    preview.push({
      requestId: matched.requestId || String(matched._id),
      withdrawalRequestId: matched._id,
      matched: true,
      astrologerName: matched.astrologer?.name || "—",
      netAmount: matched.netPayable,
      bankStatus,
      utr: bankStatus === "success" ? utr : "—",
      failureReason:
        bankStatus === "failed"
          ? failureReason || "Failed by bank"
          : "",
      warning,
    });
  }

  // Store preview temporarily? → better: client sends same payload on confirm
  // Ya Redis/session me cache kar sakte ho. Simplest: confirm pe client full preview array bhejega.

  res.status(200).json({
    status: true,
    message: "Bank file parsed successfully",
    data: {
      batchId: batch.batchId,
      batchDbId: batch._id,
      fileName: req.uploadedFiles?.file?.[0]?.originalname || req.file?.originalname || "bank_file.xlsx",
      fileUrl: req.uploadedFiles?.file?.[0]?.cdnUrl || "",
      totalRows: rows.length,
      successCount,
      failedCount,
      unmatchedCount,
      preview, // frontend table isi se banega
    },
  });
});

/**
 * POST /api/admin/ops/import/:batchId/confirm
 * Body: { rows: [ { withdrawalRequestId, bankStatus, utr, failureReason } ] }
 *
 * - Success → status = paid, save UTR
 * - Failed  → status = failed, REVERT amount to lockedBalance
 * - Batch status → imported
 */



exports.confirmBankImport = catchAsync(async (req, res, next) => {
  const { batchId } = req.params;
  const { rows, importFileUrl = "" } = req.body;

  if (!Array.isArray(rows) || rows.length === 0) {
    return next(new AppError("Import rows are required", 400));
  }

  const batch = await PayoutBatch.findById(batchId);
  if (!batch) return next(new AppError("Batch not found", 404));

  if (!["exported", "awaiting_import"].includes(batch.status)) {
    return next(new AppError("This batch is not open for import", 400));
  }

  const session = await mongoose.startSession();
  let successCount = 0;
  let failedCount = 0;
  const errors = [];

  try {
    await session.withTransaction(async () => {
      for (const row of rows) {
        if (!row.matched && !row.withdrawalRequestId) continue;
        if (!["success", "failed"].includes(row.bankStatus)) continue;

        const wr = await WithdrawalRequest.findOne({
          _id: row.withdrawalRequestId,
          batch: batch._id,
          status: { $in: ["in_batch", "awaiting_import"] },
        }).session(session);

        if (!wr) {
          errors.push({
            requestId: row.requestId,
            error: "Request not found or already processed",
          });
          continue;
        }

        if (row.bankStatus === "success") {
          wr.status = "paid";
          wr.utr = row.utr || "";
          wr.paidAt = new Date();
          wr.failureReason = "";
          await wr.save({ session });
          successCount++;
        } else {
          // FAILED → full GROSS back to lockedBalance
          // (gross was deducted at request time; net is only bank transfer amount)
          wr.status = "failed";
          wr.failureReason = row.failureReason || "Failed by bank";
          wr.failedAt = new Date();
          wr.utr = "";
          await wr.save({ session });

          const astrologer = await Astrologer.findById(wr.astrologer).session(
            session,
          );
          if (astrologer) {
            astrologer.wallet.lockedBalance = roundTo2(
              (astrologer.wallet.lockedBalance || 0) + wr.grossAmount,
            );
            await astrologer.save({ session, validateBeforeSave: false });
          }
          failedCount++;
        }
      }

      batch.status = "imported";
      batch.importedAt = new Date();
      batch.importFileUrl = importFileUrl;
      batch.successCount = successCount;
      batch.failedCount = failedCount;
      await batch.save({ session });
    });
  } finally {
    session.endSession();
  }

  res.status(200).json({
    status: true,
    message: `Import completed. ${successCount} paid, ${failedCount} failed (reverted).`,
    data: {
      batchId: batch.batchId,
      successCount,
      failedCount,
      errors,
    },
  });
});



/**
 * GET /api/admin/accounts/reconciliation/batches
 * Dropdown: imported batches
 */
exports.getReconBatches = catchAsync(async (req, res) => {
  const batches = await PayoutBatch.find({ status: "imported" })
    .sort({ importedAt: -1 })
    .select(
      "batchId importedAt totalRequests totalNet totalGross reconStatus successCount failedCount",
    )
    .lean();

  res.status(200).json({
    status: true,
    message: "Reconciliation batches fetched",
    data: batches.map((b) => ({
      id: b._id,
      batchId: b.batchId,
      label: `${b.batchId} — ${b.totalRequests} requests · ₹${Number(b.totalNet || 0).toLocaleString("en-IN")}`,
      importedAt: b.importedAt,
      totalRequests: b.totalRequests,
      totalNet: roundTo2(b.totalNet),
      reconStatus: b.reconStatus || "pending",
    })),
  });
});

/**
 * GET /api/admin/accounts/reconciliation/:batchId
 * batchId = Mongo _id OR batchId string (BATCH-...)
 */
exports.getReconciliation = catchAsync(async (req, res, next) => {
  const { batchId } = req.params;

  let batch;
  if (mongoose.Types.ObjectId.isValid(batchId)) {
    batch = await PayoutBatch.findById(batchId).lean();
  }
  if (!batch) {
    batch = await PayoutBatch.findOne({ batchId }).lean();
  }
  if (!batch) return next(new AppError("Batch not found", 404));

  if (batch.status !== "imported") {
    return next(new AppError("Only imported batches can be reconciled", 400));
  }

  const requests = await WithdrawalRequest.find({
    batch: batch._id,
    status: { $in: ["paid", "failed"] },
  })
    .populate("astrologer", "name email mobile")
    .sort({ paidAt: 1, failedAt: 1 })
    .lean();

  const getName = (n) => {
    if (!n) return "—";
    if (typeof n === "string") return n;
    return n.en || n.hi || "—";
  };

  let matchedCount = 0;
  let mismatchCount = 0;
  let unresolvedCount = 0;

  const rows = requests.map((r) => {
    const expectedNet = roundTo2(r.netPayable || 0);
    // Prefer amount from bank file; else assume full net paid
    const bankDebited =
      r.bankDebitedAmount != null && r.bankDebitedAmount !== ""
        ? roundTo2(r.bankDebitedAmount)
        : r.status === "paid"
          ? expectedNet
          : 0;

    const diff = roundTo2(expectedNet - bankDebited);

    let matchStatus = "matched";
    let matchLabel = "Matched";

    if (r.status === "failed") {
      matchStatus = "unresolved";
      matchLabel = r.failureReason || "Failed by bank";
      unresolvedCount++;
    } else if (Math.abs(diff) > 0.5) {
      matchStatus = "mismatch";
      matchLabel =
        diff > 0
          ? `₹${Math.abs(diff).toFixed(2)} short — bank charge`
          : `₹${Math.abs(diff).toFixed(2)} excess`;
      mismatchCount++;
    } else {
      matchedCount++;
    }

    // Manual override if stored
    if (r.reconMatchStatus === "matched") {
      matchStatus = "matched";
      matchLabel = "Matched";
    }

    return {
      id: r._id,
      requestId: r.requestId || String(r._id),
      astrologerName: getName(r.astrologer?.name),
      astrologerId: r.astrologer?._id,
      expectedNet,
      bankDebited,
      difference: diff,
      utr: r.utr || "—",
      withdrawalStatus: r.status,
      matchStatus,
      matchLabel,
      failureReason: r.failureReason || "",
    };
  });

  res.status(200).json({
    status: true,
    message: "Reconciliation detail fetched",
    data: {
      batch: {
        id: batch._id,
        batchId: batch.batchId,
        importedAt: batch.importedAt,
        totalRequests: batch.totalRequests,
        totalNet: roundTo2(batch.totalNet),
        totalGross: roundTo2(batch.totalGross),
        reconStatus: batch.reconStatus || "pending",
        reconClosedAt: batch.reconClosedAt || null,
      },
      summary: {
        total: rows.length,
        matched: matchedCount,
        mismatch: mismatchCount,
        unresolved: unresolvedCount,
        text: `${matchedCount} of ${rows.length} matched automatically · ${mismatchCount} mismatch needs review · ${unresolvedCount} unresolved`,
      },
      rows,
    },
  });
});

/**
 * POST /api/admin/accounts/reconciliation/:batchId/close
 * Body: { remark?: string }
 * Mark Reviewed & Close Batch
 */
exports.closeReconciliation = catchAsync(async (req, res, next) => {
  const { batchId } = req.params;
  const { remark = "" } = req.body;

  let batch;
  if (mongoose.Types.ObjectId.isValid(batchId)) {
    batch = await PayoutBatch.findById(batchId);
  }
  if (!batch) {
    batch = await PayoutBatch.findOne({ batchId });
  }
  if (!batch) return next(new AppError("Batch not found", 404));

  if (batch.status !== "imported") {
    return next(new AppError("Only imported batches can be closed", 400));
  }

  if (batch.reconStatus === "closed") {
    return next(new AppError("Reconciliation already closed", 400));
  }

  batch.reconStatus = "closed";
  batch.reconClosedAt = new Date();
  if (remark) batch.reconRemark = remark;
  await batch.save();

  res.status(200).json({
    status: true,
    message: `Batch ${batch.batchId} reconciliation closed`,
    data: {
      batchId: batch.batchId,
      reconStatus: batch.reconStatus,
      reconClosedAt: batch.reconClosedAt,
    },
  });
});

/**
 * POST /api/admin/accounts/reconciliation/:batchId/flag
 * Body: { remark?: string }
 * Flag for Ops Review (keeps recon pending, stores remark)
 */
exports.flagReconciliationForOps = catchAsync(async (req, res, next) => {
  const { batchId } = req.params;
  const { remark = "Flagged for Ops review" } = req.body;

  let batch;
  if (mongoose.Types.ObjectId.isValid(batchId)) {
    batch = await PayoutBatch.findById(batchId);
  }
  if (!batch) {
    batch = await PayoutBatch.findOne({ batchId });
  }
  if (!batch) return next(new AppError("Batch not found", 404));

  batch.reconStatus = "pending";
  batch.reconRemark = remark;
  await batch.save();

  res.status(200).json({
    status: true,
    message: `Batch ${batch.batchId} flagged for Ops review`,
    data: {
      batchId: batch.batchId,
      reconStatus: batch.reconStatus,
      reconRemark: batch.reconRemark,
    },
  });
});