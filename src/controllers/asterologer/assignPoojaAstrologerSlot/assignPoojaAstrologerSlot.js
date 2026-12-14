const moment = require("moment-timezone");
const AssignPoojaAstrologerSlot = require("../../../models/assignPoojaAstrologerSlot");
const Pooja = require("../../../models/pooja");
const Astrologer = require("../../../models/asteroLogerSchema");
const AstrologerAvailability = require("../../../models/astrologerAvailability");
const AstrologerUnavailability = require("../../../models/astrologerUnavailability");
const Leave = require("../../../models/leave");
const ConsultationBooking = require("../../../models/consultationBooking");
const PoojaTransaction = require("../../../models/poojaTransaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

const normalizeHHmm = (timeStr) => {
  if (!timeStr || typeof timeStr !== "string") return null;
  const trimmed = timeStr.trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(trimmed);
  if (!match) return null;
  return `${match[1]}:${match[2]}`;
};

const calculateEndTimeHHmm = (startTimeHHmm, durationMinutes) => {
  const [hoursStr, minutesStr] = startTimeHHmm.split(":");
  const startTotalMinutes = Number(hoursStr) * 60 + Number(minutesStr);
  const duration = Number(durationMinutes);

  if (Number.isNaN(duration) || duration <= 0) {
    return null;
  }

  const endTotalMinutes =
    (((startTotalMinutes + duration) % 1440) + 1440) % 1440;
  const endHours = String(Math.floor(endTotalMinutes / 60)).padStart(2, "0");
  const endMinutes = String(endTotalMinutes % 60).padStart(2, "0");

  return `${endHours}:${endMinutes}`;
};

const buildMuhuratMap = (muhuratName, lang = "en", existingMap = null) => {
  const map = existingMap ? new Map(existingMap) : new Map();

  if (muhuratName instanceof Map) {
    for (const [k, v] of muhuratName.entries()) {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        map.set(k, String(v).trim());
      }
    }
    return map;
  }

  if (typeof muhuratName === "object" && muhuratName !== null) {
    for (const [k, v] of Object.entries(muhuratName)) {
      if (v !== undefined && v !== null && String(v).trim() !== "") {
        map.set(k, String(v).trim());
      }
    }
    return map;
  }

  if (typeof muhuratName === "string" && muhuratName.trim() !== "") {
    const trimmed = muhuratName.trim();
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "object" && parsed !== null) {
        for (const [k, v] of Object.entries(parsed)) {
          if (v !== undefined && v !== null && String(v).trim() !== "") {
            map.set(k, String(v).trim());
          }
        }
        return map;
      }
    } catch {
      // Plain string value for given lang
    }
    map.set(lang, trimmed);
  }

  return map;
};

const formatSlotResponse = (slotDoc, lang = "en") => {
  const obj = slotDoc.toObject();
  obj.muhuratName = getLocalizedValue(slotDoc.muhuratName, lang) || "";

  if (obj.pooja) {
    obj.pooja.name = getLocalizedValue(slotDoc.pooja.name, lang) || "";
    obj.pooja.shortDescription =
      getLocalizedValue(slotDoc.pooja.shortDescription, lang) || "";
  }

  if (obj.astrologer) {
    obj.astrologer.name =
      getLocalizedValue(slotDoc.astrologer.name, lang) || "";
    obj.astrologer.displayName =
      getLocalizedValue(slotDoc.astrologer.displayName, lang) || "";
  }

  return obj;
};

const timeToMinutes = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

const isOverlapping = (startA, endA, startB, endB) =>
  startA < endB && endA > startB;

// ─── 1. Create Slot ──────────────────────────────────────────────────────────
// exports.createAssignPoojaAstrologerSlot = catchAsync(async (req, res, next) => {
//   const {
//     pooja,
//     poojaDate,
//     poojaStartTime,
//     muhuratName,
//     status = true,
//     lang = "en",
//   } = req.body;

