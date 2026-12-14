const moment = require("moment-timezone");
const mongoose = require("mongoose");
const { RtcTokenBuilder, RtcRole } = require("agora-access-token");
const ConsultationBooking = require("../src/models/consultationBooking");
const User = require("../src/models/user");
const Astrologer = require("../src/models/asteroLogerSchema");
const AppError = require("../src/utils/AppError");
const getName = require("../src/utils/getName");
const {
  chatNotificaion,
} = require("../src/controllers/firebaseNotification/chatNotification");

const { AGORA_APP_ID, AGORA_APP_CERTIFICATE } = process.env;
const TZ = "Asia/Kolkata";

// =================== AGORA TOKEN ===================
// Same token builder works for an audio-only channel - Agora doesn't
// differentiate video vs voice at the token level, only by what the
// client publishes into the channel.
const generateAgoraToken = (channelName, uid, role = RtcRole.PUBLISHER) => {
  const exp = 3600; // 1 hour
  const now = Math.floor(Date.now() / 1000);
  const privExp = now + exp;
  return RtcTokenBuilder.buildTokenWithUid(
    "146ded7496614e2eaeb5b74dc7387464",
    "7c7ec73468354cb3b98e9049eae461bb",
    channelName,
    uid,
    role,
    privExp,
  );
};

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

// =================== END VOICE CONSULTATION LOGIC ===================
// Exported so server.js can use it for Redis expiry subscription, same
// pattern as endVideoConsultationLogic in the video consultation service.

const endVoiceConsultationLogic = async (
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
    `>>> Ending voice consultation ${consultationBookingId} by ${userType || "system"} ${userId || ""} for reason: ${reason}`,
  );
  const lockKey = `endVoiceConsult:${consultationBookingId}`;
  try {
    const locked = await RedisManager.acquireLock(lockKey, 10);
    if (!locked) {
      if (socket) socket.emit("error", { message: "Session is being ended" });
      return;
    }

    const booking = await ConsultationBooking.findById(consultationBookingId)
      .populate("user")
      .populate("astrologer");

    if (!booking) throw new AppError("Consultation booking not found", 404);

    if (["completed", "cancel"].includes(booking.consultStatus)) {
      const endData = {
        consultationBookingId,
        astrologerId: booking.astrologer?._id,
        userId: booking.user?._id,
        astrologerName: getName(booking.astrologer?.name),
        reason: "Voice consultation already ended.",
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
      if (userSock) io.to(userSock).emit("voiceCallSessionEnded", endData);
      if (astroSock) io.to(astroSock).emit("voiceCallSessionEnded", endData);
      return;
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

    booking.consultStatus = "completed";
    if (reason) booking.remarks = reason;
    await booking.save();

    await redisClient.del(`session:expire:${consultationBookingId}`);
    await RedisManager.removeSession(consultationBookingId.toString());

    // Free up the astrologer now that this voice consultation has ended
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
        ? "Session ended by user"
        : userType === "astrologer"
          ? "Session ended by astrologer"
          : "Session ended - slot time completed");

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
    if (userSock) io.to(userSock).emit("voiceCallSessionEnded", endData);
    if (astroSock) io.to(astroSock).emit("voiceCallSessionEnded", endData);

    console.log(`✅ Voice consultation ${consultationBookingId} ended`);
  } catch (error) {
    console.error(`❌ End voice consultation error:`, error);
    if (socket) socket.emit("error", { message: error.message });
  } finally {
    await RedisManager.releaseLock(lockKey);
  }
};

