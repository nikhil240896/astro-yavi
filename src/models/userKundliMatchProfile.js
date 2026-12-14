const mongoose = require("mongoose");

const userKundliMatchProfileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  user1: {
    fullName: {
      type: String,
    },

    day: {
      type: Number,
    },

    month: {
      type: Number,
    },

    year: {
      type: Number,
    },

    hour: {
      type: Number,
      min: 0,
      max: 23,
    },

    min: {
      type: Number,
      required: true, // 0 - 59
      min: 0,
      max: 59,
    },

    sec: {
      type: Number,
      min: 0,
      max: 59,
    },

    gender: {
      type: String,
      trim: true,
    },

    place: {
      type: String,
      trim: true, // e.g. New Delhi
    },

    lat: {
      type: Number,
    },

    lon: {
      type: Number,
    },

    tzone: {
      type: Number,
    },
  },
  user2: {
    fullName: {
      type: String,
    },

    day: {
      type: Number,
    },

    month: {
      type: Number,
    },

    year: {
      type: Number,
    },

    hour: {
      type: Number,
      min: 0,
      max: 23,
    },

    min: {
      type: Number,
      required: true, // 0 - 59
      min: 0,
      max: 59,
    },

    sec: {
      type: Number,
      min: 0,
      max: 59,
    },

    gender: {
      type: String,
      trim: true,
    },

    place: {
      type: String,
      trim: true, // e.g. New Delhi
    },

    lat: {
      type: Number,
    },

    lon: {
      type: Number,
    },

    tzone: {
      type: Number,
    },
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

const UserKundliMatchProfile = mongoose.model(
  "UserKundliMatchProfile",
  userKundliMatchProfileSchema,
);

module.exports = UserKundliMatchProfile;
