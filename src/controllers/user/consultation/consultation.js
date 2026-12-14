const moment = require("moment-timezone");
const mongoose = require("mongoose");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const Astrologer = require("../../../models/asteroLogerSchema");
const AstrologerAvailability = require("../../../models/astrologerAvailability");
const AstrologerUnavailability = require("../../../models/astrologerUnavailability");
const Leave = require("../../../models/leave");
const ConsultationBooking = require("../../../models/consultationBooking");
const PoojaTransaction = require("../../../models/poojaTransaction");
const User = require("../../../models/user");
const Transaction = require("../../../models/transaction");
const {
  chatNotificaion,
} = require("../../firebaseNotification/chatNotification");


const PRICING_KEY_MAP = { chat: "chat", voice: "voice", video: "video" };
const VALID_MODES = ["video", "voice", "chat"];

// ---- Helper: Check if two time ranges overlap (edge touching = overlap nahi) ----
function timesOverlap(slotStart, slotEnd, bookStart, bookEnd, date) {
  const fmt = "YYYY-MM-DD HH:mm";
  const tz = "Asia/Kolkata";
  const sStart = moment.tz(`${date} ${slotStart}`, fmt, tz);
  const sEnd = moment.tz(`${date} ${slotEnd}`, fmt, tz);
  const bStart = moment.tz(`${date} ${bookStart}`, fmt, tz);
  const bEnd = moment.tz(`${date} ${bookEnd}`, fmt, tz);

  return bStart.isBefore(sEnd) && bEnd.isAfter(sStart);
}

const formatTimeRange = (start, end) => `${start} - ${end}`;

const getPrice = (pricingObj, mode) => {
  if (!pricingObj) return 0;
  const key = PRICING_KEY_MAP[mode];
  return key ? pricingObj[key] || 0 : 0;
};

function buildAstrologerSummary(astrologerObj, lang) {
  if (!astrologerObj) return null;

  const language =
    astrologerObj.language?.get?.(lang) ||
    astrologerObj.language?.get?.("en") ||
    (Array.isArray(astrologerObj.language) ? astrologerObj.language : []) ||
    [];

  let speciality = [];
  if (astrologerObj.speciality && Array.isArray(astrologerObj.speciality)) {
    speciality = astrologerObj.speciality.map((spec) => {
      if (typeof spec === "string" || spec?._id === undefined) {
        return { _id: spec, name: "" };
      }
      return {
        _id: spec._id,
        name:
          getLocalizedValue(spec.name, lang) ||
          getLocalizedValue(spec.name, "en") ||
          "",
      };
    });
  }

  return {
    _id: astrologerObj._id,
    name: getLocalizedValue(astrologerObj.name, lang) || "",
    displayName: getLocalizedValue(astrologerObj.displayName, lang) || "",
    profileImage: astrologerObj.profileImage || "",
    speciality,
    language,
    experience: astrologerObj.experience || 0,
  };
}


