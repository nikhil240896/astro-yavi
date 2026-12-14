const mongoose = require("mongoose");

const contactUsSchema = new mongoose.Schema({
  contactUs: {
    type: Map,
    of: String,
    default: () => new Map(),
    required: true,
  },

  type: {
    type: String,
    enum: ["user", "astrologer"],
    required: true,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const ContactUs = mongoose.model("ContactUs", contactUsSchema);
module.exports = ContactUs;