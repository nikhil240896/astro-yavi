const mongoose = require("mongoose");
const suggestedProductSchema = new mongoose.Schema({
  item: [{
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    refPath: "onModel",
  }],
  onModel: {
    type: String,
    required: true,
    enum: {
      values: ["ReikiHealing","VhirguVastu","Product","Pooja"],
      message: " Value not supported.",
    },
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },
  remark:{
    type:String,
  },
  chatSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ChatSession", //optional
  },
});
const SuggestedProduct = mongoose.model(
  "SuggestedProduct",
  suggestedProductSchema
);
module.exports = SuggestedProduct;