//   const astrologer = req.user._id;

//   // ─── Validation ───
//   if (!pooja) return next(new AppError("Pooja is required", 400));
//   if (!astrologer) return next(new AppError("Astrologer is required", 400));
//   if (!poojaDate) return next(new AppError("Pooja date is required", 400));

//   const startTimeHHmm = normalizeHHmm(poojaStartTime);
//   if (!startTimeHHmm) {
//     return next(
//       new AppError("Valid poojaStartTime is required in HH:mm format", 400),
//     );
//   }

//   const dateObj = new Date(poojaDate);
//   if (Number.isNaN(dateObj.getTime())) {
//     return next(new AppError("Invalid poojaDate format", 400));
//   }

//   // ─── Fetch pooja + astrologer ───
//   const [poojaDoc, astrologerDoc] = await Promise.all([
//     Pooja.findById(pooja),
//     Astrologer.findById(astrologer),
//   ]);

//   if (!poojaDoc) return next(new AppError("Pooja not found", 404));
//   if (!astrologerDoc) return next(new AppError("Astrologer not found", 404));

//   // ─── Compute end time ───
//   const durationMinutes = Number(poojaDoc.poojaDuration || 120);
//   const endTimeHHmm = calculateEndTimeHHmm(startTimeHHmm, durationMinutes);
//   if (!endTimeHHmm) {
//     return next(new AppError("Invalid poojaDuration on selected pooja", 400));
//   }

//   const newStart = timeToMinutes(startTimeHHmm);
//   const newEnd = newStart + durationMinutes;

//   // Slot midnight cross nahi karna chahiye (overlap check same-day based hai)
//   if (newEnd > 1440) {
//     return next(
//       new AppError(
//         "Slot cannot extend past midnight. Please choose an earlier start time.",
//         400,
//       ),
//     );
//   }

//   // ─── Muhurat validation ───
//   const muhuratMap = buildMuhuratMap(muhuratName, lang);
//   if (muhuratMap.size === 0) {
//     return next(new AppError("Muhurat name is required", 400));
//   }

//   // ─── Overlap check ───
//   const dayStart = moment
//     .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
//     .startOf("day")
//     .toDate();
//   const nextDay = moment
//     .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
//     .add(1, "day")
//     .startOf("day")
//     .toDate();

//   // Us astrologer ke us din ke saare slots
//   const sameDaySlots = await AssignPoojaAstrologerSlot.find({
//     astrologer,
//     poojaDate: { $gte: dayStart, $lt: nextDay },
//   })
//     .select("poojaStartTime poojaEndTime")
//     .lean();

//   const conflictingSlot = sameDaySlots.find((s) => {
//     const existingStart = timeToMinutes(s.poojaStartTime);
//     const existingEnd = timeToMinutes(s.poojaEndTime);
//     return isOverlapping(newStart, newEnd, existingStart, existingEnd);
//   });

//   if (conflictingSlot) {
//     return next(
//       new AppError(
//         `Slot overlaps with an existing slot (${conflictingSlot.poojaStartTime} - ${conflictingSlot.poojaEndTime}) on ${moment
//           .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
//           .format("YYYY-MM-DD")}. Please choose a different time.`,
//         409,
//       ),
//     );
//   }

//   // ─── Create slot ───
//   const slot = await AssignPoojaAstrologerSlot.create({
//     pooja,
//     astrologer,
//     poojaDate: dateObj,
//     poojaStartTime: startTimeHHmm,
//     poojaEndTime: endTimeHHmm,
//     muhuratName: muhuratMap,
//     status: status === true || String(status).toLowerCase() === "true",
//   });

//   const populated = await AssignPoojaAstrologerSlot.findById(slot._id)
//     .populate(
//       "pooja",
//       "name shortDescription image poojaDuration isGroupPooja groupPoojaDate",
//     )
//     .populate("astrologer", "name displayName profileImage");

