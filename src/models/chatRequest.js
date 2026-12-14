const mongoose = require("mongoose");

const chatRequestSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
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
  memberData: [
    {
      name: {
        type: String,
        required: true,
        trim: true,
      },
      gender: {
        type: String,
        enum: ["male", "female", "other"],
        required: true,
      },
      dob: String,
      birthTime: String,
      placeOfBirth: String,
      latitude: String,
      longitude: String,
    },
  ],
  type: {
    type: String,
    enum: ["chat", "video", "voice"],
    default: "chat",
  },
  palmDocumentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "PalmDocument",
    default: null,
  },
  createdAt: { type: Date, default: Date.now },
  respondedAt: { type: Date },
});

chatRequestSchema.virtual("createdAtIST").get(function () {
  return require("moment-timezone")(this.createdAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

chatRequestSchema.virtual("respondedAtIST").get(function () {
  return require("moment-timezone")(this.respondedAt)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD HH:mm:ss");
});

chatRequestSchema.set("toJSON", { virtuals: true });

const ChatRequest = mongoose.model("ChatRequest", chatRequestSchema);

module.exports = ChatRequest;