exports.getAstrologerSlots = catchAsync(async (req, res, next) => {
  const astrologer = req.query.astrologer || req.user?._id;
  const { date } = req.query;
  const userLang = req.user?.preferredLanguage || "en";

  if (!astrologer || !date) {
    return next(new AppError("Astrologer ID and date are required", 400));
  }

  if (!moment(date, "YYYY-MM-DD", true).isValid()) {
    return next(new AppError("Invalid date format. Use YYYY-MM-DD", 400));
  }

  if (!mongoose.Types.ObjectId.isValid(astrologer)) {
    return next(new AppError("Invalid astrologer id", 400));
  }

  // ---- Fetch Astrologer ----
  const astrologerObj = await Astrologer.findById(astrologer);
  if (!astrologerObj || astrologerObj.isDeleted) {
    return next(new AppError("Astrologer not found", 404));
  }

  // ─── Blocked astrologer ───
  if (astrologerObj.isBlock) {
    return res.json({
      status: true,
      slots: [],
      message: "Astrologer is not available",
    });
  }

  // ─── FIRST CHECK: consultSession must be true ───
  if (!astrologerObj.consultSession) {
    return res.json({
      status: true,
      slots: [],
      message: "Consultation sessions are not enabled for this astrologer",
      consultSession: false,
    });
  }

  // ─── IST day range ───
  const dayMoment = moment.tz(date, "YYYY-MM-DD", "Asia/Kolkata");
  const dayStart = dayMoment.clone().startOf("day").toDate();
  const dayEnd = dayMoment.clone().endOf("day").toDate();
  const nextDay = dayMoment.clone().add(1, "day").startOf("day").toDate();
  const dayOfWeek = dayMoment.format("dddd").toLowerCase();

  // ─── Parallel fetch ───
  const [
    availability,
    leaves,
    unavailabilities,
    consultBookings,
    poojaBookings,
  ] = await Promise.all([
    AstrologerAvailability.findOne({ astrologer }).lean(),

    // Leave (endDate na ho to startDate hi endDate maana jaayega)
    Leave.find({
      astrologer,
      startDate: { $lte: dayEnd },
      $or: [
        { endDate: { $gte: dayStart } },
        { endDate: { $exists: false } },
        { endDate: null },
      ],
    })
      .select("startDate endDate startTime endTime")
      .lean(),

    // Astrologer ne is din jin time ranges mein unavailable mark kiya hai
    AstrologerUnavailability.find({
      astrologer,
      date: { $gte: dayStart, $lt: nextDay },
    })
      .select("startTime endTime")
      .lean(),

    // Consultation: sirf "cancel" wali booking pe astrologer free maana jaayega
    ConsultationBooking.find({
      astrologer,
      bookingDate: { $gte: dayStart, $lt: nextDay },
      consultStatus: { $ne: "cancel" },
    })
      .select("consultationStartTime consultationEndTime")
      .lean(),

    // Busy pooja: sirf jab payment success ho aur pooja cancelled na ho
    // pending / failed / refunded => astrologer free
    PoojaTransaction.find({
      astrologer,
      poojaDate: { $gte: dayStart, $lt: nextDay },
      status: "success",
      poojaStatus: { $ne: "cancelled" },
      startTime: { $exists: true, $nin: [null, ""] },
      endTime: { $exists: true, $nin: [null, ""] },
    })
      .select("startTime endTime")
      .lean(),
  ]);

  // ─────────────────────────────────────────────────────────────
  // LEAVE CHECK
  // ─────────────────────────────────────────────────────────────
  // Jab endDate na ho, to sirf startDate wale din hi leave maano
  const activeLeaves = leaves.filter((l) => {
    if (l.endDate) return true;
    return l.startDate >= dayStart && l.startDate <= dayEnd;
  });

  // Full-day leave → no slots
  const fullDayLeave = activeLeaves.some((l) => !l.startTime && !l.endTime);
  if (fullDayLeave) {
    return res.json({
      status: true,
      slots: [],
      message: "Astrologer is on leave on this day",
      onLeave: true,
      leaveType: "fullDay",
    });
  }

  // Partial leaves → block only overlapping time
  const partialLeaves = activeLeaves.filter((l) => l.startTime && l.endTime);

  // Unavailability ranges (time range ke saath)
  const unavailableRanges = unavailabilities.filter(
    (u) => u.startTime && u.endTime,
  );

  // ─────────────────────────────────────────────────────────────
  // DAY AVAILABILITY
  // ─────────────────────────────────────────────────────────────
  const daySchedule = availability?.weeklySchedule?.[dayOfWeek];

  // No availability record OR isAvailable false → off
  if (!daySchedule || daySchedule.isAvailable !== true) {
    return res.json({
      status: true,
      slots: [],
      message: "Astrologer is off on this day",
    });
  }

  // ─────────────────────────────────────────────────────────────
  // BUILD TIME RANGES FROM AVAILABILITY SLOTS (sirf availability model se)
  // Har range apna slotDuration + bufferTime le kar aayegi
  // ─────────────────────────────────────────────────────────────
  const timeRanges = (daySchedule.slots || [])
    .filter((r) => r.startTime && r.endTime)
    .map((r) => ({
      startTime: r.startTime,
      endTime: r.endTime,
      slotDuration: Number(r.slotDuration) > 0 ? Number(r.slotDuration) : 30,
      bufferTime: Number(r.bufferTime) >= 0 ? Number(r.bufferTime) : 0,
    }));

  if (timeRanges.length === 0) {
    return res.json({
      status: true,
      slots: [],
      message: "Astrologer has not set working hours for this day",
    });
  }

  // ---- Generate slots ----
  const nowIST = moment().tz("Asia/Kolkata");
  const isToday = dayMoment.isSame(nowIST, "day");

  const slots = [];

  for (const range of timeRanges) {
    const { startTime, endTime, slotDuration, bufferTime } = range;

    const current = moment.tz(
      `${date} ${startTime}`,
      "YYYY-MM-DD HH:mm",
      "Asia/Kolkata",
    );
    const finalEnd = moment.tz(
      `${date} ${endTime}`,
      "YYYY-MM-DD HH:mm",
      "Asia/Kolkata",
    );

    if (
      !current.isValid() ||
      !finalEnd.isValid() ||
      current.isSameOrAfter(finalEnd)
    ) {
      continue;
    }

    // Slot size = slotDuration, step = slotDuration + bufferTime
    while (
      current.clone().add(slotDuration, "minutes").isSameOrBefore(finalEnd)
    ) {
      const slotStart = current.format("HH:mm");
      const slotEnd = current
        .clone()
        .add(slotDuration, "minutes")
        .format("HH:mm");

      const slotStartMoment = current.clone();

      // Skip past slots if today
      if (isToday && slotStartMoment.isBefore(nowIST)) {
        current.add(slotDuration + bufferTime, "minutes");
        continue;
      }

      // Partial leave → hide overlapping slots
      const isOnLeave = partialLeaves.some((leave) =>
        timesOverlap(slotStart, slotEnd, leave.startTime, leave.endTime, date),
      );

      // Unavailability → hide overlapping slots
      const isUnavailable = unavailableRanges.some((u) =>
        timesOverlap(slotStart, slotEnd, u.startTime, u.endTime, date),
      );

      if (isOnLeave || isUnavailable) {
        current.add(slotDuration + bufferTime, "minutes");
        continue;
      }

      slots.push({
        start: slotStart,
        end: slotEnd,
        slotDuration,
        bufferTime,
        isBooked: false,
        bookedType: null, // "consultation" | "pooja" | null
      });

      current.add(slotDuration + bufferTime, "minutes");
    }
  }

  // ─────────────────────────────────────────────────────────────
  // MARK BUSY SLOTS (Consultation + Pooja)
  // ─────────────────────────────────────────────────────────────
  for (const slot of slots) {
    // 1) Consultation bookings check
    for (const booking of consultBookings) {
      if (
        timesOverlap(
          slot.start,
          slot.end,
          booking.consultationStartTime,
          booking.consultationEndTime,
          date,
        )
      ) {
        slot.isBooked = true;
        slot.bookedType = "consultation";
        break;
      }
    }

    if (slot.isBooked) continue;

    // 2) Pooja transactions check
    for (const pooja of poojaBookings) {
      if (
        timesOverlap(slot.start, slot.end, pooja.startTime, pooja.endTime, date)
      ) {
        slot.isBooked = true;
        slot.bookedType = "pooja";
        break;
      }
    }
  }

  slots.sort((a, b) => a.start.localeCompare(b.start));

  const message = slots.length === 0 ? "No slots available" : "";

  res.json({
    status: true,
    astrologer: {
      _id: astrologerObj._id,
      name: getLocalizedValue(astrologerObj.name, userLang) || "",
    },
    slots,
    pricing: {
      chat: astrologerObj.consultPricing?.chat || 0,
      voice: astrologerObj.consultPricing?.voice || 0,
      video: astrologerObj.consultPricing?.video || 0,
      chatFix: astrologerObj.consultPricing?.chatFix || 0,
      voiceFix: astrologerObj.consultPricing?.voiceFix || 0,
      videoFix: astrologerObj.consultPricing?.videoFix || 0,
    },
    onLeave: partialLeaves.length > 0,
    leaveType: partialLeaves.length > 0 ? "partial" : null,
    message,
  });
});

