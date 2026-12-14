const mongoose = require("mongoose");

const serviceSchema = new mongoose.Schema({
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  image: {
    type: String,
  },
  serviceType: {
    type: String,
  },
  colorCode: {
    type: String,
  },
  slug: {
    type: String,
    required: true
  },
  status: {
    type: Boolean,
    default: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const Service = new mongoose.model("Service", serviceSchema);

module.exports = Service;
