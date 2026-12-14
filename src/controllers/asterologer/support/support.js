const Support = require("../../../models/support");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");

// ====================== CREATE SUPPORT TICKET ======================
exports.createSupportTicket = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id; // ✅ astrologer auth middleware

  const { subject, description, category = "other", priority = "medium" } = req.body;
  // ✅ ticketId req.body se nahi lena — auto-generate hoga

  if (!subject?.trim() || !description?.trim()) {
    return next(new AppError("Subject and Description are required", 400));
  }

  const supportData = {
    astrologer: astrologerId, // ✅ correct field
    user: null,               // ✅ user null (astrologer raise kar raha hai)
    subject: subject.trim(),
    description: description.trim(),
    category,
    priority,
    // ✅ ticketId yahan nahi — pre-save mein generate hoga
  };

  const cleanupPaths = {};

  try {
    if (req.uploadedFiles?.images?.length) {
      supportData.images = req.uploadedFiles.images.map(file => file.cdnUrl);
      cleanupPaths.images = [...supportData.images];
    }

    const newTicket = await Support.create(supportData);

    const populatedTicket = await Support.findById(newTicket._id)
      .populate("astrologer", "name mobile");

    res.status(201).json({
      status: true,
      message: "Support ticket created successfully",
      data: populatedTicket,
    });
  } catch (err) {
    await Promise.all(
      Object.values(cleanupPaths).flat().map(p => deleteOldFiles(p).catch(console.error))
    );
    return next(err);
  }
});



// ====================== GET MY SUPPORT HISTORY ======================
exports.getMySupportTickets = catchAsync(async (req, res) => {
  const astrologerId = req.user._id;

  const { status, page: currentPage = 1, limit: currentLimit = 10, lang } = req.query;

  let query = { astrologer: astrologerId };
  if (status) query.status = status;

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Support,
    null,
    query
  );

  const tickets = await Support.find(query)
    .populate("user", "name mobile")
    .populate("astrologer", "name displayName mobile")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || req.user.preferredLanguage || "en";

  const formattedTickets = tickets.map((ticket) => {
    const obj = ticket.toObject();

    // Localize Astrologer Name
    if (obj.astrologer) {
      obj.astrologer.name = getLocalizedValue(ticket.astrologer?.name, preferredLang) || "";
      obj.astrologer.displayName = getLocalizedValue(ticket.astrologer?.displayName, preferredLang) || "";
    }

    // Localize User Name (if needed)
    if (obj.user) {
      obj.user.name = getLocalizedValue(ticket.user?.name, preferredLang) || "";
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    currentPage: Number(currentPage),
    limit: Number(limit),
    message: "Support tickets fetched successfully",
    data: formattedTickets,
    usedLanguage: preferredLang,
  });
});

// ====================== GET SINGLE TICKET DETAIL ======================
exports.getSupportTicketDetail = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;
  const ticketId = req.params.id;

  const ticket = await Support.findOne({
    _id: ticketId,
    astrologer: astrologerId,
  })
    .populate("user", "name mobile")
    .populate("astrologer", "name displayName mobile");

  if (!ticket) {
    return next(new AppError("Support ticket not found", 404));
  }

  const preferredLang = req.user.preferredLanguage || "en";

  const obj = ticket.toObject();

  // Localize Astrologer
  if (obj.astrologer) {
    obj.astrologer.name = getLocalizedValue(ticket.astrologer?.name, preferredLang) || "";
    obj.astrologer.displayName = getLocalizedValue(ticket.astrologer?.displayName, preferredLang) || "";
  }

  // Localize User
  if (obj.user) {
    obj.user.name = getLocalizedValue(ticket.user?.name, preferredLang) || "";
  }

  res.status(200).json({
    status: true,
    message: "Support ticket detail fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});