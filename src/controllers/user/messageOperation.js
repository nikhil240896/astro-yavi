const Message = require("../../models/message");
const User = require("../../models/user");
const ChatSession = require("../../models/chatSession");
const ChatSessionForWhatsapp = require("../../models/chatSessionForWhatsapp");
const Astrologer = require("../../models/asteroLogerSchema");
const AppError = require("../../utils/AppError");
const { chatNotificaion } = require("../firebaseNotification/chatNotification");
const catchAsync = require("../../utils/catchAsync");
const sendWhatsappMessage = require("../../utils/whatsappService");


const getMediaTypeForWhatsapp = (mimeType) => {
  if (!mimeType) return "document";

  const type = mimeType.toLowerCase();

  if (type.startsWith("image/")) {
    return type.includes("gif") ? "gif" : "image";
  }
  if (type.startsWith("video/")) return "video";
  if (type === "application/pdf" ||
    type.includes("word") ||
    type.includes("msword") ||
    type.includes("document")) {
    return "document";
  }

  return "document"; // default fallback
};



exports.sendMessageOld = async (
  senderId,
  recipientId,
  messageText,
  senderType,
  recipientType,
  chatSessionId,
  files, // Array of files from multer (optional)
  io, // Socket.IO instance (optional)
  RedisManager // RedisManager instance (optional)
) => {
  try {

    if (
      !senderId ||
      !recipientId ||
      !senderType ||
      !recipientType ||
      !chatSessionId
    ) {
      throw new AppError("Required fields are missing", 400);
    }

    if (!messageText && (!files || files.length === 0)) {
      throw new AppError("Message text or media is required", 400);
    }

    // Validate chat session
    const chatSession = await ChatSession.findById(chatSessionId);
    if (!chatSession || chatSession.status !== "active") {
      throw new AppError("Invalid or inactive chat session", 400);
    }

    // Validate sender and recipient
    const senderModel = senderType === "User" ? User : Astrologer;
    const recipientModel = recipientType === "User" ? User : Astrologer;
    const sender = await senderModel.findById(senderId);
    const recipient = await recipientModel.findById(recipientId);

    if (!sender || !recipient) {
      throw new AppError(`${senderType} or ${recipientType} not found`, 404);
    }

    // Prepare message data
    const messageData = {
      sender: senderId,
      recipient: recipientId,
      senderModel: senderType,
      recipientModel: recipientType,
      chatSession: chatSessionId,
      timestamp: new Date(),
      isRead: false,
    };

    // Add text message if provided
    if (messageText) {
      messageData.message = messageText;
    }



    if (files && files.length > 0) {
      messageData.media = files.map((item) => {
        let url, mimeType, originalname, size;

        // Case 1: Sirf string aaya (BunnyCDN se)
        if (typeof item === "string") {
          url = item;
          // Fallback mime detection from URL (99% cases kaam karega)
          const ext = url.split("?")[0].split(".").pop().toLowerCase();
          const mimeMap = {
            jpg: "image/jpeg",
            jpeg: "image/jpeg",
            png: "image/png",
            webp: "image/webp",
            gif: "image/gif",
            avif: "image/avif",
            mp4: "video/mp4",
            mov: "video/quicktime",
            webm: "video/webm",
            pdf: "application/pdf",
            doc: "application/msword",
            docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            csv: "text/csv",
            xls: "application/vnd.ms-excel",
            xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          };
          mimeType = mimeMap[ext] || "application/octet-stream";
          originalname = url.split("/").pop().split("?")[0];
          size = 0;
        }
        // Case 2: Purana multer file object (local upload)
        else {
          mimeType = item.mimetype;
          url = `${item.destination}/${item.filename}`;
          originalname = item.originalname;
          size = item.size;
        }

        // Media type decide karo
        let mediaType = "other";
        if (mimeType.startsWith("image/")) mediaType = "image";
        else if (mimeType.startsWith("video/")) mediaType = "video";
        else if (mimeType === "application/pdf") mediaType = "pdf";
        else if (mimeType.includes("word") || mimeType.includes("msword"))
          mediaType = "document";
        else if (mimeType.includes("excel") || mimeType.includes("csv"))
          mediaType = "csv";

        return {
          url,
          type: mediaType,
          mimeType, // required
          fileName: originalname, // required
          fileSize: size,
        };
      });
    }

    // Create and save message
    const message = await Message.create(messageData);

    // Populate sender and recipient details
    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name profileImage")
      .populate("recipient", "name profileImage").lean();

    // Prepare response data
    const responseData = {
      _id: populatedMessage._id,
      sender: populatedMessage.sender,
      recipient: populatedMessage.recipient,
      senderModel: populatedMessage.senderModel,
      recipientModel: populatedMessage.recipientModel,
      message: populatedMessage.message,
      media: populatedMessage.media,
      chatSession: populatedMessage.chatSession,
      timestamp: populatedMessage.timestamp,
      isRead: populatedMessage.isRead,
      edited: populatedMessage.edited,
      deletedForSender: populatedMessage.deletedForSender,
      deletedForRecipient: populatedMessage.deletedForRecipient,
      deletedForEveryone: populatedMessage.deletedForEveryone,
      senderName: populatedMessage.sender?.name?.en || "Unknown",
      recipientName: populatedMessage.recipient?.name?.en || "Unknown",
    };


    // =================== SOCKET EMISSION (if io and RedisManager provided) ===================
    if (io && RedisManager) {
      try {
        const recipientSocket = await RedisManager.getConnection(
          recipientId.toString(),
          recipientType.toLowerCase()
        );

        if (recipientSocket) {
          // Recipient is online - emit via socket
          io.to(recipientSocket).emit("newMessage", responseData);

        } else {
          // Recipient is offline - send FCM notification


          if (recipient.fcmToken) {
            const notificationBody =
              messageText ||
              `New media (${responseData.media?.length || 0} file${responseData.media?.length > 1 ? "s" : ""
              })`;

            await chatNotificaion(
              recipient.fcmToken,
              `New Message from ${sender?.name?.en || "Unknown"}`,
              notificationBody,
              {
                chatSessionId: chatSessionId.toString(),
                senderId: senderId.toString(),
                senderType,
                recipientId: recipientId.toString(),
                recipientType,
                senderProfileImage: sender.profileImage || "",
                senderName: sender?.name?.en || "N/A",
                recipientProfileImage: recipient.profileImage || "",
                recipientName: recipient?.name?.en || "N/A",
                mediaCount: responseData.media?.length.toString() || "0",
                mediaTypes:
                  responseData.media?.map((m) => m.type).join(", ") || "",
              }
            );
          }
        }
      } catch (socketError) {
        console.error("Socket emission error:", socketError);
        // Don't throw error, message is already saved in DB
      }
    }

    return responseData;
  } catch (error) {
    console.error("sendMessage error:", error);
    throw error;
  }
};


