const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const User = require("../../../models/user");
const Astrologer = require("../../../models/asteroLogerSchema");
const Message = require("../../../models/message");
const ChatSessionForWhatsapp = require("../../../models/chatSessionForWhatsapp");
const parseWhatsappMessage = require("../../../utils/parseWhatsappMessage");
const sendWhatsappMessage = require("../../../utils/whatsappService");
const { chatNotificaion } = require("../../../controllers/firebaseNotification/chatNotification");
const uploadToBunny = require("../../../utils/bunnyUploader");
const { sendMessage } = require("../../../controllers/user/messageOperation");

// ===== mimeType -> file extension map (base64 upload ke liye) =====
const extMap = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/csv": "csv",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
};

/**
 * WhatsApp media (base64 ya provider url) ko Bunny CDN pe upload karta hai
 * aur final CDN url (string) return karta hai.
 */
const uploadWhatsappMediaToBunny = async (parsedMessage) => {
  if (!parsedMessage.media) return null;

  const { mediaId, mimeType, base64, url, filename } = parsedMessage.media;

  // Case 1: base64 data available -> Bunny pe upload karo
  if (base64) {
    const buffer = Buffer.from(base64, "base64");
    const ext = extMap[mimeType] || (mimeType ? mimeType.split("/")[1] : "bin");
    const originalname = filename || `whatsapp_${mediaId || Date.now()}.${ext}`;

    const fileObj = {
      buffer,
      mimetype: mimeType || "application/octet-stream",
      originalname,
    };

    const cdnUrl = await uploadToBunny("whatsapp-chat-media", fileObj);
    return cdnUrl;
  }

  // Case 2: base64 nahi hai, sirf provider ka direct url hai
  // if (url) {
  //   return url;
  // }

  return null;
};

