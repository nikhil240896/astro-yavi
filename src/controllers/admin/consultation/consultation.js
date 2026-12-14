const moment = require("moment-timezone");
const mongoose = require("mongoose");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

const Astrologer = require("../../../models/asteroLogerSchema");
const ConsultationBooking = require("../../../models/consultationBooking");
const User = require("../../../models/user");
const Transaction = require("../../../models/transaction");

// ─── Safe name extractor (string + localized object dono handle) ───
const getName = (value, lang = "en") => {
  if (!value) return "";

  // Already a plain string
  if (typeof value === "string") return value.trim();

  // Mongoose Map
  if (value instanceof Map) {
    return (
      value.get(lang) ||
      value.get("en") ||
      value.get("hi") ||
      [...value.values()].find((v) => typeof v === "string" && v.trim()) ||
      ""
    );
  }

  // Plain object { en: "...", hi: "..." }
  if (typeof value === "object") {
    return (
      value[lang] ||
      value.en ||
      value.hi ||
      Object.values(value).find((v) => typeof v === "string" && v.trim()) ||
      ""
    );
  }

  return "";
};

// ====================== ADMIN: GET ALL CONSULTATION BOOKINGS ======================
exports.adminGetAllConsultationBookings = catchAsync(async (req, res, next) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 20;
  const skip = (page - 1) * limit;

  const {
    search = "",
    status,
    consultationMode,
    startDate,
    endDate,
    astrologerId,
    userId,
    sortBy = "date_desc",
  } = req.query;

  const nowIST = moment().tz("Asia/Kolkata");
  const todayStart = nowIST.clone().startOf("day").toDate();
  const todayEnd = nowIST.clone().endOf("day").toDate();
  const currentTime = nowIST.format("HH:mm");

  let query = {};

  // Status filter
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
    } else if (status === "pending") {
      query.consultStatus = "pending";
    }
  }

  // Mode filter
  if (
    consultationMode &&
    ["video", "voice", "chat"].includes(consultationMode)
  ) {
    query.consultationMode = consultationMode;
  }

  if (astrologerId) query.astrologer = astrologerId;
  if (userId) query.user = userId;

  // Date range
  if (startDate || endDate) {
    query.bookingDate = {};
    if (startDate && moment(startDate, "YYYY-MM-DD", true).isValid()) {
      query.bookingDate.$gte = moment
        .tz(startDate, "YYYY-MM-DD", "Asia/Kolkata")
        .startOf("day")
        .toDate();
    }
    if (endDate && moment(endDate, "YYYY-MM-DD", true).isValid()) {
      query.bookingDate.$lte = moment
        .tz(endDate, "YYYY-MM-DD", "Asia/Kolkata")
        .endOf("day")
        .toDate();
    }
  }

  // Search
  if (search && search.trim()) {
    const searchRegex = new RegExp(search.trim(), "i");

    const [matchedUsers, matchedAstrologers] = await Promise.all([
      User.find({
        $or: [
          { "name.en": searchRegex },
          { "name.hi": searchRegex },
          { mobile: searchRegex },
          { email: searchRegex },
        ],
      })
        .select("_id")
        .lean(),
      Astrologer.find({
        $or: [
          { "name.en": searchRegex },
          { "name.hi": searchRegex },
          { "displayName.en": searchRegex },
          { "displayName.hi": searchRegex },
        ],
      })
        .select("_id")
        .lean(),
    ]);

    const userIds = matchedUsers.map((u) => u._id);
    const astrologerIds = matchedAstrologers.map((a) => a._id);

    if (userIds.length === 0 && astrologerIds.length === 0) {
      return res.status(200).json({
        status: true,
        message: "No bookings found",
        data: {
          bookings: [],
          pagination: {
            page,
            limit,
            total: 0,
            totalPages: 0,
            hasNext: false,
            hasPrev: false,
          },
        },
      });
    }

    const searchOr = [];
    if (userIds.length > 0) searchOr.push({ user: { $in: userIds } });
    if (astrologerIds.length > 0)
      searchOr.push({ astrologer: { $in: astrologerIds } });

    query.$and = query.$and || [];
    query.$and.push({ $or: searchOr });
  }

  // Sorting
  let sortCriteria = {};
  switch (sortBy) {
    case "date_asc":
      sortCriteria = { bookingDate: 1, consultationStartTime: 1 };
      break;
    case "created_asc":
      sortCriteria = { createdAt: 1 };
      break;
    case "created_desc":
      sortCriteria = { createdAt: -1 };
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
      select: "name mobile email profileImage preferredLanguage wallet",
    })
    .populate({
      path: "astrologer",
      select:
        "name displayName profileImage experience speciality language preferredLanguage",
      populate: { path: "speciality", select: "name" },
    })
    .sort(sortCriteria)
    .skip(skip)
    .limit(limit)
    .lean();

  // Format
  const formatted = bookings.map((booking) => {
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

    return {
      _id: booking._id,
      user: booking.user
        ? {
            _id: booking.user._id,
            name: getName(booking.user.name),
            mobile: booking.user.mobile || "",
            email: booking.user.email || "",
            profileImage: booking.user.profileImage || "",
          }
        : null,
      astrologer: booking.astrologer
        ? {
            _id: booking.astrologer._id,
            name: getName(booking.astrologer.name),
            displayName: getName(booking.astrologer.displayName),
            profileImage: booking.astrologer.profileImage || "",
            experience: booking.astrologer.experience || 0,
          }
        : null,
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
      price: booking.price,
      internationalPrice: booking.internationalPrice || 0,
      currency: booking.currency || "INR",
      channelName: booking.channelName || "",
      recordingUrl: booking.recordingUrl || "",
      createdAt: booking.createdAt,
    };
  });

  res.status(200).json({
    status: true,
    message: "Consultation bookings fetched successfully",
    data: {
      bookings: formatted,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 0,
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1,
      },
    },
  });
});

