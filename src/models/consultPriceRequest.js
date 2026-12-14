const mongoose = require("mongoose");

/**
 * Universal price-change request
 * Covers:
 * - Per-minute consult: chat / voice / video / whatsapp
 * - Session consult: chat / voice / video
 * - Written report
 * - Pooja assign prices (online / offline)
 * - Vastu assign prices (online / offline)
 * - Time-based pricing (per slot price change OR adding a new slot)
 */
const consultPriceRequestSchema = new mongoose.Schema(
  {
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Astrologer",
      required: true,
      index: true,
    },

    // ─── What kind of price ───
    category: {
      type: String,
      enum: ["consult", "sessionConsult", "writtenReport", "pooja", "vastu"],
      required: true,
      index: true,
    },

    // ─── Sub type inside category ───
    // consult / sessionConsult:
    //   chat | voice | video | whatsappChat
    //   chatFix | voiceFix | videoFix   (fixed price variants)
    // writtenReport: price
    // pooja / vastu: requestOnlinePrice | requestOfflinePrice
    changeType: {
      type: String,
      required: true,
    },

    // ─── How is the price stored? ───
    // fixed      → existing behavior (pricing.chat, consultPricing.voice, etc.)
    // timeBased  → a slot inside timeBasedPricing.<changeType>[i]
    pricingMode: {
      type: String,
      enum: ["fixed", "timeBased"],
      default: "fixed",
      index: true,
    },

    // ─── For timeBased ONLY ───
    // What operation is being requested on the slot?
    // updateSlot → change price/time of existing slot at slotIndex
    // addSlot    → create a new slot (slotIndex will be assigned on approval)
    // removeSlot → remove slot at slotIndex
    requestType: {
      type: String,
      enum: ["updateSlot", "addSlot", "removeSlot", null],
      default: null,
    },

    // Index of the slot in timeBasedPricing[changeType]. Null for addSlot.
    slotIndex: {
      type: Number,
      default: null,
      min: 0,
    },

    // Slot payload — required for addSlot / updateSlot.
    // For updateSlot, these represent the *requested new values*;
    // for addSlot, the new slot itself.
    timeSlot: {
      startTime: { type: String, default: null }, // "HH:mm"
      endTime: { type: String, default: null },   // "HH:mm"
      price: { type: Number, default: null, min: 0 },
    },

    // ─── For pooja / vastu only ───
    pooja: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Pooja",
      default: null,
    },
    vastu: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "VhirguVastu",
      default: null,
    },
    assignPoojaId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AssignPoojaAstrologer",
      default: null,
    },
    assignVastuId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AssignVastuAstrologer",
      default: null,
    },

    // ─── Prices ───
    // For addSlot these can still be filled (currentPrice = null/0, changePrice = slot price).
    currentPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    changePrice: {
      type: Number,
      required: true,
      min: 0,
    },

    changeReason: {
      type: String,
      default: "",
      trim: true,
    },

    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
      index: true,
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    adminRemark: {
      type: String,
      default: "",
    },

    // Audit path after approve — e.g.
    // "pricing.chat"
    // "sessionConsultPricing.video"
    // "timeBasedPricing.chat[3].price"
    // "timeBasedPricing.voice[new]"   → on addSlot approve we append
    appliedFieldPath: {
      type: String,
      default: "",
    },
  },
  { timestamps: true },
);

// ─── Validation ───
consultPriceRequestSchema.pre("validate", function (next) {
  if (this.pricingMode === "timeBased") {
    if (!this.requestType) {
      return next(
        new Error("requestType is required when pricingMode is timeBased"),
      );
    }

    if (this.requestType === "updateSlot" || this.requestType === "removeSlot") {
      if (this.slotIndex === null || this.slotIndex === undefined) {
        return next(
          new Error("slotIndex is required for updateSlot / removeSlot"),
        );
      }
    }

    if (this.requestType === "updateSlot" || this.requestType === "addSlot") {
      if (!this.timeSlot?.startTime || this.timeSlot?.price === null) {
        return next(
          new Error(
            "timeSlot.startTime and timeSlot.price are required for updateSlot / addSlot",
          ),
        );
      }
    }
  }
  next();
});

// Helpful indexes
consultPriceRequestSchema.index({ astrologer: 1, status: 1, createdAt: -1 });
consultPriceRequestSchema.index({ category: 1, changeType: 1, status: 1 });
consultPriceRequestSchema.index({ pricingMode: 1, status: 1 });
consultPriceRequestSchema.index({ pooja: 1, status: 1 });
consultPriceRequestSchema.index({ vastu: 1, status: 1 });

const ConsultPriceRequest = mongoose.model(
  "ConsultPriceRequest",
  consultPriceRequestSchema,
);

module.exports = ConsultPriceRequest;