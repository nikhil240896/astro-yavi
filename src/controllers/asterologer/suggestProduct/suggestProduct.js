const SuggestedProduct = require("../../../models/suggestedProduct");
const ChatSession = require("../../../models/chatSession");
const Notification = require("../../../models/notification");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");
const pagination = require("../../../utils/pagination");
const { chatNotificaion } = require("../../firebaseNotification/chatNotification");
const User = require("../../../models/user");

// ====================== CREATE MULTIPLE SUGGESTED PRODUCTS ======================
// exports.createSuggestedProduct = catchAsync(async (req, res, next) => {
//   const { products, remark, chatSession, user } = req.body;

//   console.log(">>>>>>>>>>>>>>>>>>>", req.body)

//   const astrologerId = req.user._id;

//   /*
//     Expected Payload:

//     {
//       "user":"USER_ID",
//       "remark":"Suggested for you",
//       "chatSession":"CHAT_SESSION_ID",
//       "products":[
//         {
//           "item":"ITEM_ID_1",
//           "onModel":"Product"
//         },
//         {
//           "item":"ITEM_ID_2",
//           "onModel":"Product"
//         },
//         {
//           "item":"ITEM_ID_3",
//           "onModel":"Pooja"
//         }
//       ]
//     }
//   */

//   if (!products || !Array.isArray(products) || !products.length) {
//     return next(
//       new AppError("Products array is required", 400)
//     );
//   }

//   const chatSess = await ChatSession.findById(chatSession);
//   const userId = chatSess.user;

//   const allowedModels = [
//     "ReikiHealing",
//     "VhirguVastu",
//     "Product",
//     "Pooja",
//   ];

//   // Validate each product object
//   for (const product of products) {
//     if (!product.item) {
//       return next(
//         new AppError("Each product must contain item", 400)
//       );
//     }

//     if (!product.onModel) {
//       return next(
//         new AppError("Each product must contain onModel", 400)
//       );
//     }

//     if (!allowedModels.includes(product.onModel)) {
//       return next(
//         new AppError(
//           `Invalid onModel: ${product.onModel}`,
//           400
//         )
//       );
//     }
//   }

//   // Prepare multiple documents
//   const documents = products.map((product) => ({
//     item: product.item,
//     onModel: product.onModel,
//     user,
//     astrologer: astrologerId,
//     remark: remark || "",
//     chatSession: chatSession || null,
//   }));

//   // Insert multiple documents
//   const createdSuggestions = await SuggestedProduct.insertMany(
//     documents
//   );

//   const notifications = createdSuggestions.map((suggestion) => ({
//     recipient: userId,
//     recipientModel: "User",

//     sender: null,
//     senderModel: null,

//     title: "New Recommendation Received",
//     message: "Your astrologer has recommended a product/service for you. Tap to view the recommendation.",

//     type: "suggestedProduct",

//     referenceId: suggestion._id,
//     referenceModel: "SuggestedProduct",
//   }));

//   await Notification.insertMany(notifications);

//   res.status(201).json({
//     status: true,
//     message: "Suggested products created successfully",
//     totalCreated: createdSuggestions.length,
//     data: createdSuggestions,
//   });
// });



