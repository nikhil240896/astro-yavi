// const PoojaSchedule = require("../../../models/poojaSchedule");
// const AppError = require("../../../utils/AppError");
// const catchAsync = require("../../../utils/catchAsync");
// const pagination = require("../../../utils/pagination");
// const moment = require("moment-timezone");

// exports.getAllPoojaSchedulesByPooja = catchAsync(async (req, res, next) => {
//   const {
//     status,
//     page: currentPage,
//     limit: currentLimit,
//     startDate,
//     endDate,
//   } = req.query;

//   const { poojaId } = req.params;

//   if (!poojaId) {
//     return next(new AppError("Pooja ID is required", 400));
//   }

//   let query = { pooja: poojaId };

//   if (status !== undefined) {
//     query.status = status === "true" || status === true;
//   }

//   // ✅ Only this line changed — start of today instead of current time
//   const nowIST = moment().tz("Asia/Kolkata").startOf("day").toDate();
//   query.poojaDate = { $gte: nowIST };

//   if (startDate || endDate) {
//     if (startDate) query.poojaDate.$gte = new Date(startDate);
//     if (endDate) {
//       const end = new Date(endDate);
//       end.setHours(23, 59, 59, 999);
//       query.poojaDate.$lte = end;
//     }
//   }

//   const { limit, skip, totalResult, totalPage } = await pagination(
//     currentPage,
//     currentLimit,
//     PoojaSchedule,
//     null,
//     query,
//   );

//   const schedules = await PoojaSchedule.find(query)
//     .populate("pooja", "name title")
//     .sort({ poojaDate: 1, poojaTime: 1 })
//     .skip(skip)
//     .limit(limit);

//   // ✅ Group same-date schedules together
//   const grouped = [];
//   const dateMap = {};

//   for (const schedule of schedules) {
//     const dateKey = schedule.poojaDate.toISOString().split("T")[0]; // "2026-08-16"

//     if (dateMap[dateKey] !== undefined) {
//       // Already exists — just push the time
//       grouped[dateMap[dateKey]].times.push({
//         _id: schedule._id,
//         poojaTime: schedule.poojaTime,
//       });
//     } else {
//       // First entry for this date
//       dateMap[dateKey] = grouped.length;
//       grouped.push({
//         pooja: schedule.pooja,
//         poojaDate: schedule.poojaDate,
//         status: schedule.status,
//         times: [
//           {
//             _id: schedule._id,
//             poojaTime: schedule.poojaTime,
//           },
//         ],
//       });
//     }
//   }

//   res.status(200).json({
//     status: true,
//     message: "Upcoming Pooja Schedules fetched successfully",
//     totalResult,
//     totalPage,
//     currentPage: Number(currentPage) || 1,
//     limit: Number(limit),
//     data: grouped,
//   });
// });

const Pooja = require("../../../models/pooja");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const moment = require("moment-timezone");

/**
 * GET /pooja/:poojaId/slots
 * Query:
 *   date      — YYYY-MM-DD (default: today IST)
 *   startTime — HH:mm (default 06:00)
 *   endTime   — HH:mm (default 21:00)
 *
 * Slots = every poojaDuration minutes in [startTime, endTime)
 * Agar date = today → sirf current time ke baad ke slots
 * Already booked times (success + booked/ongoing) mark isBooked
 */
exports.getAllPoojaSchedulesByPooja = catchAsync(async (req, res, next) => {
  const { poojaId } = req.params;
  const {
    date,
    startTime = "06:00",
    endTime = "21:00",
  } = req.query;

  const pooja = await Pooja.findById(poojaId).select("name status poojaDuration").lean();
  if (!pooja) return next(new AppError("Pooja not found", 404));
  if (pooja.status === false) {
    return next(new AppError("Pooja is not active", 400));
  }

  const durationMin = parseInt(pooja.poojaDuration, 10);
  if (!durationMin || durationMin <= 0) {
    return next(
      new AppError(
        "Pooja duration is not configured. Please set poojaDuration (minutes).",
        400,
      ),
    );
  }

  const TZ = "Asia/Kolkata";
  const selectedDate = date
    ? moment.tz(date, "YYYY-MM-DD", TZ)
    : moment.tz(TZ);

  if (!selectedDate.isValid()) {
    return next(new AppError("Invalid date. Use YYYY-MM-DD", 400));
  }

  const today = moment.tz(TZ).startOf("day");
  if (selectedDate.clone().startOf("day").isBefore(today)) {
    return res.status(200).json({
      status: true,
      message: "No slots for past dates",
      totalResult: 0,
      totalPage: 0,
      currentPage: 1,
      limit: 0,
      data: [],
    });
  }

  const [sh, sm] = String(startTime).split(":").map(Number);
  const [eh, em] = String(endTime).split(":").map(Number);

  let cursor = selectedDate
    .clone()
    .hour(sh || 0)
    .minute(sm || 0)
    .second(0)
    .millisecond(0);

  const windowEnd = selectedDate
    .clone()
    .hour(eh || 21)
    .minute(em || 0)
    .second(0)
    .millisecond(0);

  const now = moment.tz(TZ);
  const isToday = selectedDate.isSame(now, "day");

  const times = [];

  while (cursor.clone().add(durationMin, "minutes").isSameOrBefore(windowEnd)) {
    const slotStart = cursor.clone();

    // Today → only upcoming
    if (!(isToday && slotStart.isSameOrBefore(now))) {
      times.push({
        _id: pooja._id, // pooja id as requested
        poojaTime: slotStart.format("HH:mm"),
      });
    }

    cursor.add(durationMin, "minutes");
  }

  // Same shape as old schedule response
  const data =
    times.length > 0
      ? [
          {
            pooja: {
              _id: pooja._id,
              name: pooja.name, // Map / object as stored
            },
            poojaDate: selectedDate.clone().startOf("day").toDate(),
            poojaDateIST: selectedDate.clone().startOf("day").format("YYYY-MM-DD"),
            status: true,
            times,
          },
        ]
      : [];

  res.status(200).json({
    status: true,
    message: "Upcoming Pooja Schedules fetched successfully",
    totalResult: data.length,
    totalPage: 1,
    currentPage: 1,
    limit: data.length,
    data,
  });
});

function normalizeTime(t) {
  if (!t) return "";
  // "9:00" → "09:00", "09:00:00" → "09:00"
  const parts = String(t).trim().split(":");
  if (parts.length < 2) return "";
  const h = String(parseInt(parts[0], 10)).padStart(2, "0");
  const m = String(parseInt(parts[1], 10)).padStart(2, "0");
  return `${h}:${m}`;
}
