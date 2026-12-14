const Availability = require("../../../models/availability"); // adjust path
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");

exports.addOrUpdateAvailability = catchAsync(async (req, res, next) => {
  const advocateId = req.user._id;

  const { weeklySchedule } = req.body;

  if (!weeklySchedule) {
    return next(new AppError("weeklySchedule is required", 400));
  }

  // Optional: basic validation
  const validDays = [
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
    "sunday",
  ];

  for (const day of validDays) {
    if (weeklySchedule[day]) {
      const dayData = weeklySchedule[day];

      if (typeof dayData.isAvailable !== "boolean") {
        return next(
          new AppError(`isAvailable must be boolean for ${day}`, 400),
        );
      }

      if (dayData.isAvailable && (!dayData.slots || !Array.isArray(dayData.slots))) {
        return next(
          new AppError(`slots must be an array when ${day} is available`, 400),
        );
      }

      if (dayData.slots && Array.isArray(dayData.slots)) {
        for (const slot of dayData.slots) {
          if (!slot.startTime || !slot.endTime) {
            return next(
              new AppError(
                `Each slot must have startTime and endTime for ${day}`,
                400,
              ),
            );
          }
        }
      }
    }
  }

  const availability = await Availability.findOneAndUpdate(
    { advocate: advocateId },
    {
      advocate: advocateId,
      weeklySchedule,
      updatedAt: new Date(),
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
  const advocateId = req.user._id;

  let availability = await Availability.findOne({
    advocate: advocateId,
  });

  // Agar pehli baar hai to empty structure return kar do
  if (!availability) {
    availability = {
      advocate: advocateId,
      weeklySchedule: {
        monday: { isAvailable: false, slots: [] },
        tuesday: { isAvailable: false, slots: [] },
        wednesday: { isAvailable: false, slots: [] },
        thursday: { isAvailable: false, slots: [] },
        friday: { isAvailable: false, slots: [] },
        saturday: { isAvailable: false, slots: [] },
        sunday: { isAvailable: false, slots: [] },
      },
    };
  }

  res.status(200).json({
    status: true,
    message: "Availability fetched successfully",
    data: availability,
  });
});