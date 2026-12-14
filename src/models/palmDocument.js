const mongoose = require("mongoose");
const moment = require("moment-timezone");

const palmDocumentSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  rightPalmImage: {
    type: String,
  },
  leftPalmImage: {
    type: String,
  },
  faceImage: {
    type: String,
  },
  type: {
    type: "string",
    enum: ["faceReading", "palmReading"],
    default: "palmReading",
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Virtual field for IST time
palmDocumentSchema.virtual("createdAtIST").get(function () {
  return moment(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

palmDocumentSchema.set("toJSON", { virtuals: true });

const PalmDocument = mongoose.model("PalmDocument", palmDocumentSchema);
module.exports = PalmDocument;