exports.createSuggestedProduct = catchAsync(async (req, res, next) => {
  const { products, remark, chatSession, user } = req.body;

  const astrologerId = req.user._id;

  if (!products || !Array.isArray(products) || !products.length) {
    return next(new AppError("Products array is required", 400));
  }

  if (!chatSession) {
    return next(new AppError("chatSession is required", 400));
  }

  const chatSess = await ChatSession.findById(chatSession);
  if (!chatSess) {
    return next(new AppError("Chat session not found", 404));
  }

  const userId = chatSess.user || user;
  if (!userId) {
    return next(new AppError("User not found on chat session", 400));
  }

  const userDoc = await User.findById(userId).select(
    "name preferredLanguage fcmToken profileImage",
  );
  if (!userDoc) {
    return next(new AppError("User not found", 404));
  }

  const allowedModels = ["ReikiHealing", "VhirguVastu", "Product", "Pooja"];

  for (const product of products) {
    if (!product.item) {
      return next(new AppError("Each product must contain item", 400));
    }
    if (!product.onModel) {
      return next(new AppError("Each product must contain onModel", 400));
    }
    if (!allowedModels.includes(product.onModel)) {
      return next(new AppError(`Invalid onModel: ${product.onModel}`, 400));
    }
  }

  const documents = products.map((product) => ({
    item: product.item,
    onModel: product.onModel,
    user: userId,
    astrologer: astrologerId,
    remark: remark || "",
    chatSession: chatSession || null,
  }));

  const createdSuggestions = await SuggestedProduct.insertMany(documents);

  const title = "New Recommendation Received";
  const message =
    remark?.trim() ||
    "Your astrologer has recommended a product/service for you. Tap to view the recommendation.";

  // ─── In-app notifications (one per suggestion) ───
  const notifications = createdSuggestions.map((suggestion) => ({
    recipient: userId,
    recipientModel: "User",
    sender: astrologerId,
    senderModel: "Astrologer",
    title,
    message,
    type: "suggestedProduct",
    referenceId: suggestion._id,
    referenceModel: "SuggestedProduct",
  }));

  await Notification.insertMany(notifications);

  // ─── FCM (one push for the whole batch) ───
  if (userDoc.fcmToken) {
    try {
      await chatNotificaion(userDoc.fcmToken, title, message, {
        type: "suggestedProduct",
        chatSessionId: String(chatSession || ""),
        astrologerId: String(astrologerId || ""),
        count: String(createdSuggestions.length),
        suggestionId: String(createdSuggestions[0]?._id || ""),
        remark: String(remark || ""),
      });
    } catch (err) {
      console.error("createSuggestedProduct FCM error:", err.message);
    }
  }

  res.status(201).json({
    status: true,
    message: "Suggested products created successfully",
    totalCreated: createdSuggestions.length,
    data: createdSuggestions,
  });
});

// ====================== GET ALL SUGGESTED PRODUCTS ======================
exports.getMySuggestedProducts = catchAsync(async (req, res, next) => {
  const astrologerId = req.user._id;

  const {
    page: currentPage,
    limit: currentLimit,
  } = req.query;

  const preferredLang = req.user.preferredLanguage || "en";

  const query = {
    astrologer: astrologerId,
  };

  const { limit, skip, totalResult, totalPage } =
    await pagination(
      currentPage,
      currentLimit,
      SuggestedProduct,
      null,
      query
    );

  const suggestions = await SuggestedProduct.find(query)
    .populate("user", "name displayName")
    .populate("astrologer", "name")
    .populate("chatSession")
    .populate({
      path: "item",
      model: function (doc) {
        return doc.onModel;
      },
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const formatted = suggestions.map((suggestion) => {
    const obj = suggestion.toObject();

    if (obj.item) {
      const item = obj.item;

      // Normalize name
      item.name =
        getLocalizedValue(item.name, preferredLang) || "";

      // Normalize description
      item.description =
        getLocalizedValue(
          item.description || item.shortDescription,
          preferredLang
        ) || "";

      // Normalize image
      item.image =
        item.image || item.thumbImage || "";

      // Keep only required keys
      obj.item = {
        _id: item._id,
        name: item.name,
        description: item.description,
        image: item.image,
      };
    }

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Suggested products fetched successfully",
    totalResult,
    totalPage,
    currentPage: Number(currentPage) || 1,
    limit: Number(limit),
    data: formatted,
    usedLanguage: preferredLang,
  });
});

// ====================== GET SINGLE SUGGESTED PRODUCT ======================
exports.getSuggestedProduct = catchAsync(async (req, res, next) => {
  const preferredLang = req.user.preferredLanguage || "en";

  const suggestion = await SuggestedProduct.findById(
    req.params.id
  )
    .populate("user", "name displayName")
    .populate("astrologer", "name")
    .populate("chatSession")
    .populate({
      path: "item",
      model: function (doc) {
        return doc.onModel;
      },
    });

  if (!suggestion) {
    return next(
      new AppError("Suggested product not found", 404)
    );
  }

  const obj = suggestion.toObject();

  if (obj.item) {
    const item = obj.item;

    // Normalize localized fields
    item.name =
      getLocalizedValue(item.name, preferredLang) || "";

    item.description =
      getLocalizedValue(
        item.description || item.shortDescription,
        preferredLang
      ) || "";

    item.image =
      item.image || item.thumbImage || "";

    // Keep only required keys
    obj.item = {
      _id: item._id,
      name: item.name,
      description: item.description,
      image: item.image,
    };
  }

  res.status(200).json({
    status: true,
    message: "Suggested product detail fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});
