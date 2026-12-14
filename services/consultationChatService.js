const moment = require("moment-timezone");
const mongoose = require("mongoose");
const ConsultationBooking = require("../src/models/consultationBooking");
const User = require("../src/models/user");
const Message = require("../src/models/message");
const getName = require("../src/utils/getName");
const AppError = require("../src/utils/AppError");
const {
  chatNotificaion,
} = require("../src/controllers/firebaseNotification/chatNotification");
const {
  sendMessage,
  editMessage,
  deleteMessage,
  markMessagesAsRead,
} = require("../src/controllers/user/consultationMessageOperation");
const Astrologer = require("../src/models/asteroLogerSchema");

const TZ = "Asia/Kolkata";

// =================== HELPERS ===================

// Combine bookingDate + "HH:MM" string into an exact moment in IST
function getSlotDateTime(booking, timeStr) {
  const dateStr = moment(booking.bookingDate).tz(TZ).format("YYYY-MM-DD");
  return moment.tz(`${dateStr} ${timeStr}`, "YYYY-MM-DD HH:mm", TZ);
}

function getSlotStart(booking) {
  return getSlotDateTime(booking, booking.consultationStartTime);
}

function getSlotEnd(booking) {
  return getSlotDateTime(booking, booking.consultationEndTime);
}

// Seconds left until the booked slot's end time, floored at 0
function getRemainingSeconds(booking) {
  const end = getSlotEnd(booking);
  return Math.max(0, end.diff(moment().tz(TZ), "seconds"));
}

function isSlotExpired(booking) {
  return getRemainingSeconds(booking) <= 0;
}

// =================== END CONSULTATION LOGIC ===================
// Exported so server.js can use it for Redis expiry subscription, same
// pattern as endChatSessionLogic in the astrologer chat service.

const endConsultationLogic = async (
  consultationBookingId,
  userId,
  userType,
  reason,
  io,
  socket,
  RedisManager,
  redisClient,
) => {
  console.log(
    `>>> Ending consultation ${consultationBookingId} by ${userType || "system"} ${userId || ""} for reason: ${reason}`,
  );
  const lockKey = `endConsult:${consultationBookingId}`;
  try {
    const locked = await RedisManager.acquireLock(lockKey, 10);
    if (!locked) {
      if (socket)
        socket.emit("error", { message: "Consultation is being ended" });
      return;
    }

    const booking = await ConsultationBooking.findById(consultationBookingId)
      .populate("user")
      .populate("astrologer");

    if (!booking) {
      if (socket) socket.emit("error", { message: "Consultation not found" });
      throw new AppError("Consultation booking not found", 404);
    }

    if (["completed", "cancel"].includes(booking.consultStatus)) {
      const endData = {
        consultationBookingId,
        astrologerId: booking.astrologer?._id,
        userId: booking.user?._id,
        astrologerName: getName(booking.astrologer?.name),
        reason: "Consultation already ended.",
        status: false,
      };
      const userSock = await RedisManager.getConnection(
        booking.user._id.toString(),
        "user",
      );
      const astroSock = await RedisManager.getConnection(
        booking.astrologer._id.toString(),
        "astrologer",
      );
      if (userSock) io.to(userSock).emit("consultationEnded", endData);
      if (astroSock) io.to(astroSock).emit("consultationEnded", endData);
      throw new AppError("Consultation already ended", 400);
    }

    // Authorisation - only applies when a real user/astrologer triggered it.
    // System-triggered auto end (time expiry) passes userType = null.
    if (userType) {
      if (
        (userType === "user" && booking.user._id.toString() !== userId) ||
        (userType === "astrologer" &&
          booking.astrologer._id.toString() !== userId)
      )
        throw new AppError("Unauthorized", 403);
    }

    booking.consultStatus = "pending";
    if (reason) booking.remarks = reason;
    await booking.save();

    await redisClient.del(`session:expire:${consultationBookingId}`);
    await RedisManager.removeSession(consultationBookingId.toString());

    // Free up the astrologer now that this consultation has ended
    const astrologerDoc = await Astrologer.findById(booking.astrologer._id);
    if (astrologerDoc && astrologerDoc.isBusy) {
      astrologerDoc.isBusy = false;
      await astrologerDoc.save();
      io.emit("astrologerStatus", {
        astrologerId: astrologerDoc._id,
        status: astrologerDoc.status,
        isBusy: false,
      });
    }

    const endMsg =
      reason ||
      (userType === "user"
        ? "Consultation ended by user"
        : userType === "astrologer"
          ? "Consultation ended by astrologer"
          : "Consultation ended - slot time completed");

    const endData = {
      consultationBookingId,
      reason: endMsg,
      status: true,
      astrologerId: booking.astrologer._id,
      userId: booking.user._id,
      astrologerName: getName(booking.astrologer.name),
      astrologerProfileImage:
        booking.astrologer.profileImage || "public/logo_astrokashi.png",
      consultationDate: moment(booking.bookingDate).tz(TZ).format("YYYY-MM-DD"),
      consultationStartTime: booking.consultationStartTime,
      consultationEndTime: booking.consultationEndTime,
      endedAt: new Date().toISOString(),
    };

    const userSock = await RedisManager.getConnection(
      booking.user._id.toString(),
      "user",
    );
    const astroSock = await RedisManager.getConnection(
      booking.astrologer._id.toString(),
      "astrologer",
    );
    if (userSock) io.to(userSock).emit("consultationEnded", endData);
    if (astroSock) io.to(astroSock).emit("consultationEnded", endData);
  } catch (error) {
    console.error(`❌ End consultation error:`, error);
    if (socket) socket.emit("error", { message: error.message });
  } finally {
    await RedisManager.releaseLock(lockKey);
  }
};

