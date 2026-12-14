const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const UserKundliProfile = require("../../../models/userKundliProfile");

exports.createKundliProfile = catchAsync(async (req, res) => {
  /*
  {
  "FullNAme": "Rahul Kumar",
  "Day": 24,
  "Month": 5,
  "Year": 1998,
  "Hour": 14,
  "Min": 40,
  "Sec": 43,
  "Gender": "male",
  "Place": "New Delhi",
  "Lat": 28.7041,
  "Lon": 77.1025,
  "Tzone": 5.5
}
  */
  const { _id: userId } = req.user;

  const payload = { userId };

  Object.entries(req.body).forEach(([key, value]) => {
    if (value !== undefined) payload[key] = value;
  });

  const existingProfile = await UserKundliProfile.findOne({
    userId,
    fullName: req.body.FullNAme,
    day: req.body.day,
    month: req.body.Month,
    year: req.body.Year,
    hour: req.body.Hour,
    min: req.body.Min,
  });

  if (existingProfile) {
    return res.status(200).json({
      status: true,
      message: "Kundli profile already exists",
      data: { profile: existingProfile },
    });
  }

  const profile = await UserKundliProfile.create(payload);

  res.status(200).json({
    status: true,
    message: "Kundli profile saved successfully",
    data: { profile },
  });
});

// exports.createKundliProfile = catchAsync(async (req, res, next) => {
//   const { _id: userId } = req.user;

//   const {
//     fullName,
//     Day,
//     Month,
//     Year,
//     Hour,
//     Min,
//     Sec,
//     Gender,
//     Place,
//     Lat,
//     Lon,
//     Tzone,
//   } = req.body;

//   if (!userId) {
//     return next(new AppError("User not authenticated", 401));
//   }

//   // Prepare data
//   const kundliData = {
//     userId,
//     fullName: fullName ? String(fullName).trim() : undefined,
//     day: Day,
//     month: Month,
//     year: Year,
//     hour: Hour,
//     min: Min,
//     sec: Sec,
//     gender: Gender ? String(Gender).toLowerCase().trim() : undefined,
//     place: Place ? String(Place).trim() : undefined,
//     lat: Lat,
//     lon: Lon,
//     tzone: Tzone,
//   };

//   // ✅ UPSERT: Update if exists, else create new
//   const profile = await UserKundliProfile.findOneAndUpdate(
//     { userId },                    // Search condition
//     kundliData,                    // Data to update/create
//     {
//       new: true,                   // Return updated document
//       upsert: true,                // Create if not exists
//       runValidators: true
//     }
//   );

//   res.status(200).json({
//     status: true,
//     message: "Kundli profile saved successfully",
//     data: {
//       profile,
//       isNew: !profile.createdAt || profile.createdAt.getTime() === Date.now() // Rough check
//     },
//   });
// });

exports.updateKundliProfile = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  // Check ownership
  const profile = await UserKundliProfile.findById(id);

  if (!profile) {
    return next(new AppError("Kundli profile not found", 404));
  }

  // Update only provided fields
  Object.entries(req.body).forEach(([key, value]) => {
    if (value !== undefined) {
      profile[key] = value;
    }
  });

  await profile.save();

  res.status(200).json({
    status: true,
    message: "Kundli profile updated successfully",
    data: { profile },
  });
});

exports.getMyKundliProfiles = catchAsync(async (req, res, next) => {
  const { _id: userId } = req.user;

  const profiles = await UserKundliProfile.find({ userId });

  res.status(200).json({
    status: true,
    message: "Kundli profiles fetched successfully",
    data: { profiles },
  });
});

exports.getKundliProfileById = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const profile = await UserKundliProfile.findById(id);

  if (!profile) {
    return next(new AppError("Kundli profile not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Kundli profile fetched successfully",
    data: { profile },
  });
});

exports.deleteKundliProfile = catchAsync(async (req, res, next) => {
  const { id } = req.params;

  const profile = await UserKundliProfile.findByIdAndDelete(id);

  if (!profile) {
    return next(new AppError("Kundli profile not found", 404));
  }

  res.status(200).json({
    status: true,
    message: "Kundli profile deleted successfully",
    data: { profile },
  });
});
