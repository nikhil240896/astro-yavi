const mongoose = require("mongoose");

const botSpecialitySchema = new mongoose.Schema({
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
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

const BotSpeciality = mongoose.model("BotSpeciality", botSpecialitySchema);
module.exports = BotSpeciality;