// Shared start-up steps used once respondChatRequest accepts a booking:
// flips status to ongoing, marks astrologer busy, arms the Redis TTL / setTimeout
// auto-end at the slot's consultationEndTime.
async function beginOngoingSession(
  booking,
  io,
  socket,
  RedisManager,
  redisClient,
) {
  const remainingSeconds = getRemainingSeconds(booking);

  booking.consultStatus = "ongoing";
  await booking.save();

  const astrologerDoc = await Astrologer.findById(booking.astrologer._id);
  if (astrologerDoc && !astrologerDoc.isBusy) {
    astrologerDoc.isBusy = true;
    await astrologerDoc.save();
    io.emit("astrologerStatus", {
      astrologerId: astrologerDoc._id,
      status: astrologerDoc.status,
      isBusy: true,
    });
  }

  await RedisManager.addSession(booking._id.toString(), {
    userId: booking.user._id.toString(),
    astrologerId: booking.astrologer._id.toString(),
    type: "consultationChat",
    bookingDate: moment(booking.bookingDate).tz(TZ).format("YYYY-MM-DD"),
    consultationStartTime: booking.consultationStartTime,
    consultationEndTime: booking.consultationEndTime,
  });

  // Redis TTL as the source of truth for auto-ending exactly at
  // consultationEndTime - server.js subscribes to key expiry and calls
  // endConsultationLogic.
  const ttl = remainingSeconds + 30;
  await redisClient.setEx(`session:expire:${booking._id}`, ttl, "ongoing");

  // In-process fallback in case the Redis expiry subscription is missed
  setTimeout(async () => {
    const fresh = await ConsultationBooking.findById(booking._id);
    if (fresh && fresh.consultStatus === "ongoing") {
      await endConsultationLogic(
        booking._id,
        null,
        null,
        "Slot time completed - auto ended",
        io,
        socket,
        RedisManager,
        redisClient,
      );
    }
  }, remainingSeconds * 1000);

  return remainingSeconds;
}

// =================== EXPORT ===================
// Named exports so server.js can use it for Redis expiry subscription
module.exports.endConsultationLogic = endConsultationLogic;
module.exports.getRemainingSeconds = getRemainingSeconds;
module.exports.getSlotStart = getSlotStart;
module.exports.getSlotEnd = getSlotEnd;

