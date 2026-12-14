const mongoose = require("mongoose");

const requestMemberSchema = new mongoose.Schema({
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },

  gender: {
    type: String,
    enum: ["male", "female", "other"],
    required: true,
  },

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  latitude: String,
  longitude: String,

  dob: String,
  birthTime: String,

  placeOfBirth: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const RequestMember = mongoose.model("RequestMember", requestMemberSchema);
module.exports = RequestMember;