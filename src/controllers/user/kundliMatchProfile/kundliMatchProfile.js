const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const UserKundliMatchProfile = require("../../../models/userKundliMatchProfile");

exports.createKundliMatchProfile = catchAsync(async (req, res, next) => {
  const { _id: userId } = req.user;
  const { person1 = {}, person2 = {} } = req.body;

  // Prepare nested structure matching the schema
  const payload = {
    userId,
    user1: {
      fullName: person1.fullName,
      day: person1.day,
      month: person1.month,
      year: person1.year,
      hour: person1.hour,
      min: person1.min,
      sec: person1.sec,
      gender: person1.gender,
      place: person1.place,
      lat: person1.lat,
      lon: person1.lon,
      tzone: person1.tzone,
    },
    user2: {
      fullName: person2.fullName,
      day: person2.day,
      month: person2.month,
      year: person2.year,
      hour: person2.hour,
      min: person2.min,
      sec: person2.sec,
      gender: person2.gender,
      place: person2.place,
      lat: person2.lat,
      lon: person2.lon,
      tzone: person2.tzone,
    },
  };

  // Remove undefined / null fields from nested objects
  ["user1", "user2"].forEach((personKey) => {
    if (payload[personKey]) {
      Object.keys(payload[personKey]).forEach((key) => {
        if (payload[personKey][key] === undefined || payload[personKey][key] === null) {
          delete payload[personKey][key];
        }
      });
    }
  });

  // Optional: if both user1 and user2 are completely empty → you can reject
  if (
    Object.keys(payload.user1 || {}).length === 0 &&
    Object.keys(payload.user2 || {}).length === 0
  ) {
    return next(new AppError("At least one person's details are required", 400));
  }

  const profile = await UserKundliMatchProfile.create(payload);

  res.status(201).json({
    status: true,
    message: "Kundli match profile created successfully",
    data: profile,
  });
});

exports.updateKundliMatchProfile = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const { person1 = {}, person2 = {} } = req.body;

  // Only build fields that are actually sent
  const updateData = {};

  // Person 1 updates (only if fields are provided)
  if (Object.keys(person1).length > 0) {
    updateData.user1 = {};
    const allowedP1Fields = [
      "fullName", "day", "month", "year", "hour", "min", "sec",
      "gender", "place", "lat", "lon", "tzone"
    ];

    allowedP1Fields.forEach((field) => {
      if (person1[field] !== undefined) {
        updateData.user1[field] = person1[field];
      }
    });
  }

  // Person 2 updates (only if fields are provided)
  if (Object.keys(person2).length > 0) {
    updateData.user2 = {};
    const allowedP2Fields = [
      "fullName", "day", "month", "year", "hour", "min", "sec",
      "gender", "place", "lat", "lon", "tzone"
    ];

    allowedP2Fields.forEach((field) => {
      if (person2[field] !== undefined) {
        updateData.user2[field] = person2[field];
      }
    });
  }

  // If nothing to update
  if (Object.keys(updateData).length === 0) {
    return next(new AppError("No update data provided", 400));
  }

  const profile = await UserKundliMatchProfile.findByIdAndUpdate(
    id,
    { $set: updateData },
    { new: true, runValidators: true }   // ← better to keep validators on
  );

  if (!profile) {
    return next(new AppError("Kundli match profile not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Kundli match profile updated successfully",
    data: profile,
  });
});


exports.getAllKundliMatchProfilesByUserId = catchAsync(async (req, res) => {
  const { _id: userId } = req.user;

  const profiles = await UserKundliMatchProfile
    .find({ userId })
    .select("-__v");


  res.status(200).json({
    status: true,
    message: "Kundli match profiles fetched successfully",
    results: profiles.length,
    data: {
      profiles,
    },
  });
});


exports.getKundliMatchProfileById = catchAsync(async (req, res) => {
  const { id } = req.params;

  const profile = await UserKundliMatchProfile
    .findById(id)
    .select("-__v");

  if (!profile) {
    return res.status(404).json({
      status: false,
      message: "Kundli match profile not found",
    });
  }

  res.status(200).json({
    status: true,
    message: "Kundli match profile fetched successfully",
    data: {
      profile,
    },
  });
});




exports.deleteKundliMatchProfile = catchAsync(async (req, res) => {
  const { id } = req.params;

  const profile = await UserKundliMatchProfile.findByIdAndDelete(id);

  if (!profile) {
    throw new AppError("Kundli match profile not found", 404);
  }

  res.status(200).json({
    status: true,
    message: "Kundli match profile deleted successfully",
  });
});