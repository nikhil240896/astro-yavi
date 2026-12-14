const SupportMessage = require("../../models/supportMessage");
const User = require("../../models/user");
const Admin = require("../../models/admin");
const AppError = require("../../utils/AppError");
const catchAsync = require("../../utils/catchAsync");
const {
  chatNotificaion,
} = require("../../controllers/firebaseNotification/chatNotification");

exports.sendSupportMessage = async (
  senderId,
  recipientId,
  messageText,
  senderType,
  recipientType,
  files
) => {
  try {
    console.log("sendSupportMessage called with:", {
      senderId,
      recipientId,
      messageText,
      senderType,
      recipientType,
      files: files ? files.map((f) => f.mimetype) : null,
    });

    // Validate required fields
    if (!senderId || !senderType) {
      throw new AppError("Sender ID and sender type are required", 400);
    }
    if (senderType !== "User" && senderType !== "Admin") {
      throw new AppError("Invalid sender type", 400);
    }
    if (senderType === "User" && recipientType && recipientType !== "Admin") {
      throw new AppError("User messages must be sent to Admins", 400);
    }
    if (senderType === "Admin") {
      if (!recipientId || !recipientType) {
        throw new AppError(
          "Recipient ID and type are required for admin messages",
          400
        );
      }
      if (recipientType !== "User") {
        throw new AppError("Admin messages must be sent to Users", 400);
      }
    }
    if (!messageText && (!files || files.length === 0)) {
      throw new AppError("Message text or media is required", 400);
    }

    // Validate sender and recipient (if provided)
    const senderModel = senderType === "User" ? User : Admin;
    const sender = await senderModel.findById(senderId);
    if (!sender) {
      throw new AppError(`${senderType} not found`, 404);
    }

    let recipient = null;
    if (recipientId) {
      const recipientModel = recipientType === "User" ? User : Admin;
      recipient = await recipientModel.findById(recipientId);
      if (!recipient) {
        throw new AppError(`${recipientType} not found`, 404);
      }
    }

    // Prepare message data
    const messageData = {
      sender: senderId,
      recipient: recipientId || null,
      senderModel: senderType,
      recipientModel: recipientType || null,
      timestamp: new Date(),
      isRead: false,
    };

    // Add text message if provided
    if (messageText) {
      messageData.message = messageText;
    }

    // Add media if provided
    if (files && files.length > 0) {
      messageData.media = files.map((file) => {
        const mimeType = file.mimetype;
        let mediaType;

        if (mimeType.startsWith("image/")) mediaType = "image";
        else if (mimeType.startsWith("video/")) mediaType = "video";
        else if (mimeType === "application/pdf") mediaType = "pdf";
        else if (
          mimeType === "application/msword" ||
          mimeType ===
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ) {
          mediaType = "document";
        } else if (
          mimeType === "text/csv" ||
          mimeType === "application/vnd.ms-excel"
        ) {
          mediaType = "csv";
        } else {
          mediaType = "other";
        }

        return {
          url: `${file.destination}/${file.filename}`,
          type: mediaType,
          mimeType: mimeType,
          fileName: file.originalname,
          fileSize: file.size,
        };
      });
    }

    // Create and save message
    const message = await SupportMessage.create(messageData);

    // Populate sender and recipient details
    const populatedMessage = await SupportMessage.findById(message._id)
      .populate("sender", "name profileImage")
      .populate("recipient", "name profileImage");

    // Prepare response data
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
      senderName: populatedMessage.sender?.name || "Unknown",
      recipientName: populatedMessage.recipient?.name || "Support Team",
      createdAtIST: populatedMessage.createdAtIST,
    };

    console.log("Support message sent:", responseData);

    return responseData;
  } catch (error) {
    console.error("sendSupportMessage error:", error);
    throw error;
  }
};

