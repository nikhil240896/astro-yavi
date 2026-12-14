const mongoose = require("mongoose");
const moment = require("moment-timezone");
const Astrologer = require("../../../models/asteroLogerSchema");
const AstrologerAvailability = require("../../../models/astrologerAvailability");
const AstrologerUnavailability = require("../../../models/astrologerUnavailability");
const Leave = require("../../../models/leave");
const ConsultationBooking = require("../../../models/consultationBooking");
const PoojaTransaction = require("../../../models/poojaTransaction");
const PoojaSupportMessage = require("../../../models/poojaSupportMessage");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");

// ---- Helper: do two time ranges overlap? (edge touching = overlap nahi) ----
function timesOverlap(slotStart, slotEnd, bookStart, bookEnd, date) {
  const sStart = moment.tz(`${date} ${slotStart}`, "YYYY-MM-DD HH:mm", "Asia/Kolkata");
  const sEnd = moment.tz(`${date} ${slotEnd}`, "YYYY-MM-DD HH:mm", "Asia/Kolkata");
  const bStart = moment.tz(`${date} ${bookStart}`, "YYYY-MM-DD HH:mm", "Asia/Kolkata");
  const bEnd = moment.tz(`${date} ${bookEnd}`, "YYYY-MM-DD HH:mm", "Asia/Kolkata");
  return bStart.isBefore(sEnd) && bEnd.isAfter(sStart);
}

