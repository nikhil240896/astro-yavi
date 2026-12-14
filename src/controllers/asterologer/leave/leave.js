const ConsultationBooking = require("../../../models/consultationBooking");
const Leave = require("../../../models/leave");
const PoojaTransaction = require("../../../models/poojaTransaction");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

const timeToMinutes = (time) => {
  if (!time || typeof time !== "string") return null;
  const [h, m] = time.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
};

const isTimeOverlap = (start1, end1, start2, end2) => {
  const s1 = timeToMinutes(start1);
  const e1 = timeToMinutes(end1);
  const s2 = timeToMinutes(start2);
  const e2 = timeToMinutes(end2);

  if (s1 === null || e1 === null || s2 === null || e2 === null) return false;
  return s1 < e2 && s2 < e1;
};

// Active pooja statuses (cancel/complete pe leave allow)
const ACTIVE_POOJA_STATUS = [
  "booked",
  "accepted",
  "pending_admin_reject",
  "pending_user_action",
  "confirmed",
  "ongoing",
];

// ====================== CREATE LEAVE ======================
exports.createLeave = catchAsync(async (req, res, next) => {
  const { startDate, endDate, reason = "", startTime, endTime } = req.body;

  const astrologerId = req.body.astrologerId || req.user._id;

  if (!startDate) {
    return next(new AppError("Start date is required", 400));
  }

  const start = new Date(startDate);
  start.setHours(0, 0, 0, 0);

  const end = endDate ? new Date(endDate) : new Date(startDate);
  end.setHours(23, 59, 59, 999);

  if (end < start) {
    return next(new AppError("End date cannot be before start date", 400));
  }

  if ((startTime && !endTime) || (!startTime && endTime)) {
    return next(
      new AppError(
        "Both startTime and endTime are required for partial leave",
        400,
      ),
    );
  }

  if (startTime && endTime) {
    const sMin = timeToMinutes(startTime);
    const eMin = timeToMinutes(endTime);
    if (sMin === null || eMin === null) {
      return next(new AppError("Invalid time format. Use HH:MM", 400));
    }
    if (sMin >= eMin) {
      return next(new AppError("startTime must be before endTime", 400));
    }
  }

  // ─── 1) ConsultationBooking conflict ───
  const bookings = await ConsultationBooking.find({
    astrologer: astrologerId,
    bookingDate: { $gte: start, $lte: end },
    consultStatus: { $in: ["pending", "ongoing"] },
  });

  if (bookings.length > 0) {
    if (!startTime && !endTime) {
      return next(
        new AppError(
          "Cannot create leave. You already have consultation booking(s) on selected date(s)",
          400,
        ),
      );
    }

    const hasOverlap = bookings.some((booking) =>
      isTimeOverlap(
        startTime,
        endTime,
        booking.consultationStartTime,
        booking.consultationEndTime,
      ),
    );

    if (hasOverlap) {
      return next(
        new AppError(
          "Cannot create leave. You have consultation booking(s) during the selected time slot",
          400,
        ),
      );
    }
  }

  // ─── 2) PoojaTransaction conflict ───
  const poojaBookings = await PoojaTransaction.find({
    astrologer: astrologerId,
    poojaDate: { $gte: start, $lte: end },
    poojaStatus: { $in: ACTIVE_POOJA_STATUS },
  });

  if (poojaBookings.length > 0) {
    // Full day leave → any active pooja = block
    if (!startTime && !endTime) {
      return next(
        new AppError(
          "Cannot create leave. You already have pooja booking(s) on selected date(s)",
          400,
        ),
      );
    }

    // Partial leave → time overlap with pooja start/end
    const hasPoojaOverlap = poojaBookings.some((p) =>
      isTimeOverlap(startTime, endTime, p.startTime, p.endTime),
    );

    if (hasPoojaOverlap) {
      return next(
        new AppError(
          "Cannot create leave. You have pooja booking(s) during the selected time slot",
          400,
        ),
      );
    }
  }

  const leave = await Leave.create({
    astrologer: astrologerId,
    startDate: startDate, // start
    endDate: endDate, // end
    reason: reason || "",
    startTime: startTime || undefined,
    endTime: endTime || undefined,
  });

  res.status(201).json({
    status: true,
    message: "Leave created successfully",
    data: leave,
  });
});

// ====================== GET LEAVES ======================
// Query: ?astrologerId=...&fromDate=...&toDate=...&page=&limit=
exports.getLeaves = catchAsync(async (req, res, next) => {
  const { astrologerId, fromDate, toDate, page = 1, limit = 20 } = req.query;

  // Self or admin
  const filterAstrologerId = astrologerId || req.user?._id;

  const query = {};
  if (filterAstrologerId) query.astrologer = filterAstrologerId;

  if (fromDate || toDate) {
    query.startDate = {};
    if (fromDate) {
      const from = new Date(fromDate);
      from.setHours(0, 0, 0, 0);
      query.startDate.$gte = from;
    }
    if (toDate) {
      const to = new Date(toDate);
      to.setHours(23, 59, 59, 999);
      query.startDate.$lte = to;
    }
  }

  const skip = (Number(page) - 1) * Number(limit);

  const [leaves, total] = await Promise.all([
    Leave.find(query)
      .populate({
        path: "astrologer",
        select: "name displayName profileImage mobile email",
      })
      .sort({ startDate: -1 })
      .skip(skip)
      .limit(Number(limit)),
    Leave.countDocuments(query),
  ]);

  const data = leaves.map((leave) => {
    const obj = leave.toObject();
    if (obj.astrologer) {
      obj.astrologer = {
        ...obj.astrologer,
        name: getLocalizedValue(obj.astrologer.name, "en") || "",
        displayName: getLocalizedValue(obj.astrologer.displayName, "en") || "",
      };
    }
    // Helper flag
    obj.isFullDay = !obj.startTime && !obj.endTime;
    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Leaves fetched successfully",
    total,
    page: Number(page),
    limit: Number(limit),
    data,
  });
});

// ====================== GET ONE LEAVE ======================
exports.getLeave = catchAsync(async (req, res, next) => {
  const leave = await Leave.findById(req.params.id).populate({
    path: "astrologer",
    select: "name displayName profileImage mobile email",
  });

  if (!leave) {
    return next(new AppError("Leave not found", 404));
  }

  const obj = leave.toObject();
  if (obj.astrologer) {
    obj.astrologer = {
      ...obj.astrologer,
      name: getLocalizedValue(obj.astrologer.name, "en") || "",
      displayName: getLocalizedValue(obj.astrologer.displayName, "en") || "",
    };
  }
  obj.isFullDay = !obj.startTime && !obj.endTime;

  res.status(200).json({
    status: true,
    message: "Leave fetched successfully",
    data: obj,
  });
});

// ====================== DELETE LEAVE ======================
exports.deleteLeave = catchAsync(async (req, res, next) => {
  const leave = await Leave.findById(req.params.id);

  if (!leave) {
    return next(new AppError("Leave not found", 404));
  }

  // Optional: only owner or admin
  // if (leave.astrologer.toString() !== req.user._id.toString() && req.user.role !== "admin") {
  //   return next(new AppError("Not authorized", 403));
  // }

  await Leave.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Leave deleted successfully",
    data: null,
  });
});
