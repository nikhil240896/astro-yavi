// const moment = require("moment-timezone");
// const AppError = require("../../../utils/AppError");
// const catchAsync = require("../../../utils/catchAsync");
// const getLocalizedValue = require("../../../utils/getLocalizedValue");
// const Astrologer = require("../../../models/asteroLogerSchema");
// const Pooja = require("../../../models/pooja");
// const Leave = require("../../../models/leave");
// const AstrologerAvailability = require("../../../models/astrologerAvailability");
// const PoojaTransaction = require("../../../models/poojaTransaction");
// const ShubhMuhurat = require("../../../models/shubhMuhurat");

// // ---- Helper: Check if two time ranges overlap ----
// function timesOverlap(slotStart, slotEnd, bookStart, bookEnd, date) {
//   const sStart = moment(`${date} ${slotStart}`, "YYYY-MM-DD HH:mm").tz(
//     "Asia/Kolkata",
//   );
//   const sEnd = moment(`${date} ${slotEnd}`, "YYYY-MM-DD HH:mm").tz(
//     "Asia/Kolkata",
//   );
//   const bStart = moment(`${date} ${bookStart}`, "YYYY-MM-DD HH:mm").tz(
//     "Asia/Kolkata",
//   );
//   const bEnd = moment(`${date} ${bookEnd}`, "YYYY-MM-DD HH:mm").tz(
//     "Asia/Kolkata",
//   );
//   return bStart.isBefore(sEnd) && bEnd.isAfter(sStart);
// }

// // ====================== GET POOJA SLOTS ======================
// exports.getPoojaSlots = catchAsync(async (req, res, next) => {
//   const { pooja, date } = req.query;

//   const astrologer = req.query?.astrologer || req.user._id;
//   const userLang = req.user?.preferredLanguage || "en";

//   if (!astrologer || !pooja || !date) {
//     return next(
//       new AppError("Astrologer ID, Pooja ID and date are required", 400),
//     );
//   }

//   if (!moment(date, "YYYY-MM-DD", true).isValid()) {
//     return next(new AppError("Invalid date format. Use YYYY-MM-DD", 400));
//   }

//   // ---- Fetch Astrologer ----
//   const astrologerObj = await Astrologer.findById(astrologer);
//   if (!astrologerObj) {
//     return next(new AppError("Astrologer not found", 404));
//   }

//   // ---- Fetch Pooja (sirf response ke liye, duration ka koi role nahi) ----
//   const poojaObj = await Pooja.findById(pooja);
//   if (!poojaObj) {
//     return next(new AppError("Pooja not found", 404));
//   }

//   const isGroupPooja = poojaObj.isGroupPooja === true;

//   // ─────────────────────────────────────────────────────────────
//   // LEAVE CHECK
//   // ─────────────────────────────────────────────────────────────
//   const dayStart = moment
//     .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
//     .startOf("day")
//     .toDate();
//   const dayEnd = moment
//     .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
//     .endOf("day")
//     .toDate();

//   const leaves = await Leave.find({
//     astrologer,
//     startDate: { $lte: dayEnd },
//     endDate: { $gte: dayStart },
//   });

//   // Full-day leave
//   const fullDayLeave = leaves.find((l) => !l.startTime && !l.endTime);
//   if (fullDayLeave) {
//     return res.json({
//       status: true,
//       slots: [],
//       message: "Astrologer is on leave on this day",
//       onLeave: true,
//       leaveType: "fullDay",
//     });
//   }

//   // Partial leaves
//   const partialLeaves = leaves.filter((l) => l.startTime && l.endTime);

//   // ---- Fetch Availability ----
//   const availability = await AstrologerAvailability.findOne({
//     astrologer,
//   }).lean();

//   const dayOfWeek = moment
//     .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
//     .format("dddd")
//     .toLowerCase();

//   const daySchedule = availability?.weeklySchedule?.[dayOfWeek];

//   if (!daySchedule || daySchedule.isAvailable !== true) {
//     return res.json({
//       status: true,
//       slots: [],
//       message: "Astrologer is off on this day",
//     });
//   }

