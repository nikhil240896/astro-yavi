const mongoose = require('mongoose');

const commissionHistorySchema = new mongoose.Schema(
  {
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Astrologer',
      required: true,
    },
    commissionType: {
      type: String,
      enum: ['normal', 'pooja', 'giftCard', 'referral'],
      default: 'normal',
    },
    commission: {
      type: Number,
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

const CommissionHistory = mongoose.model('CommissionHistory', commissionHistorySchema);
module.exports = CommissionHistory;