// ====================== ADMIN: GET SINGLE BOOKING DETAIL ======================
exports.adminGetConsultationBookingDetail = catchAsync(
  async (req, res, next) => {
    const { bookingId } = req.params;

    if (!bookingId) {
      return next(new AppError("Booking ID is required", 400));
    }

    const booking = await ConsultationBooking.findById(bookingId)
      .populate({
        path: "user",
        select:
          "name mobile email profileImage preferredLanguage wallet countryCode",
      })
      .populate({
        path: "astrologer",
        select:
          "name displayName profileImage experience speciality language preferredLanguage wallet commission",
        populate: { path: "speciality", select: "name" },
      })
      .lean();

    if (!booking) {
      return next(new AppError("Booking not found", 404));
    }

    const transactions = await Transaction.find({
      consultationBooking: bookingId,
    })
      .sort({ createdAt: -1 })
      .lean();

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

    let displayStatus = booking.consultStatus;
    if (
      booking.consultStatus === "pending" ||
      booking.consultStatus === "ongoing"
    ) {
      if (endMoment.isBefore(nowIST)) {
        displayStatus = "completed";
      } else if (
        startMoment.isSameOrBefore(nowIST) &&
        endMoment.isAfter(nowIST)
      ) {
        displayStatus = "ongoing";
      } else {
        displayStatus = "upcoming";
      }
    }

    const response = {
      _id: booking._id,
      user: booking.user
        ? {
            _id: booking.user._id,
            name: getName(booking.user.name),
            mobile: booking.user.mobile || "",
            email: booking.user.email || "",
            profileImage: booking.user.profileImage || "",
            preferredLanguage: booking.user.preferredLanguage || "en",
            walletBalance: booking.user.wallet?.balance || 0,
          }
        : null,
      astrologer: booking.astrologer
        ? {
            _id: booking.astrologer._id,
            name: getName(booking.astrologer.name),
            displayName: getName(booking.astrologer.displayName),
            profileImage: booking.astrologer.profileImage || "",
            experience: booking.astrologer.experience || 0,
            speciality: booking.astrologer.speciality || [],
            language: booking.astrologer.language || [],
            wallet: {
              balance: booking.astrologer.wallet?.balance || 0,
              lockedBalance: booking.astrologer.wallet?.lockedBalance || 0,
            },
          }
        : null,
      consultationMode: booking.consultationMode,
      startTime: booking.consultationStartTime,
      endTime: booking.consultationEndTime,
      date: bookingDateStr,
      formattedDate: moment(booking.bookingDate)
        .tz("Asia/Kolkata")
        .format("DD MMM YYYY"),
      timeLabel: `${booking.consultationStartTime} - ${booking.consultationEndTime}`,
      status: displayStatus,
      originalStatus: booking.consultStatus,
      cancelReason: booking.cancelReason || null,
      remarks: booking.remarks || null,
      price: booking.price,
      internationalPrice: booking.internationalPrice || 0,
      currency: booking.currency || "INR",

      channelName: booking.channelName || "",
      token: booking.token || "",
      uid: booking.uid || "",
      userUid: booking.userUid || "",
      recordingUrl: booking.recordingUrl || "",
      appState: booking.appState || "",

      createdAt: booking.createdAt,
      updatedAt: booking.updatedAt,

      transactions: transactions.map((tx) => ({
        _id: tx._id,
        amount: tx.amount,
        type: tx.type,
        status: tx.status,
        entryType: tx.entryType,
        description: tx.description,
        userDescription: tx.userDescription,
        astrologerDescription:
          tx.astrologerDescription || tx.astroDescription || "",
        isSettled: tx.isSettled,
        createdAt: tx.createdAt,
      })),
    };

    res.status(200).json({
      status: true,
      message: "Booking detail fetched successfully",
      data: response,
    });
  },
);