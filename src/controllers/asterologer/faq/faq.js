const Faq = require("../../../models/faq");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

exports.getAllFaqsForAstrologer = catchAsync(async (req, res) => {
  const { search, lang = "en" } = req.query;

  let query = { type: "astrologer" };

  if (search?.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "question.en": regex },
      { "question.hi": regex },
      { "answer.en": regex },
      { "answer.hi": regex },
    ];
  }

  const faqs = await Faq.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .lean();   // lean() for better performance

  const preferredLang = lang || "en";

  const flattenedFaqs = faqs.map((faq) => {
    const obj = { ...faq };

    // ✅ Fixed: Proper localization
    obj.question = getLocalizedValue(faq.question, preferredLang) || 
                   faq.question?.en || 
                   "";

    obj.answer = getLocalizedValue(faq.answer, preferredLang) || 
                 faq.answer?.en || 
                 "";

    // Optional: Remove _id and __v if not needed
    // delete obj._id;
    // delete obj.__v;

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "FAQs fetched successfully",
    data: flattenedFaqs,
    usedLanguage: preferredLang,
  });
});