exports.fileSupportMessages = catchAsync(async (req, res, next) => {
  const { senderId, recipientId, messageText, senderType, recipientType } = req.body;
  const files = req.files?.media;

  console.log("Support media files received:", files);
  console.log("Request body:", req.body);

  try {
    // Fetch sender early to avoid undefined errors
    const senderModel = senderType === "User" ? User : Admin;
    const sender = await senderModel.findById(senderId);
    if (!sender) {
      throw new AppError(`${senderType} not found`, 404);
    }

    // Create and save the message
    const messageData = await exports.sendSupportMessage(
      senderId,
      recipientId,
      messageText,
      senderType,
      recipientType,
      files
    );

    const io = req.app.locals.io;
    const users = req.app.locals.users;
    const admins = req.app.locals.admins;

    // Emit to recipient if online
    const recipientSocket =
      recipientType === "User"
        ? users[recipientId]?.socketId
        : admins[recipientId]?.socketId;

    console.log(
      "Recipient socket:",
      recipientSocket,
      "Message data:",
      JSON.stringify(messageData, null, 2)
    );

    if (senderType === "User") {
      // Broadcast to all admins for user messages
      Object.values(admins).forEach((admin) => {
        console.log(`Emitting to admin ${admin.socketId}`);
        io.to(admin.socketId).emit("newSupportMessage", messageData);
      });

      // Notify offline admins via FCM
      const allAdmins = await Admin.find();
      for (const admin of allAdmins) {
        if (admin.fcmToken && !admins[admin._id]) {
          const notificationBody =
            messageText ||
            `New support media (${messageData.media.length} file${
              messageData.media.length > 1 ? "s" : ""
            }) from ${sender.name || "Unknown"}`;
          await chatNotificaion(
            admin.fcmToken,
            `New Support Message from ${sender.name || "Unknown"}`,
            notificationBody,
            {
              senderId: senderId.toString(),
              senderType,
              recipientId: admin._id.toString(),
              recipientType: "Admin",
              senderProfileImage: sender.profileImage || "",
              senderName: sender.name || "Unknown",
              recipientProfileImage: admin.profileImage || "",
              recipientName: admin.name || "Support Team",
              mediaCount: messageData.media?.length.toString() || "0",
              mediaTypes: messageData.media?.map((m) => m.type).join(", ") || "",
            }
          );
        }
      }

      // Notify all admins to update user list
      Object.values(admins).forEach((admin) => {
        io.to(admin.socketId).emit("supportUserListUpdate");
      });
    } else if (recipientSocket) {
      io.to(recipientSocket).emit("newSupportMessage", messageData);
    } else {
      // Send push notification if recipient is offline
      const recipientModel = recipientType === "User" ? User : Admin;
      const recipient = await recipientModel.findById(recipientId);

      if (recipient && recipient.fcmToken) {
        const notificationBody =
          messageText ||
          `New support media (${messageData.media.length} file${
            messageData.media.length > 1 ? "s" : ""
          }) from ${sender.name || "Unknown"}`;
        await chatNotificaion(
          recipient.fcmToken,
          `New Support Message from ${sender.name || "Unknown"}`,
          notificationBody,
          {
            senderId: senderId.toString(),
            senderType,
            recipientId: recipientId.toString(),
            recipientType,
            senderProfileImage: sender.profileImage || "",
            senderName: sender.name || "N/A",
            recipientProfileImage: recipient.profileImage || "",
            recipientName: recipient.name || "Support Team",
            mediaCount: messageData.media?.length.toString() || "0",
            mediaTypes: messageData.media?.map((m) => m.type).join(", ") || "",
          }
        );
      }
    }

    // Send response
    res.status(200).json({
      status: true,
      message: "Support message sent successfully",
      data: messageData,
    });
  } catch (error) {
    // Clean up uploaded files in case of error
    if (files && files.length > 0) {
      const fs = require("fs").promises;
      for (const file of files) {
        await fs
          .unlink(file.path)
          .catch((err) => console.error("Failed to delete file:", err));
      }
    }
    return next(error);
  }
});

// exports.fileSupportMessages = catchAsync(async (req, res, next) => {
//   const { senderId, recipientId, messageText, senderType, recipientType } =
//     req.body;
//   const files = req.files?.media; // Array of uploaded files from multer

//   console.log("Support media files received:", files);
//   console.log("Request body:", req.body);

//   try {
//     // Call sendSupportMessage to process the message
//     const messageData = await exports.sendSupportMessage(
//       senderId,
//       recipientId,
//       messageText,
//       senderType,
//       recipientType,
//       files // Pass array of files
//     );

//     // Emit Socket.IO events
//     const io = req.app.locals.io;
//     const users = req.app.locals.users;
//     const admins = req.app.locals.admins; // Assuming you have an admins object for admin socket connections

//     // Determine recipient socket based on recipientType
//     const recipientSocket =
//       recipientType === "User"
//         ? users[recipientId]?.socketId
//         : admins[recipientId]?.socketId;

