// const catchAsync = require("../../../utils/catchAsync");
// const Astrologer = require("../../../models/asteroLogerSchema");

// // Helper function to get localized value with fallback
// const getLocalizedValue = (mapField, lang, fallback = "en") => {
//   if (!mapField || !(mapField instanceof Map)) return "";
//   return mapField.get(lang) || mapField.get(fallback) || "";
// };

// exports.getProfile = catchAsync(async (req, res) => {
//   const astrologerId = req.user._id;

//   const astrologerDoc = await Astrologer.findById(astrologerId)
//     .populate("speciality")
//     .select("-otp"); // exclude sensitive fields if needed

//   if (!astrologerDoc) {
//     return res.status(404).json({
//       status: false,
//       message: "Astrologer profile not found",
//     });
//   }

//   // Determine the language to use for response
//   const responseLang = astrologerDoc.preferredLanguage || "en";

//   // Transform the document to flatten translatable fields
//   const transformed = astrologerDoc.toObject();

//   // Flatten main translatable fields
//   transformed.name = getLocalizedValue(astrologerDoc.name, responseLang);
//   transformed.about = getLocalizedValue(astrologerDoc.about, responseLang);
//   transformed.qualification = getLocalizedValue(
//     astrologerDoc.qualification,
//     responseLang,
//   );
//   transformed.city = getLocalizedValue(astrologerDoc.city, responseLang);
//   transformed.state = getLocalizedValue(astrologerDoc.state, responseLang);
//   transformed.address = getLocalizedValue(astrologerDoc.address, responseLang);
//   transformed.gender =
//     getLocalizedValue(astrologerDoc.gender, responseLang) || "";

//   // Spoken languages (array per language)
//   transformed.language =
//     astrologerDoc.language?.get(responseLang) ||
//     astrologerDoc.language?.get("en") ||
//     [];

//   if (transformed.speciality && Array.isArray(transformed.speciality)) {
//     transformed.speciality = transformed.speciality.map((spec) => {
//       const specObj = { ...spec };
//       if (spec.name) {
//         specObj.name =
//           getLocalizedValue(spec.name, responseLang) ||
//           getLocalizedValue(spec.name, "en") ||
//           spec.name;
//       }
//       return specObj;
//     });
//   }

//   if (transformed.skill && Array.isArray(transformed.skill)) {
//     transformed.skill = transformed.skill.map((item) => {
//       const itemObj = { ...item };
//       if (item.name) {
//         itemObj.name =
//           getLocalizedValue(item.name, responseLang) ||
//           getLocalizedValue(item.name, "en") ||
//           item.name;
//       }
//       return itemObj;
//     });
//   }

//   delete transformed.__v;

//   res.status(200).json({
//     status: true,
//     message: "Profile fetched successfully",
//     data: {
//       astrologer: transformed,
//     },
//   });
// });

const catchAsync = require("../../../utils/catchAsync");
const Astrologer = require("../../../models/asteroLogerSchema");

// Helper function to get localized value with fallback
const getLocalizedValue = (mapField, lang, fallback = "en") => {
  if (!mapField || !(mapField instanceof Map)) return "";
  return mapField.get(lang) || mapField.get(fallback) || "";
};

// 👇 shared helper — avoids the `{ ...spec }` bug and the repeated blocks
const localizeRef = (ref, lang) => {
  const obj = ref.toObject ? ref.toObject() : ref;
  obj.name =
    getLocalizedValue(ref.name, lang) ||
    (ref.name instanceof Map ? ref.name.get("en") : "") ||
    "";
  return obj;
};

exports.getProfile = catchAsync(async (req, res) => {
  const astrologerId = req.user._id;

  const astrologerDoc = await Astrologer.findById(astrologerId)
    .populate("speciality")
    .populate("tags") // 👈 ADD
    .populate("cities") // 👈 ADD
    .select("-otp -__v");

  if (!astrologerDoc) {
    return res.status(404).json({
      status: false,
      message: "Astrologer profile not found",
    });
  }

  const responseLang = astrologerDoc.preferredLanguage || "en";
  const transformed = astrologerDoc.toObject();

  // ─── Flatten translatable fields ───
  transformed.name = getLocalizedValue(astrologerDoc.name, responseLang);
  transformed.displayName = getLocalizedValue(
    astrologerDoc.displayName,
    responseLang,
  );
  transformed.about = getLocalizedValue(astrologerDoc.about, responseLang);
  transformed.qualification = getLocalizedValue(
    astrologerDoc.qualification,
    responseLang,
  );
  transformed.city = getLocalizedValue(astrologerDoc.city, responseLang);
  transformed.state = getLocalizedValue(astrologerDoc.state, responseLang);
  transformed.address = getLocalizedValue(astrologerDoc.address, responseLang);
  transformed.gender =
    getLocalizedValue(astrologerDoc.gender, responseLang) || "";

  // Spoken languages array
  transformed.language =
    astrologerDoc.language?.get(responseLang) ||
    astrologerDoc.language?.get("en") ||
    [];

  // ─── Localize populated refs ───
  if (Array.isArray(transformed.speciality)) {
    transformed.speciality = transformed.speciality.map((spec) =>
      localizeRef(spec, responseLang),
    );
  }

  if (Array.isArray(transformed.tags)) {
    // 👈 ADD
    transformed.tags = transformed.tags
      .filter(Boolean) // drop nulls (deleted Tag refs)
      .map((tag) => localizeRef(tag, responseLang));
  }

  if (Array.isArray(transformed.cities)) {
    // 👈 ADD
    transformed.cities = transformed.cities
      .filter(Boolean) // drop nulls (deleted City refs)
      .map((city) => localizeRef(city, responseLang));
  }

  // Rating Average - Round to 1 decimal place
  if (transformed.ratingAverage !== undefined) {
    transformed.ratingAverage = Number(transformed.ratingAverage.toFixed(1));
  }

  delete transformed.__v;
  delete transformed.updatedAt;

  res.status(200).json({
    status: true,
    message: "Profile fetched successfully",
    data: {
      astrologer: transformed,
    },
  });
});
