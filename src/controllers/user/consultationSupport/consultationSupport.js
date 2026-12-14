const ChatSession = require("../../../models/chatSession");
const ConsultationBooking = require("../../../models/consultationBooking");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const moment = require("moment-timezone");
const Platform = require("../../../models/platformSetting");
const ConsultationSupport = require("../../../models/sessionSupport");

// Get consultSupportDays from platform settings
const getSupportDays = async () => {
  const platform = await Platform.findOne().sort({ createdAt: -1 }).lean();
  return platform?.consultSupportDays ?? 7;
};

// Calculate support window from a base date
const getSupportWindow = (baseDate, supportDays) => {
  const start = moment(baseDate).tz("Asia/Kolkata").startOf("day");
  const expiry = start.clone().add(supportDays, "days").endOf("day");
  const now = moment().tz("Asia/Kolkata");

  const remainingMs = expiry.diff(now);
  const remainingDays = Math.max(
    0,
    Math.ceil(remainingMs / (1000 * 60 * 60 * 24)),
  );
  const isActive = now.isSameOrBefore(expiry);

  return {
    supportStartDate: start.toDate(),
    supportExpiryDate: expiry.toDate(),
    remainingDays: isActive ? remainingDays : 0,
    isActive,
    supportDays,
  };
};

// Resolve source session (chat OR booking) and base date
const resolveSource = async ({ chatSessionId, consultationBookingId }) => {
  if (chatSessionId) {
    const session = await ChatSession.findById(chatSessionId);
    if (!session) return { error: "Chat session not found" };

    // Support window starts from session end (or start if still no endedAt)
    const baseDate = session.endedAt || session.startedAt;

    return {
      type: "chat",
      chatSession: session,
      consultationBooking: null,
      user: session.user,
      astrologer: session.astrologer,
      baseDate,
    };
  }

  if (consultationBookingId) {
    const booking = await ConsultationBooking.findById(consultationBookingId);
    if (!booking) return { error: "Consultation booking not found" };

    // Prefer bookingDate; fallback createdAt
    const baseDate = booking.bookingDate || booking.createdAt;

    return {
      type: "booking",
      chatSession: null,
      consultationBooking: booking,
      user: booking.user,
      astrologer: booking.astrologer,
      baseDate,
    };
  }

  return { error: "chatSessionId or consultationBookingId is required" };
};

// ====================== GET SUPPORT STATUS ======================
// Query: ?chatSessionId=...  OR  ?consultationBookingId=...
exports.getConsultationSupportStatus = catchAsync(async (req, res, next) => {
  const { chatSessionId, consultationBookingId } = req.query;

  if (!chatSessionId && !consultationBookingId) {
    return next(
      new AppError("Provide chatSessionId or consultationBookingId", 400),
    );
  }

  const source = await resolveSource({ chatSessionId, consultationBookingId });
  if (source.error) return next(new AppError(source.error, 404));

  const supportDays = await getSupportDays();
  const window = getSupportWindow(source.baseDate, supportDays);

  // Existing support session (if any)
  const existingQuery = {
    user: source.user,
    astrologer: source.astrologer,
  };
  if (chatSessionId) existingQuery.chatSession = chatSessionId;
  if (consultationBookingId)
    existingQuery.consultationBooking = consultationBookingId;

  const existingSupport = await ConsultationSupport.findOne(existingQuery)
    .populate("astrologer", "name displayName profileImage")
    .populate("user", "name mobile email")
    .lean();

  let supportData = null;
  if (existingSupport) {
    supportData = {
      ...existingSupport,
      astrologer: existingSupport.astrologer
        ? {
            ...existingSupport.astrologer,
            name:
              getLocalizedValue(existingSupport.astrologer.name, "en") || "",
            displayName:
              getLocalizedValue(existingSupport.astrologer.displayName, "en") ||
              "",
          }
        : null,
    };
  }

  res.status(200).json({
    status: true,
    message: window.isActive
      ? "Support window is active"
      : "Support window has expired",
    data: {
      type: source.type,
      chatSessionId: source.chatSession?._id || null,
      consultationBookingId: source.consultationBooking?._id || null,
      baseDate: source.baseDate,
      ...window,
      canCreateSupport: window.isActive && !existingSupport,
      supportSession: supportData,
    },
  });
});

// ====================== CREATE SUPPORT SESSION ======================
// Body: { chatSessionId } OR { consultationBookingId }
exports.createConsultationSupport = catchAsync(async (req, res, next) => {
  const { chatSessionId, consultationBookingId } = req.body;

  if (!chatSessionId && !consultationBookingId) {
    return next(
      new AppError("Provide chatSessionId or consultationBookingId", 400),
    );
  }

  const source = await resolveSource({ chatSessionId, consultationBookingId });
  if (source.error) return next(new AppError(source.error, 404));

  // Optional: only owner can create
  // if (String(source.user) !== String(req.user._id)) {
  //   return next(new AppError("Not authorized", 403));
  // }

  const supportDays = await getSupportDays();
  const window = getSupportWindow(source.baseDate, supportDays);

  if (!window.isActive) {
    return next(
      new AppError(
        `Support window expired. Support was available for ${supportDays} days after consultation.`,
        400,
      ),
    );
  }

  // Already exists?
  const existingQuery = {
    user: source.user,
    astrologer: source.astrologer,
  };
  if (chatSessionId) existingQuery.chatSession = chatSessionId;
  if (consultationBookingId)
    existingQuery.consultationBooking = consultationBookingId;

  const existing = await ConsultationSupport.findOne(existingQuery);
  if (existing) {
    return res.status(200).json({
      status: true,
      message: "Support session already exists",
      data: {
        supportSession: existing,
        ...window,
      },
    });
  }

  const supportSession = await ConsultationSupport.create({
    user: source.user,
    astrologer: source.astrologer,
    chatSession: source.chatSession?._id || undefined,
    consultationBooking: source.consultationBooking?._id || undefined,
  });

  res.status(201).json({
    status: true,
    message: "Support session created successfully",
    data: {
      supportSession,
      ...window,
    },
  });
});
