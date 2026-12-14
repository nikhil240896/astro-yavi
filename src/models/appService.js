const mongoose = require("mongoose");

const appServiceSchema = new mongoose.Schema({
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  image: {
    type: String,
  },
  backgroundColourDark: {
    type: String,
  },
   backgroundColourLight: {
    type: String,
  },
  borderColourDark: {
    type: String,
  },
  borderColourLight: {
    type: String,
  },
  textColorDark: {
    type: String,
  },
    textColorLight: {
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
  order:Number,
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const AppService = new mongoose.model("AppService", appServiceSchema);

module.exports = AppService;