//     if (recipientSocket) {
//       io.to(recipientSocket).emit("newSupportMessage", messageData);
//     } else if (recipientId) {
//       // Send push notification if recipient is offline
//       const recipientModel = recipientType === "User" ? User : Admin;
//       const recipient = await recipientModel.findById(recipientId);
//       const sender = await (senderType === "User" ? User : Admin).findById(
//         senderId
//       );

//       if (recipient && recipient.fcmToken) {
//         const notificationBody =
//           messageText ||
//           `New support media (${messageData.media.length} file${
//             messageData.media.length > 1 ? "s" : ""
//           }) from ${sender.name || "Unknown"}`;
//         await chatNotificaion(
//           recipient.fcmToken,
//           `New Support Message from ${sender.name || "Unknown"}`,
//           notificationBody,
//           {
//             senderId: senderId.toString(),
//             senderType,
//             recipientId: recipientId.toString(),
//             recipientType,
//             senderProfileImage: sender.profileImage || "",
//             senderName: sender.name || "N/A",
//             recipientProfileImage: recipient.profileImage || "",
//             recipientName: recipient.name || "Support Team",
//             mediaCount: messageData.media?.length.toString() || "0",
//             mediaTypes: messageData.media?.map((m) => m.type).join(", ") || "",
//           }
//         );
//       }
//     }

//     // Send response
//     res.status(200).json({
//       status: true,
//       message: "Support message sent successfully",
//       data: messageData,
//     });
//   } catch (error) {
//     // Clean up uploaded files in case of error
//     if (files && files.length > 0) {
//       const fs = require("fs").promises;
//       for (const file of files) {
//         await fs
//           .unlink(file.path)
//           .catch((err) => console.error("Failed to delete file:", err));
//       }
//     }
//     return next(error);
//   }
// });

exports.editSupportMessage = async (messageId, userId, newMessageText) => {
  try {
    console.log("editSupportMessage called with:", {
      messageId,
      userId,
      newMessageText,
    });
    if (!messageId || !userId || !newMessageText) {
      throw new AppError(
        "Message ID, user ID, and new message text are required",
        400
      );
    }

    const message = await SupportMessage.findById(messageId);
    if (!message) {
      throw new AppError("Message not found", 404);
    }
    if (message.sender.toString() !== userId.toString()) {
      throw new AppError("Unauthorized", 403);
    }
    if (message.timestamp < new Date(Date.now() - 15 * 60 * 1000)) {
      throw new AppError("Message edit time limit (15 minutes) exceeded", 403);
    }

    message.message = newMessageText;
    message.edited = true;
    await message.save();

    return message;
  } catch (error) {
    console.error("editSupportMessage error:", error);
    throw error;
  }
};

exports.deleteSupportMessage = async (messageId, userId, forEveryone) => {
  try {
    console.log("deleteSupportMessage called with:", {
      messageId,
      userId,
      forEveryone,
    });
    if (!messageId || !userId) {
      throw new AppError("Message ID and user ID are required", 400);
    }

    const message = await SupportMessage.findById(messageId);
    if (!message) {
      throw new AppError("Message not found", 404);
    }

    if (forEveryone) {
      if (message.sender.toString() !== userId.toString()) {
        throw new AppError("Unauthorized", 403);
      }
      message.deletedForEveryone = true;
    } else {
      if (message.sender.toString() === userId.toString()) {
        message.deletedForSender = true;
      } else if (
        message.recipient &&
        message.recipient.toString() === userId.toString()
      ) {
        message.deletedForRecipient = true;
      } else {
        throw new AppError("Unauthorized", 403);
      }
    }

    await message.save();
    return message;
  } catch (error) {
    console.error("deleteSupportMessage error:", error);
    throw error;
  }
};

exports.markSupportMessagesAsRead = async (senderId, recipientId) => {
  try {
    console.log("markSupportMessagesAsRead called with:", {
      senderId,
      recipientId,
    });
    if (!senderId) {
      throw new AppError("Sender ID is required", 400);
    }

    const query = { sender: senderId, isRead: false };
    // if (recipientId) {
    //   query.recipient = recipientId;
    // }

    const messages = await SupportMessage.updateMany(query, { isRead: true });

    return messages;
  } catch (error) {
    console.error("markSupportMessagesAsRead error:", error);
    throw error;
  }
};

