const mongoose = require("mongoose");

const poojaSamagriSchema = new mongoose.Schema({
  pooja: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Pooja",
    required: true,
  },
  poojaSamagri: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PoojaSamagri",
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const AssignPoojaSamagri = mongoose.model(
  "AssignPoojaSamagri",
  poojaSamagriSchema,
);

module.exports = AssignPoojaSamagri;
