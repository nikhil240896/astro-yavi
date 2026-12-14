const mongoose = require("mongoose");
const bannerSchema = new mongoose.Schema({
  title: {
    type: String,
    default: "",
  },
  image: String,
  priority: {
    type: Number,
    default: 1,
  },
  bannerType: {
    type: String,
    enum: ["platform", "advertise", "remedy", "marketing", "pooja"],
    default: "platform",
  },
  platform: {
    type: String,
    enum: ["web", "mobile", "both"],
    default: "both",
  },
  redirectPage: {
    type: String,
    enum: ["none", "horoscope", "pooja","product","face-reading","panchang","palm-reading","matchmaking","reiki","bhrigu","tarot","kundli","virtualMandir","reportReading"],
    default: "none",
  },
  redirectId: {
    type: String,
    default: "",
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

const Banner = new mongoose.model("Banner", bannerSchema);
module.exports = Banner;
