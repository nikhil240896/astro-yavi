const mongoose = require("mongoose");

const astrologerSchema = new mongoose.Schema({
  // ─── Translatable fields ───
  name: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  displayName: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  about: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  // city: {
  //   type: Map,
  //   of: String,
  //   default: () => new Map(),
  // },
  state: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  address: {
    type: Map,
    of: String,
    default: () => new Map(),
  },
  qualification: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  gender: {
    type: Map,
    of: String,
    default: () => new Map(),
  },

  language: {
    type: Map,
    of: [String], // Map<langCode, Array<String>>
    default: () => new Map(),
  },

  email: {
    type: String,
    lowercase: true,
    trim: true,
    sparse: true,
  },
  preferredLanguage: {
    type: String,
    default: "en",
    enum: ["en", "hi", "pa", "bn", "ta", "te", "gu", "mr"],
  },
  pincode: Number,
  dob: Date,
  mobile: {
    type: String,
    required: true,
    unique: true,
  },
  otp: { type: String, select: false },
  otpExpiry: Date,

  status: {
    type: String,
    enum: ["online", "offline"],
    default: "offline",
  },
  isBusy: { type: Boolean, default: false },
  profileImage: String,

  experience: { type: Number, default: 0 },
  speciality: [{ type: mongoose.Schema.Types.ObjectId, ref: "Speciality" }],
  tags: [{ type: mongoose.Schema.Types.ObjectId, ref: "Tag" }],
  cities: [{ type: mongoose.Schema.Types.ObjectId, ref: "City" }],

  commission: { type: Number, default: 0 }, // for chat, voice and video sessions (in percentage)
  poojaCommission: { type: Number, default: 0 }, // for pooja sessions
  giftCommission: { type: Number, default: 0 }, // for gift sessions
  referralCommission: { type: Number, default: 0 }, // for products referral commission

  freeChatPrice: { type: Number, default: 0 },
  priority: { type: Number, default: 100 },

  pricing: {
    chat: { type: Number, default: 10 },
    chatFix: { type: Number, default: 50 },
    voice: { type: Number, default: 15 },
    voiceFix: { type: Number, default: 50 },
    video: { type: Number, default: 20 },
    videoFix: { type: Number, default: 50 },
  },
  timeBasedPricing: {
    chat: [
      {
        startTime: {
          type: String,
          default: "00:00",
        },
        endTime: {
          type: String,
        },
        price: Number,
      },
    ],
    chatFix: [
      {
        startTime: {
          type: String,
          default: "00:00",
        },
        endTime: {
          type: String,
        },
        price: Number,
      },
    ],
    voice: [
      {
        startTime: {
          type: String,
          default: "00:00",
        },
        endTime: {
          type: String,
        },
        price: Number,
      },
    ],
    voiceFix: [
      {
        startTime: {
          type: String,
          default: "00:00",
        },
        endTime: {
          type: String,
        },
        price: Number,
      },
    ],
    video: [
      {
        startTime: {
          type: String,
          default: "00:00",
        },
        endTime: {
          type: String,
        },
        price: Number,
      },
    ],
    videoFix: [
      {
        startTime: {
          type: String,
          default: "00:00",
        },
        endTime: {
          type: String,
        },
        price: Number,
      },
    ],
  },
  upiId: String,
  consultPricing: {
    chat: { type: Number, default: 10 },
    chatFix: { type: Number, default: 50 },
    voice: { type: Number, default: 15 },
    voiceFix: { type: Number, default: 50 },
    video: { type: Number, default: 20 },
    videoFix: { type: Number, default: 50 },
  },
  ratingCount: { type: Number, default: 0 },
  ratingAverage: { type: Number, default: 0 },

  chatMinDuration: { type: Number, default: 1 }, // in minutes
  voiceMinDuration: { type: Number, default: 1 }, // in minutes
  videoMinDuration: { type: Number, default: 1 }, // in minutes
  availabilityStartTime: { type: String, default: "00:00" }, // in HH:mm format
  availabilityEndTime: { type: String, default: "23:59" }, // in HH:mm format
  consultDuration: { type: Number, default: 30 }, // in minutes
  bufferDuration: { type: Number, default: 0 }, // in minutes
  wallet: {
    balance: { type: Number, default: 0 },
    lockedBalance: { type: Number, default: 0 },
  },

  services: {
    chat: { type: Boolean, default: true },
    voice: { type: Boolean, default: true },
    video: { type: Boolean, default: true },
    whatsappConsult: { type: Boolean, default: true },
  },

  performPooja: { type: Boolean, default: false },
  isBlock: { type: Boolean, default: false },
  fcmToken: { type: String, default: "" },

  bankName: String,
  ifscCode: String,
  accountNumber: String,
  accountHolderName: String,

  bankPassbookImage: { type: String, default: "" },
  gif: { type: String, default: "" },

  isExpert: { type: Boolean, default: false },

  adharFrontImage: { type: String, default: "" },
  adharBackImage: { type: String, default: "" },
  panImage: { type: String, default: "" },
  accountType: {
    type: String,
    enum: ["current", "saving"],
    default: "saving",
  },
  cancelChecqueImage: { type: String, default: "" },

  maxWaitingTime: { type: String, default: "" },

  referralCode: { type: String, unique: true, sparse: true },

  isVerify: { type: Boolean, default: false },
  firstUser: { type: Boolean, default: true },

  gallery: [String],
  achivmentImage: [String],

  isLive: { type: Boolean, default: false },

  deviceId: { type: String, default: "" },
  deviceType: {
    type: String,
    enum: ["android", "ios"],
    default: "android",
  },
  availability: {
    type: Number,
    default: 24, // value in hours
  },
  adharNumber: { type: String, unique: true, sparse: true },
  panNumber: { type: String, unique: true, sparse: true },
  gstNumber: {
    type: String,
    default: "",
  },
  consultSession: {
    type: Boolean,
    default: false,
  },
  currentLiveSession: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "LiveSession",
    default: null,
  },
  panVerified: { type: Boolean, default: false },
  aadhaarVerified: { type: Boolean, default: false },
  bankVerified: { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false },

  payoutOnHold: { type: Boolean, default: false }, // ops kisi astrologer ke withdrawals freeze kar sake

  createdAt: { type: Date, default: Date.now },
  updatedAt: Date,
});

astrologerSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const Astrologer = mongoose.model("Astrologer", astrologerSchema);
module.exports = Astrologer;