// nikhil (24-06-2026)

exports.sendMessage = async (
  senderId,
  recipientId,
  messageText,
  senderType,
  recipientType,
  chatSessionId,
  files = [],
  io,
  RedisManager,
  sessionType = "normal"   // "normal" or "whatsapp"
) => {
  try {
    if (
      !senderId ||
      !recipientId ||
      !senderType ||
      !recipientType ||
      !chatSessionId
    ) {
      throw new AppError("Required fields are missing", 400);
    }

    if (!messageText && (!files || files.length === 0)) {
      throw new AppError("Message text or media is required", 400);
    }

    // Determine session type and model
    const isWhatsapp = sessionType === "whatsapp";
    const ChatSessionModel = isWhatsapp ? ChatSessionForWhatsapp : ChatSession;

    console.log("model=========", ChatSessionModel)
    console.log("id=========", chatSessionId)

    // Validate chat session
    const chatSession = await ChatSessionModel.findById(chatSessionId);
    if (!chatSession || chatSession.status !== "active") {
      throw new AppError("Invalid or inactive chat session", 400);
    }

    // Validate sender and recipient
    const senderModel = senderType === "User" ? User : Astrologer;
    const recipientModel = recipientType === "User" ? User : Astrologer;

    const sender = await senderModel.findById(senderId);
    const recipient = await recipientModel.findById(recipientId);

    if (!sender || !recipient) {
      throw new AppError(`${senderType} or ${recipientType} not found`, 404);
    }

    // Prepare message data
    const messageData = {
      sender: senderId,
      recipient: recipientId,
      senderModel: senderType,
      recipientModel: recipientType,
      timestamp: new Date(),
      isRead: false,
    };

    // Set correct chat session reference
    if (isWhatsapp) {
      messageData.chatSessionForWhatsapp = chatSessionId;
      messageData.sessionType = "whatsapp";
    } else {
      messageData.chatSession = chatSessionId;
      messageData.sessionType = "inApp";
    }

    // Add text if provided
    if (messageText) {
      messageData.message = messageText;
    }

    // Handle media files
    if (files && files.length > 0) {
      messageData.media = files.map((item) => {
        let url, mimeType, originalname, size;

        if (typeof item === "string") {
          // BunnyCDN / external URL
          url = item;
          const ext = url.split("?")[0].split(".").pop().toLowerCase();
          const mimeMap = {
            jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png",
            webp: "image/webp", gif: "image/gif", avif: "image/avif",
            mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm",
            pdf: "application/pdf", doc: "application/msword",
            docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            csv: "text/csv", xls: "application/vnd.ms-excel",
            xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          };
          mimeType = mimeMap[ext] || "application/octet-stream";
          originalname = url.split("/").pop().split("?")[0];
          size = 0;
        } else {
          // Multer file object
          mimeType = item.mimetype;
          url = `${item.destination}/${item.filename}`;
          originalname = item.originalname;
          size = item.size;
        }

        let mediaType = "other";
        if (mimeType.startsWith("image/")) mediaType = "image";
        else if (mimeType.startsWith("video/")) mediaType = "video";
        else if (mimeType === "application/pdf") mediaType = "pdf";
        else if (mimeType.includes("word") || mimeType.includes("msword")) mediaType = "document";
        else if (mimeType.includes("excel") || mimeType.includes("csv")) mediaType = "csv";

        return {
          url,
          type: mediaType,
          mimeType,
          fileName: originalname,
          fileSize: size,
        };
      });
    }

    // Save message
    const message = await Message.create(messageData);

    // Populate sender & recipient
    const populatedMessage = await Message.findById(message._id)
      .populate("sender", "name profileImage")
      .populate("recipient", "name profileImage")
      .lean();

    // Prepare response
    const responseData = {
      _id: populatedMessage._id,
      sender: populatedMessage.sender,
      recipient: populatedMessage.recipient,
      senderModel: populatedMessage.senderModel,
      recipientModel: populatedMessage.recipientModel,
      message: populatedMessage.message,
      media: populatedMessage.media,
      timestamp: populatedMessage.timestamp,
      isRead: populatedMessage.isRead,
      edited: populatedMessage.edited,
      deletedForSender: populatedMessage.deletedForSender,
      deletedForRecipient: populatedMessage.deletedForRecipient,
      deletedForEveryone: populatedMessage.deletedForEveryone,
      senderName: populatedMessage.sender?.name?.en || "Unknown",
      recipientName: populatedMessage.recipient?.name?.en || "Unknown",
    };

    // Add correct chat session field in response
    if (isWhatsapp) {
      responseData.chatSessionForWhatsapp = populatedMessage.chatSessionForWhatsapp;
    } else {
      responseData.chatSession = populatedMessage.chatSession;
    }

    // =================== SOCKET EMISSION ===================
    if (io && RedisManager) {
      try {
        const recipientSocket = await RedisManager.getConnection(
          recipientId.toString(),
          recipientType.toLowerCase()
        );

        const eventName = isWhatsapp ? "newMessage" : "newMessage"; // newMessageFromWhatsapp

        if (recipientSocket) {
          // Recipient is online → emit appropriate event
          io.to(recipientSocket).emit(eventName, responseData);
          console.log(`✅ Message to response data =========`, responseData);
        }
        else if (recipient.fcmToken) {
          // Recipient is offline → send FCM notification
          const notificationBody =
            messageText ||
            `New media (${responseData.media?.length || 0} file${responseData.media?.length > 1 ? "s" : ""
            })`;

          await chatNotificaion(
            recipient.fcmToken,
            `New Message from ${sender?.name?.en || "Unknown"}`,
            notificationBody,
            {
              chatSessionId: chatSessionId.toString(),
              senderId: senderId.toString(),
              senderType,
              recipientId: recipientId.toString(),
              recipientType,
              senderProfileImage: sender.profileImage || "",
              senderName: sender?.name?.en || "N/A",
              recipientProfileImage: recipient.profileImage || "",
              recipientName: recipient?.name?.en || "N/A",
              mediaCount: (responseData.media?.length || 0).toString(),
              mediaTypes: responseData.media?.map((m) => m.type).join(", ") || "",
              sessionType,
            }
          );
        }
      } catch (socketError) {
        console.error("Socket emission error:", socketError);
      }
    }

    return responseData;
  } catch (error) {
    console.error("sendMessage error:", error);
    throw error;
  }
};