//   res.status(201).json({
//     status: true,
//     message: "Pooja astrologer slot created successfully",
//     data: formatSlotResponse(populated, lang),
//     usedLanguage: lang,
//   });
// });

exports.createAssignPoojaAstrologerSlot = catchAsync(async (req, res, next) => {
  const {
    pooja,
    poojaDate,
    poojaStartTime,
    muhuratName,
    status = true,
    lang = "en",
  } = req.body;

  const astrologer = req.user._id;

  // ─── Validation ───
  if (!pooja) return next(new AppError("Pooja is required", 400));
  if (!astrologer) return next(new AppError("Astrologer is required", 400));
  if (!poojaDate) return next(new AppError("Pooja date is required", 400));

  const startTimeHHmm = normalizeHHmm(poojaStartTime);
  if (!startTimeHHmm) {
    return next(
      new AppError("Valid poojaStartTime is required in HH:mm format", 400),
    );
  }

  const dateObj = new Date(poojaDate);
  if (Number.isNaN(dateObj.getTime())) {
    return next(new AppError("Invalid poojaDate format", 400));
  }

  // ─── Fetch pooja + astrologer ───
  const [poojaDoc, astrologerDoc] = await Promise.all([
    Pooja.findById(pooja),
    Astrologer.findById(astrologer).select("_id isBlock isDeleted"),
  ]);

  if (!poojaDoc) return next(new AppError("Pooja not found", 404));
  if (!astrologerDoc || astrologerDoc.isDeleted) {
    return next(new AppError("Astrologer not found", 404));
  }
  if (astrologerDoc.isBlock) {
    return next(new AppError("Astrologer is blocked", 403));
  }

  // ─── Compute end time ───
  const durationMinutes = Number(poojaDoc.poojaDuration || 120);
  const endTimeHHmm = calculateEndTimeHHmm(startTimeHHmm, durationMinutes);
  if (!endTimeHHmm) {
    return next(new AppError("Invalid poojaDuration on selected pooja", 400));
  }

  const newStart = timeToMinutes(startTimeHHmm);
  const newEnd = newStart + durationMinutes;

  // Slot midnight cross nahi karna chahiye
  if (newEnd > 1440) {
    return next(
      new AppError(
        "Slot cannot extend past midnight. Please choose an earlier start time.",
        400,
      ),
    );
  }

  // ─── Muhurat validation ───
  const muhuratMap = buildMuhuratMap(muhuratName, lang);
  if (muhuratMap.size === 0) {
    return next(new AppError("Muhurat name is required", 400));
  }

  // ─── Day range (IST) ───
  const dayStart = moment
    .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
    .startOf("day")
    .toDate();
  const dayEnd = moment
    .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
    .endOf("day")
    .toDate();
  const nextDay = moment
    .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
    .add(1, "day")
    .startOf("day")
    .toDate();

  const dayOfWeek = moment
    .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
    .format("dddd")
    .toLowerCase();

  // ═══════════════════════════════════════════════════════════════════════════
  // ─── Availability + Leave + Unavailability + Pooja + Consultation fetch ───
  // ═══════════════════════════════════════════════════════════════════════════
  const [availability, leaves, unavailabilities, poojaBookings, consultBookings] =
    await Promise.all([
      AstrologerAvailability.findOne({ astrologer }).lean(),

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

      // Busy pooja: sirf success aur cancelled nahi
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

  // 0) Weekly availability check
  const daySchedule = availability?.weeklySchedule?.[dayOfWeek];
  if (!daySchedule || daySchedule.isAvailable !== true) {
    return next(
      new AppError(
        `Astrologer is not available on ${moment
          .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
          .format("YYYY-MM-DD")} (${dayOfWeek}). Please choose another day.`,
        400,
      ),
    );
  }

  // Us din ke working ranges (sirf availability model ke slots)
  const dayRanges = (daySchedule.slots || []).filter(
    (r) => r.startTime && r.endTime,
  );

  if (dayRanges.length === 0) {
    return next(
      new AppError(
        "Astrologer has not set working hours for this day. Please set availability first.",
        400,
      ),
    );
  }

  // Merge ranges then check slot fully within one of them
  const mergedRanges = (() => {
    const sorted = dayRanges
      .map((r) => ({
        start: timeToMinutes(r.startTime),
        end: timeToMinutes(r.endTime),
      }))
      .sort((a, b) => a.start - b.start);
    const merged = [];
    for (const r of sorted) {
      if (!merged.length || r.start > merged[merged.length - 1].end) {
        merged.push({ ...r });
      } else {
        merged[merged.length - 1].end = Math.max(
          merged[merged.length - 1].end,
          r.end,
        );
      }
    }
    return merged;
  })();

  const withinAvailability = mergedRanges.some(
    (r) => newStart >= r.start && newEnd <= r.end,
  );

  if (!withinAvailability) {
    return next(
      new AppError(
        "Requested time is outside astrologer's working hours for this day.",
        400,
      ),
    );
  }

  // 1) Leave check
  const activeLeaves = leaves.filter((l) => {
    if (l.endDate) return true;
    return l.startDate >= dayStart && l.startDate <= dayEnd;
  });

  const fullDayLeave = activeLeaves.some((l) => !l.startTime && !l.endTime);
  if (fullDayLeave) {
    return next(
      new AppError(
        `Astrologer is on leave on ${moment
          .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
          .format("YYYY-MM-DD")}. Please choose another day.`,
        400,
      ),
    );
  }

  const partialLeave = activeLeaves.some(
    (l) =>
      l.startTime &&
      l.endTime &&
      isOverlapping(
        newStart,
        newEnd,
        timeToMinutes(l.startTime),
        timeToMinutes(l.endTime),
      ),
  );
  if (partialLeave) {
    return next(
      new AppError(
        "Astrologer is on leave during this time. Please choose a different time.",
        400,
      ),
    );
  }

  // 2) Unavailability check (astrologer ne khud is time ko unavailable mark kiya hai)
  const unavailable = unavailabilities.some(
    (u) =>
      u.startTime &&
      u.endTime &&
      isOverlapping(
        newStart,
        newEnd,
        timeToMinutes(u.startTime),
        timeToMinutes(u.endTime),
      ),
  );
  if (unavailable) {
    return next(
      new AppError(
        "Astrologer is unavailable during this time. Please choose a different time.",
        400,
      ),
    );
  }

  // 3) Pooja booking check (user ne is time par pooja book ki hui hai)
  const poojaBusy = poojaBookings.some((p) =>
    isOverlapping(
      newStart,
      newEnd,
      timeToMinutes(p.startTime),
      timeToMinutes(p.endTime),
    ),
  );
  if (poojaBusy) {
    return next(
      new AppError(
        "Astrologer already has a pooja booked in this time. Please choose a different time.",
        409,
      ),
    );
  }

  // 4) Consultation booking check
  const consultBusy = consultBookings.some((c) =>
    isOverlapping(
      newStart,
      newEnd,
      timeToMinutes(c.consultationStartTime),
      timeToMinutes(c.consultationEndTime),
    ),
  );
  if (consultBusy) {
    return next(
      new AppError(
        "Astrologer already has a consultation booked in this time. Please choose a different time.",
        409,
      ),
    );
  }

  // ─── 5) Overlap check with existing assigned slots ───
  const sameDaySlots = await AssignPoojaAstrologerSlot.find({
    astrologer,
    poojaDate: { $gte: dayStart, $lt: nextDay },
  })
    .select("poojaStartTime poojaEndTime")
    .lean();

  const conflictingSlot = sameDaySlots.find((s) => {
    const existingStart = timeToMinutes(s.poojaStartTime);
    const existingEnd = timeToMinutes(s.poojaEndTime);
    return isOverlapping(newStart, newEnd, existingStart, existingEnd);
  });

  if (conflictingSlot) {
    return next(
      new AppError(
        `Slot overlaps with an existing slot (${conflictingSlot.poojaStartTime} - ${conflictingSlot.poojaEndTime}) on ${moment
          .tz(poojaDate, "YYYY-MM-DD", "Asia/Kolkata")
          .format("YYYY-MM-DD")}. Please choose a different time.`,
        409,
      ),
    );
  }

  // ─── Create slot ───
  const slot = await AssignPoojaAstrologerSlot.create({
    pooja,
    astrologer,
    poojaDate: dateObj,
    poojaStartTime: startTimeHHmm,
    poojaEndTime: endTimeHHmm,
    muhuratName: muhuratMap,
    status: status === true || String(status).toLowerCase() === "true",
  });

  const populated = await AssignPoojaAstrologerSlot.findById(slot._id)
    .populate(
      "pooja",
      "name shortDescription image poojaDuration isGroupPooja groupPoojaDate",
    )
    .populate("astrologer", "name displayName profileImage");

  res.status(201).json({
    status: true,
    message: "Pooja astrologer slot created successfully",
    data: formatSlotResponse(populated, lang),
    usedLanguage: lang,
  });
});

// ─── 2. Get All Slots ────────────────────────────────────────────────────────
exports.getAllAssignPoojaAstrologerSlots = catchAsync(async (req, res, next) => {
  const {
    page: currentPage = 1,
    limit: currentLimit = 10,
    pooja: poojaId,
    poojaDate,
    status,
    lang = "en",
  } = req.query;

  const astrologer = req.user._id; // Use logged-in astrologer's ID

  const query = { astrologer: astrologer };
  if (poojaId) query.pooja = poojaId;
  if (status !== undefined) query.status = status === "true";

  if (poojaDate) {
    const startIST = moment.tz(poojaDate, "Asia/Kolkata").startOf("day");
    if (!startIST.isValid()) {
      return next(new AppError("Invalid poojaDate filter", 400));
    }
    const endIST = moment.tz(poojaDate, "Asia/Kolkata").endOf("day");
    query.poojaDate = { $gte: startIST.toDate(), $lte: endIST.toDate() };
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    AssignPoojaAstrologerSlot,
    null,
    query,
  );

  const slots = await AssignPoojaAstrologerSlot.find(query)
    .populate(
      "pooja",
      "name shortDescription image poojaDuration isGroupPooja groupPoojaDate",
    )
    .populate("astrologer", "name displayName profileImage")
    .sort({ poojaDate: 1, poojaStartTime: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const data = slots.map((slot) => formatSlotResponse(slot, lang));

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Pooja astrologer slots fetched successfully",
    data,
    usedLanguage: lang,
  });
});

// ─── 3. Get Single Slot Detail ───────────────────────────────────────────────
exports.getAssignPoojaAstrologerSlot = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const slot = await AssignPoojaAstrologerSlot.findById(req.params.id)
    .populate(
      "pooja",
      "name shortDescription image poojaDuration isGroupPooja groupPoojaDate",
    )
    .populate("astrologer", "name displayName profileImage");

  if (!slot) return next(new AppError("Slot not found", 404));

  res.status(200).json({
    status: true,
    message: "Pooja astrologer slot fetched successfully",
    data: formatSlotResponse(slot, lang),
    usedLanguage: lang,
  });
});

