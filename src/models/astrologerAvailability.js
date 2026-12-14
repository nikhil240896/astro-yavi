const mongoose = require("mongoose");

const slotSchema = new mongoose.Schema(
  {
    startTime: {
      type: String, // e.g. "10:00"
      required: true,
    },
    endTime: {
      type: String, // e.g. "14:00"
      required: true,
    },
    bufferTime: {
      type: Number, // in minutes
      default: 0,
    },
    slotDuration: {
      type: Number, // in minutes
      default: 30,
    },
  },
  {
    _id: true,
  },
);

const dayAvailabilitySchema = new mongoose.Schema(
  {
    isAvailable: {
      type: Boolean,
      default: false,
    },
    slots: {
      type: [slotSchema],
      default: [],
    },
  },
  {
    _id: false,
  },
);

const astrologerAvailabilitySchema = new mongoose.Schema(
  {
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Astrologer",
      required: true,
      unique: true,
    },

    weeklySchedule: {
      monday: {
        type: dayAvailabilitySchema,
        default: () => ({ isAvailable: false, slots: [] }),
      },
      tuesday: {
        type: dayAvailabilitySchema,
        default: () => ({ isAvailable: false, slots: [] }),
      },
      wednesday: {
        type: dayAvailabilitySchema,
        default: () => ({ isAvailable: false, slots: [] }),
      },
      thursday: {
        type: dayAvailabilitySchema,
        default: () => ({ isAvailable: false, slots: [] }),
      },
      friday: {
        type: dayAvailabilitySchema,
        default: () => ({ isAvailable: false, slots: [] }),
      },
      saturday: {
        type: dayAvailabilitySchema,
        default: () => ({ isAvailable: false, slots: [] }),
      },
      sunday: {
        type: dayAvailabilitySchema,
        default: () => ({ isAvailable: false, slots: [] }),
      },
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },

    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  },
);

astrologerAvailabilitySchema.pre("save", function (next) {
  this.updatedAt = new Date();
  next();
});

const AstrologerAvailability = mongoose.model(
  "AstrologerAvailability",
  astrologerAvailabilitySchema,
);

module.exports = AstrologerAvailability;