exports.fileMessages = catchAsync(async (req, res, next) => {
  const {
    senderId,
    recipientId,
    messageText,
    senderType,
    recipientType,
    chatSessionId,
  } = req.body;

  let files;
  console.log(req.uploadedFiles.media, "dlkjflsdjflsdjfl")
  if (req.uploadedFiles && req.uploadedFiles.media) {
    files = req.uploadedFiles.media.map((file) => file.cdnUrl);
  }

  // Validation
  if (
    !senderId ||
    !recipientId ||
    !senderType ||
    !recipientType ||
    !chatSessionId
  ) {
    return res.status(400).json({
      status: false,
      message: "Missing required fields",
    });
  }

  if (!files || files.length === 0) {
    return res.status(400).json({
      status: false,
      message: "No media files uploaded",
    });
  }

  try {
    const messageData = await exports.sendMessage(
      senderId,
      recipientId,
      messageText,
      senderType,
      recipientType,
      chatSessionId,
      files
    );

    // =================== REDIS-BASED SOCKET EMISSION ===================
    const io = req.app.locals.io;
    const RedisManager = req.app.locals.RedisManager; // ⚠️ Make sure to set this in server.js

    // Get recipient socket from Redis
    const recipientSocket = await RedisManager.getConnection(
      recipientId.toString(),
      recipientType.toLowerCase()
    );

    if (recipientSocket) {
      io.to(recipientSocket).emit("newMessage", messageData);
    } else {
      // Recipient offline - Send FCM notification
      const recipientModel = recipientType === "User" ? User : Astrologer;
      const recipient = await recipientModel.findById(recipientId).lean();
      const sender = await (senderType === "User" ? User : Astrologer)
        .findById(senderId)
        .lean();

      if (recipient && recipient.fcmToken) {
        const notificationBody =
          messageText ||
          `New media (${messageData.media.length} file${messageData.media.length > 1 ? "s" : ""
          })`;

        await chatNotificaion(
          recipient.fcmToken,
          `New Message from ${sender?.name?.en || "Unknown"}`,
          notificationBody,
          {
            chatSessionId: chatSessionId.toString(),
            senderId: senderId.toString(),
            senderType,
            recipientId: recipientId.toString(),
            recipientType,
            senderProfileImage: sender.profileImage || "",
            senderName: sender?.name?.en || "N/A",
            recipientProfileImage: recipient.profileImage || "",
            recipientName: recipient?.name?.en || "N/A",
            mediaCount: messageData.media?.length.toString() || "0",
            mediaTypes: messageData.media?.map((m) => m.type).join(", ") || "",
          }
        );
      }
    }

    res.status(200).json({
      status: true,
      message: "Message sent successfully",
      data: messageData,
    });
  } catch (error) {
    console.error("File message error:", error);

    // Cleanup files on error
    if (files && files.length > 0) {
      const fs = require("fs").promises;
      for (const file of files) {
        await fs
          .unlink(file.path)
          .catch((err) => console.error("Cleanup error:", err));
      }
    }

    return next(error);
  }
});

