const mongoose = require("mongoose");

const poojaScheduleSchema = new mongoose.Schema({
  pooja: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Pooja",
    required: true,
  },
  poojaDate: {
    type: Date,
    required: true,
  },
  poojaTime: {
    type: String,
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

const PoojaSchedule = mongoose.model("PoojaSchedule", poojaScheduleSchema);
module.exports = PoojaSchedule;
