const mongoose = require("mongoose");

const grievanceManagementSchema = new mongoose.Schema({
  grievanceManagement: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },

  type: {
    type: String,
    enum: ["user", "astrologer"],
    required: true,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const GrievanceManagement = mongoose.model(
  "GrievanceManagement",
  grievanceManagementSchema
);

module.exports = GrievanceManagement;