exports.whatsappFileMessages = catchAsync(async (req, res, next) => {
  const {
    senderId,
    recipientId,
    messageText,
    senderType,
    recipientType,
    chatSessionId,
  } = req.body;

  let files;
  console.log(req.uploadedFiles.media, "dlkjflsdjflsdjfl")
  if (req.uploadedFiles && req.uploadedFiles.media) {
    files = req.uploadedFiles.media.map((file) => file.cdnUrl);
  }

  // Validation
  if (
    !senderId ||
    !recipientId ||
    !senderType ||
    !recipientType ||
    !chatSessionId
  ) {
    return res.status(400).json({
      status: false,
      message: "Missing required fields",
    });
  }

  if (!files || files.length === 0) {
    return res.status(400).json({
      status: false,
      message: "No media files uploaded",
    });
  }

  const whatsappChatSession = await ChatSessionForWhatsapp.findById(chatSessionId).populate("user");

  if (!whatsappChatSession || whatsappChatSession == null) {
    return next(new AppError("session not found"));
  }

  try {
    const messageData = await exports.sendMessage(
      senderId,
      recipientId,
      messageText,
      senderType,
      recipientType,
      chatSessionId,
      files,
      req.app.locals.io,
      req.app.locals.RedisManager,
      "whatsapp"
    );

    // 2. Send media to WhatsApp (One by one)
    const whatsappResults = [];

    for (const mediaItem of messageData.media) {
      const mediaType = getMediaTypeForWhatsapp(mediaItem.mimeType);

      const result = await sendWhatsappMessage({
        mobile: `91${whatsappChatSession.user.mobile}`,
        type: mediaType,
        imageUrl: mediaItem.url,  // base64 generated will be genrated from this CDN URL
        fileName: mediaItem.fileName,
        mimeType: mediaItem.mimeType,
        caption: messageText,
        key: process.env.WHATSAPP_SECRET_KEY
      });

      whatsappResults.push({ fileName: mediaItem.fileName, type: mediaType, success: result });
    }

    // // =================== REDIS-BASED SOCKET EMISSION ===================
    // const io = req.app.locals.io;
    // const RedisManager = req.app.locals.RedisManager; // ⚠️ Make sure to set this in server.js

    // // Get recipient socket from Redis
    // const recipientSocket = await RedisManager.getConnection(
    //   recipientId.toString(),
    //   recipientType.toLowerCase()
    // );

    // if (recipientSocket) {
    //   io.to(recipientSocket).emit("newMessage", messageData);
    // } else {
    //   // Recipient offline - Send FCM notification
    //   const recipientModel = recipientType === "User" ? User : Astrologer;
    //   const recipient = await recipientModel.findById(recipientId).lean();
    //   const sender = await (senderType === "User" ? User : Astrologer)
    //     .findById(senderId)
    //     .lean();

    //   if (recipient && recipient.fcmToken) {
    //     const notificationBody =
    //       messageText ||
    //       `New media (${messageData.media.length} file${
    //         messageData.media.length > 1 ? "s" : ""
    //       })`;

    //     await chatNotificaion(
    //       recipient.fcmToken,
    //       `New Message from ${sender?.name?.en|| "Unknown"}`,
    //       notificationBody,
    //       {
    //         chatSessionId: chatSessionId.toString(),
    //         senderId: senderId.toString(),
    //         senderType,
    //         recipientId: recipientId.toString(),
    //         recipientType,
    //         senderProfileImage: sender.profileImage || "",
    //         senderName: sender?.name?.en|| "N/A",
    //         recipientProfileImage: recipient.profileImage || "",
    //         recipientName: recipient?.name?.en|| "N/A",
    //         mediaCount: messageData.media?.length.toString() || "0",
    //         mediaTypes: messageData.media?.map((m) => m.type).join(", ") || "",
    //       }
    //     );
    //   }
    // }

    res.status(200).json({
      status: true,
      message: "Message sent successfully",
      data: messageData,
    });
  } catch (error) {
    console.error("File message error:", error);

    // Cleanup files on error
    if (files && files.length > 0) {
      const fs = require("fs").promises;
      for (const file of files) {
        await fs
          .unlink(file.path)
          .catch((err) => console.error("Cleanup error:", err));
      }
    }

    return next(error);
  }
});