//   // ─────────────────────────────────────────────────────────────
//   // BUILD TIME RANGES FROM AVAILABILITY SLOTS
//   // Har range apna slotDuration + bufferTime le kar aayegi
//   // ─────────────────────────────────────────────────────────────
//   let timeRanges = [];
//   if (daySchedule.slots && daySchedule.slots.length > 0) {
//     timeRanges = daySchedule.slots
//       .filter((r) => r.startTime && r.endTime)
//       .map((r) => ({
//         startTime: r.startTime,
//         endTime: r.endTime,
//         slotDuration: Number(r.slotDuration) > 0 ? Number(r.slotDuration) : 30,
//         bufferTime: Number(r.bufferTime) >= 0 ? Number(r.bufferTime) : 0,
//       }));
//   } else {
//     // fallback (purana data jisme slots nahi hai)
//     const startTime = astrologerObj.availabilityStartTime || "00:00";
//     const endTime = astrologerObj.availabilityEndTime || "23:59";
//     timeRanges = [
//       {
//         startTime,
//         endTime,
//         slotDuration: 30,
//         bufferTime: 0,
//       },
//     ];
//   }

//   if (timeRanges.length === 0) {
//     return res.json({
//       status: true,
//       slots: [],
//       message: "No valid time range configured",
//     });
//   }

//   // ─────────────────────────────────────────────────────────────
//   // FETCH EXISTING BOOKINGS (only active statuses)
//   // ─────────────────────────────────────────────────────────────
//   const activeStatuses = [
//     "booked",
//     "accepted",
//     "pending_admin_reject",
//     "pending_user_action",
//     "confirmed",
//     "ongoing",
//   ];

//   const existingBookings = await PoojaTransaction.find({
//     astrologer,
//     poojaDate: {
//       $gte: dayStart,
//       $lte: dayEnd,
//     },
//     poojaStatus: { $in: activeStatuses },
//     startTime: { $exists: true, $ne: null },
//     endTime: { $exists: true, $ne: null },
//   }).select("startTime endTime pooja");

//   // ─────────────────────────────────────────────────────────────
//   // FETCH SHUBH MUHURAT for this Pooja + Date
//   // ─────────────────────────────────────────────────────────────
//   const shubhMuhuratDoc = await ShubhMuhurat.findOne({
//     pooja,
//     date: {
//       $gte: dayStart,
//       $lte: dayEnd,
//     },
//     isDeleted: false,
//   }).lean();

//   const shubhSlots = shubhMuhuratDoc?.slots || [];

//   const resolveLocalized = (value, lang = "en") => {
//     if (!value) return "";
//     if (typeof value === "string") return value;
//     if (value instanceof Map) {
//       return value.get(lang) || value.get("en") || "";
//     }
//     if (typeof value === "object") {
//       return value[lang] || value.en || value.hi || "";
//     }
//     return "";
//   };

//   const shubhMuhuratName = shubhMuhuratDoc
//     ? resolveLocalized(shubhMuhuratDoc.name, userLang)
//     : "";

//   // ─────────────────────────────────────────────────────────────
//   // GENERATE SLOTS
//   // Slot size = availability.slotDuration
//   // Next slot start = previous slot end + bufferTime
//   // Pooja duration ka koi role nahi
//   // ─────────────────────────────────────────────────────────────
//   const nowIST = moment().tz("Asia/Kolkata");
//   const isToday = moment
//     .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
//     .isSame(nowIST, "day");

//   let slots = [];

//   for (const range of timeRanges) {
//     const { startTime, endTime, slotDuration, bufferTime } = range;

//     let current = moment.tz(
//       `${date} ${startTime}`,
//       "YYYY-MM-DD HH:mm",
//       "Asia/Kolkata",
//     );
//     const finalEnd = moment.tz(
//       `${date} ${endTime}`,
//       "YYYY-MM-DD HH:mm",
//       "Asia/Kolkata",
//     );

//     if (
//       !current.isValid() ||
//       !finalEnd.isValid() ||
//       current.isSameOrAfter(finalEnd)
//     ) {
//       continue;
//     }

//     // Generate slots of size slotDuration, step = slotDuration + bufferTime
//     while (
//       current.clone().add(slotDuration, "minutes").isSameOrBefore(finalEnd)
//     ) {
//       const slotStart = current.format("HH:mm");
//       const slotEnd = current
//         .clone()
//         .add(slotDuration, "minutes")
//         .format("HH:mm");

//       const slotStartMoment = moment.tz(
//         `${date} ${slotStart}`,
//         "YYYY-MM-DD HH:mm",
//         "Asia/Kolkata",
//       );

//       // Skip past slots if today
//       if (isToday && slotStartMoment.isBefore(nowIST)) {
//         current.add(slotDuration + bufferTime, "minutes");
//         continue;
//       }