exports.sendMessageThroughWhatsapp = catchAsync(async (req, res, next) => {
  const parsedMessage = parseWhatsappMessage(req.body);

  console.log("================", req.body);
  console.log(">>>>>>>>>>>>>>>", parsedMessage);

  const extractedMobile = parsedMessage.mobile.slice(-10);

  const user = await User.findOne({ mobile: extractedMobile });

  if (!user) {
    await sendWhatsappMessage({
      mobile: parsedMessage.mobile,
      message: `User not found.`,
      type: "text",
      key: process.env.WHATSAPP_SECRET_KEY,
    });

    console.log("❌ User not found for mobile:", extractedMobile);
    return;
  }

  // ===== MEDIA UPLOAD (agar message text nahi, media hai to) =====
  let mediaFiles = [];
  if (parsedMessage.type !== "text" && parsedMessage.media) {
    try {
      const cdnUrl = await uploadWhatsappMediaToBunny(parsedMessage);
      if (cdnUrl) mediaFiles.push(cdnUrl);
    } catch (err) {
      console.error("Whatsapp media upload to bunny failed:", err);
      return next(new AppError("Failed to upload media", 500));
    }
  }

  // ===== TEXT / CAPTION =====
  const messageText =
    parsedMessage.text?.trim() || parsedMessage.media?.caption?.trim() || "";

  if (!messageText && mediaFiles.length === 0) {
    return next(new AppError("Message text or media is required", 400));
  }

  const chatSessionForWhatsapp = await ChatSessionForWhatsapp.findOne({
    user: user._id,
    status: "active",
  })
    .populate("astrologer")
    .sort({ createdAt: -1 });

  if (!chatSessionForWhatsapp) {
    console.log("session not found --------------------");

    await sendWhatsappMessage({
      mobile: parsedMessage.mobile,
      message: `Session not found.`,
      type: "text",
      key: process.env.WHATSAPP_SECRET_KEY,
    });

    return res
      .status(200)
      .json({ status: false, message: "No active chat session found" });
    // return next(new AppError("No active chat session found", 404));
  }

  const astrologer = chatSessionForWhatsapp.astrologer;

  if (!astrologer) {
    return next(new AppError("Astrologer not found", 404));
  }

  const { io, RedisManager } = req.app.locals;

  if (!RedisManager || !io) {
    return next(
      new AppError("⚠️ RedisManager or io instance is not available.", 500)
    );
  }

  // ===== ASTROLOGER SOCKET ID — ONCE =====
  const astrologerSocketId = await RedisManager.getConnection(
    astrologer._id.toString(),
    "astrologer"
  );

  // ===== 2-MINUTE GAP CHECK =====
  const lastMessage = await Message.findOne({
    chatSessionForWhatsapp: chatSessionForWhatsapp._id,
  }).sort({ timestamp: -1 });

  if (lastMessage) {
    const now = new Date();
    const diffInSeconds = (now - new Date(lastMessage.timestamp)) / 1000;

    if (diffInSeconds >= 120) {
      chatSessionForWhatsapp.status = "ended";
      chatSessionForWhatsapp.endedAt = now;
      await chatSessionForWhatsapp.save();

      await Astrologer.findByIdAndUpdate(
        chatSessionForWhatsapp.astrologer._id,
        {
          isBusy: false,
          updatedAt: new Date(),
        },
        { new: true, runValidators: false }
      );

      if (astrologerSocketId) {
        io.to(astrologerSocketId).emit("whatsappSessionEnded", {
          chatSessionId: chatSessionForWhatsapp._id,
          userId: user._id,
          userName: user?.name?.en || user?.name || "User",
          reason: "Session ended due to 2-minute message gap",
          endedAt: now,
        });
        console.log(
          `🔴 Session ended notified to astrologer socket: ${astrologer._id}`
        );
      }

      // ===== USER KO WHATSAPP MESSAGE =====
      await sendWhatsappMessage({
        mobile: parsedMessage.mobile,
        message: `Your chat session with ${astrologer?.name?.en || "the astrologer"
          } has ended due to inactivity. Please start a new session to continue.`,
        type: "text",
        key: process.env.WHATSAPP_SECRET_KEY,
      });

      return res.status(200).json({
        status: false,
        message: "Session ended due to inactivity (2-minute gap between messages)",
        data: {
          chatSessionId: chatSessionForWhatsapp._id,
          endedAt: now,
        },
      });
    }
  }
  // ===== END OF GAP CHECK =====

  const senderId = user._id;
  const senderType = "User";
  const recipientId = astrologer._id;
  const recipientType = "Astrologer";

  const msgData = await sendMessage(
    senderId,
    recipientId,
    messageText,
    senderType,
    recipientType,
    chatSessionForWhatsapp._id,
    mediaFiles,
    io,
    RedisManager,
    "whatsapp"
  );

  if (astrologerSocketId) {
    io.to(astrologerSocketId).emit("newMessageThroughWhatsapp", msgData);
    console.log(
      `✅ WhatsApp message forwarded to astrologer socket: ${astrologer._id}`
    );
  } else if (astrologer.fcmToken) {
    await chatNotificaion(
      astrologer.fcmToken,
      `New Message from ${user?.name?.en || user?.name || "User"}`,
      messageText || `New media (${mediaFiles.length} file${mediaFiles.length > 1 ? "s" : ""})`,
      {
        chatSessionId: chatSessionForWhatsapp._id.toString(),
        senderId: senderId.toString(),
        senderType: "User",
        recipientId: recipientId.toString(),
        recipientType: "Astrologer",
        applicationStatus: "inActive",
        senderProfileImage: user.profileImage || "",
        senderName: user?.name?.en || "N/A",
        recipientProfileImage: astrologer.profileImage || "",
        recipientName: astrologer?.name?.en || "N/A",
      }
    );
  }

  console.log("✅ Whatsapp message processed successfully");

  return res.status(201).json({
    status: true,
    message: "Message received and forwarded successfully",
    data: {
      chatSessionId: chatSessionForWhatsapp._id,
      messageId: msgData._id,
    },
  });
});