// ====================== BOOK CONSULTATION ======================
exports.bookConsultationSlots = catchAsync(async (req, res, next) => {
  const { astrologer: astrologerId, date, slots, consultationMode } = req.body;
  const userId = req.user._id;

  if (
    !astrologerId ||
    !date ||
    !slots ||
    !Array.isArray(slots) ||
    slots.length === 0 ||
    !consultationMode
  ) {
    return next(
      new AppError(
        "astrologer, date, slots[], and consultationMode are required",
        400,
      ),
    );
  }

  if (!moment(date, "YYYY-MM-DD", true).isValid()) {
    return next(new AppError("Invalid date format. Use YYYY-MM-DD", 400));
  }

  if (!VALID_MODES.includes(consultationMode)) {
    return next(
      new AppError(
        `Invalid consultationMode. Use one of: ${VALID_MODES.join(", ")}`,
        400,
      ),
    );
  }

  const [astrologer, user, availability] = await Promise.all([
    Astrologer.findById(astrologerId).select(
      "name preferredLanguage fcmToken pricing availabilityStartTime availabilityEndTime commission wallet consultPricing consultSession",
    ),
    User.findById(userId).select(
      "name fcmToken countryCode preferredLanguage wallet",
    ),
    AstrologerAvailability.findOne({ astrologer: astrologerId }).lean(),
  ]);

  if (!astrologer) return next(new AppError("Astrologer not found", 404));
  if (!user) return next(new AppError("User not found", 404));

  // ─── consultSession must be true ───
  if (!astrologer.consultSession) {
    return next(
      new AppError(
        "Consultation sessions are not enabled for this astrologer",
        400,
      ),
    );
  }

  const userLang = user.preferredLanguage || "en";
  const astrologerLang = astrologer.preferredLanguage || "en";
  const astrologerName =
    getLocalizedValue(astrologer.name, userLang) || "Astrologer";
  const userName = getLocalizedValue(user.name, astrologerLang) || "User";

  // ---- Price ----
  const pricePerSlot = getPrice(astrologer.consultPricing, consultationMode);
  if (pricePerSlot <= 0) {
    return next(
      new AppError(
        `Consultation price not configured for ${consultationMode} mode`,
        400,
      ),
    );
  }

  const totalPrice = pricePerSlot * slots.length;

  // ---- Wallet Check ----
  if ((user.wallet?.balance || 0) < totalPrice) {
    return next(
      new AppError(
        `Insufficient wallet balance. Required: ₹${totalPrice}, Available: ₹${user.wallet?.balance || 0}`,
        400,
      ),
    );
  }

  // ═══════════════════════════════════════════════════════════════
  // VALIDATE SLOTS — EXACTLY SAME LOGIC AS getAstrologerSlots
  // (availability ke slotDuration + bufferTime se)
  // ═══════════════════════════════════════════════════════════════
  const dayOfWeek = moment(date)
    .tz("Asia/Kolkata")
    .format("dddd")
    .toLowerCase();
  const daySchedule = availability?.weeklySchedule?.[dayOfWeek];

  if (!daySchedule || daySchedule.isAvailable !== true) {
    return next(new AppError("Astrologer is off on this day", 400));
  }

  // ─── LEAVE CHECK (same as getAstrologerSlots) ───
  const dayStart = moment
    .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
    .startOf("day")
    .toDate();
  const dayEnd = moment
    .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
    .endOf("day")
    .toDate();

  const leaves = await Leave.find({
    astrologer: astrologerId,
    startDate: { $lte: dayEnd },
    endDate: { $gte: dayStart },
  });

  const fullDayLeave = leaves.find((l) => !l.startTime && !l.endTime);
  if (fullDayLeave) {
    return next(new AppError("Astrologer is on leave on this day", 400));
  }

  const partialLeaves = leaves.filter((l) => l.startTime && l.endTime);

  // ─── Build time ranges from availability slots ───
  let timeRanges = [];
  if (daySchedule.slots && daySchedule.slots.length > 0) {
    timeRanges = daySchedule.slots
      .filter((r) => r.startTime && r.endTime)
      .map((r) => ({
        startTime: r.startTime,
        endTime: r.endTime,
        slotDuration: Number(r.slotDuration) > 0 ? Number(r.slotDuration) : 30,
        bufferTime: Number(r.bufferTime) >= 0 ? Number(r.bufferTime) : 0,
      }));
  } else {
    const startTime = astrologer.availabilityStartTime || "00:00";
    const endTime = astrologer.availabilityEndTime || "23:59";
    timeRanges = [{ startTime, endTime, slotDuration: 30, bufferTime: 0 }];
  }

  if (timeRanges.length === 0) {
    return next(new AppError("No valid time range configured", 400));
  }

  // ─── Generate valid slots (EXACT same as getAstrologerSlots) ───
  const nowIST = moment().tz("Asia/Kolkata");
  const isToday = moment(date).tz("Asia/Kolkata").isSame(nowIST, "day");
  const validSlots = [];

  for (const range of timeRanges) {
    const { startTime, endTime, slotDuration, bufferTime } = range;

    let current = moment(`${date} ${startTime}`, "YYYY-MM-DD HH:mm").tz(
      "Asia/Kolkata",
    );
    const finalEnd = moment(`${date} ${endTime}`, "YYYY-MM-DD HH:mm").tz(
      "Asia/Kolkata",
    );

    if (
      !current.isValid() ||
      !finalEnd.isValid() ||
      current.isSameOrAfter(finalEnd)
    ) {
      continue;
    }

    while (
      current.clone().add(slotDuration, "minutes").isSameOrBefore(finalEnd)
    ) {
      const start = current.format("HH:mm");
      const end = current.clone().add(slotDuration, "minutes").format("HH:mm");
      const startMoment = moment(`${date} ${start}`, "YYYY-MM-DD HH:mm").tz(
        "Asia/Kolkata",
      );

      // Skip past
      if (!(isToday && startMoment.isBefore(nowIST))) {
        // Skip partial leave
        const isOnLeave = partialLeaves.some((leave) =>
          timesOverlap(start, end, leave.startTime, leave.endTime, date),
        );

        if (!isOnLeave) {
          validSlots.push({ start, end, slotDuration, bufferTime });
        }
      }

      current.add(slotDuration + bufferTime, "minutes");
    }
  }

  // ─── Match user-requested slots against validSlots ───
  const invalidSlots = [];
  const bookingSlots = [];

  for (const slot of slots) {
    if (!slot.start || !slot.end) {
      invalidSlots.push(slot);
      continue;
    }
    const matched = validSlots.find(
      (s) => s.start === slot.start && s.end === slot.end,
    );
    if (!matched) {
      invalidSlots.push(slot);
    } else {
      bookingSlots.push({
        start: slot.start,
        end: slot.end,
        slotDuration: matched.slotDuration,
        bufferTime: matched.bufferTime,
      });
    }
  }

  if (invalidSlots.length > 0) {
    return next(
      new AppError(
        `Invalid or unavailable slots: ${JSON.stringify(invalidSlots)}. Available slots: ${JSON.stringify(validSlots.map((s) => ({ start: s.start, end: s.end })))}`,
        400,
      ),
    );
  }

  // ─── Conflict check against existing bookings ───
  const queryDate = new Date(date);
  queryDate.setUTCHours(0, 0, 0, 0);
  const nextDay = new Date(queryDate);
  nextDay.setDate(nextDay.getDate() + 1);

  const existingBookings = await ConsultationBooking.find({
    astrologer: astrologerId,
    bookingDate: { $gte: queryDate, $lt: nextDay },
    consultStatus: { $ne: "cancel" },
  });

  const conflictedSlots = [];
  for (const slot of bookingSlots) {
    for (const booking of existingBookings) {
      if (
        timesOverlap(
          slot.start,
          slot.end,
          booking.consultationStartTime,
          booking.consultationEndTime,
          date,
        )
      ) {
        conflictedSlots.push({ start: slot.start, end: slot.end });
        break;
      }
    }
  }

  if (conflictedSlots.length > 0) {
    return next(
      new AppError(
        `Slots already booked: ${JSON.stringify(conflictedSlots)}`,
        400,
      ),
    );
  }

  // ────────────────────────────────────────────────────────────────
  // TRANSACTION + BOOKING
  // ────────────────────────────────────────────────────────────────
  const mongoSession = await mongoose.startSession();
  mongoSession.startTransaction();

  try {
    const dateFormatted = moment(date).format("DD MMM YYYY");
    const modeLabel =
      consultationMode.charAt(0).toUpperCase() + consultationMode.slice(1);
    const timeSlotsStr = bookingSlots
      .map((s) => `${s.start}–${s.end}`)
      .join(", ");

    // 1. Deduct user wallet
    user.wallet = user.wallet || { balance: 0 };
    user.wallet.balance = (user.wallet.balance || 0) - totalPrice;
    await user.save({ session: mongoSession });

    // 2. Credit astrologer lockedBalance
    astrologer.wallet = astrologer.wallet || { balance: 0, lockedBalance: 0 };
    astrologer.wallet.lockedBalance =
      (astrologer.wallet.lockedBalance || 0) + totalPrice;
    await astrologer.save({ session: mongoSession });

    // 3. Create bookings
    const bookingsToInsert = bookingSlots.map((slot) => ({
      user: userId,
      astrologer: astrologerId,
      consultationStartTime: slot.start,
      consultationEndTime: slot.end,
      consultationMode,
      currency: "INR",
      price: pricePerSlot,
      internationalPrice: 0,
      bookingDate: new Date(date),
      consultStatus: "pending",
    }));

    const createdBookings = await ConsultationBooking.insertMany(
      bookingsToInsert,
      { session: mongoSession },
    );

    // 4. Transactions (1 per booking)
    const txDocs = createdBookings.map((booking) => ({
      amount: pricePerSlot,
      gstAmount: 0,
      commissionAmount: (pricePerSlot * (astrologer.commission || 0)) / 100,
      commission: astrologer.commission || 0,
      internationalAmount: 0,
      internationalGstAmount: 0,
      currency: "INR",
      user: userId,
      astrologer: astrologerId,
      consultationBooking: booking._id,
      type: consultationMode,
      consultMode: consultationMode,
      userTransactionType: "debit",
      advocateTransactionType: "credit",
      status: "success",
      isSettled: false,
      description: `${modeLabel} consultation booked`,
      userDescription: `${modeLabel} consultation with ${astrologerName} on ${dateFormatted} (${booking.consultationStartTime}–${booking.consultationEndTime})`,
      advocateDescription: `${modeLabel} consultation with ${userName} on ${dateFormatted} (${booking.consultationStartTime}–${booking.consultationEndTime})`,
    }));

    const createdTx = await Transaction.insertMany(txDocs, {
      session: mongoSession,
    });

    await mongoSession.commitTransaction();
    mongoSession.endSession();

    // Notifications (outside txn)
    if (user.fcmToken) {
      try {
        await chatNotificaion(
          user.fcmToken,
          "Consultation Booked",
          `Your ${modeLabel} consultation with ${astrologerName} on ${dateFormatted} at ${timeSlotsStr} has been confirmed.`,
          {
            type: "consultation_booked",
            astrologerId: astrologerId.toString(),
            date,
            mode: consultationMode,
          },
        );
      } catch (e) {
        console.error("User FCM failed:", e.message);
      }
    }

    if (astrologer.fcmToken) {
      try {
        await chatNotificaion(
          astrologer.fcmToken,
          "New Consultation Booking",
          `New ${modeLabel} consultation booked by ${userName} on ${dateFormatted} at ${timeSlotsStr}.`,
          {
            type: "new_consultation",
            userId: userId.toString(),
            date,
            mode: consultationMode,
          },
        );
      } catch (e) {
        console.error("Astrologer FCM failed:", e.message);
      }
    }

    return res.status(201).json({
      status: true,
      message: "Consultation slots booked successfully",
      data: {
        bookings: createdBookings,
        transactions: createdTx.map((t) => t._id),
        astrologerName,
        deducted: { INR: totalPrice },
        remainingBalance: user.wallet.balance,
        astrologerLockedAdded: totalPrice,
      },
    });
  } catch (error) {
    await mongoSession.abortTransaction();
    mongoSession.endSession();
    return next(error);
  }
});

