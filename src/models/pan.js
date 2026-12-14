const mongoose = require("mongoose");

const addressSchema = new mongoose.Schema(
  {
    line1: String,
    line2: String,
    streetName: String,
    zip: String,
    city: String,
    state: String,
    country: String,
    full: String,
  },
  { _id: false }
);

const panSchema = new mongoose.Schema({
  panNumber: { type: String, index: true },
  fullName: String,
  dob: String,
  panStatus: String,

  address: addressSchema,

  email: String,
  phoneNumber: String,
  gender: String,
  aadhaarLinked: Boolean,
  
  createdAt: { type: Date, default: Date.now },
});

const Pan = mongoose.model("Pan", panSchema);
module.exports = Pan;