const mongoose = require("mongoose");

const zodiacImageSchema = new mongoose.Schema({
  zodiacSign: {
    type: String,
    required: true,
    unique: true,
  },
  imageUrl: {
    type: String,
    required: true,
  },
});
const ZodiacImage = mongoose.model("ZodiacImage", zodiacImageSchema);
module.exports = ZodiacImage;
