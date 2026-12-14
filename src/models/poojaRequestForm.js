const mongoose = require("mongoose");

const poojaRequestFormSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  },
  images: [String],

  // ─── User Personal Details for Pooja ───
  fullName: {
    type: String,
  },
  gotra: {
    type: String,
    default: "",
  },
  dateOfBirth: {
    type: Date,
  },
  timeOfBirth: {
    type: String, // e.g., "10:30 AM"
  },
  placeOfBirth: {
    type: String,
  },

  gender: {
    type: String,
    enum: ["Male", "Female", "Other"],
  },
  motherName: {
    type: String,
    default: "",
  },
  fatherName: {
    type: String,
    default: "",
  },
  address: {
    type: String,
  },
  latitude: { type: String, default: "" },
  longitude: { type: String, default: "" },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Update timestamp
poojaRequestFormSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const PoojaRequestForm = mongoose.model(
  "PoojaRequestForm",
  poojaRequestFormSchema,
);

module.exports = PoojaRequestForm;