// ====================== CANCEL BOOKING ======================
exports.cancelConsultationBooking = catchAsync(async (req, res, next) => {
  const { bookingIds } = req.body;
  const userId = req.user._id;

  if (!bookingIds || !Array.isArray(bookingIds) || bookingIds.length === 0) {
    return next(new AppError("bookingIds[] is required", 400));
  }

  const bookings = await ConsultationBooking.find({
    _id: { $in: bookingIds },
    user: userId,
    consultStatus: "pending",
  }).populate(
    "astrologer",
    "name preferredLanguage pricing wallet fcmToken commission cancelCharge cancelChargeType",
  );

  if (bookings.length === 0) {
    return next(new AppError("No valid pending bookings found to cancel", 404));
  }

  const astrologer = bookings[0].astrologer;
  if (!astrologer) {
    return next(new AppError("Astrologer not found for booking", 404));
  }

  // NOTE: astrologerSchema (shared above) doesn't currently define
  // cancelCharge / cancelChargeType fields — advocateSchema does.
  // Add them to astrologerSchema if per-astrologer cancellation charges
  // are needed; otherwise this defaults to 0 / "fixed" (no charge).
  const cancelChargeValue = Number(astrologer.cancelCharge || 0);
  const cancelChargeType = astrologer.cancelChargeType || "fixed"; // fixed | percentage

  // Per booking calculation
  const rows = bookings.map((booking) => {
    const price = Number(booking.price || 0);
    let charge = 0;

    if (cancelChargeType === "percentage") {
      charge = Math.ceil((price * cancelChargeValue) / 100);
    } else {
      charge = cancelChargeValue;
    }

    charge = Math.min(Math.max(0, charge), price);
    const refund = Math.max(0, price - charge);

    return { booking, price, charge, refund };
  });

  const totalRefund = rows.reduce((s, r) => s + r.refund, 0);
  const totalCancelCharge = rows.reduce((s, r) => s + r.charge, 0);

  const mongoSession = await mongoose.startSession();
  mongoSession.startTransaction();

  try {
    // 1. Refund user wallet
    const user = await User.findById(userId).session(mongoSession);
    if (!user) throw new AppError("User not found", 404);

    user.wallet = user.wallet || { balance: 0 };
    user.wallet.balance = (user.wallet.balance || 0) + totalRefund;
    await user.save({ session: mongoSession });

    // 2. Astrologer lockedBalance: only refund leaves locked; charge stays
    const ast = await Astrologer.findById(astrologer._id).session(mongoSession);
    ast.wallet = ast.wallet || { balance: 0, lockedBalance: 0 };
    ast.wallet.lockedBalance = Math.max(
      0,
      (ast.wallet.lockedBalance || 0) - totalRefund,
    );
    await ast.save({ session: mongoSession });

    // 3. Mark bookings cancelled
    await ConsultationBooking.updateMany(
      { _id: { $in: bookingIds }, user: userId },
      { consultStatus: "cancel", cancelReason: "User cancelled" },
      { session: mongoSession },
    );

    // 4. Ledger transactions
    const userLang = req.user.preferredLanguage || "en";
    const astrologerLang = astrologer.preferredLanguage || "en";
    const astrologerName =
      getLocalizedValue(astrologer.name, userLang) || "Astrologer";
    const userName = getLocalizedValue(req.user.name, astrologerLang) || "User";

    const txDocs = [];

    for (const row of rows) {
      const b = row.booking;
      const dateFormatted = moment(b.bookingDate).format("DD MMM YYYY");
      const modeLabel =
        (b.consultationMode || "chat").charAt(0).toUpperCase() +
        (b.consultationMode || "chat").slice(1);
      const slotLabel = `${b.consultationStartTime}–${b.consultationEndTime}`;

      // User refund
      if (row.refund > 0) {
        txDocs.push({
          amount: row.refund,
          gstAmount: 0,
          currency: "INR",
          user: userId,
          astrologer: astrologer._id,
          consultationBooking: b._id,
          type: b.consultationMode,
          consultMode: b.consultationMode,
          userTransactionType: "credit",
          advocateTransactionType: "debit", // NOTE: same field-name caveat as above
          status: "success",
          isSettled: true,
          description: `Refund for cancelled ${modeLabel} consultation`,
          userDescription: `Refund for cancelled ${modeLabel} consultation with ${astrologerName} on ${dateFormatted} (${slotLabel}). Cancel charge ₹${row.charge}`,
          advocateDescription: `Refund to ${userName} for cancelled ${modeLabel} consultation on ${dateFormatted} (${slotLabel})`,
        });
      }

      // Cancel charge retained by astrologer
      if (row.charge > 0) {
        txDocs.push({
          amount: row.charge,
          gstAmount: 0,
          currency: "INR",
          user: userId,
          astrologer: astrologer._id,
          consultationBooking: b._id,
          type: b.consultationMode,
          consultMode: b.consultationMode,
          userTransactionType: "debit",
          advocateTransactionType: "credit",
          status: "success",
          isSettled: false,
          description: `Cancellation charge for ${modeLabel} consultation`,
          userDescription: `Cancellation charge for ${modeLabel} consultation with ${astrologerName} on ${dateFormatted} (${slotLabel})`,
          advocateDescription: `Cancellation charge from ${userName} for ${modeLabel} consultation on ${dateFormatted} (${slotLabel})`,
        });
      }
    }

    if (txDocs.length) {
      await Transaction.insertMany(txDocs, { session: mongoSession });
    }

    await mongoSession.commitTransaction();
    mongoSession.endSession();

    // Notifications
    const dateFormatted = moment(bookings[0].bookingDate).format("DD MMM YYYY");
    const modeLabel =
      (bookings[0].consultationMode || "chat").charAt(0).toUpperCase() +
      (bookings[0].consultationMode || "chat").slice(1);
    const timeSlotsStr = rows
      .map((r) =>
        formatTimeRange(
          r.booking.consultationStartTime,
          r.booking.consultationEndTime,
        ),
      )
      .join(", ");

    if (req.user.fcmToken) {
      await chatNotificaion(
        req.user.fcmToken,
        "Consultation Cancelled",
        `Your ${modeLabel} consultation on ${dateFormatted} at ${timeSlotsStr} cancelled. ₹${totalRefund} refunded${
          totalCancelCharge > 0 ? ` (₹${totalCancelCharge} cancel charge)` : ""
        }.`,
        {
          type: "consultation_cancelled",
          bookingIds: bookingIds.join(","),
          refundINR: String(totalRefund),
          cancelCharge: String(totalCancelCharge),
        },
      ).catch((err) => console.error("User notify failed:", err.message));
    }

    if (astrologer.fcmToken) {
      await chatNotificaion(
        astrologer.fcmToken,
        "Booking Cancelled",
        `${userName} cancelled ${bookings.length} slot(s) on ${dateFormatted} at ${timeSlotsStr}. Cancel charge retained: ₹${totalCancelCharge}.`,
        {
          type: "booking_cancelled",
          userId: userId.toString(),
          cancelCharge: String(totalCancelCharge),
        },
      ).catch((err) => console.error("Astrologer notify failed:", err.message));
    }

    return res.status(200).json({
      status: true,
      message: "Booking(s) cancelled successfully",
      data: {
        cancelledBookings: bookings.length,
        astrologerName,
        refund: { INR: totalRefund },
        cancelCharge: { INR: totalCancelCharge },
        remainingUserBalance: user.wallet.balance,
        note: "Refund credited to user wallet. Cancel charge remains in astrologer lockedBalance for later settlement.",
      },
    });
  } catch (error) {
    await mongoSession.abortTransaction();
    mongoSession.endSession();
    return next(error);
  }
});

