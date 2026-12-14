const Message = require("../../models/message");
const User = require("../../models/user");
const ConsultationBooking = require("../../models/consultationBooking");
const AppError = require("../../utils/AppError");
const { chatNotificaion } = require("../firebaseNotification/chatNotification");
const catchAsync = require("../../utils/catchAsync");
const Astrologer = require("../../models/asteroLogerSchema");

exports.sendMessage = async (
  senderId,
  recipientId,
  messageText,
  senderType,
  recipientType,
  consultationBookingId,
  files = [],
  io,
  RedisManager,
) => {
  try {
    if (
      !senderId ||
      !recipientId ||
      !senderType ||
      !recipientType ||
      !consultationBookingId
    ) {
      throw new AppError("Required fields are missing", 400);
    }

    if (!messageText && (!files || files.length === 0)) {
      throw new AppError("Message text or media is required", 400);
    }

    // Validate consultation booking - messages are only allowed while the
    // booked slot is actually ongoing.
    const consultationBooking = await ConsultationBooking.findById(
      consultationBookingId,
    );
    if (
      !consultationBooking ||
      consultationBooking.consultStatus !== "ongoing"
    ) {
      throw new AppError("Invalid or inactive consultation booking", 400);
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
      consultationBooking: consultationBookingId,
      timestamp: new Date(),
      isRead: false,
    };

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
        else if (mimeType.includes("word") || mimeType.includes("msword"))
          mediaType = "document";
        else if (mimeType.includes("excel") || mimeType.includes("csv"))
          mediaType = "csv";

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
      consultationBooking: populatedMessage.consultationBooking,
      timestamp: populatedMessage.timestamp,
      isRead: populatedMessage.isRead,
      edited: populatedMessage.edited,
      deletedForSender: populatedMessage.deletedForSender,
      deletedForRecipient: populatedMessage.deletedForRecipient,
      deletedForEveryone: populatedMessage.deletedForEveryone,
      senderName: populatedMessage.sender?.name?.en || "Unknown",
      recipientName: populatedMessage.recipient?.name?.en || "Unknown",
    };

    // =================== SOCKET EMISSION ===================
    if (io && RedisManager) {
      try {
        const recipientSocket = await RedisManager.getConnection(
          recipientId.toString(),
          recipientType.toLowerCase(),
        );

        if (recipientSocket) {
          // Recipient is online → emit
          io.to(recipientSocket).emit("newConsultMessage", responseData);
          console.log(`✅ Message emitted to recipient --02-30-2:`);
        } else if (recipient.fcmToken) {
          // Recipient is offline → send FCM notification
          const notificationBody =
            messageText ||
            `New media (${responseData.media?.length || 0} file${
              responseData.media?.length > 1 ? "s" : ""
            })`;

          await chatNotificaion(
            recipient.fcmToken,
            `New Message from ${sender?.name?.en || "Unknown"}`,
            notificationBody,
            {
              consultationBookingId: consultationBookingId.toString(),
              senderId: senderId.toString(),
              senderType,
              recipientId: recipientId.toString(),
              recipientType,
              senderProfileImage: sender.profileImage || "",
              senderName: sender?.name?.en || "N/A",
              recipientProfileImage: recipient.profileImage || "",
              recipientName: recipient?.name?.en || "N/A",
              mediaCount: (responseData.media?.length || 0).toString(),
              mediaTypes:
                responseData.media?.map((m) => m.type).join(", ") || "",
            },
            3,
            recipientType.toLowerCase() === "astrologer"
              ? "astrologer"
              : "user",
          );
        }
      } catch (socketError) {
        console.error("Socket emission error:", socketError);
      }
    }

    return responseData;
  } catch (error) {
    console.error("sendMessage error_))_)_)_)_):", error);
    throw error;
  }
};

exports.consultFileMessages = catchAsync(async (req, res, next) => {
  const {
    senderId,
    recipientId,
    messageText,
    senderType,
    recipientType,
    consultationBookingId,
  } = req.body;

  let files;
  if (req.uploadedFiles && req.uploadedFiles.media) {
    files = req.uploadedFiles.media.map((file) => file.cdnUrl);
  }

  // Validation
  if (
    !senderId ||
    !recipientId ||
    !senderType ||
    !recipientType ||
    !consultationBookingId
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
      consultationBookingId,
      files,
      req.app.locals.io,
      req.app.locals.RedisManager,
    );

    res.status(200).json({
      status: true,
      message: "Message sent successfully",
      data: messageData,
    });
  } catch (error) {
    console.error("File message error:", error);
    return next(error);
  }
});

exports.editMessage = async (messageId, userId, newMessageText) => {
  try {
    if (!messageId || !userId || !newMessageText) {
      throw new AppError(
        "Message ID, user ID, and new message text are required",
        400,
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
      { isRead: true },
    );

    return messages;
  } catch (error) {
    console.error("markMessagesAsRead error:", error);
    throw error;
  }
};
