const mongoose = require("mongoose");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const Astrologer = require("../../../models/asteroLogerSchema");
const WithdrawalRequest = require("../../../models/withdrawalRequest");
const payoutConfig = require("../../../utils/payoutConfig");

const roundTo2 = (num) => Math.round(num * 100) / 100;

/**
 * POST /api/astrologer/withdrawals
 * Astrologer requests a withdrawal from their credit balance.
 *
 * IMPORTANT — matches the ACTUAL earning flow already live in
 * sendGiftCard / endChatSessionLogic:
 *   - Every earning (chat/voice/video, giftCard) is credited to
 *     `astrologer.wallet.lockedBalance` ALREADY NET OF GST (18%, cut
 *     first) AND TDS (10%, cut on the post-GST amount) — see
 *     `netEarningAmount` / `netToAstro` in those controllers.
 *   - So `wallet.lockedBalance` IS the astrologer's withdrawable credit
 *     balance — this is what the app shows as "Available Credit Balance".
 * => At withdrawal time there is nothing left to deduct. We simply move
 *    the requested amount OUT of lockedBalance and create a request for
 *    Ops to batch/pay. netPayable === grossAmount.
 */
exports.requestWithdrawal = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { amount } = req.body;

  const requestedAmount = roundTo2(Number(amount));

  if (!requestedAmount || requestedAmount <= 0) {
    return next(new AppError("Enter a valid withdrawal amount", 400));
  }

  // if (requestedAmount < payoutConfig.MIN_WITHDRAWAL_AMOUNT) {
  //   return next(
  //     new AppError(
  //       `Minimum withdrawal amount is ₹${payoutConfig.MIN_WITHDRAWAL_AMOUNT}`,
  //       400
  //     )
  //   );
  // }

  const astrologer = await Astrologer.findById(astrologerId);
  if (!astrologer) return next(new AppError("Astrologer not found", 404));

  if (astrologer.isBlock || astrologer.isDeleted) {
    return next(new AppError("Your account is not active", 403));
  }

  if (astrologer.payoutOnHold) {
    return next(
      new AppError(
        "Withdrawals are currently on hold for your account. Please contact support.",
        403,
      ),
    );
  }

  // if (!astrologer.bankVerified) {
  //   return next(
  //     new AppError(
  //       "Your bank account is not verified yet. Please complete verification before requesting a withdrawal.",
  //       400,
  //     ),
  //   );
  // }

  if (
    !astrologer.bankName ||
    !astrologer.accountNumber ||
    !astrologer.ifscCode
  ) {
    return next(
      new AppError(
        "Please add your bank details before requesting a withdrawal",
        400,
      ),
    );
  }

  // lockedBalance = full credit (after commission only; GST/TDS not yet cut)
  const availableCredit = astrologer.wallet.lockedBalance || 0;
  if (availableCredit < requestedAmount) {
    return next(new AppError("Insufficient credit balance", 400));
  }

  // ─── GST + TDS at withdrawal time (client prototype) ───
  // Both on GROSS amount
  const gstAmount = roundTo2(
    (requestedAmount * payoutConfig.GST_RATE) / 100,
  );
  const tdsAmount = roundTo2(
    (requestedAmount * payoutConfig.TDS_RATE) / 100,
  );
  const netPayable = roundTo2(requestedAmount - gstAmount - tdsAmount);

  if (netPayable <= 0) {
    return next(new AppError("Net payable amount must be greater than zero", 400));
  }

  const session = await mongoose.startSession();
  let withdrawal;

  try {
    await session.withTransaction(async () => {
      // Full GROSS leaves credit balance (not just net)
      astrologer.wallet.lockedBalance = roundTo2(
        availableCredit - requestedAmount,
      );
      await astrologer.save({ session, validateBeforeSave: false });

      const last = await WithdrawalRequest.findOne()
        .sort({ createdAt: -1 })
        .select("requestId")
        .session(session);

      let nextNum = 100001;
      if (last?.requestId) {
        const parsed = parseInt(String(last.requestId).split("-")[1], 10);
        if (!isNaN(parsed)) nextNum = parsed + 1;
      }
      const requestId = `WD-${nextNum}`;

      const created = await WithdrawalRequest.create(
        [
          {
            astrologer: astrologer._id,
            requestId,
            grossAmount: requestedAmount,
            gstAmount,
            tdsAmount,
            netPayable,
            bankDetails: {
              bankName: astrologer.bankName,
              accountNumber: astrologer.accountNumber,
              ifscCode: astrologer.ifscCode,
              accountHolderName: astrologer.accountHolderName || "",
            },
            status: "requested",
          },
        ],
        { session },
      );
      withdrawal = created[0];
    });
  } finally {
    session.endSession();
  }

  res.status(201).json({
    status: true,
    message: "Withdrawal request submitted successfully",
    data: {
      ...withdrawal.toObject(),
      // clear breakdown for app UI
      breakup: {
        grossAmount: requestedAmount,
        gstRate: payoutConfig.GST_RATE,
        gstAmount,
        tdsRate: payoutConfig.TDS_RATE,
        tdsAmount,
        netPayable,
      },
    },
  });
});

/**
 * GET /api/astrologer/withdrawals?status=paid&page=1&limit=10
 * Payout history list — status chips (Requested / In Batch / Awaiting Import / Paid / Failed)
 * as seen in the astrologer-app "Payout history" screen.
 */
exports.getPayoutHistory = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { status, page = 1, limit = 10 } = req.query;

  const filter = { astrologer: astrologerId };
  if (status) filter.status = status;

  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);
  const skip = (pageNum - 1) * limitNum;

  const [requests, total] = await Promise.all([
    WithdrawalRequest.find(filter)
      .populate("batch", "batchId status generatedAt importedAt")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean(),
    WithdrawalRequest.countDocuments(filter),
  ]);

  res.status(200).json({
    status: true,
    message: "Payout history fetched successfully",
    data: requests,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum),
  });
});

/**
 * GET /api/astrologer/withdrawals/:id
 * Single payout detail — used for the "expandable GST/TDS breakup + UTR"
 * row in the payout history list.
 */
exports.getWithdrawalDetail = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const { id } = req.params;

  const withdrawal = await WithdrawalRequest.findOne({
    _id: id,
    astrologer: astrologerId,
  })
    .populate("batch", "batchId status generatedAt importedAt")
    .lean();

  if (!withdrawal)
    return next(new AppError("Withdrawal request not found", 404));

  res.status(200).json({
    status: true,
    message: "Withdrawal detail fetched successfully",
    data: withdrawal,
  });
});