exports.editMessage = async (messageId, userId, newMessageText) => {
  try {

    if (!messageId || !userId || !newMessageText) {
      throw new AppError(
        "Message ID, user ID, and new message text are required",
        400
      );
    }

    const message = await Message.findById(messageId);
    if (!message) throw new AppError("Message not found", 404);
    if (message.sender.toString() !== userId.toString())
      throw new AppError("Unauthorized", 403);
    if (message.timestamp < new Date(Date.now() - 15 * 60 * 1000)) {
      throw new AppError("Message edit time limit (15 minutes) exceeded", 403);
    }

    message.message = newMessageText;
    message.edited = true;
    await message.save();

    return message;
  } catch (error) {
    console.error("editMessage error:", error);
    throw error;
  }
};

exports.deleteMessage = async (messageId, userId, forEveryone) => {
  try {

    if (!messageId || !userId) {
      throw new AppError("Message ID and user ID are required", 400);
    }

    const message = await Message.findById(messageId);
    if (!message) throw new AppError("Message not found", 404);

    if (forEveryone) {
      if (message.sender.toString() !== userId.toString())
        throw new AppError("Unauthorized", 403);
      message.deletedForEveryone = true;
    } else {
      if (message.sender.toString() === userId.toString()) {
        message.deletedForSender = true;
      } else if (message.recipient.toString() === userId.toString()) {
        message.deletedForRecipient = true;
      } else {
        throw new AppError("Unauthorized", 403);
      }
    }

    await message.save();
    return message;
  } catch (error) {
    console.error("deleteMessage error:", error);
    throw error;
  }
};

exports.markMessagesAsRead = async (senderId, recipientId) => {
  try {

    if (!senderId || !recipientId) {
      throw new AppError("Sender ID and Recipient ID are required", 400);
    }

    const messages = await Message.updateMany(
      { sender: senderId, recipient: recipientId, isRead: false },
      { isRead: true }
    );

    return messages;
  } catch (error) {
    console.error("markMessagesAsRead error:", error);
    throw error;
  }
};