// Default export: socket event handler factory
module.exports = (io, RedisManager, redisClient) => {
  // Attach named exports again since module.exports is overwritten
  module.exports.endConsultationLogic = endConsultationLogic;
  module.exports.getRemainingSeconds = getRemainingSeconds;
  module.exports.getSlotStart = getSlotStart;
  module.exports.getSlotEnd = getSlotEnd;

  return (socket) => {
    // ── sendChatRequest ──────────────────────────────────────────────────────
    // User apne already-booked slot ke liye astrologer ko chat start karne ke
    // liye request bhejta hai. Koi wallet/pricing check nahi - booking already
    // paid hai booking time par.
    socket.on(
      "sendChatConsultRequest",
      async ({ consultationBookingId }) => {
        console.log("insidie consult", consultationBookingId);
        try {
          if (mongoose.connection.readyState !== 1) {
            socket.emit("error", {
              status: false,
              message: "Database not connected. Please try again.",
            });
            return;
          }
          if (!RedisManager.isConnected()) {
            socket.emit("error", {
              status: false,
              message: "Service temporarily unavailable. Please try again.",
            });
            return;
          }

          const booking = await ConsultationBooking.findById(
            consultationBookingId,
          )
            .populate("user")
            .populate("astrologer");

          const userSockCheck = await RedisManager.getConnection(
            booking.user._id.toString(),
            "user",
          );
          if (!userSockCheck) {
            socket.emit("error", {
              status: false,
              message:
                "User socket not connected. Cannot proceed with chat request.",
            });
            return;
          }
          if (!consultationBookingId) {
            socket.emit("error", {
              status: false,
              message: "Consultation Booking ID required",
            });
            return;
          }

          // dtaa
          if (!booking) {
            socket.emit("error", {
              status: false,
              message: "Consultation booking not found",
            });
            return;
          }

          if (booking.consultationMode !== "chat") {
            socket.emit("error", {
              status: false,
              message: "This booking is not a chat consultation",
            });
            return;
          }
          if (booking.consultStatus !== "pending") {
            socket.emit("error", {
              status: false,
              message: `Consultation is already ${booking.consultStatus}`,
            });
            return;
          }

          if (isSlotExpired(booking)) {
            booking.consultStatus = "cancel";
            booking.cancelReason = "Slot time passed without starting";
            await booking.save();
            socket.emit("error", {
              status: false,
              message: "This consultation slot has expired",
            });
            return;
          }

          const astrologer = booking.astrologer;
          console.log("astrologer>>>>>>>>>>>>>>>>>>>>>>>", astrologer);
          if (astrologer.isBusy) {
            socket.emit("error", {
              status: false,
              message: "Astrologer is currently busy ",
            });
            return;
          }

          let notiSent = false;

          try {
            const astroSock = await RedisManager.getConnection(
              astrologer._id.toString(),
              "astrologer",
            );

            console.log(
              "astrologerSocket>>>>>>>>>>>>>>>>>>>>>>>",
              astroSock,
              getName(booking.user.name),
            );

            const requestPayload = {
              consultationBookingId: booking._id,
              userId: booking.user._id,
              userName: getName(booking.user.name) || "Unknown",
              profileImage:
                booking.user.profileImage || "public/logo_astrokashi.png",
              createdAt: new Date(),
              consultationDate: moment(booking.bookingDate)
                .tz(TZ)
                .format("YYYY-MM-DD"),
              consultationStartTime: booking.consultationStartTime,
              consultationEndTime: booking.consultationEndTime,
              astrologerId: astrologer._id,
            };

            if (astroSock) {
              io.to(astroSock).emit("chatConsultRequestReceived", requestPayload);
              console.log("chatConsultRequestReceived=====================");

              // if (astrologer.fcmToken) {
              //   await chatNotificaion(
              //     astrologer.fcmToken,
              //     "New Chat Request",
              //     `You have a new chat request from ${getName(booking.user.name) || "Unknown"}`,
              //     {
              //       consultationBookingId: booking._id.toString(),
              //       userId: booking.user._id.toString(),
              //       userName: getName(booking.user.name) || "Unknown",
              //       type: "chat",
              //       notificationType: "chatRequest",
              //       action: "",
              //       applicationStatus: "active",
              //       profileImage:
              //         booking.user.profileImage ||
              //         "public/logo_astrokashi.png",
              //       astrologerId: astrologer._id.toString(),
              //     },
              //   );
              // }
              notiSent = true;
            } else if (astrologer.fcmToken) {
              await chatNotificaion(
                astrologer.fcmToken,
                "New Chat Request",
                `You have a new chat request from ${getName(booking.user.name) || "Unknown"}`,
                {
                  consultationBookingId: booking._id.toString(),
                  userId: booking.user._id.toString(),
                  userName: getName(booking.user.name) || "Unknown",
                  type: "chat",
                  notificationType: "chatRequest",
                  action: "",
                  applicationStatus: "inActive",
                  profileImage:
                    booking.user.profileImage || "public/logo_astrokashi.png",
                  astrologerId: astrologer._id.toString(),
                },
              );
              notiSent = true;
            }
          } catch (err) {
            console.error("Notification error:", err.message);
            notiSent = false;
          }

          notiSent = true;

          if (notiSent) {
            console.log("Chat request sent successfully");
            socket.emit("chatConsultRequestSent", {
              consultationBookingId: booking._id,
              astrologerId: astrologer._id,
              astrologerName: getName(astrologer.name),
              astrologerProfileImage:
                astrologer.profileImage || "public/logo_astrokashi.png",
              status: "pending",
            });
          } else {
            console.log("Chat request failed - astrologer unavailable");
            socket.emit("chatConsultRequestFailed", {
              consultationBookingId: booking._id,
              astrologerId: astrologer._id,
              message:
                "Astrologer is currently unavailable. Please try again after some time.",
            });
          }
        } catch (error) {
          console.error("sendChatRequest error:", error.message);
          socket.emit("error", {
            status: false,
            message: `Failed to send chat request: ${error.message}`,
          });
        }
      },
    );

    // ── respondChatRequest ───────────────────────────────────────────────────
    socket.on(
      "respondChatConsultRequest",
      async ({ consultationBookingId, astrologerId, action, cancelReason }) => {
        try {
          console.log(
            "=== Respond Chat Request (consultation) ===",
            consultationBookingId,
            astrologerId,
            action,
          );
          if (!consultationBookingId)
            throw new AppError("Consultation booking ID required", 400);
          if (!["accept", "reject", "notRespond"].includes(action))
            throw new AppError("Invalid action", 400);

          const booking = await ConsultationBooking.findById(
            consultationBookingId,
          )
            .populate("user")
            .populate("astrologer");
          if (!booking)
            throw new AppError("Consultation booking not found", 404);
          if (booking.astrologer._id.toString() !== astrologerId)
            throw new AppError("Unauthorized", 403);
          if (booking.consultStatus !== "pending")
            throw new AppError(
              `Consultation is already ${booking.consultStatus}`,
              400,
            );

          const astrologer = booking.astrologer;
          const user = booking.user;

          // ===== HANDLE ACCEPT =====
          // Status becomes "ongoing", astrologer marked busy, auto-end timer
          // armed for the slot's consultationEndTime.
          if (action === "accept") {
            if (astrologer.isBusy) throw new AppError("Astrologer busy", 400);

            if (isSlotExpired(booking)) {
              booking.consultStatus = "cancel";
              booking.cancelReason = "Slot time passed without starting";
              await booking.save();
              throw new AppError("This consultation slot has expired", 400);
            }

            const cloneBooking = await ConsultationBooking.findOne({
              _id: consultationBookingId,
              consultStatus: "ongoing",
            });
            if (cloneBooking)
              throw new AppError("Consultation already accepted.", 400);

            const remainingSeconds = await beginOngoingSession(
              booking,
              io,
              socket,
              RedisManager,
              redisClient,
            );

            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            const acceptPayload = {
              consultationBookingId: booking._id,
              astrologerId: astrologer._id,
              astrologerName: getName(astrologer.name),
              astrologerProfileImage:
                astrologer.profileImage || "public/logo_astrokashi.png",
              consultationStartTime: booking.consultationStartTime,
              consultationEndTime: booking.consultationEndTime,
              remainingSeconds,
            };
            if (userSock) {
              console.log("chatConsultRequestAccepted =====================");
              io.to(userSock).emit("chatConsultRequestAccepted", acceptPayload);
            } else if (user.fcmToken) {
              await chatNotificaion(
                user.fcmToken,
                "Chat Request Accepted",
                `${getName(astrologer.name)} has accepted your chat request`,
                {
                  consultationBookingId: booking._id.toString(),
                  astrologerId: astrologer._id.toString(),
                  type: "chat",
                  notificationType: "chatRequestAccepted",
                  applicationStatus: "inActive",
                  profileImage:
                    astrologer.profileImage || "public/logo_astrokashi.png",
                },
              );
            }

            console.log(
              "Consultation session started successfully======>>>>>>>>>>>",
              getName(user.name),
            );

            socket.emit("chatConsultSessionStarted", {
              consultationBookingId: booking._id,
              userId: user._id,
              userName: getName(user.name) || "Unknown",
              profileImage: user.profileImage || "public/logo_astrokashi.png",
              consultationStartTime: booking.consultationStartTime,
              consultationEndTime: booking.consultationEndTime,
              remainingSeconds,
              consultStatus: booking.consultStatus, // "ongoing"
              astrologerId: astrologer._id,
            });

            io.emit("astrologerConsultStatus", {
              astrologerId: astrologer._id,
              status: astrologer.status,
              isBusy: true,
            });

            // ===== HANDLE REJECT =====
            // Booking sirf "cancel" mark hota hai - koi billing, koi session,
            // kuch aur nahi hota.
          } else if (action === "reject") {
            booking.cancelReason = cancelReason || "Rejected by astrologer";
            await booking.save();

            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("chatConsultRequestRejected", {
                consultationBookingId: booking._id,
                astrologerId: astrologer._id,
                astrologerName: getName(astrologer.name),
                message: "The astrologer has rejected your chat request.",
              });
            }
            socket.emit("chatConsultRequestHandled", {
              consultationBookingId: booking._id,
              action,
            });

            // ===== HANDLE NOT RESPOND =====
            // Booking "pending" hi rehta hai taki user dobara try kar sake -
            // sirf notify karna hai, status change nahi karna.
          } else if (action === "notRespond") {
            console.log(
              "===== HANDLE NOT RESPOND (consultation) =====",
              consultationBookingId,
            );
            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("chatConsultRequestRejected", {
                consultationBookingId: booking._id,
                astrologerId: astrologer._id,
                astrologerName: getName(astrologer.name),
                message: "The astrologer has rejected your chat request.",
              });
            }
            socket.emit("chatConsultRequestResponded", {
              consultationBookingId: booking._id,
              status: "notRespond",
            });
          }
        } catch (error) {
          console.error("Error in respondChatRequest:", error);
          socket.emit("error", { message: error.message });
        }
      },
    );

    // ── endConsultation ──────────────────────────────────────────────────────
    // Manual end by either party (e.g. jaldi wrap up karna).
    socket.on(
      "endConsultation",
      async ({ consultationBookingId, userId, userType, reason }) => {
        await endConsultationLogic(
          consultationBookingId,
          userId,
          userType,
          reason,
          io,
          socket,
          RedisManager,
          redisClient,
        );
      },
    );

    // ── timeExpired ──────────────────────────────────────────────────────────
    // Client-side safety net - jab client ko lage ki slot khatam ho gaya,
    // server ko bhi bata sake. Server phir se check karke confirm karega.
    socket.on(
      "timeExpired",
      async ({ consultationBookingId, userId, userType }) => {
        try {
          console.log(
            `⏱️ Time expired for consultation ${consultationBookingId}`,
          );
          const booking = await ConsultationBooking.findById(
            consultationBookingId,
          );
          if (!booking || booking.consultStatus !== "ongoing") return;

          await endConsultationLogic(
            consultationBookingId,
            null,
            null,
            "Slot time completed - auto ended",
            io,
            socket,
            RedisManager,
            redisClient,
          );
        } catch (error) {
          console.error("Time expired error:", error);
        }
      },
    );

    // ── sendMessage ──────────────────────────────────────────────────────────
    socket.on(
      "sendConsultMessage",
      async ({ consultationBookingId, senderId, senderType, messageText }) => {
        console.log(
          "sendConsultMessage =====================",
          consultationBookingId,
          senderId,
          senderType,
          messageText,
        );
        try {
          const allowed = await RedisManager.checkRate(
            `msg:${senderId}`,
            30,
            60,
          );
          if (!allowed) {
            socket.emit("error", { message: "Too many messages" });
            return;
          }

          const booking = await ConsultationBooking.findById(
            consultationBookingId,
          ).populate("user astrologer");

          if (!booking)
            throw new AppError("Consultation booking not found", 404);
          if (booking.consultStatus !== "ongoing")
            throw new AppError("Consultation is not active", 400);
          if (!messageText) throw new AppError("Message text required", 400);

          // Slot end time reach ho chuka hai to pehle session end karo,
          // fir message reject karo.
          if (isSlotExpired(booking)) {
            await endConsultationLogic(
              consultationBookingId,
              null,
              null,
              "Slot time completed - auto ended",
              io,
              socket,
              RedisManager,
              redisClient,
            );
            throw new AppError("Consultation slot has expired", 400);
          }

          const recipientId =
            senderType === "User" ? booking.astrologer._id : booking.user._id;
          const recipientType = senderType === "User" ? "Astrologer" : "User";

          const msgData = await sendMessage(
            senderId,
            recipientId,
            messageText,
            senderType,
            recipientType,
            consultationBookingId,
            [],
            io,
            RedisManager,
          );

          const recipSock = await RedisManager.getConnection(
            recipientId.toString(),
            recipientType.toLowerCase(),
          );

          if (recipSock) {
            // io.to(recipSock).emit("newConsultMessage", msgData);
            // console.log("newMessage ===================== animesh", msgData);
          } else {
            const recipModel = recipientType === "User" ? User : Astrologer;
            const recip = await recipModel.findById(recipientId).lean();
            const sender = await (senderType === "User" ? User : Astrologer)
              .findById(senderId)
              .lean();

            if (recip && recip.fcmToken) {
              await chatNotificaion(
                recip.fcmToken,
                `New Message from ${getName(sender?.name) || "Unknown"}`,
                messageText,
                {
                  consultationBookingId: consultationBookingId.toString(),
                  senderId: senderId.toString(),
                  senderType,
                  recipientId: recipientId.toString(),
                  recipientType,
                  applicationStatus: "inActive",
                  senderProfileImage: sender?.profileImage || "",
                  senderName: sender?.name?.en || "N/A",
                  recipientProfileImage: recip?.profileImage || "",
                  recipientName: recip?.name?.en || "N/A",
                },
              );
            }
          }

          socket.emit("messageConsultSent", msgData);
        } catch (error) {
          console.error("sendMessage error+++++++++:", error);
          socket.emit("messageError", {
            message: `Failed to send: ${error.message}`,
          });
        }
      },
    );

    // ── editMessage ───────────────────────────────────────────────────────────
    socket.on("editMessage", async ({ messageId, userId, newMessageText }) => {
      try {
        const msg = await editMessage(messageId, userId, newMessageText);
        const recipSock =
          msg.senderModel === "User"
            ? await RedisManager.getConnection(
                msg.recipient.toString(),
                "astrologer",
              )
            : await RedisManager.getConnection(
                msg.recipient.toString(),
                "user",
              );
        if (recipSock) io.to(recipSock).emit("messageUpdated", msg);
        socket.emit("messageEdited", msg);
      } catch (error) {
        socket.emit("messageError", { error: error.message });
      }
    });

    // ── deleteMessage ─────────────────────────────────────────────────────────
    socket.on("deleteMessage", async ({ messageId, userId, forEveryone }) => {
      try {
        const msg = await deleteMessage(messageId, userId, forEveryone);
        const recipSock =
          msg.senderModel === "User"
            ? await RedisManager.getConnection(
                msg.recipient.toString(),
                "astrologer",
              )
            : await RedisManager.getConnection(
                msg.recipient.toString(),
                "user",
              );
        if (recipSock && msg.sender.toString() !== userId.toString()) {
          io.to(recipSock).emit("messageDeleted", {
            messageId,
            forEveryone: msg.deletedForEveryone,
          });
        }
        socket.emit("messageDeleted", {
          messageId,
          forEveryone: msg.deletedForEveryone,
        });
      } catch (error) {
        socket.emit("messageError", { error: error.message });
      }
    });

    // ── markMessagesAsRead ───────────────────────────────────────────────────
    socket.on("markMessagesAsRead", async ({ senderId, recipientId }) => {
      try {
        await markMessagesAsRead(senderId, recipientId);
        const senderSock =
          (await RedisManager.getConnection(senderId, "user")) ||
          (await RedisManager.getConnection(senderId, "astrologer"));
        if (senderSock) io.to(senderSock).emit("messagesRead", { recipientId });
        socket.emit("messagesMarkedAsRead", { senderId, recipientId });
      } catch (error) {
        socket.emit("messageError", { error: error.message });
      }
    });

    // ── typing / stopTyping ──────────────────────────────────────────────────
    socket.on("typing", async ({ senderId, recipientId, senderType }) => {
      console.log("typing event received:", senderId, "senderId");
      console.log("typing event received:", recipientId, "recipientId");
      console.log("typing event received:", senderType, "senderType");
      const recipSock =
        senderType === "user"
          ? await RedisManager.getConnection(recipientId, "astrologer")
          : await RedisManager.getConnection(recipientId, "user");
      if (recipSock) io.to(recipSock).emit("userTyping", { senderId });
    });

    socket.on("stopTyping", async ({ senderId, recipientId, senderType }) => {
      const recipSock =
        senderType === "user"
          ? await RedisManager.getConnection(recipientId, "astrologer")
          : await RedisManager.getConnection(recipientId, "user");
      if (recipSock) io.to(recipSock).emit("userStoppedTyping", { senderId });
    });
  };
};