// ====================== BOOKING HISTORY ======================
exports.getMyBookingHistory = catchAsync(async (req, res, next) => {
  const userId = req.user._id;
  const userLang = req.user?.preferredLanguage || "en";

  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const {
    consultationMode,
    sortBy = "date_desc",
    status, // upcoming | ongoing | completed | cancel | all
  } = req.query;

  const nowIST = moment().tz("Asia/Kolkata");
  const todayStart = nowIST.clone().startOf("day").toDate();
  const todayEnd = nowIST.clone().endOf("day").toDate();
  const currentTime = nowIST.format("HH:mm");

  // Base query - only this user's bookings
  let query = {
    user: userId,
  };

  // ========== STATUS FILTER ==========
  if (status && status !== "all") {
    if (status === "upcoming") {
      query.consultStatus = { $in: ["pending", "ongoing"] };
      query.$or = [
        { bookingDate: { $gt: todayEnd } },
        {
          bookingDate: { $gte: todayStart, $lte: todayEnd },
          consultationEndTime: { $gt: currentTime },
        },
      ];
    } else if (status === "ongoing") {
      query.consultStatus = "ongoing";
      query.bookingDate = { $gte: todayStart, $lte: todayEnd };
      query.consultationStartTime = { $lte: currentTime };
      query.consultationEndTime = { $gt: currentTime };
    } else if (status === "completed") {
      query.consultStatus = "completed";
    } else if (status === "cancel") {
      query.consultStatus = "cancel";
    }
  }

  // Mode filter
  if (consultationMode && VALID_MODES.includes(consultationMode)) {
    query.consultationMode = consultationMode;
  }

  // Sorting
  let sortCriteria = {};
  switch (sortBy) {
    case "date_asc":
      sortCriteria = { bookingDate: 1, consultationStartTime: 1 };
      break;
    case "date_desc":
    default:
      sortCriteria = { bookingDate: -1, consultationStartTime: -1 };
      break;
  }

  const total = await ConsultationBooking.countDocuments(query);

  const bookings = await ConsultationBooking.find(query)
    .populate({
      path: "astrologer",
      select: "name displayName profileImage speciality language experience",
      populate: {
        path: "speciality",
        select: "name",
      },
    })
    .sort(sortCriteria)
    .skip(skip)
    .limit(limit);

  const formattedBookings = bookings.map((booking) => {
    const bookingDateStr = moment(booking.bookingDate)
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD");

    const isToday = moment
      .tz(booking.bookingDate, "Asia/Kolkata")
      .isSame(nowIST, "day");

    const startMoment = moment.tz(
      `${bookingDateStr} ${booking.consultationStartTime}`,
      "YYYY-MM-DD HH:mm",
      "Asia/Kolkata",
    );

    const endMoment = moment.tz(
      `${bookingDateStr} ${booking.consultationEndTime}`,
      "YYYY-MM-DD HH:mm",
      "Asia/Kolkata",
    );

    // Dynamic status calculation
    let displayStatus = booking.consultStatus;

    if (
      booking.consultStatus === "pending" ||
      booking.consultStatus === "ongoing"
    ) {
      if (endMoment.isBefore(nowIST)) {
        displayStatus = "completed";
      } else if (
        isToday &&
        startMoment.isSameOrBefore(nowIST) &&
        endMoment.isAfter(nowIST)
      ) {
        displayStatus = "ongoing";
      } else {
        displayStatus = "upcoming";
      }
    }

    // Start session button: current time between start & end
    const canStartSession =
      booking.consultStatus !== "cancel" &&
      booking.consultStatus !== "completed" &&
      isToday &&
      nowIST.isSameOrAfter(startMoment) &&
      nowIST.isBefore(endMoment);

    return {
      _id: booking._id,
      astrologer: buildAstrologerSummary(booking.astrologer, userLang),
      consultationMode: booking.consultationMode,
      startTime: booking.consultationStartTime,
      endTime: booking.consultationEndTime,
      date: bookingDateStr,
      formattedDate: isToday
        ? "Today"
        : moment(booking.bookingDate).tz("Asia/Kolkata").format("DD MMM YYYY"),
      timeLabel: `${booking.consultationStartTime} - ${booking.consultationEndTime}`,
      status: displayStatus, // upcoming / ongoing / completed / cancel
      originalStatus: booking.consultStatus,
      cancelReason: booking.cancelReason || null,
      remarks: booking.remarks || null,
      isToday,
      isUpcoming: displayStatus === "upcoming",
      isPast: ["completed", "cancel"].includes(displayStatus),
      isOngoing: displayStatus === "ongoing",
      canStartSession, // frontend: Start Session button enable/disable
      price: booking.price,
      internationalPrice: booking.internationalPrice,
      currency: booking.currency || "INR",
      currencySymbol: "₹",
    };
  });

  res.status(200).json({
    status: true,
    message: "Booking history fetched successfully",
    data: {
      bookings: formattedBookings,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    },
    usedLanguage: userLang,
  });
});