// ─── 4. Update Slot ──────────────────────────────────────────────────────────
exports.updateAssignPoojaAstrologerSlot = catchAsync(async (req, res, next) => {
  const { poojaDate, poojaStartTime, muhuratName, lang = "en" } = req.body;

  const astrologer = req.user._id;

  // Sirf apna slot hi update ho sakta hai
  const slot = await AssignPoojaAstrologerSlot.findOne({
    _id: req.params.id,
    astrologer,
  });
  if (!slot) return next(new AppError("Slot not found", 404));

  const updateData = {};
  const targetPoojaId = slot.pooja;

  if (poojaDate !== undefined) {
    if (!moment(poojaDate, "YYYY-MM-DD", true).isValid()) {
      return next(new AppError("Invalid poojaDate. Use YYYY-MM-DD", 400));
    }
    const dateObj = new Date(poojaDate);
    if (Number.isNaN(dateObj.getTime())) {
      return next(new AppError("Invalid poojaDate format", 400));
    }
    updateData.poojaDate = dateObj;
  }

  const effectiveStartTime =
    poojaStartTime !== undefined
      ? normalizeHHmm(poojaStartTime)
      : normalizeHHmm(slot.poojaStartTime);

  if (!effectiveStartTime) {
    return next(
      new AppError("Valid poojaStartTime is required in HH:mm format", 400),
    );
  }

  // End time: nayi start time aayi to pooja duration se, warna purana end time
  let effectiveEndTime = slot.poojaEndTime;

  if (poojaStartTime !== undefined) {
    const targetPoojaDoc = await Pooja.findById(targetPoojaId);
    if (!targetPoojaDoc) return next(new AppError("Pooja not found", 404));

    const durationMinutes = Number(targetPoojaDoc.poojaDuration || 120);
    const calculatedEndTime = calculateEndTimeHHmm(
      effectiveStartTime,
      durationMinutes,
    );

    if (!calculatedEndTime) {
      return next(
        new AppError("Invalid poojaDuration on selected pooja", 400),
      );
    }

    updateData.poojaStartTime = effectiveStartTime;
    updateData.poojaEndTime = calculatedEndTime;
    effectiveEndTime = calculatedEndTime;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // ─── Availability + Leave + Unavailability + Pooja + Consultation + Overlap ───
  // Sirf tab chalega jab date ya start time change ho raha ho
  // ═══════════════════════════════════════════════════════════════════════════
  if (poojaDate !== undefined || poojaStartTime !== undefined) {
    // Nayi date aayi to wo, warna slot ki purani date (IST)
    const effectiveDateStr =
      poojaDate !== undefined
        ? poojaDate
        : moment(slot.poojaDate).tz("Asia/Kolkata").format("YYYY-MM-DD");

    const newStart = timeToMinutes(effectiveStartTime);
    let newEnd = timeToMinutes(effectiveEndTime);
    // End "00:00" matlab slot theek midnight par khatam ho raha hai
    if (newEnd <= newStart) newEnd = 1440;

    // Slot midnight cross nahi karna chahiye
    if (newEnd > 1440) {
      return next(
        new AppError(
          "Slot cannot extend past midnight. Please choose an earlier start time.",
          400,
        ),
      );
    }

    // ─── Astrologer check ───
    const astrologerDoc = await Astrologer.findById(astrologer).select(
      "_id isBlock isDeleted",
    );
    if (!astrologerDoc || astrologerDoc.isDeleted) {
      return next(new AppError("Astrologer not found", 404));
    }
    if (astrologerDoc.isBlock) {
      return next(new AppError("Astrologer is blocked", 403));
    }

    // ─── Day range (IST) ───
    const dayStart = moment
      .tz(effectiveDateStr, "YYYY-MM-DD", "Asia/Kolkata")
      .startOf("day")
      .toDate();
    const dayEnd = moment
      .tz(effectiveDateStr, "YYYY-MM-DD", "Asia/Kolkata")
      .endOf("day")
      .toDate();
    const nextDay = moment
      .tz(effectiveDateStr, "YYYY-MM-DD", "Asia/Kolkata")
      .add(1, "day")
      .startOf("day")
      .toDate();

    const dayOfWeek = moment
      .tz(effectiveDateStr, "YYYY-MM-DD", "Asia/Kolkata")
      .format("dddd")
      .toLowerCase();

    // ─── Purane slot ki date range (booking check ke liye) ───
    const oldDateStr = moment(slot.poojaDate)
      .tz("Asia/Kolkata")
      .format("YYYY-MM-DD");
    const oldDayStart = moment
      .tz(oldDateStr, "YYYY-MM-DD", "Asia/Kolkata")
      .startOf("day")
      .toDate();
    const oldNextDay = moment
      .tz(oldDateStr, "YYYY-MM-DD", "Asia/Kolkata")
      .add(1, "day")
      .startOf("day")
      .toDate();

    // ─── Parallel fetch ───
    const [
      availability,
      leaves,
      unavailabilities,
      poojaBookings,
      consultBookings,
      bookedOldSlot,
    ] = await Promise.all([
      AstrologerAvailability.findOne({ astrologer }).lean(),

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

      // Busy pooja: sirf success aur cancelled nahi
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

      // Is slot ke purane date/time par kisi user ki booking hai?
      PoojaTransaction.findOne({
        astrologer,
        pooja: targetPoojaId,
        poojaDate: { $gte: oldDayStart, $lt: oldNextDay },
        startTime: slot.poojaStartTime,
        endTime: slot.poojaEndTime,
        status: "success",
        poojaStatus: { $ne: "cancelled" },
      })
        .select("_id")
        .lean(),
    ]);

    // Slot already booked hai to uska date/time nahi badal sakte
    if (bookedOldSlot) {
      return next(
        new AppError(
          "This slot is already booked by a user. Its date and time cannot be changed.",
          409,
        ),
      );
    }

    // 0) Weekly availability check
    const daySchedule = availability?.weeklySchedule?.[dayOfWeek];
    if (!daySchedule || daySchedule.isAvailable !== true) {
      return next(
        new AppError(
          `Astrologer is not available on ${effectiveDateStr} (${dayOfWeek}). Please choose another day.`,
          400,
        ),
      );
    }

    // Us din ke working ranges (sirf availability model ke slots)
    const dayRanges = (daySchedule.slots || []).filter(
      (r) => r.startTime && r.endTime,
    );

    if (dayRanges.length === 0) {
      return next(
        new AppError(
          "Astrologer has not set working hours for this day. Please set availability first.",
          400,
        ),
      );
    }

    // Merge ranges then check slot fully within one of them
    const mergedRanges = (() => {
      const sorted = dayRanges
        .map((r) => ({
          start: timeToMinutes(r.startTime),
          end: timeToMinutes(r.endTime),
        }))
        .sort((a, b) => a.start - b.start);
      const merged = [];
      for (const r of sorted) {
        if (!merged.length || r.start > merged[merged.length - 1].end) {
          merged.push({ ...r });
        } else {
          merged[merged.length - 1].end = Math.max(
            merged[merged.length - 1].end,
            r.end,
          );
        }
      }
      return merged;
    })();

    const withinAvailability = mergedRanges.some(
      (r) => newStart >= r.start && newEnd <= r.end,
    );

    if (!withinAvailability) {
      return next(
        new AppError(
          "Requested time is outside astrologer's working hours for this day.",
          400,
        ),
      );
    }

    // 1) Leave check
    const activeLeaves = leaves.filter((l) => {
      if (l.endDate) return true;
      return l.startDate >= dayStart && l.startDate <= dayEnd;
    });

    const fullDayLeave = activeLeaves.some((l) => !l.startTime && !l.endTime);
    if (fullDayLeave) {
      return next(
        new AppError(
          `Astrologer is on leave on ${effectiveDateStr}. Please choose another day.`,
          400,
        ),
      );
    }

    const partialLeave = activeLeaves.some(
      (l) =>
        l.startTime &&
        l.endTime &&
        isOverlapping(
          newStart,
          newEnd,
          timeToMinutes(l.startTime),
          timeToMinutes(l.endTime),
        ),
    );
    if (partialLeave) {
      return next(
        new AppError(
          "Astrologer is on leave during this time. Please choose a different time.",
          400,
        ),
      );
    }

    // 2) Unavailability check (astrologer ne khud is time ko unavailable mark kiya hai)
    const unavailable = unavailabilities.some(
      (u) =>
        u.startTime &&
        u.endTime &&
        isOverlapping(
          newStart,
          newEnd,
          timeToMinutes(u.startTime),
          timeToMinutes(u.endTime),
        ),
    );
    if (unavailable) {
      return next(
        new AppError(
          "Astrologer is unavailable during this time. Please choose a different time.",
          400,
        ),
      );
    }

    // 3) Pooja booking check
    const poojaBusy = poojaBookings.some((p) =>
      isOverlapping(
        newStart,
        newEnd,
        timeToMinutes(p.startTime),
        timeToMinutes(p.endTime),
      ),
    );
    if (poojaBusy) {
      return next(
        new AppError(
          "Astrologer already has a pooja booked in this time. Please choose a different time.",
          409,
        ),
      );
    }

    // 4) Consultation booking check
    const consultBusy = consultBookings.some((c) =>
      isOverlapping(
        newStart,
        newEnd,
        timeToMinutes(c.consultationStartTime),
        timeToMinutes(c.consultationEndTime),
      ),
    );
    if (consultBusy) {
      return next(
        new AppError(
          "Astrologer already has a consultation booked in this time. Please choose a different time.",
          409,
        ),
      );
    }

    // 5) Overlap check with other assigned slots (current slot ko exclude karke)
    const sameDaySlots = await AssignPoojaAstrologerSlot.find({
      _id: { $ne: slot._id },
      astrologer,
      poojaDate: { $gte: dayStart, $lt: nextDay },
    })
      .select("poojaStartTime poojaEndTime")
      .lean();

    const conflictingSlot = sameDaySlots.find((s) => {
      const existingStart = timeToMinutes(s.poojaStartTime);
      const existingEnd = timeToMinutes(s.poojaEndTime);
      return isOverlapping(newStart, newEnd, existingStart, existingEnd);
    });

    if (conflictingSlot) {
      return next(
        new AppError(
          `Slot overlaps with an existing slot (${conflictingSlot.poojaStartTime} - ${conflictingSlot.poojaEndTime}) on ${effectiveDateStr}. Please choose a different time.`,
          409,
        ),
      );
    }
  }
  // ═══════════════════════════════════════════════════════════════════════════
  // ─── END schedule check ───
  // ═══════════════════════════════════════════════════════════════════════════

  if (muhuratName !== undefined) {
    const nextMap = buildMuhuratMap(muhuratName, lang, slot.muhuratName);
    if (nextMap.size === 0) {
      return next(new AppError("Muhurat name cannot be empty", 400));
    }
    updateData.muhuratName = nextMap;
  }

  const updated = await AssignPoojaAstrologerSlot.findByIdAndUpdate(
    req.params.id,
    updateData,
    { new: true, runValidators: true },
  )
    .populate(
      "pooja",
      "name shortDescription image poojaDuration isGroupPooja groupPoojaDate",
    )
    .populate("astrologer", "name displayName profileImage");

  res.status(200).json({
    status: true,
    message: "Pooja astrologer slot updated successfully",
    data: formatSlotResponse(updated, lang),
    usedLanguage: lang,
  });
});

// ─── 5. Delete Slot ──────────────────────────────────────────────────────────
exports.deleteAssignPoojaAstrologerSlot = catchAsync(async (req, res, next) => {
  const deleted = await AssignPoojaAstrologerSlot.findByIdAndDelete(
    req.params.id,
  );

  if (!deleted) return next(new AppError("Slot not found", 404));

  res.status(200).json({
    status: true,
    message: "Pooja astrologer slot deleted successfully",
  });
});