// ---- Helper: "HH:mm" -> minutes ----
function toMinutes(t) {
  if (!t || typeof t !== "string") return null;
  const [h, m] = t.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

// ---- Helper: ranges ko merge karo (10-14 aur 14-18 => 10-18) ----
function mergeRanges(ranges) {
  const sorted = ranges
    .map((r) => ({ start: toMinutes(r.startTime), end: toMinutes(r.endTime) }))
    .filter((r) => r.start !== null && r.end !== null && r.end > r.start)
    .sort((a, b) => a.start - b.start);

  const merged = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

// ---- Helper: response ek hi format me ----
const sendResult = (res, available, message, reason) =>
  res.json({
    status: true,
    message,
    ...(reason ? { reason } : {}),
    data: { available },
  });

// ====================== CHECK ASTROLOGER AVAILABILITY ======================
exports.checkAstrologerAvailability = catchAsync(async (req, res, next) => {
  const astrologer = req.user._id;
  const { date, startTime, endTime } = req.query;

  if (!date || !startTime || !endTime) {
    return next(new AppError("date, startTime and endTime are required", 400));
  }

  if (!moment(date, "YYYY-MM-DD", true).isValid()) {
    return next(new AppError("Invalid date format. Use YYYY-MM-DD", 400));
  }

  if (
    !moment(startTime, "HH:mm", true).isValid() ||
    !moment(endTime, "HH:mm", true).isValid()
  ) {
    return next(new AppError("Invalid time format. Use HH:mm", 400));
  }

  if (!moment(endTime, "HH:mm").isAfter(moment(startTime, "HH:mm"))) {
    return next(new AppError("endTime must be after startTime", 400));
  }

  // ---- Astrologer check ----
  const astrologerObj = await Astrologer.findById(astrologer)
    .select("_id isBlock isDeleted")
    .lean();
  if (!astrologerObj || astrologerObj.isDeleted) {
    return next(new AppError("Astrologer not found", 404));
  }
  if (astrologerObj.isBlock) {
    return sendResult(res, false, "Astrologer is not available", "blocked");
  }

  // ---- IST day range ----
  const dayStart = moment.tz(date, "YYYY-MM-DD", "Asia/Kolkata").startOf("day").toDate();
  const dayEnd = moment.tz(date, "YYYY-MM-DD", "Asia/Kolkata").endOf("day").toDate();
  const nextDay = moment
    .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
    .add(1, "day")
    .startOf("day")
    .toDate();

  const dayOfWeek = moment
    .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
    .format("dddd")
    .toLowerCase();

  // ---- Saari cheezein parallel me fetch ----
  const [availability, leaves, unavailabilities, poojaBookings, consultBookings] =
    await Promise.all([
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

      // "cancel" pe astrologer free maana jaayega
      ConsultationBooking.find({
        astrologer,
        bookingDate: { $gte: dayStart, $lt: nextDay },
        consultStatus: { $ne: "cancel" },
      })
        .select("consultationStartTime consultationEndTime")
        .lean(),
    ]);

  // ---- 0) Weekly availability check ----
  const daySchedule = availability?.weeklySchedule?.[dayOfWeek];

  if (!daySchedule || daySchedule.isAvailable !== true) {
    return sendResult(
      res,
      false,
      "Astrologer is off on this day",
      "not_available_day",
    );
  }

  // Us din ke time ranges (sirf availability model ke slots)
  const dayRanges = (daySchedule.slots || []).filter(
    (r) => r.startTime && r.endTime,
  );

  if (dayRanges.length === 0) {
    return sendResult(
      res,
      false,
      "Astrologer has not set working hours for this day",
      "not_available_day",
    );
  }

  const mergedRanges = mergeRanges(dayRanges);
  const reqStart = toMinutes(startTime);
  const reqEnd = toMinutes(endTime);

  // Requested time poora kisi availability range ke andar hona chahiye
  const withinAvailability = mergedRanges.some(
    (r) => reqStart >= r.start && reqEnd <= r.end,
  );

  if (!withinAvailability) {
    return sendResult(
      res,
      false,
      "Requested time is outside astrologer's availability",
      "outside_availability",
    );
  }

  // ---- 1) Leave check ----
  // Jab endDate na ho, to sirf startDate wale din hi leave maano
  const activeLeaves = leaves.filter((l) => {
    if (l.endDate) return true;
    return l.startDate >= dayStart && l.startDate <= dayEnd;
  });

  const fullDayLeave = activeLeaves.some((l) => !l.startTime && !l.endTime);
  if (fullDayLeave) {
    return sendResult(res, false, "Astrologer is on leave on this day", "on_leave");
  }

  const partialLeave = activeLeaves.some(
    (l) =>
      l.startTime &&
      l.endTime &&
      timesOverlap(startTime, endTime, l.startTime, l.endTime, date),
  );
  if (partialLeave) {
    return sendResult(res, false, "Astrologer is on leave in this time", "on_leave");
  }

  // ---- 2) Unavailability check ----
  const unavailable = unavailabilities.some(
    (u) =>
      u.startTime &&
      u.endTime &&
      timesOverlap(startTime, endTime, u.startTime, u.endTime, date),
  );
  if (unavailable) {
    return sendResult(
      res,
      false,
      "Astrologer is unavailable in this time",
      "unavailable",
    );
  }

  // ---- 3) Pooja check (sirf success wali booking) ----
  const poojaBusy = poojaBookings.some((p) =>
    timesOverlap(startTime, endTime, p.startTime, p.endTime, date),
  );
  if (poojaBusy) {
    return sendResult(
      res,
      false,
      "Astrologer already has a pooja in this time",
      "pooja_booked",
    );
  }

  // ---- 4) Consultation check ----
  const consultBusy = consultBookings.some((c) =>
    timesOverlap(
      startTime,
      endTime,
      c.consultationStartTime,
      c.consultationEndTime,
      date,
    ),
  );
  if (consultBusy) {
    return sendResult(
      res,
      false,
      "Astrologer already has a consultation in this time",
      "consultation_booked",
    );
  }

  return sendResult(res, true, "Astrologer is available");
});


// exports.checkAstrologerAvailability = catchAsync(async (req, res, next) => {
//   const astrologer = req.user._id;
//   const { date, pooja: poojaId } = req.query;

//   // ─── Validation ───
//   if (!date) {
//     return next(new AppError("date is required", 400));
//   }
//   if (!moment(date, "YYYY-MM-DD", true).isValid()) {
//     return next(new AppError("Invalid date format. Use YYYY-MM-DD", 400));
//   }
//   if (poojaId && !mongoose.Types.ObjectId.isValid(poojaId)) {
//     return next(new AppError("Invalid pooja id", 400));
//   }

//   // ─── Astrologer check ───
//   const astrologerObj = await Astrologer.findById(astrologer)
//     .select("_id isBlock isDeleted")
//     .lean();
//   if (!astrologerObj || astrologerObj.isDeleted) {
//     return next(new AppError("Astrologer not found", 404));
//   }
//   const isBlocked = astrologerObj.isBlock === true;

//   // ─── IST day range ───
//   const dayStart = moment
//     .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
//     .startOf("day")
//     .toDate();
//   const dayEnd = moment
//     .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
//     .endOf("day")
//     .toDate();
//   const nextDay = moment
//     .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
//     .add(1, "day")
//     .startOf("day")
//     .toDate();

//   const dayOfWeek = moment
//     .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
//     .format("dddd")
//     .toLowerCase();

//   // ─── Slot query ───
//   const slotQuery = {
//     astrologer,
//     status: true,
//     poojaDate: { $gte: dayStart, $lt: nextDay },
//   };
//   if (poojaId) slotQuery.pooja = poojaId;

//   // ─── Parallel fetch ───
//   const [availability, leaves, poojaBookings, consultBookings, slots] =
//     await Promise.all([
//       AstrologerAvailability.findOne({ astrologer }).lean(),

//       Leave.find({
//         astrologer,
//         startDate: { $lte: dayEnd },
//         $or: [
//           { endDate: { $gte: dayStart } },
//           { endDate: { $exists: false } },
//           { endDate: null },
//         ],
//       })
//         .select("startDate endDate startTime endTime")
//         .lean(),

//       // Busy pooja: sirf jab payment success ho aur pooja cancelled na ho
//       // pending / failed / refunded => astrologer free
//       PoojaTransaction.find({
//         astrologer,
//         poojaDate: { $gte: dayStart, $lt: nextDay },
//         status: "success",
//         poojaStatus: { $ne: "cancelled" },
//         startTime: { $exists: true, $nin: [null, ""] },
//         endTime: { $exists: true, $nin: [null, ""] },
//       })
//         .select("startTime endTime")
//         .lean(),

//       // "cancel" pe astrologer free maana jaayega
//       ConsultationBooking.find({
//         astrologer,
//         bookingDate: { $gte: dayStart, $lt: nextDay },
//         consultStatus: { $ne: "cancel" },
//       })
//         .select("consultationStartTime consultationEndTime")
//         .lean(),

//       AssignPoojaAstrologerSlot.find(slotQuery)
//         .populate("pooja", "name about poojaDuration")
//         .sort({ poojaStartTime: 1 })
//         .lean(),
//     ]);

//   // ─── Helpers ───
//   const toMinutes = (t) => {
//     if (!t || typeof t !== "string") return null;
//     const [h, m] = t.split(":").map(Number);
//     if (Number.isNaN(h) || Number.isNaN(m)) return null;
//     return h * 60 + m;
//   };

//   // Times "HH:mm" string me aate hain, minutes me convert karke compare
//   const isTimeOverlap = (startA, endA, startB, endB) => {
//     const aS = toMinutes(startA);
//     const aE = toMinutes(endA);
//     const bS = toMinutes(startB);
//     const bE = toMinutes(endB);
//     if (aS === null || aE === null || bS === null || bE === null) return false;
//     return aS < bE && aE > bS;
//   };

//   const mergeRanges = (ranges) => {
//     const sorted = ranges
//       .map((r) => ({
//         start: toMinutes(r.startTime),
//         end: toMinutes(r.endTime),
//       }))
//       .filter((r) => r.start !== null && r.end !== null && r.end > r.start)
//       .sort((a, b) => a.start - b.start);
//     const merged = [];
//     for (const r of sorted) {
//       if (!merged.length || r.start > merged[merged.length - 1].end) {
//         merged.push({ ...r });
//       } else {
//         merged[merged.length - 1].end = Math.max(
//           merged[merged.length - 1].end,
//           r.end,
//         );
//       }
//     }
//     return merged;
//   };

//   const lang = req.user?.preferredLanguage || "en";

//   // ─── Day availability (sirf availability model ke slots) ───
//   const daySchedule = availability?.weeklySchedule?.[dayOfWeek];
//   const isOffDay = !daySchedule || daySchedule.isAvailable !== true;

//   let mergedRanges = [];
//   if (!isOffDay) {
//     const dayRanges = (daySchedule.slots || []).filter(
//       (r) => r.startTime && r.endTime,
//     );
//     mergedRanges = mergeRanges(dayRanges);
//   }

//   // ─── Leave prep ───
//   const activeLeaves = leaves.filter((l) => {
//     if (l.endDate) return true;
//     return l.startDate >= dayStart && l.startDate <= dayEnd;
//   });
//   const fullDayLeave = activeLeaves.some((l) => !l.startTime && !l.endTime);

//   // ─── Compute per slot ───
//   const data = slots.map((slot) => {
//     // ✅ Localize populated pooja
//     const poojaName = slot.pooja
//       ? getLocalizedValue(slot.pooja.name, lang) || ""
//       : "";
//     const poojaAbout = slot.pooja
//       ? getLocalizedValue(slot.pooja.about, lang) || ""
//       : "";

//     const slotStartMin = toMinutes(slot.poojaStartTime);
//     const slotEndMin = toMinutes(slot.poojaEndTime);

//     // Din off ho ya slots set na hon to mergedRanges khaali rahegi => false
//     const withinAvailability =
//       !isOffDay &&
//       slotStartMin !== null &&
//       slotEndMin !== null &&
//       mergedRanges.some((r) => slotStartMin >= r.start && slotEndMin <= r.end);

//     const partialLeave =
//       !fullDayLeave &&
//       activeLeaves.some(
//         (l) =>
//           l.startTime &&
//           l.endTime &&
//           isTimeOverlap(
//             slot.poojaStartTime,
//             slot.poojaEndTime,
//             l.startTime,
//             l.endTime,
//           ),
//       );

//     const isBookedByPooja = poojaBookings.some((p) =>
//       isTimeOverlap(
//         slot.poojaStartTime,
//         slot.poojaEndTime,
//         p.startTime,
//         p.endTime,
//       ),
//     );

//     const isBookedByConsultation = consultBookings.some((c) =>
//       isTimeOverlap(
//         slot.poojaStartTime,
//         slot.poojaEndTime,
//         c.consultationStartTime,
//         c.consultationEndTime,
//       ),
//     );

//     let isBooked = false;
//     let bookedReason = "";

//     if (isBlocked) {
//       isBooked = true;
//       bookedReason = "blocked";
//     } else if (isOffDay) {
//       isBooked = true;
//       bookedReason = "not_available_day";
//     } else if (!withinAvailability) {
//       isBooked = true;
//       bookedReason = "outside_availability";
//     } else if (fullDayLeave) {
//       isBooked = true;
//       bookedReason = "on_leave";
//     } else if (partialLeave) {
//       isBooked = true;
//       bookedReason = "on_leave";
//     } else if (isBookedByPooja) {
//       isBooked = true;
//       bookedReason = "pooja_booked";
//     } else if (isBookedByConsultation) {
//       isBooked = true;
//       bookedReason = "consultation_booked";
//     }

//     return {
//       _id: slot._id,
//       pooja: slot.pooja
//         ? { ...slot.pooja, name: poojaName, about: poojaAbout }
//         : null,
//       astrologer: slot.astrologer,
//       poojaDate: moment
//         .tz(slot.poojaDate, "Asia/Kolkata")
//         .format("YYYY-MM-DD"),
//       poojaStartTime: slot.poojaStartTime,
//       poojaEndTime: slot.poojaEndTime,
//       muhuratName: getLocalizedValue(slot.muhuratName, lang) || "",
//       status: slot.status,
//       createdAt: slot.createdAt,
//       isBooked,
//       bookedReason,
//     };
//   });

//   res.status(200).json({
//     status: true,
//     totalResult: data.length,
//     message: "Astrologer slots fetched successfully",
//     date,
//     data,
//   });
// });


exports.updatePoojaSchedule = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { poojaDate, poojaTransaction, startTime, endTime } = req.body;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return next(new AppError("Invalid pooja transaction id", 400));
  }

  // ✅ startTime aur endTime dono hone chahiye ya dono na hon
  const hasStart = startTime !== undefined;
  const hasEnd = endTime !== undefined;

  if (hasStart !== hasEnd) {
    return next(
      new AppError("startTime and endTime must be provided together", 400),
    );
  }

  const updateObj = {};

  if (poojaDate !== undefined) {
    if (!moment(poojaDate, "YYYY-MM-DD", true).isValid()) {
      return next(new AppError("Invalid poojaDate. Use YYYY-MM-DD", 400));
    }
    updateObj.poojaDate = moment
      .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
      .startOf("day")
      .toDate();
  }

  if (hasStart && hasEnd) {
    if (!moment(startTime, "HH:mm", true).isValid()) {
      return next(new AppError("Invalid startTime. Use HH:mm", 400));
    }
    if (!moment(endTime, "HH:mm", true).isValid()) {
      return next(new AppError("Invalid endTime. Use HH:mm", 400));
    }
    updateObj.startTime = startTime;
    updateObj.endTime = endTime;
  }

  if (Object.keys(updateObj).length === 0) {
    return next(
      new AppError(
        "At least one of poojaDate, startTime, endTime is required",
        400,
      ),
    );
  }

  updateObj.updatedAt = new Date();

  const updated = await PoojaTransaction.findByIdAndUpdate(
    id,
    { $set: updateObj },
    { new: true, runValidators: true },
  );

  if (!updated) {
    return next(new AppError("Pooja transaction not found", 404));
  }

  // Create astrologer support message after successful update
  const formattedDate = moment(updated.poojaDate)
    .tz("Asia/Kolkata")
    .format("DD MMM YYYY");

  const message = `Your pooja schedule has been updated by the astrologer.

Date: ${formattedDate}
Time: ${updated.startTime || "Not specified"} - ${updated.endTime || "Not specified"}`;

  await PoojaSupportMessage.create({
    user: updated.user,
    astrologer: updated.astrologer,
    poojaTransaction: poojaTransaction,
    sentBy: "astrologer",
    message,
  });

  return res.status(200).json({
    status: true,
    message: "Pooja schedule updated successfully",
    data: updated,
  });
});