// ====================== ASTROLOGER BOOKING HISTORY ======================
exports.getAstrologerBookingHistory = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const userLang = req.user?.preferredLanguage || "en";

  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skip = (page - 1) * limit;

  const {
    consultationMode,
    sortBy = "date_desc",
    status, // upcoming | ongoing | completed | cancel | all
  } = req.query;

  const nowIST = moment().tz("Asia/Kolkata");
  const todayStart = nowIST.clone().startOf("day").toDate();
  const todayEnd = nowIST.clone().endOf("day").toDate();
  const currentTime = nowIST.format("HH:mm");

  let query = {
    astrologer: astrologerId,
  };

  // ========== STATUS FILTER ==========
  if (status && status !== "all") {
    if (status === "upcoming") {
      query.consultStatus = { $in: ["pending", "ongoing"] };
      query.$or = [
        { bookingDate: { $gt: todayEnd } },
        {
          bookingDate: { $gte: todayStart, $lte: todayEnd },
          consultationEndTime: { $gt: currentTime },
        },
      ];
    } else if (status === "ongoing") {
      query.consultStatus = "ongoing";
      query.bookingDate = { $gte: todayStart, $lte: todayEnd };
      query.consultationStartTime = { $lte: currentTime };
      query.consultationEndTime = { $gt: currentTime };
    } else if (status === "completed") {
      query.consultStatus = "completed";
    } else if (status === "cancel") {
      query.consultStatus = "cancel";
    }
  }

  if (consultationMode && VALID_MODES.includes(consultationMode)) {
    query.consultationMode = consultationMode;
  }

  let sortCriteria = {};
  switch (sortBy) {
    case "date_asc":
      sortCriteria = { bookingDate: 1, consultationStartTime: 1 };
      break;
    case "date_desc":
    default:
      sortCriteria = { bookingDate: -1, consultationStartTime: -1 };
      break;
  }

  const total = await ConsultationBooking.countDocuments(query);

  const bookings = await ConsultationBooking.find(query)
    .populate({
      path: "user",
      select: "name mobile email profileImage preferredLanguage",
    })
    .sort(sortCriteria)
    .skip(skip)
    .limit(limit);

  const formattedBookings = bookings.map((booking) => {
    const bookingDateStr = moment(booking.bookingDate)
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD");

    const isToday = moment
      .tz(booking.bookingDate, "Asia/Kolkata")
      .isSame(nowIST, "day");

    const startMoment = moment.tz(
      `${bookingDateStr} ${booking.consultationStartTime}`,
      "YYYY-MM-DD HH:mm",
      "Asia/Kolkata",
    );

    const endMoment = moment.tz(
      `${bookingDateStr} ${booking.consultationEndTime}`,
      "YYYY-MM-DD HH:mm",
      "Asia/Kolkata",
    );

    let displayStatus = booking.consultStatus;

    if (
      booking.consultStatus === "pending" ||
      booking.consultStatus === "ongoing"
    ) {
      if (endMoment.isBefore(nowIST)) {
        displayStatus = "completed";
      } else if (
        isToday &&
        startMoment.isSameOrBefore(nowIST) &&
        endMoment.isAfter(nowIST)
      ) {
        displayStatus = "ongoing";
      } else {
        displayStatus = "upcoming";
      }
    }

    const canStartSession =
      booking.consultStatus !== "cancel" &&
      booking.consultStatus !== "completed" &&
      isToday &&
      nowIST.isSameOrAfter(startMoment) &&
      nowIST.isBefore(endMoment);

    const userObj = booking.user
      ? {
          _id: booking.user._id,
          name: getLocalizedValue(booking.user.name, userLang) || "",
          mobile: booking.user.mobile || "",
          email: booking.user.email || "",
          profileImage: booking.user.profileImage || "",
        }
      : null;

    return {
      _id: booking._id,
      user: userObj,
      consultationMode: booking.consultationMode,
      startTime: booking.consultationStartTime,
      endTime: booking.consultationEndTime,
      date: bookingDateStr,
      formattedDate: isToday
        ? "Today"
        : moment(booking.bookingDate).tz("Asia/Kolkata").format("DD MMM YYYY"),
      timeLabel: `${booking.consultationStartTime} - ${booking.consultationEndTime}`,
      status: displayStatus,
      originalStatus: booking.consultStatus,
      cancelReason: booking.cancelReason || null,
      remarks: booking.remarks || null,
      isToday,
      isUpcoming: displayStatus === "upcoming",
      isPast: ["completed", "cancel"].includes(displayStatus),
      isOngoing: displayStatus === "ongoing",
      canStartSession,
      price: booking.price,
      internationalPrice: booking.internationalPrice,
      currency: booking.currency || "INR",
      currencySymbol: "₹",
    };
  });

  res.status(200).json({
    status: true,
    message: "Booking history fetched successfully",
    data: {
      bookings: formattedBookings,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    },
    usedLanguage: userLang,
  });
});

