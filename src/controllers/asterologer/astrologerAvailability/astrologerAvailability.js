const AstrologerAvailability = require("../../../models/astrologerAvailability");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");

// ==================== VALIDATION HELPERS (inline) ====================

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

const timeToMinutes = (time) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

const VALID_DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];

const validateWeeklySchedule = (weeklySchedule) => {
  if (!weeklySchedule || typeof weeklySchedule !== "object") {
    throw new AppError("weeklySchedule is required", 400);
  }

  const sanitizedSchedule = {};

  for (const day of Object.keys(weeklySchedule)) {
    if (!VALID_DAYS.includes(day)) {
      throw new AppError(`Invalid day: ${day}`, 400);
    }

    const dayData = weeklySchedule[day];

    if (dayData == null || typeof dayData !== "object") {
      throw new AppError(`Invalid data for day: ${day}`, 400);
    }

    const isAvailable = Boolean(dayData.isAvailable);

    if (!isAvailable) {
      sanitizedSchedule[day] = { isAvailable: false, slots: [] };
      continue;
    }

    const slots = Array.isArray(dayData.slots) ? dayData.slots : [];

    if (slots.length === 0) {
      throw new AppError(
        `At least one slot is required for available day: ${day}`,
        400,
      );
    }

    const sanitizedSlots = [];

    for (let idx = 0; idx < slots.length; idx++) {
      const { startTime, endTime, bufferTime, slotDuration } = slots[idx] || {};

      if (!startTime || !endTime) {
        throw new AppError(
          `${day} slot[${idx}]: startTime and endTime are required`,
          400,
        );
      }

      if (!TIME_REGEX.test(startTime) || !TIME_REGEX.test(endTime)) {
        throw new AppError(
          `${day} slot[${idx}]: time must be in "HH:mm" 24-hour format`,
          400,
        );
      }

      const startMins = timeToMinutes(startTime);
      const endMins = timeToMinutes(endTime);

      if (startMins >= endMins) {
        throw new AppError(
          `${day} slot[${idx}]: endTime must be after startTime`,
          400,
        );
      }

      const buffer = bufferTime === undefined ? 0 : Number(bufferTime);
      if (Number.isNaN(buffer) || buffer < 0) {
        throw new AppError(
          `${day} slot[${idx}]: bufferTime must be a non-negative number`,
          400,
        );
      }

      const duration = slotDuration === undefined ? 30 : Number(slotDuration);
      if (Number.isNaN(duration) || duration <= 0) {
        throw new AppError(
          `${day} slot[${idx}]: slotDuration must be a positive number`,
          400,
        );
      }

      if (endMins - startMins < duration + buffer) {
        throw new AppError(
          `${day} slot[${idx}]: slot length (${endMins - startMins} mins) must be >= slotDuration + bufferTime (${duration + buffer} mins)`,
          400,
        );
      }

      sanitizedSlots.push({
        startTime,
        endTime,
        bufferTime: buffer,
        slotDuration: duration,
      });
    }

    const sorted = [...sanitizedSlots].sort(
      (a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime),
    );

    for (let i = 1; i < sorted.length; i++) {
      const prevEnd =
        timeToMinutes(sorted[i - 1].endTime) + sorted[i - 1].bufferTime;
      const currStart = timeToMinutes(sorted[i].startTime);
      if (currStart < prevEnd) {
        throw new AppError(
          `${day}: overlapping slots detected (consider bufferTime)`,
          400,
        );
      }
    }

    sanitizedSchedule[day] = { isAvailable: true, slots: sanitizedSlots };
  }

  const finalSchedule = {};
  for (const day of VALID_DAYS) {
    finalSchedule[day] = sanitizedSchedule[day] || {
      isAvailable: false,
      slots: [],
    };
  }

  return finalSchedule;
};

// ==================== CONTROLLER ====================

// POST /api/admin/availability
exports.addOrUpdateAvailability = catchAsync(async (req, res, next) => {
  const {  weeklySchedule } = req.body;

  const astrologerId = req.user?._id;
  if (!astrologerId) {
    return next(new AppError("astrologerId is required", 400));
  }

  const finalSchedule = validateWeeklySchedule(weeklySchedule);

  const availability = await AstrologerAvailability.findOneAndUpdate(
    { astrologer: astrologerId },
    {
      $set: {
        astrologer: astrologerId,
        weeklySchedule: finalSchedule,
        updatedAt: new Date(),
      },
    },
    {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    },
  );

  res.status(200).json({
    status: true,
    message: "Availability saved successfully",
    data: availability,
  });
});

exports.getAvailability = catchAsync(async (req, res, next) => {
  const astrologerId = req.query?.astrologerId || req.user._id;

  const availability = await AstrologerAvailability.findOne({
    astrologer: astrologerId,
  });

  if (!availability) {
    return next(new AppError("Availability not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Availability fetched successfully",
    data: availability,
  });
});