//       // Partial leave → hide overlapping slots
//       const isOnLeave = partialLeaves.some((leave) =>
//         timesOverlap(slotStart, slotEnd, leave.startTime, leave.endTime, date),
//       );

//       if (isOnLeave) {
//         current.add(slotDuration + bufferTime, "minutes");
//         continue;
//       }

//       // ─── Booking Check ───
//       let isBooked = false;

//       if (!isGroupPooja) {
//         isBooked = existingBookings.some((booking) =>
//           timesOverlap(
//             slotStart,
//             slotEnd,
//             booking.startTime,
//             booking.endTime,
//             date,
//           ),
//         );
//       }

//       // ─── Shubh Muhurat Check ───
//       const isShubhMuhurat = shubhSlots.some((shubh) =>
//         timesOverlap(slotStart, slotEnd, shubh.startTime, shubh.endTime, date),
//       );

//       slots.push({
//         start: slotStart,
//         end: slotEnd,
//         slotDuration,
//         bufferTime,
//         isBooked,
//         isShubhMuhurat,
//         shubhMuhuratName: isShubhMuhurat ? shubhMuhuratName : "",
//       });

//       current.add(slotDuration + bufferTime, "minutes");
//     }
//   }

//   slots.sort((a, b) => a.start.localeCompare(b.start));

//   const message = slots.length === 0 ? "No slots available" : "";

//   res.json({
//     status: true,
//     astrologer: {
//       _id: astrologerObj._id,
//       name: getLocalizedValue(astrologerObj.name, userLang) || "",
//       displayName: getLocalizedValue(astrologerObj.displayName, userLang) || "",
//     },
//     pooja: {
//       _id: poojaObj._id,
//       name: getLocalizedValue(poojaObj.name, userLang) || "",
//       isOnlinePooja: poojaObj.isOnlinePooja,
//       isOfflinePooja: poojaObj.isOfflinePooja,
//       isGroupPooja: isGroupPooja,
//       basePriceOnline: poojaObj.basePriceOnline,
//       basePriceOffline: poojaObj.basePriceOffline,
//       gstPercentage: poojaObj.gstPercentage,
//     },
//     slots,
//     onLeave: partialLeaves.length > 0,
//     leaveType: partialLeaves.length > 0 ? "partial" : null,
//     message,
//   });
// });

const moment = require("moment-timezone");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const Astrologer = require("../../../models/asteroLogerSchema");
const Pooja = require("../../../models/pooja");
const Leave = require("../../../models/leave");
const AstrologerAvailability = require("../../../models/astrologerAvailability");
const PoojaTransaction = require("../../../models/poojaTransaction");
const ShubhMuhurat = require("../../../models/shubhMuhurat");
// ⚠️ Path apne project ke hisaab se check kar lena
const ConsultationBooking = require("../../../models/consultationBooking");

// ---- Helper: Check if two time ranges overlap ----
function timesOverlap(slotStart, slotEnd, bookStart, bookEnd, date) {
  const sStart = moment(`${date} ${slotStart}`, "YYYY-MM-DD HH:mm").tz(
    "Asia/Kolkata",
  );
  const sEnd = moment(`${date} ${slotEnd}`, "YYYY-MM-DD HH:mm").tz(
    "Asia/Kolkata",
  );
  const bStart = moment(`${date} ${bookStart}`, "YYYY-MM-DD HH:mm").tz(
    "Asia/Kolkata",
  );
  const bEnd = moment(`${date} ${bookEnd}`, "YYYY-MM-DD HH:mm").tz(
    "Asia/Kolkata",
  );
  return bStart.isBefore(sEnd) && bEnd.isAfter(sStart);
}