exports.getUserSupportMessages = catchAsync(async (req, res, next) => {
  const userId = req.query.userId || req.user._id;
  const { page = 1, limit = 20 } = req.query;

  // Validate userId
  if (!userId) {
    return next(new AppError("User ID is required", 400));
  }

  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  // Convert page and limit to numbers
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);

  // Calculate skip for pagination
  const skip = (pageNum - 1) * limitNum;

  // Fetch messages where user is either sender or recipient
  const query = {
    $or: [
      { sender: userId, senderModel: "User" },
      { recipient: userId, recipientModel: "User" },
    ],
    deletedForEveryone: false,
  };

  // Count total messages for pagination
  const totalResult = await SupportMessage.countDocuments(query);

  // Fetch messages with pagination and sorting
  const messages = await SupportMessage.find(query)
    .populate("sender", "name profileImage userName")
    .populate("recipient", "name profileImage userName")
    .sort({ timestamp: -1 })
    .skip(skip)
    .limit(limitNum);

  // Format response data
  const formattedMessages = messages.map((message) => ({
    _id: message._id,
    sender: message.sender,
    recipient: message.recipient,
    senderModel: message.senderModel,
    recipientModel: message.recipientModel,
    message: message.message,
    media: message.media,
    timestamp: message.timestamp,
    isRead: message.isRead,
    edited: message.edited,
    deletedForSender: message.deletedForSender,
    deletedForRecipient: message.deletedForRecipient,
    deletedForEveryone: message.deletedForEveryone,
    senderName: message.sender?.name || "Unknown",
    recipientName: message.recipient?.name || "Support Team",
    createdAtIST: message.createdAtIST,
  }));

  // Calculate total pages
  const totalPage = Math.ceil(totalResult / limitNum);

  res.status(200).json({
    status: true,
    message: "Support messages fetched successfully",
    totalResult,
    totalPage,
    data: formattedMessages,
  });
});

exports.getSupportUserList = catchAsync(async (req, res, next) => {
  const { page = 1, limit = 20 } = req.query;

  // Convert page and limit to numbers
  const pageNum = parseInt(page, 10);
  const limitNum = parseInt(limit, 10);

  // Aggregation to get unique users with latest message and unread count
  const aggregatePipeline = [
    {
      $match: {
        $or: [{ senderModel: "User" }, { recipientModel: "User" }],
        deletedForEveryone: false,
      },
    },
    {
      $group: {
        _id: {
          $cond: [{ $eq: ["$senderModel", "User"] }, "$sender", "$recipient"],
        },
        latestMessage: { $max: "$timestamp" },
        latestMessageText: { $last: "$message" },
        unreadCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $eq: ["$senderModel", "User"] },
                  { $eq: ["$isRead", false] },
                  {
                    $or: [
                      { $eq: ["$recipientModel", "Admin"] },
                      { $eq: ["$recipientModel", null] },
                    ],
                  },
                ],
              },
              1,
              0,
            ],
          },
        },
      },
    },
    {
      $lookup: {
        from: "users",
        localField: "_id",
        foreignField: "_id",
        as: "user",
      },
    },
    {
      $unwind: "$user",
    },
    {
      $project: {
        userId: "$_id",
        userName: "$user.name",
        profileImage: "$user.profileImage",
        latestMessageTime: "$latestMessage",
        latestMessageText: "$latestMessageText",
        unreadCount: "$unreadCount",
      },
    },
    { $sort: { latestMessageTime: -1 } },
    { $skip: (pageNum - 1) * limitNum },
    { $limit: limitNum },
  ];

  const userList = await SupportMessage.aggregate(aggregatePipeline);

  // Count total unique users for pagination
  const totalUniqueUsers = await SupportMessage.aggregate([
    {
      $match: {
        $or: [{ senderModel: "User" }, { recipientModel: "User" }],
        deletedForEveryone: false,
      },
    },
    {
      $group: {
        _id: {
          $cond: [{ $eq: ["$senderModel", "User"] }, "$sender", "$recipient"],
        },
      },
    },
    { $count: "total" },
  ]);

  const totalResult =
    totalUniqueUsers.length > 0 ? totalUniqueUsers[0].total : 0;
  const totalPage = Math.ceil(totalResult / limitNum);

  res.status(200).json({
    status: true,
    message: "Support user list fetched successfully",
    totalResult,
    totalPage,
    data: userList,
  });
});
