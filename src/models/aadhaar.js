const mongoose = require("mongoose");

const addressSchema = new mongoose.Schema({
  country: String,
  dist: String,
  house: String,
  landmark: String,
  loc: String,
  po: String,
  state: String,
  street: String,
  subdist: String,
  vtc: String,
}, { _id: false });

const aadhaarXmlSchema = new mongoose.Schema({
  fullName: String,
  careOf: String,
  dob: String,
  yob: String,
  zip: String,
  profileImage: String,
  gender: String,
  maskedAadhaar: String,
  fullAddress: String,
  fatherName: String,
  address: addressSchema,
  uniquenessId: String,
}, { _id: false });

const digilockerSchema = new mongoose.Schema({
  name: String,
  gender: String,
  dob: String,
  mobileNumber: String,
}, { _id: false });

const aadhaarSchema = new mongoose.Schema({
  // 🔹 first API (store these)
  adharNumber: String,
  clientId: { type: String, unique: true },

  // 🔹 second API (main data)
  digilocker: digilockerSchema,
  aadhaarXml: aadhaarXmlSchema,
  xmlUrl: String,

  status: String,

  createdAt: { type: Date, default: Date.now },
});

const Aadhaar = mongoose.model("Aadhaar", aadhaarSchema);
module.exports = Aadhaar;