// ====================== GET POOJA SLOTS ======================
exports.getPoojaSlots = catchAsync(async (req, res, next) => {
  const { pooja, date } = req.query;

  const astrologer = req.query?.astrologer || req.user._id;
  const userLang = req.user?.preferredLanguage || "en";

  if (!astrologer || !pooja || !date) {
    return next(
      new AppError("Astrologer ID, Pooja ID and date are required", 400),
    );
  }

  if (!moment(date, "YYYY-MM-DD", true).isValid()) {
    return next(new AppError("Invalid date format. Use YYYY-MM-DD", 400));
  }

  // ---- Fetch Astrologer ----
  const astrologerObj = await Astrologer.findById(astrologer);
  if (!astrologerObj) {
    return next(new AppError("Astrologer not found", 404));
  }

  // ---- Fetch Pooja (sirf response ke liye, duration ka koi role nahi) ----
  const poojaObj = await Pooja.findById(pooja);
  if (!poojaObj) {
    return next(new AppError("Pooja not found", 404));
  }

  const isGroupPooja = poojaObj.isGroupPooja === true;

  // ─────────────────────────────────────────────────────────────
  // LEAVE CHECK
  // ─────────────────────────────────────────────────────────────
  const dayStart = moment
    .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
    .startOf("day")
    .toDate();
  const dayEnd = moment
    .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
    .endOf("day")
    .toDate();

  const leaves = await Leave.find({
    astrologer,
    startDate: { $lte: dayEnd },
    endDate: { $gte: dayStart },
  });

  // Full-day leave
  const fullDayLeave = leaves.find((l) => !l.startTime && !l.endTime);
  if (fullDayLeave) {
    return res.json({
      status: true,
      slots: [],
      message: "Astrologer is on leave on this day",
      onLeave: true,
      leaveType: "fullDay",
    });
  }

  // Partial leaves
  const partialLeaves = leaves.filter((l) => l.startTime && l.endTime);

  // ---- Fetch Availability ----
  const availability = await AstrologerAvailability.findOne({
    astrologer,
  }).lean();

  const dayOfWeek = moment
    .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
    .format("dddd")
    .toLowerCase();

  const daySchedule = availability?.weeklySchedule?.[dayOfWeek];

  if (!daySchedule || daySchedule.isAvailable !== true) {
    return res.json({
      status: true,
      slots: [],
      message: "Astrologer is off on this day",
    });
  }

  // ─────────────────────────────────────────────────────────────
  // BUILD TIME RANGES FROM AVAILABILITY SLOTS
  // Har range apna slotDuration + bufferTime le kar aayegi
  // ─────────────────────────────────────────────────────────────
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
    // fallback (purana data jisme slots nahi hai)
    const startTime = astrologerObj.availabilityStartTime || "00:00";
    const endTime = astrologerObj.availabilityEndTime || "23:59";
    timeRanges = [
      {
        startTime,
        endTime,
        slotDuration: 30,
        bufferTime: 0,
      },
    ];
  }

  if (timeRanges.length === 0) {
    return res.json({
      status: true,
      slots: [],
      message: "No valid time range configured",
    });
  }

  // ─────────────────────────────────────────────────────────────
  // FETCH EXISTING BOOKINGS
  //  1) PoojaTransaction:
  //     - poojaStatus active statuses me ho (purana logic)
  //     - AND payment status "pending" / "failed" na ho (naya logic:
  //       pending/failed pe astrologer free maana jaayega)
  //  2) ConsultationBooking:
  //     - consultStatus "cancel" na ho (cancel pe astrologer free)
  // ─────────────────────────────────────────────────────────────
  const activeStatuses = [
    "booked",
    "accepted",
    "pending_admin_reject",
    "pending_user_action",
    "confirmed",
    "ongoing",
  ];

  const [existingBookings, consultBookingsRaw] = await Promise.all([
    PoojaTransaction.find({
      astrologer,
      poojaDate: {
        $gte: dayStart,
        $lte: dayEnd,
      },
      poojaStatus: { $in: activeStatuses },
      status: { $nin: ["pending", "failed"] },
      startTime: { $exists: true, $nin: [null, ""] },
      endTime: { $exists: true, $nin: [null, ""] },
    })
      .select("startTime endTime pooja")
      .lean(),

    ConsultationBooking.find({
      astrologer,
      bookingDate: {
        $gte: dayStart,
        $lte: dayEnd,
      },
      consultStatus: { $ne: "cancel" },
    })
      .select("consultationStartTime consultationEndTime")
      .lean(),
  ]);

  // Default "00:00"-"00:00" (ya empty) wali entries ignore karo
  const consultBookings = consultBookingsRaw.filter(
    (c) =>
      c.consultationStartTime &&
      c.consultationEndTime &&
      c.consultationStartTime !== c.consultationEndTime,
  );

  // ─────────────────────────────────────────────────────────────
  // FETCH SHUBH MUHURAT for this Pooja + Date
  // ─────────────────────────────────────────────────────────────
  const shubhMuhuratDoc = await ShubhMuhurat.findOne({
    pooja,
    date: {
      $gte: dayStart,
      $lte: dayEnd,
    },
    isDeleted: false,
  }).lean();

  const shubhSlots = shubhMuhuratDoc?.slots || [];

  const resolveLocalized = (value, lang = "en") => {
    if (!value) return "";
    if (typeof value === "string") return value;
    if (value instanceof Map) {
      return value.get(lang) || value.get("en") || "";
    }
    if (typeof value === "object") {
      return value[lang] || value.en || value.hi || "";
    }
    return "";
  };

  const shubhMuhuratName = shubhMuhuratDoc
    ? resolveLocalized(shubhMuhuratDoc.name, userLang)
    : "";

  // ─────────────────────────────────────────────────────────────
  // GENERATE SLOTS
  // Slot size = availability.slotDuration
  // Next slot start = previous slot end + bufferTime
  // ─────────────────────────────────────────────────────────────
  const nowIST = moment().tz("Asia/Kolkata");
  const isToday = moment
    .tz(date, "YYYY-MM-DD", "Asia/Kolkata")
    .isSame(nowIST, "day");

  let slots = [];

  for (const range of timeRanges) {
    const { startTime, endTime, slotDuration, bufferTime } = range;

    let current = moment.tz(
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

    // Generate slots of size slotDuration, step = slotDuration + bufferTime
    while (
      current.clone().add(slotDuration, "minutes").isSameOrBefore(finalEnd)
    ) {
      const slotStart = current.format("HH:mm");
      const slotEnd = current
        .clone()
        .add(slotDuration, "minutes")
        .format("HH:mm");

      const slotStartMoment = moment.tz(
        `${date} ${slotStart}`,
        "YYYY-MM-DD HH:mm",
        "Asia/Kolkata",
      );

      // Skip past slots if today
      if (isToday && slotStartMoment.isBefore(nowIST)) {
        current.add(slotDuration + bufferTime, "minutes");
        continue;
      }

      // Partial leave → hide overlapping slots
      const isOnLeave = partialLeaves.some((leave) =>
        timesOverlap(slotStart, slotEnd, leave.startTime, leave.endTime, date),
      );

      if (isOnLeave) {
        current.add(slotDuration + bufferTime, "minutes");
        continue;
      }

      // ─── Booking Check ───
      let isBooked = false;
      let bookedType = null; // "pooja" | "consultation" | null

      // 1) Pooja transaction check (group pooja me skip, purane logic jaisa)
      if (!isGroupPooja) {
        const poojaBusy = existingBookings.some((booking) =>
          timesOverlap(
            slotStart,
            slotEnd,
            booking.startTime,
            booking.endTime,
            date,
          ),
        );
        if (poojaBusy) {
          isBooked = true;
          bookedType = "pooja";
        }
      }

      // 2) Consultation check (group pooja ho ya na ho, astrologer busy hi hai)
      if (!isBooked) {
        const consultBusy = consultBookings.some((c) =>
          timesOverlap(
            slotStart,
            slotEnd,
            c.consultationStartTime,
            c.consultationEndTime,
            date,
          ),
        );
        if (consultBusy) {
          isBooked = true;
          bookedType = "consultation";
        }
      }

      // ─── Shubh Muhurat Check ───
      const isShubhMuhurat = shubhSlots.some((shubh) =>
        timesOverlap(slotStart, slotEnd, shubh.startTime, shubh.endTime, date),
      );

      slots.push({
        start: slotStart,
        end: slotEnd,
        slotDuration,
        bufferTime,
        isBooked,
        bookedType,
        isShubhMuhurat,
        shubhMuhuratName: isShubhMuhurat ? shubhMuhuratName : "",
      });

      current.add(slotDuration + bufferTime, "minutes");
    }
  }

  slots.sort((a, b) => a.start.localeCompare(b.start));

  const message = slots.length === 0 ? "No slots available" : "";

  res.json({
    status: true,
    astrologer: {
      _id: astrologerObj._id,
      name: getLocalizedValue(astrologerObj.name, userLang) || "",
      displayName: getLocalizedValue(astrologerObj.displayName, userLang) || "",
    },
    pooja: {
      _id: poojaObj._id,
      name: getLocalizedValue(poojaObj.name, userLang) || "",
      isOnlinePooja: poojaObj.isOnlinePooja,
      isOfflinePooja: poojaObj.isOfflinePooja,
      isGroupPooja: isGroupPooja,
      basePriceOnline: poojaObj.basePriceOnline,
      basePriceOffline: poojaObj.basePriceOffline,
      gstPercentage: poojaObj.gstPercentage,
    },
    slots,
    onLeave: partialLeaves.length > 0,
    leaveType: partialLeaves.length > 0 ? "partial" : null,
    message,
  });
});
