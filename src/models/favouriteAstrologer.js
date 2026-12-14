const mongoose = require("mongoose");

const favouriteAstrologerSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    astrologer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Astrologer",
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

favouriteAstrologerSchema.index({ user: 1, astrologer: 1 }, { unique: true });

const FavouriteAstrologer = mongoose.model("FavouriteAstrologer", favouriteAstrologerSchema);
module.exports = FavouriteAstrologer;