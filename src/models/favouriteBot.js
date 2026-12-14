const mongoose = require("mongoose");

const favouriteBotSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    bot: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bot",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// A user can favourite a bot only once
favouriteBotSchema.index({ user: 1, bot: 1 }, { unique: true });

const FavouriteBot = mongoose.model("FavouriteBot", favouriteBotSchema);
module.exports = FavouriteBot;
