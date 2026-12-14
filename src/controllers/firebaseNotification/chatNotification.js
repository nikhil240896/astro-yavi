

const admin = require("../../firebase/firebase");
const Astrologer = require("../../models/asteroLogerSchema");
const User = require("../../models/user");
const AppError = require("../../utils/AppError");

async function chatNotificaion(
  token,
  title,
  body,
  data = {},
  maxRetries = 3,
  fcmType = "astrologer",
  entityId = null
) {
  console.log(data, token, "data in chatNotificaion");
  console.log(body, "body in chatNotificaion");

  let attempt = 1;
  while (attempt <= maxRetries) {
    try {
      const message = {
        notification: {
          title,
          body,
        },
        data,
        token,
        android: {
          priority: "high",
          notification: {
            tag: `chat_${data.chatSessionId || "default"}`,
          },
        },
        apns: {
          headers: {
            "apns-priority": "10",
          },
          payload: {
            aps: {
              "thread-id": `chat_${data.chatSessionId || "default"}`,
            },
          },
        },
      };

      const response = await admin.messaging().send(message);
      console.log("FCM chat notification sent:", response);
      return response;
    } catch (error) {
      console.error(
        `Error sending FCM chat notification (attempt ${attempt}):`,
        error
      );
      console.log(error.code, "fcm code erorr ++++++++++++++++++++++++++++");

      // Handle FCM token expiry or invalid token
      if (
        error.code === "messaging/registration-token-not-registered" ||
        error.code === "messaging/invalid-registration-token" ||
        error.code === "messaging/invalid-argument" // <-- yahan jodo
      ) {
        console.log(`FCM token invalid/expired for ${fcmType}: ${entityId}`);
        await handleExpiredToken(fcmType, token);

        if (fcmType === "astrologer") {
          throw new AppError(
            "Astrologer is currently unavailable. Please try another astrologer or try again later.",
            400
          );
        } else {
          throw new AppError(
            "Unable to send notification. Please ensure you're logged in and try again.",
            400
          );
        }
      } else if (
        error.code === "messaging/mismatch-sender-id" ||
        error.code === "messaging/mismatched-credential"
      ) {
        // à¤¯à¤¹à¤¾à¤ à¤¨à¤¯à¤¾ code à¤­à¥€ add à¤•à¤¿à¤¯à¤¾

        console.log(
          `SenderId mismatch â†’ invalid FCM token for astrologer: ${token}`
        );

        // Token clear à¤•à¤°à¥‹
        await handleExpiredToken(fcmType, token);

        // à¤¯à¤¹à¥€à¤‚ à¤¸à¥‡ permanent failure à¤®à¤¾à¤¨à¤•à¤° throw à¤•à¤°à¥‹ â†’ à¤†à¤—à¥‡ code à¤¨à¤¹à¥€à¤‚ à¤šà¤²à¥‡à¤—à¤¾
        throw new AppError(
          "Astrologer is currently unavailable. Please try another astrologer or try again later.",
          400
        );
      } else if (error.code === "messaging/too-many-requests") {
        throw new AppError("FCM quota exceeded, try again later", 429);
      }

      // Retry on transient errors
      if (attempt < maxRetries && error.code !== "messaging/invalid-argument") {
        const delay = 1000 * Math.pow(2, attempt);
        console.log(`Retrying after ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        attempt++;
        continue;
      }

      // Generic error - provide user-friendly message
      if (fcmType === "astrologer") {
        throw new AppError(
          "Astrologer is currently unavailable. Please try another astrologer.",
          400
        );
      } else {
        throw new AppError(
          "Failed to send notification. Please try again.",
          500
        );
      }
    }
  }
}

/**
 * Handle expired FCM token - clear it from database and send email
 */
async function handleExpiredToken(fcmType, expiredToken) {
  try {
    let entity;
    let email;
    let name;

    if (fcmType === "astrologer") {
      entity = await Astrologer.findOne({ fcmToken: expiredToken });
      if (entity) {
        email = entity.email;
        name = entity.name || entity.displayName || "Astrologer";

        // Clear FCM token
        entity.fcmToken = "";
        await entity.save();
        console.log(`Cleared FCM token for astrologer: ${expiredToken}`);
      }
    } else {
      entity = await User.findOne({ fcmToken: expiredToken });
      if (entity) {
        email = entity.email;
        name = entity.name || "User";

        // Clear FCM token
        entity.fcmToken = "";
        await entity.save();
        console.log(`Cleared FCM token for user: ${expiredToken}`);
      }
    }

    // Send email notification if email exists
    // if (email && name) {
    //   await sendFCMTokenExpiredEmail({
    //     email,
    //     name,
    //     userType: fcmType,
    //   });
    //   console.log(`Sent FCM expiry email to ${email}`);
    // }
  } catch (error) {
    console.error("Error handling expired token:", error);
    // Don't throw - this is a background task
  }
}

module.exports = { chatNotificaion };
