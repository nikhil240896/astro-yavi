const mongoose = require("mongoose");
const moment = require("moment-timezone");

const chatRequestForWhatsappSchema = new mongoose.Schema({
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
  status: {
    type: String,
    enum: ["pending", "accept", "reject", "notRespond"],
    default: "pending",
  },
  // memberData: [
  //   {
  //     name: {
  //       type: String,
  //       required: true,
  //       trim: true,
  //     },
  //     gender: {
  //       type: String,
  //       enum: ["male", "female", "other"],
  //       required: true,
  //     },
  //     dob: String,
  //     birthTime: String,
  //     placeOfBirth: String,
  //     latitude: String,
  //     longitude: String,
  //   },
  // ],
  type: {
    type: String, // "whatsappChat"
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  respondedAt: {
    type: Date,
  },
});

chatRequestForWhatsappSchema.virtual("createdAtIST").get(function () {
  return moment(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

chatRequestForWhatsappSchema.virtual("respondedAtIST").get(function () {
  return this.respondedAt
    ? moment(this.respondedAt)
        .tz("Asia/Kolkata")
        .format("YYYY-MM-DD HH:mm:ss")
    : null;
});

chatRequestForWhatsappSchema.set("toJSON", { virtuals: true });

const ChatRequestForWhatsapp = mongoose.model(
  "ChatRequestForWhatsapp",
  chatRequestForWhatsappSchema
);

module.exports = ChatRequestForWhatsapp;