const mongoose = require("mongoose");

const poojaSamagriSchema = new mongoose.Schema({
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  image: {
    type: String,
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
const PoojaSamagri = mongoose.model("PoojaSamagri", poojaSamagriSchema);
module.exports = PoojaSamagri;
