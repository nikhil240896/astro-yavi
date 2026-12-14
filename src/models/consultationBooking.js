const mongoose = require("mongoose");

const consultationBookingSchema = new mongoose.Schema({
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
  consultationStartTime: {
    type: String, //eg ."HH:MM", "08:30"
    default: "00:00",
  },
  consultationEndTime: {
    type: String, //eg ."HH:MM", "20:30"
    default: "00:00",
  },
  consultStatus: {
    type: String,
    enum: ["pending", "cancel", "completed", "ongoing"],
    default: "pending",
  },
  cancelReason: {
    type: String,
    default: "",
  },
  consultationMode: {
    type: String,
    enum: ["video", "voice", "chat"],
    required: true,
  },
  currency: {
    type: String,
    enum: ["INR", "USD"],
    default: "INR",
  },
  remarks: {
    type: String,
    default: "",
  },
  price: {
    type: Number,
    required: true, //price at the time of booking (show indian price)
  },
  internationalPrice: {
    type: Number,
    default: 0, //price at the time of booking (show international price) only if user is international
  },
  bookingDate: {
    //date of booking
    type: Date,
    required: true,
  },
  // Agora fields
  channelName: { type: String, default: "" },
  appState: { type: String, default: "" },
  token: { type: String, default: "" },
  uid: { type: String, default: "" },
  userUid: { type: String, default: "" },
  recordingUrl: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});

consultationBookingSchema.set("toJSON", { virtuals: true });
consultationBookingSchema.set("toObject", { virtuals: true });

const ConsultationBooking = mongoose.model(
  "ConsultationBooking",
  consultationBookingSchema,
);
module.exports = ConsultationBooking;
