const mongoose = require('mongoose');

const liveSessionTagSchema = new mongoose.Schema({
  tag: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Astrologer',
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending',
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const LiveSessionTag = mongoose.model('LiveSessionTag', liveSessionTagSchema);
module.exports = LiveSessionTag;