// Shared start-up steps used once respondVoiceConsultRequest accepts a booking:
// flips status to ongoing, marks astrologer busy, arms the Redis TTL / setTimeout
// auto-end at the slot's consultationEndTime.
async function beginOngoingVoiceSession(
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
    type: "consultationVoice",
    bookingDate: moment(booking.bookingDate).tz(TZ).format("YYYY-MM-DD"),
    consultationStartTime: booking.consultationStartTime,
    consultationEndTime: booking.consultationEndTime,
  });

  // Redis TTL as the source of truth for auto-ending exactly at
  // consultationEndTime - server.js subscribes to key expiry and calls
  // endVoiceConsultationLogic.
  const ttl = remainingSeconds + 30;
  await redisClient.setEx(`session:expire:${booking._id}`, ttl, "ongoing");

  // In-process fallback in case the Redis expiry subscription is missed
  setTimeout(async () => {
    const fresh = await ConsultationBooking.findById(booking._id);
    if (fresh && fresh.consultStatus === "ongoing") {
      await endVoiceConsultationLogic(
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
module.exports.endVoiceConsultationLogic = endVoiceConsultationLogic;
module.exports.generateAgoraToken = generateAgoraToken;
module.exports.getRemainingSeconds = getRemainingSeconds;
module.exports.getSlotStart = getSlotStart;
module.exports.getSlotEnd = getSlotEnd;

module.exports = (io, RedisManager, redisClient) => {
  module.exports.endVoiceConsultationLogic = endVoiceConsultationLogic;
  module.exports.generateAgoraToken = generateAgoraToken;
  module.exports.getRemainingSeconds = getRemainingSeconds;
  module.exports.getSlotStart = getSlotStart;
  module.exports.getSlotEnd = getSlotEnd;

  return (socket) => {
    // ── sendVoiceConsultRequest ──────────────────────────────────────────────
    // User already-booked VOICE slot ke liye astrologer ko request bhejta hai.
    socket.on("sendVoiceConsultRequest", async ({ consultationBookingId }) => {
      console.log("inside voice consult", consultationBookingId);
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
        if (!consultationBookingId) {
          socket.emit("error", {
            status: false,
            message: "Consultation Booking ID required",
          });
          return;
        }

        const booking = await ConsultationBooking.findById(
          consultationBookingId,
        )
          .populate("user")
          .populate("astrologer");

        if (!booking) {
          socket.emit("error", {
            status: false,
            message: "Consultation booking not found",
          });
          return;
        }

        const userSockCheck = await RedisManager.getConnection(
          booking.user._id.toString(),
          "user",
        );
        if (!userSockCheck) {
          socket.emit("error", {
            status: false,
            message:
              "User socket not connected. Cannot proceed with voice request.",
          });
          return;
        }

        if (booking.consultationMode !== "voice") {
          socket.emit("error", {
            status: false,
            message: "This booking is not a voice consultation",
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
        if (astrologer.isBusy || astrologer.status === "offline") {
          socket.emit("error", {
            status: false,
            message: "Astrologer is currently busy or offline",
          });
          return;
        }

        let notiSent = false;

        try {
          const astroSock = await RedisManager.getConnection(
            astrologer._id.toString(),
            "astrologer",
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
            type: "voice",
          };

          if (astroSock) {
            io.to(astroSock).emit(
              "voiceConsultRequestReceived",
              requestPayload,
            );
            if (astrologer.fcmToken) {
              await chatNotificaion(
                astrologer.fcmToken,
                "New Voice Call Request",
                `You have a new voice call request from ${getName(booking.user.name) || "Unknown"}`,
                {
                  consultationBookingId: booking._id.toString(),
                  userId: booking.user._id.toString(),
                  userName: getName(booking.user.name) || "Unknown",
                  type: "voice",
                  notificationType: "voiceConsultRequest",
                  action: "",
                  applicationStatus: "active",
                  profileImage:
                    booking.user.profileImage || "public/logo_astrokashi.png",
                  astrologerId: astrologer._id.toString(),
                },
              );
            }
            notiSent = true;
          } else if (astrologer.fcmToken) {
            await chatNotificaion(
              astrologer.fcmToken,
              "New Voice Call Request",
              `You have a new voice call request from ${getName(booking.user.name) || "Unknown"}`,
              {
                consultationBookingId: booking._id.toString(),
                userId: booking.user._id.toString(),
                userName: getName(booking.user.name) || "Unknown",
                type: "voice",
                notificationType: "voiceConsultRequest",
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
          console.error("Voice consult notification error:", err.message);
          notiSent = false;
        }

        if (notiSent) {
          socket.emit("voiceConsultRequestSent", {
            consultationBookingId: booking._id,
            astrologerId: astrologer._id,
            astrologerName: getName(astrologer.name),
            astrologerProfileImage:
              astrologer.profileImage || "public/logo_astrokashi.png",
            status: "pending",
          });
        } else {
          socket.emit("voiceConsultRequestFailed", {
            consultationBookingId: booking._id,
            astrologerId: astrologer._id,
            message:
              "Astrologer is currently unavailable. Please try again after some time.",
          });
        }
      } catch (error) {
        console.error("sendVoiceConsultRequest error:", error.message);
        socket.emit("error", {
          status: false,
          message: `Failed to send voice request: ${error.message}`,
        });
      }
    });

    // ── respondVoiceConsultRequest ───────────────────────────────────────────
    socket.on(
      "respondVoiceConsultRequest",
      async ({ consultationBookingId, astrologerId, action, cancelReason }) => {
        try {
          console.log(
            "=== Respond Voice Consult Request ===",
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
          if (booking.consultationMode !== "voice")
            throw new AppError("This booking is not a voice consultation", 400);
          if (booking.consultStatus !== "pending")
            throw new AppError(
              `Consultation is already ${booking.consultStatus}`,
              400,
            );

          const astrologer = booking.astrologer;
          const user = booking.user;

          // ===== HANDLE ACCEPT =====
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

            const remainingSeconds = await beginOngoingVoiceSession(
              booking,
              io,
              socket,
              RedisManager,
              redisClient,
            );

            // Agora tokens — publisher role, audio-only channel
            const channelName = `voice_consult_${consultationBookingId}`;
            const userUid = parseInt(user._id.toString().slice(-6), 16);
            const astrologerUid = parseInt(
              astrologerId.toString().slice(-6),
              16,
            );
            const userToken = generateAgoraToken(channelName, userUid);
            const astrologerToken = generateAgoraToken(
              channelName,
              astrologerUid,
            );

            await RedisManager.addSession(booking._id.toString(), {
              userId: user._id.toString(),
              astrologerId: astrologer._id.toString(),
              type: "consultationVoice",
              bookingDate: moment(booking.bookingDate)
                .tz(TZ)
                .format("YYYY-MM-DD"),
              consultationStartTime: booking.consultationStartTime,
              consultationEndTime: booking.consultationEndTime,
              channelName,
            });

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
              channelName,
              token: userToken,
              uid: userUid,
              type: "voice",
            };

            if (userSock) {
              console.log("inside acceptd+++");
              io.to(userSock).emit(
                "voiceConsultRequestAccepted",
                acceptPayload,
              );
            } else if (user.fcmToken) {
              await chatNotificaion(
                user.fcmToken,
                "Voice Call Accepted",
                `${getName(astrologer.name)} has accepted your voice call request`,
                {
                  consultationBookingId: booking._id.toString(),
                  astrologerId: astrologer._id.toString(),
                  type: "voice",
                  notificationType: "voiceConsultRequestAccepted",
                  applicationStatus: "inActive",
                  profileImage:
                    astrologer.profileImage || "public/logo_astrokashi.png",
                },
              );
            }

            console.log("voiceConsultSessionStarted  inside acceptd+++");
            socket.emit("voiceConsultSessionStarted", {
              consultationBookingId: booking._id,
              userId: user._id,
              userName: getName(user.name) || "Unknown",
              profileImage: user.profileImage || "public/logo_astrokashi.png",
              consultationStartTime: booking.consultationStartTime,
              consultationEndTime: booking.consultationEndTime,
              remainingSeconds,
              consultStatus: booking.consultStatus, // "ongoing"
              channelName,
              token: astrologerToken,
              uid: astrologerUid,
              type: "voice",
            });

            io.emit("astrologerConsultStatus", {
              astrologerId: astrologer._id,
              status: astrologer.status,
              isBusy: true,
            });

            booking.channelName = channelName;
            booking.token = channelName;
            booking.uid = userToken;
            booking.userUid = userUid;

            await booking.save();

            // ===== HANDLE REJECT =====
          } else if (action === "reject") {
            booking.cancelReason = cancelReason || "Rejected by astrologer";
            await booking.save();

            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("voiceConsultRequestRejected", {
                consultationBookingId: booking._id,
                astrologerId: astrologer._id,
                astrologerName: getName(astrologer.name),
                message: "The astrologer has rejected your voice call request.",
              });
            } else if (user.fcmToken) {
              await chatNotificaion(
                user.fcmToken,
                "Voice Call Rejected",
                `${getName(astrologer.name)} is currently unavailable`,
                {
                  consultationBookingId: booking._id.toString(),
                  astrologerId: astrologer._id.toString(),
                  type: "voice",
                  notificationType: "voiceConsultRequestRejected",
                  applicationStatus: "inActive",
                  profileImage:
                    astrologer.profileImage || "public/logo_astrokashi.png",
                },
              );
            }

            socket.emit("voiceConsultRequestHandled", {
              consultationBookingId: booking._id,
              action,
            });

            // ===== HANDLE NOT RESPOND =====
            // pending hi rehta hai — user dobara try kar sake
          } else if (action === "notRespond") {
            const userSock = await RedisManager.getConnection(
              user._id.toString(),
              "user",
            );
            if (userSock) {
              io.to(userSock).emit("voiceConsultRequestRejected", {
                consultationBookingId: booking._id,
                astrologerId: astrologer._id,
                astrologerName: getName(astrologer.name),
                message: "The astrologer has rejected your voice call request.",
              });
            }
            socket.emit("voiceConsultRequestResponded", {
              consultationBookingId: booking._id,
              status: "notRespond",
            });
          }
        } catch (error) {
          console.error("Error in respondVoiceConsultRequest:", error);
          socket.emit("error", { message: error.message });
        }
      },
    );

    // ── endVoiceConsultation ─────────────────────────────────────────────────
    // Manual end by either party (e.g. call wraps up early).
    socket.on(
      "endVoiceConsultation",
      async ({ consultationBookingId, userId, userType, reason }) => {
        await endVoiceConsultationLogic(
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

    // ── pauseVoiceConsultation / resumeVoiceConsultation ────────────────────
    // Note: ConsultationBooking.consultStatus has no "paused" state - the
    // slot's end time is fixed regardless of a temporary network pause, so
    // these are UI-notification-only events and do NOT touch the clock or
    // persisted status.
    socket.on(
      "pauseVoiceConsultation",
      async ({ consultationBookingId, userId, userType }) => {
        try {
          const booking = await ConsultationBooking.findById(
            consultationBookingId,
          ).populate("user astrologer");
          if (!booking || booking.consultStatus !== "ongoing") return;

          const userSock = await RedisManager.getConnection(
            booking.user._id.toString(),
            "user",
          );
          const astroSock = await RedisManager.getConnection(
            booking.astrologer._id.toString(),
            "astrologer",
          );
          const pauseData = {
            consultationBookingId,
            pausedBy: userType,
            pausedAt: new Date().toISOString(),
            message: "Voice call has been paused by the other participant.",
          };
          if (userSock)
            io.to(userSock).emit("voiceCallSessionPaused", pauseData);
          if (astroSock)
            io.to(astroSock).emit("voiceCallSessionPaused", pauseData);
        } catch (error) {
          socket.emit("error", { message: error.message });
        }
      },
    );

    socket.on(
      "resumeVoiceConsultation",
      async ({ consultationBookingId, userId, userType }) => {
        try {
          const booking = await ConsultationBooking.findById(
            consultationBookingId,
          ).populate("user astrologer");
          if (!booking || booking.consultStatus !== "ongoing") return;

          const userSock = await RedisManager.getConnection(
            booking.user._id.toString(),
            "user",
          );
          const astroSock = await RedisManager.getConnection(
            booking.astrologer._id.toString(),
            "astrologer",
          );
          const resumeData = {
            consultationBookingId,
            resumedBy: userType,
            resumedAt: new Date().toISOString(),
            remainingSeconds: getRemainingSeconds(booking),
            message: "Voice call has been resumed.",
          };
          if (userSock)
            io.to(userSock).emit("voiceCallSessionResumed", resumeData);
          if (astroSock)
            io.to(astroSock).emit("voiceCallSessionResumed", resumeData);
        } catch (error) {
          socket.emit("error", { message: error.message });
        }
      },
    );

    // ── voiceTimeExpired ─────────────────────────────────────────────────────
    // Client-driven fallback trigger (mirrors the video flow) in case a
    // client-side timer hits zero before the server-side Redis/timeout
    // path fires.
    socket.on(
      "voiceTimeExpired",
      async ({ consultationBookingId, userId, userType }) => {
        try {
          const booking = await ConsultationBooking.findById(
            consultationBookingId,
          );
          if (!booking || booking.consultStatus === "completed") return;

          await endVoiceConsultationLogic(
            consultationBookingId,
            userId,
            userType,
            "Slot time completed - Time expired",
            io,
            socket,
            RedisManager,
            redisClient,
          );
        } catch (error) {
          console.error("Voice time expired error:", error);
        }
      },
    );
  };
};
