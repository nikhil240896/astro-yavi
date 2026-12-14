// const mongoose = require("mongoose");

// const assignPoojaAstrologerSchema = new mongoose.Schema({
//   pooja: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: "Pooja",
//     required: true,
//   },
//   astrologer: {
//     type: mongoose.Schema.Types.ObjectId,
//     ref: "Astrologer",
//     required: true,
//   },
//   requestOnlinePrice: {
//     type: Number,
//     default: 0,
//   },
//   requestOfflinePrice: {
//     type: Number,
//     default: 0,
//   },
//   //yai jo price h jisai pooja price cut hoga user ka
//   assignOnlinePrice: {
//     type: Number,
//     default: 0,
//   },
//   assignOfflinePrice: {
//     type: Number,
//     default: 0,
//   },
//   status:{
//     type:Boolean,
//     default:true // jada reject krnai kai bad yai false ho jaiga
//   },
//   createdAt: {
//     type: Date,
//     default: Date.now,
//   },
// });

// const AssignPoojaAstrologer = mongoose.model(
//   "AssignPoojaAstrologer",
//   assignPoojaAstrologerSchema,
// );

// module.exports = AssignPoojaAstrologer;


const mongoose = require("mongoose");

const cancelSlabSchema = new mongoose.Schema(
  {
    // Agar pooja se itne hours YA KAM bache → yeh slab apply
    // Example: hoursBefore: 48 → 48h se kam bache to yeh charge
    hoursBefore: { type: Number, required: true },
    fixedCharge: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 }, // 10 = 10%
  },
  { _id: false },
);

const assignPoojaAstrologerSchema = new mongoose.Schema({
  pooja: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Pooja",
    required: true,
  },
  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
    required: true,
  },

  // User se cut hone wale prices
  requestOnlinePrice: { type: Number, default: 0 },
  requestOfflinePrice: { type: Number, default: 0 },
  assignOnlinePrice: { type: Number, default: 0 },
  assignOfflinePrice: { type: Number, default: 0 },

  // ─── Cancel charge (astrologer + pooja wise) ───
  // none = cancel free
  cancelChargeType: {
    type: String,
    enum: ["none", "fixed", "percentage", "both", "slab"],
    default: "none",
  },
  cancelFixedCharge: { type: Number, default: 0 },
  cancelPercentage: { type: Number, default: 0 },

  // Railway style – hours left ke hisaab se
  // Sort logic: jo slab hoursLeft <= hoursBefore, sabse tight match
  cancelSlabs: {
    type: [cancelSlabSchema],
    default: [],
    // example:
    // [
    //   { hoursBefore: 72, fixedCharge: 0, percentage: 10 },
    //   { hoursBefore: 24, fixedCharge: 50, percentage: 25 },
    //   { hoursBefore: 6,  fixedCharge: 100, percentage: 50 },
    //   { hoursBefore: 0,  fixedCharge: 0, percentage: 100 },
    // ]
  },

  // ─── Visibility ───
  // false → user ko yeh astrologer is pooja pe nahi dikhega
  status: { type: Boolean, default: true },

  // ─── Monthly reject tracking ───
  monthlyRejectCount: { type: Number, default: 0 },
  rejectCountMonth: { type: String, default: "" }, // "2026-09"

  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

assignPoojaAstrologerSchema.index(
  { pooja: 1, astrologer: 1 },
  { unique: true },
);

assignPoojaAstrologerSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const AssignPoojaAstrologer = mongoose.model(
  "AssignPoojaAstrologer",
  assignPoojaAstrologerSchema,
);

module.exports = AssignPoojaAstrologer;
