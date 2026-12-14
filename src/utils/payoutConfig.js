// ⚠️ Reconciled with the ACTUAL backend logic (sendGiftCard /
// endChatSessionLogic):
//   - Both GST and TDS are deducted from the ASTROLOGER's share, at the
//     time each earning is credited to astrologer.wallet.lockedBalance.
//   - Deduction order matters: GST is cut FIRST from astrologerShare,
//     THEN TDS is cut from the post-GST amount.
//       astrologerShare -> −GST(18%) -> −TDS(10% of post-GST) -> netEarningAmount
//   - lockedBalance therefore always holds the amount already NET of
//     both GST and TDS. So at withdrawal time (requestWithdrawal),
//     nothing further is deducted — netPayable === grossAmount there.
// Both rates live here so sendGiftCard / endChatSessionLogic can share
// ONE source of truth instead of hardcoded `* 0.18` / `* 0.1` values.

module.exports = {
  GST_RATE: 18, // % — deducted from astrologer's share at earning-credit time
  TDS_RATE: 10, // % — u/s 194J, deducted on the POST-GST amount at earning-credit time
  MIN_WITHDRAWAL_AMOUNT: 500, // ₹ — confirm with client (doc lists this as an open question)
  BATCH_CUTOFF_TIME: "18:00", // IST — requests after this go into next day's batch
};