// ====================== START CONSULTATION (Astrologer) ======================
exports.notifyStartConsultation = catchAsync(async (req, res, next) => {
  const { bookingId } = req.body;
  const astrologerId = req.user._id;

  if (!bookingId) {
    return next(new AppError("bookingId is required", 400));
  }

  // 1. Find booking
  const booking = await ConsultationBooking.findOne({
    _id: bookingId,
    astrologer: astrologerId,
    consultStatus: { $in: ["pending", "ongoing"] },
  }).populate([
    {
      path: "user",
      select: "name preferredLanguage fcmToken",
    },
    {
      path: "astrologer",
      select: "name preferredLanguage",
    },
  ]);

  if (!booking) {
    return next(
      new AppError("Booking not found or already completed/cancelled", 404),
    );
  }

  const nowIST = moment().tz("Asia/Kolkata");
  const bookingDateStr = moment(booking.bookingDate)
    .tz("Asia/Kolkata")
    .format("YYYY-MM-DD");

  const startMoment = moment.tz(
    `${bookingDateStr} ${booking.consultationStartTime}`,
    "YYYY-MM-DD HH:mm",
    "Asia/Kolkata",
  );
  const endMoment = moment.tz(
    `${bookingDateStr} ${booking.consultationEndTime}`,
    "YYYY-MM-DD HH:mm",
    "Asia/Kolkata",
  );

  // Optional: allow start only within slot time (you can relax this)
  if (nowIST.isBefore(startMoment.subtract(5, "minutes"))) {
    return next(
      new AppError(
        "You can start the consultation only near the scheduled time",
        400,
      ),
    );
  }

  if (nowIST.isAfter(endMoment)) {
    return next(new AppError("This consultation slot has already ended", 400));
  }

  // 2. Update status → ongoing
  if (booking.consultStatus !== "ongoing") {
    booking.consultStatus = "ongoing";
    await booking.save();
  }

  // 3. Prepare notification data
  const user = booking.user;
  const userLang = user?.preferredLanguage || "en";
  const astrologerLang = booking.astrologer?.preferredLanguage || "en";

  const astrologerName =
    getLocalizedValue(booking.astrologer?.name, userLang) || "Astrologer";
  const userName = getLocalizedValue(user?.name, astrologerLang) || "User";

  const modeLabel =
    (booking.consultationMode || "chat").charAt(0).toUpperCase() +
    (booking.consultationMode || "chat").slice(1);

  const dateFormatted = moment(booking.bookingDate)
    .tz("Asia/Kolkata")
    .format("DD MMM YYYY");

  const timeLabel = `${booking.consultationStartTime} – ${booking.consultationEndTime}`;

  const title = "Consultation Started";
  const message = `${astrologerName} has started your ${modeLabel} consultation. Please join now.`;

  // 4. Send FCM to User
  if (user?.fcmToken) {
    try {
      await chatNotificaion(user.fcmToken, title, message, {
        type: "consultation_started",
        bookingId: String(booking._id),
        astrologerId: String(astrologerId),
        consultationMode: booking.consultationMode || "chat",
        date: bookingDateStr,
        startTime: booking.consultationStartTime,
        endTime: booking.consultationEndTime,
      });
    } catch (err) {
      console.error("startConsultation FCM error:", err.message);
    }
  }

  // Optional: also create in-app notification if you have Notification model
  // await Notification.create({ ... });

  res.status(200).json({
    status: true,
    message: "Consultation started successfully. User has been notified.",
    data: {
      bookingId: booking._id,
      consultStatus: booking.consultStatus,
      consultationMode: booking.consultationMode,
      startTime: booking.consultationStartTime,
      endTime: booking.consultationEndTime,
      date: bookingDateStr,
      notified: !!user?.fcmToken,
    },
  });
});
