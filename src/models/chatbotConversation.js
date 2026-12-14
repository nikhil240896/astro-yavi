const mongoose = require("mongoose");

const chatbotConversationSchema = new mongoose.Schema(
  {
    conversationId: {
      type: String,
      required: true,
      index: true,               // quickly fetch all messages of one chat
    },

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    sender: {
      type: String,
      enum: ["user", "bot"],
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

const ChatbotConversation = mongoose.model(
  "ChatbotConversation",
  chatbotConversationSchema
);

module.exports = ChatbotConversation;