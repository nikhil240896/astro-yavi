const express = require("express");
const bodyParser = require("body-parser");
const {
  signUp,
  initiateKnowlarityCall,
} = require("../controllers/user/authController/signUp");
const { otpVerify } = require("../controllers/user/authController/otpVerify");
const {
  userAuthenticate,
} = require("../controllers/user/authController/userAuthenticate");
const {
  shiprocketAuthenticate,
} = require("../controllers/user/authController/shiprocketAuthenticate");
const { getProfile } = require("../controllers/user/authController/getProfile");
const {
  updateProfile,
} = require("../controllers/user/authController/updateProfile");

const fileUploader = require("../middleware/fileUploader");
const {
  getAllAstrologers,
  getAstrologer,
  universalSearch,
  getLiveAstrologers,
} = require("../controllers/user/asterologer/asterologer");
const {
  getAstrologerSlots,
  bookConsultationSlots,
  cancelConsultationBooking,
  getMyBookingHistory,
} = require("../controllers/user/consultation/consultation");
const { getAllBlogs, getBlog } = require("../controllers/user/blog/blog");
const { getAllFaqsForUser } = require("../controllers/user/faq/faq");
const {
  getDailyHoroscope,
  getpersonalisedHoroscope,
  getKundliDetails,
  matchKundli,
  getTomorrowHoroscope,
  getYesterdayHoroscope,
  getMonthlyHoroscope,
  getYearlyHoroscope,
  // getPanchangDetails,
  getWeeklyHoroscope,
  getActiveUsersHoroscopes,
  getHoroscopeByDOB,
} = require("../controllers/user/horoscope/horoscope");
const {
  getAllSpecialities,
} = require("../controllers/admin/speciality/speciality");
const { getAllLanguages } = require("../controllers/admin/language/language");
const {
  getSunAndMoonDetails,
  getPanchangDetails,
  getChandramasaDetails,
  getSamvatDetails,
  getNakshatraDetails,
  getSuryaNakshatraDetails,
  getTithiDetails,
  getYogaDetails,
  getKaranaDetails,
  getRituAndAyanaDetails,
  getAuspiciousTimings,
  getInauspiciousTimings,
  getNivasAndShoolDetails,
  getOtherCalendarsAndEpoch,
  getChandrashtamaDetails,
  getGrahGocharDetails,
  getPlanetNakshatraTransit,
  getPlanetRetrogradeTransit,
  getPlanetCombustionTransit,
  getChoghadiyaDetails,
} = require("../controllers/user/panchang/panchang");
const {
  getBasicAstroDetails,
  getPlanetaryPositions,
  getHoroscopeChart,
  getVimshottariDasha,
  getKaalSarpaDosha,
  getManglikDosha,
  getAscendantReport,
  getCompositeFriendship,
  getBhavaKundli,
  getPlanetAnalysis,
} = require("../controllers/user/kundli/kundli");
const {
  getKpPlanetaryPositions,
  getKpCuspal,
  getKpCuspalSub,
  getKpPlanetarySub,
  getKpPlanetaryCuspalSignificatorTable,
} = require("../controllers/user/kundli/kpKundli");
const {
  getJaiminiPlanetaryPositions,
  getJaiminiPadas,
  getJaiminiKarakamshaLagna,
  getJaiminiCharaDasha,
  getSwamsaChart,
} = require("../controllers/user/kundli/jaiminiAstrology");
const {
  getMahaDashaAnalysis,
  getAntarDashaAnalysis,
  getPratyantarDashaAnalysis,
} = require("../controllers/user/kundli/dashaAnalysis");
const {
  getKaalChakraDasha,
} = require("../controllers/user/kundli/kaalChakraDasha");
const { getYogas } = require("../controllers/user/kundli/yogas");
const { getSadheSati } = require("../controllers/user/kundli/sadheSati");
const { getPitraDosha } = require("../controllers/user/kundli/pitraDosha");
const {
  getRudrakshaSuggestion,
} = require("../controllers/user/kundli/rudrakshaSuggestion");
const {
  getGemstoneSuggestion,
} = require("../controllers/user/kundli/gemstoneSuggestion"); //
const {
  getSudarshanaChakra,
} = require("../controllers/user/kundli/sudarshanChakra");
const { getShadbala } = require("../controllers/user/kundli/shadbala");
const { getYoginiDasha } = require("../controllers/user/kundli/yoginiDasha");
const {
  getVargottamaPlanets,
} = require("../controllers/user/kundli/vargottamaPlanets");
const { getBhavBala } = require("../controllers/user/kundli/bhavBala");
const {
  getShaniAshtamShani,
} = require("../controllers/user/kundli/shaniAshtamShani");
const {
  getBhavaAnalysis,
} = require("../controllers/user/kundli/bhavaAnalysis");
const {
  getPlanetRemedies,
} = require("../controllers/user/kundli/planetRemedies");
const {
  getBhinnashtakvargaAshtakvarga,
  getSarvashtakavarga,
  getPrastharaChakra,
} = require("../controllers/user/kundli/bhinnashtakVarga");
const {
  getVarshaPravesh,
  getVarshphalPlanetaryPositions,
  getMuntha,
  getVarshphalChart,
} = require("../controllers/user/kundli/lalKitab/varshphal/varshphal");
const {
  getLalKitabPlanetaryPositions,
  getLalKitabHoroscopeChart,
  getLalKitabHousePosition,
  getLalKitabConjunctions,
  getLalKitabTeva,
  getLalKitabPlanetAnalysis,
  getLalKitabDasha,
  getLalKitabPlanetTypes,
  getLalKitabMahadashaContent,
  getLalKitabAntardashaContent,
  getLalKitabDebts,
  getLalKitabHouseSignification,
} = require("../controllers/user/kundli/lalKitab/lalKitab");
const {
  createKundliProfile,
  getMyKundliProfiles,
  getKundliProfileById,
  updateKundliProfile,
  deleteKundliProfile,
} = require("../controllers/user/kundliProfile/kundliProfile");
const {
  createKundliMatchProfile,
  getAllKundliMatchProfilesByUserId,
  getKundliMatchProfileById,
  updateKundliMatchProfile,
  deleteKundliMatchProfile,
} = require("../controllers/user/kundliMatchProfile/kundliMatchProfile");
const {
  getAllPrivacyPolicies,
} = require("../controllers/admin/privacyPolicy/privacyPolicy");
const {
  getAllTermsAndConditions,
} = require("../controllers/admin/termsAndCondition/termsAndCondition");
const { getAllAboutUs } = require("../controllers/admin/aboutUs/aboutUs");
const {
  deleteAccount,
} = require("../controllers/user/authController/deleteAccount");
const {
  sendDeleteAccountOtp,
  verifyDeleteAccountOtp,
} = require("../controllers/admin/deleteAccount/deleteAccount");
const { getAllBanners } = require("../controllers/user/banner/banner");
const {
  getAllGiftCards,
  sendGiftCard,
  sendGiftCardToBot,
  sendTempleOffering,
} = require("../controllers/user/giftCard/giftCard");
const {
  getAllRechargePlans,
} = require("../controllers/user/rechargePlan/rechargePlan");
const { getAllServices } = require("../controllers/user/service/service");
const {
  rechargeWallet,
  testWalletRecharge,
  getWalletBalance,
  walletWebhook,
} = require("../controllers/user/wallet/wallet");
const {
  getTransactionHistory,
} = require("../controllers/user/transaction/transaction");
const {
  getChatRequests,
  getChatSession,
  getSessionMessage,
  setNotRespond,
  getUserActiveChatSession,
  mySession,
  getAllChatSession,
} = require("../controllers/user/chat/chat");
const {
  getAllPlans,
  getPlan,
} = require("../controllers/user/horoscopePlan/horoscopePlan");
const {
  createHoroscopeTransaction,
  verifyIndiconnectHoroscopeTransaction,
} = require("../controllers/user/horoscopeTransaction/horoscopeTransaction");
const {
  getPlatformSetting,
  checkFreeChatEligibility,
} = require("../controllers/admin/platformSetting/platformSetting");
const {
  createRequestMember,
  getAllRequestMembers,
  getRequestMember,
  updateRequestMember,
  deleteRequestMember,
} = require("../controllers/user/requestMember/requestMember");
const {
  fileMessages,
  whatsappFileMessages,
} = require("../controllers/user/messageOperation");
const { notifyAstrologer } = require("../controllers/user/notify/notify");
const {
  getAllCategories,
  getCategory,
} = require("../controllers/user/category/category");
const {
  getAllSubCategories,
  getSubCategoriesByCategory,
  getSubCategory,
} = require("../controllers/user/subCategory/subCategory");
const {
  getAllProducts,
  getProduct,
} = require("../controllers/user/product/product");
const {
  getAllPoojaCategories,
  getPoojaCategory,
} = require("../controllers/user/poojaCategory/poojaCategory");
const {
  getAllPoojas,
  getUpcomingGroupPoojas,
  getPooja,
  getSamagriByPooja,
  getAstrologersByPooja,
  getUpcomingAstrologerSlots,
} = require("../controllers/user/pooja/pooja");
const {
  createRating,
  getAstroRating,
} = require("../controllers/user/rating/rating");
const {
  createBotRating,
  getBotRating,
} = require("../controllers/user/botRating/botRating");
const {
  addToCart,
  getCart,
  updateCartQuantity,
  removeFromCart,
  clearCart,
} = require("../controllers/user/productCart/productCart");
const {
  createShipping,
  getAllShippings,
  getShipping,
  updateShipping,
  deleteShipping,
} = require("../controllers/user/shipping/shipping");
const {
  getUserNotifications,
  getUserNotificationDetail,
  markAllUserNotificationsAsRead,
  deleteUserNotification,
} = require("../controllers/user/notification/notification");
const {
  createProductTransaction,
  productTransactionWebhook,
  getAllProductTransactions,
  getProductTransaction,
  cancelProductTransaction,
  handleManualOrderSuccess,
  trackOrder,
  shiprocketWebhook,
} = require("../controllers/user/productTransaction/productTransaction");
const {
  createPoojaTransaction,
  getMyPoojaTransactions,
  getMyPoojaTransaction,
  testWebhookPooja,
  userAcceptPoojaAction,
  userRejectPoojaAction,
  userCancelPooja,
  poojaTransactionWebhook,
  // handleManualPoojaSuccess,
} = require("../controllers/user/poojaTransaction/poojaTransaction");
const {
  createPoojaRequestForm,
  getMyPoojaRequests,
  getPoojaRequest,
  deletePoojaRequest,
} = require("../controllers/user/poojaRequestForm/poojaRequestForm");
const {
  getAllPoojaSchedulesByPooja,
} = require("../controllers/user/poojaSchedule/poojaSchedule");
const {
  getAllReikiHealings,
  getReikiHealing,
} = require("../controllers/user/reikiHealing/reikiHealing");
const {
  getAllVhirguVastu,
  getVhirguVastu,
} = require("../controllers/user/vhirguVastu/vhirguVastu");
const {
  createVhirguVastuTransaction,
  getAllVhirguVastuTransactions,
  getVhirguVastuTransaction,
  updateVhirguVastuTransaction,
  verifyIndiconnectVhirguVastuTransaction,
} = require("../controllers/user/vhirguvastutransaction/vhirguvastutransaction");
const {
  createReikiHealingTransaction,
  verifyIndiconnectReikiHealingTransaction,
  getAllReikiHealingTransactions,
  getReikiHealingTransaction,
  updateReikiHealingTransaction,
} = require("../controllers/user/reikiHealingTransaction/reikiHealingTransaction");
const {
  uploadPalmDocument,
  getMyPalmDocuments,
  getPalmDocument,
  deletePalmDocument,
} = require("../controllers/user/palmDocument/palmDocument");
const {
  getAllTarrotCategories,
  getTarrotCategory,
} = require("../controllers/user/tarrotCategory/tarrotCategory");
const {
  getAllTarrots,
  getTarrot,
} = require("../controllers/user/tarrot/tarrot");
const {
  getAllReportCategories,
  getReportCategory,
} = require("../controllers/user/reportCategory/reportCategory");

const {
  getAllReportPackages,
  getReportPackage,
} = require("../controllers/user/reportPackage/reportPackage");

const {
  getAllVariants,
  getVariant,
} = require("../controllers/user/reportPackageVariant/reportPackageVariant");

const {
  getAllReportSubTypes,
  getReportSubType,
} = require("../controllers/user/reportSubType/reportSubType");

const {
  getMySuggestions,
  getMySuggestion,
} = require("../controllers/user/suggestProduct/suggestProduct");

const {
  getAllVirtualTempleCategories,
  getVirtualTempleCategory,
} = require("../controllers/admin/virtualTempleCategory/virtualTempleCategory");
const {
  getAllVirtualTemples,
  getVirtualTemple,
} = require("../controllers/admin/virtualTemple/virtualTemple");
const {
  getAllSpirtualItems,
  getSpirtual,
} = require("../controllers/user/spirtual/spirtual");
const {
  createReportPackageTransaction,
  getMyReportPackageTransactions,
  getReportPackageTransaction,
  reportTransactionWebhook,
  testReportPackageTransaction,
  generatePdfForTransaction,
} = require("../controllers/user/reportPackageTransaction/reportPackageTransaction");
const {
  knowlarityWebhook,
} = require("../controllers/user/knowlarityWebhook/knowlarityWebhook");
const {
  createSupportTicket,
  getMySupportTickets,
  getSupportTicketDetail,
} = require("../controllers/user/support/support");
const horoscopeApiAuth = require("../middleware/horoscopeApiAuth");
const whatsApiAuth = require("../middleware/whatsApiAuth");
const {
  sendMessageThroughWhatsapp,
} = require("../controllers/user/whatsappMessage/whatsappMessage");
const {
  createChatSessionForWhatsapp,
} = require("../controllers/user/whatsappMessage/whatsappChatSession");
const {
  updateNotificationSettings,
  getNotificationSettings,
} = require("../controllers/user/notificationSetting/notificationSetting");
const {
  createOrRemoveFavouriteAstrologer,
  getFavouriteAstrologers,
} = require("../controllers/user/favouriteAstrologer/favouriteAstrologer");
const {
  createReportAstrologer,
} = require("../controllers/user/reportAstrologer/reportAstrologer");
const {
  getMandatoryUpdate,
} = require("../controllers/admin/mandatoryUpdate/mandatoryUpdate");

const {
  getAllAppServices,
} = require("../controllers/admin/appService/appService");

const {
  getAllBots,
  getBotById,
  initEmbed,
  getTurnCredentials,
  initEmbedWithCredentials,
  sendChatbotMessage,
  getUserChatbotMessages,
} = require("../controllers/user/bot/bot");

const {
  getAllBotSpecialities,
  getBotSpeciality,
} = require("../controllers/user/botSpeciality/botSpeciality");

const {
  toggleFavouriteBot,
  getMyFavouriteBots,
} = require("../controllers/user/favouriteBot/favouriteBot");
const {
  getConsultationSupportStatus,
  createConsultationSupport,
} = require("../controllers/user/consultationSupport/consultationSupport");
const {
  getSupportMessages,
  sendSupportMessage,
  deleteSupportMessageForMe,
} = require("../controllers/user/sessionSupportMessage/sessionSupportMessage");
const { getPoojaSlots } = require("../controllers/user/poojaSlot/poojaSlot");
const {
  consultFileMessages,
} = require("../controllers/user/consultationMessageOperation");

const { getAllCoupons } = require("../controllers/user/coupon/coupon");
const {
  getSubPlanetPositions,
  getSubPlanetChart,
} = require("../controllers/user/kundli/subPlanets");
const {
  getVarshphalVarshaPravesh,
  getVarshphalVarshphalBasicAstroDetails,
  getVarshphalVarshphalPlanetaryPositions,
  getVarshphalVarshphalHoroscopeChart,
  getVarshphalVarshphalTajikaAspect,
  getVarshphalVarshphalMuntha,
  getVarshphalVarshphalPanchadhikari,
  getVarshphalVarshphalTriPatakiChakra,
  getVarshphalVarshphalMuddaDasha,
  getVarshphalVarshphalYoginiDasha,
  getVarshphalVarshphalPatyaniniDasha,
  getVarshphalVarshphalPlanetaryStrengths,
  getVarshphalVarshphalSahams,
  getVarshphalVarshphalYogas,
} = require("../controllers/user/kundli/varshphal");

const {
  getCoreNumbers,
} = require("../controllers/user/numerology/coreNumbers");
const {
  getNameCorrection,
  getLoshuGrid,
  getZodiacPlanetNumber,
  getLuckNumerology,
  getNameNumber,
  getBirthdayNumber,
  getMissingNumbers,
  getDriverAndConductorNumbers,
  getTwoNumbersArrows,
  getThreeNumbersArrows,
  getRepeatingNumbers,
  getYearlyPrediction,
  getNumerologyGemstones,
  getBusinessNameCorrection,
} = require("../controllers/user/numerology/chaldeanNumerology");
const {
  getNewMobileNumber,
  analyzeMobileNumber,
} = require("../controllers/user/numerology/mobileNumerology");

const { getAllTagsText, getTagText } = require("../controllers/user/tag/tag");

const {
  getAllCities,
  getCity,
} = require("../controllers/asterologer/city/city");

const {
  sendUserPoojaSupportMessage,
  getUserPoojaSupportMessages,
} = require("../controllers/user/poojaSupportMessage/poojaSupportMessage");

const router = express.Router();

// router.get("/userData/:id", async (req, res) => {
//   const id = req.params.id;
//   const User = require("../models/user");
//   const user = await User.findById(id);
//   const name = user.name.get("hi");

//   // const firstKey = user.name.keys().next().value;
//   // const name = firstKey ? user.name.get(firstKey) : "";
//   res.json({ name });
// });

//Authentication

router.post("/signUp", signUp);
router.post("/noned", initiateKnowlarityCall);
router.post("/verifyOtp", otpVerify);

//delete account
router.post("/deleteAccount/sendOtp", sendDeleteAccountOtp);
router.post("/deleteAccount/verifyOtp", verifyDeleteAccountOtp);

//privacy policy
router.get("/privacyPolicy", getAllPrivacyPolicies);

// terms and condition
router.get("/termsAndCondition", getAllTermsAndConditions);

// about us
router.get("/aboutUs", getAllAboutUs);

// language
router.route("/language").get(getAllLanguages);

router.post(
  "/send",
  fileUploader([{ name: "media", maxCount: 5 }], "chat-media"),
  fileMessages,
);

router.post(
  "/consultSend",
  fileUploader([{ name: "media", maxCount: 5 }], "chat-media"),
  consultFileMessages,
);

router.post(
  "/sendWhatsappMedia",
  fileUploader([{ name: "media", maxCount: 5 }], "whatsapp-chat-media"),
  whatsappFileMessages,
);

//auth middleware
router.use(userAuthenticate);

router.get("/profile", getProfile);
router.patch("/delteAccoutnt", deleteAccount);

router.patch(
  "/profile",
  fileUploader([{ name: "profileImage", maxCount: 1 }], "User"),
  updateProfile,
);

//asterologer
router.get("/asterologer", getAllAstrologers);
router.get("/asterologer/:id", getAstrologer);

//blog
router.get("/blog", getAllBlogs);
router.get("/blog/:id", getBlog);

//faq
router.get("/faq", getAllFaqsForUser);

router.route("/speciality").get(getAllSpecialities);

//horoscope
router.post("/dailyHoroscope", getDailyHoroscope);
router.post("/personalisedHoroscope", getpersonalisedHoroscope);
router.post("/horoscopeByDOB", getHoroscopeByDOB);
router.post("/tomorrowHoroscope", getTomorrowHoroscope);
router.post("/yesterdayHoroscope", getYesterdayHoroscope);
router.post("/monthlyHoroscope", getMonthlyHoroscope);
router.post("/yearlyHoroscope", getYearlyHoroscope);
router.post("/weeklyHoroscope", getWeeklyHoroscope);
router.get(
  "/activeUsersHoroscopes",
  horoscopeApiAuth,
  getActiveUsersHoroscopes,
); // active users horoscope

router.post("/kundli", getKundliDetails);
router.post("/matchKundli", matchKundli);
// router.post("/panchang", getPanchangDetails);

// panchang api
router.post("/sunAndMoon", getSunAndMoonDetails); //needed
router.post("/panchang", getPanchangDetails); // needed
router.post("/chandramasa", getChandramasaDetails);
router.post("/samvat", getSamvatDetails);
router.post("/nakshatra", getNakshatraDetails);
router.post("/suryaNakshatra", getSuryaNakshatraDetails);
router.post("/tithi", getTithiDetails);
router.post("/yoga", getYogaDetails);
router.post("/karana", getKaranaDetails);
router.post("/rituAndAyana", getRituAndAyanaDetails);
router.post("/auspiciousTimings", getAuspiciousTimings); //needed
router.post("/inauspiciousTimings", getInauspiciousTimings); //needed
router.post("/nivasAndShool", getNivasAndShoolDetails);
router.post("/otherCalendars", getOtherCalendarsAndEpoch);
router.post("/chandrashtama", getChandrashtamaDetails);
router.post("/grahGochar/:planet", getGrahGocharDetails);
router.post("/planetNakshatraTransit/:planet", getPlanetNakshatraTransit);
router.post("/planetRetrogradeTransit/:planet", getPlanetRetrogradeTransit);
router.post("/planetCombustionTransit/:planet", getPlanetCombustionTransit);
router.post("/choghadiya", getChoghadiyaDetails); //needed

// kundli api
router.post("/basicAstroDetails", getBasicAstroDetails);
router.post("/planetaryPositions", getPlanetaryPositions);
router.post("/planetAnalysis", getPlanetAnalysis);
router.post("/horoscopeChart", getHoroscopeChart);
router.post("/vimshottariDasha", getVimshottariDasha);
router.post("/kaalSarpaDosha", getKaalSarpaDosha); // not fetching result
router.post("/manglikDosha", getManglikDosha);
router.post("/ascendantReport", getAscendantReport);
router.post("/compositeFriendship", getCompositeFriendship);
router.post("/bhavaKundli", getBhavaKundli);
// kundli (kp)
router.post("/kp/planetary-positions", getKpPlanetaryPositions);
router.post("/kp/cuspal", getKpCuspal);
router.post("/kp/cuspal-sub", getKpCuspalSub);
router.post("/kp/planetary-sub", getKpPlanetarySub);
router.post(
  "/kp/planetary-cuspal-significator-table",
  getKpPlanetaryCuspalSignificatorTable,
);
// jaimini astrology
router.post("/jaimini/planetary-positions", getJaiminiPlanetaryPositions);
router.post("/jaimini/padas", getJaiminiPadas);
router.post("/jaimini/karakamsha-lagna", getJaiminiKarakamshaLagna);
router.post("/jaimini/chara-dasha", getJaiminiCharaDasha);
router.post("/jaimini/swamsa-chart", getSwamsaChart);

// Dasha Analysis
router.post("/dasha/maha-dasha-analysis", getMahaDashaAnalysis);
router.post("/dasha/antar-dasha-analysis", getAntarDashaAnalysis);
router.post("/dasha/pratyantar-dasha-analysis", getPratyantarDashaAnalysis);
// kaal chakra dasha
router.post("/kaalChakraDasha", getKaalChakraDasha);
// Yogas
router.post("/yogas", getYogas);
// Sadhe Sati
router.post("/sadheSati", getSadheSati);
// pitra dosha
router.post("/pitraDosha", getPitraDosha);
// rudraksha suggestion
router.post("/rudrakshaSuggestion", getRudrakshaSuggestion);
// gemstone suggestion
router.post("/gemstoneSuggestion", getGemstoneSuggestion);
// Bhinnashtakvarga
router.post("/bhinnashtakvarga/ashtakvarga", getBhinnashtakvargaAshtakvarga);
router.post("/bhinnashtakvarga/prasthara-chakra", getPrastharaChakra);
router.post("/bhinnashtakvarga/sarvashtakavarga/:chart", getSarvashtakavarga);

// sudarshan chakra
router.post("/sudarshanChakra", getSudarshanaChakra);
// shadbala
router.post("/shadbala", getShadbala);
// yogini dasha
router.post("/yoginiDasha", getYoginiDasha);
// vargotamma planets
router.post("/vargottamaPlanets", getVargottamaPlanets);
// bhav bala
router.post("/bhavBala", getBhavBala);
// shani ashtam shani
router.post("/shaniAshtamShani", getShaniAshtamShani);
// bhava analysis
router.post("/bhavaAnalysis", getBhavaAnalysis);
// planet remedies
router.post("/planetRemedies", getPlanetRemedies);

// lal kitaab (varshaphal)
router.post("/varshaPravesh", getVarshaPravesh);
router.post("/varshphalPlanetaryPositions", getVarshphalPlanetaryPositions);
router.post("/muntha", getMuntha);
router.post("/varshphalChart", getVarshphalChart);

// lal kitaab
router.post("/lalKitab/planetaryPositions", getLalKitabPlanetaryPositions);
router.post("/lalKitab/horoscopeChart", getLalKitabHoroscopeChart);
router.post("/lalKitab/housePosition", getLalKitabHousePosition);
router.post("/lalKitab/conjunctions", getLalKitabConjunctions);
router.post("/lalKitab/teva", getLalKitabTeva);
router.post("/lalKitab/planetAnalysis", getLalKitabPlanetAnalysis);
router.post("/lalKitab/dasha", getLalKitabDasha);
router.post("/lalKitab/planetTypes", getLalKitabPlanetTypes);
router.post("/lalKitab/mahadashaContent", getLalKitabMahadashaContent);
router.post("/lalKitab/antardashaContent", getLalKitabAntardashaContent);
router.post("/lalKitab/debts", getLalKitabDebts);
router.post("/lalKitab/houseSignification", getLalKitabHouseSignification);

// sub planets
router.post("/subPlanetPositions", getSubPlanetPositions);
router.post("/subPlaneChart", getSubPlanetChart);

// varshphal
router.post("/varshphalVarshaPravesh", getVarshphalVarshaPravesh);
router.post(
  "/varshphalBasicAstroDetails",
  getVarshphalVarshphalBasicAstroDetails,
);
router.post(
  "/varshphalPlanetaryPositions",
  getVarshphalVarshphalPlanetaryPositions,
);
router.post("/varshphalHoroscopeChart", getVarshphalVarshphalHoroscopeChart);
router.post("/varshphalTajikaAspect", getVarshphalVarshphalTajikaAspect);
router.post("/varshphalMuntha", getVarshphalVarshphalMuntha);
router.post("/varshphalPanchadhikari", getVarshphalVarshphalPanchadhikari);
router.post("/varshphalTriPatakiChakra", getVarshphalVarshphalTriPatakiChakra);
router.post("/varshphalMuddaDasha", getVarshphalVarshphalMuddaDasha);
router.post("/varshphalYoginiDasha", getVarshphalVarshphalYoginiDasha);
router.post("/varshphalPatyaniniDasha", getVarshphalVarshphalPatyaniniDasha);
router.post(
  "/varshphalPlanetaryStrengths",
  getVarshphalVarshphalPlanetaryStrengths,
);
router.post("/varshphalSahams", getVarshphalVarshphalSahams);
router.post("/varshphalYogas", getVarshphalVarshphalYogas);

// kundli profile
router
  .route("/kundliProfile")
  .post(createKundliProfile)
  .get(getMyKundliProfiles);
router
  .route("/kundliProfile/:id")
  .get(getKundliProfileById)
  .patch(updateKundliProfile)
  .delete(deleteKundliProfile);

// kundli match profile
router
  .route("/kundliMatchProfile")
  .post(createKundliMatchProfile)
  .get(getAllKundliMatchProfilesByUserId);
router
  .route("/kundliMatchProfile/:id")
  .get(getKundliMatchProfileById)
  .patch(updateKundliMatchProfile)
  .delete(deleteKundliMatchProfile);

//banner
router.get("/banner", getAllBanners);

//gift
router.get("/giftCard", getAllGiftCards);
router.post("/sentGiftCard", sendGiftCard);
router.post("/sendGiftCardToBot", sendGiftCardToBot);
router.post("/sentGiftCardMandir", sendTempleOffering);

//recahreg plan
router.get("/rechargePlan", getAllRechargePlans);

//services
router.get("/service", getAllServices);

//wallet
router.post("/wallet", rechargeWallet);
router.post(
  "/walletWebhook",
  bodyParser.raw({ type: "application/json" }),
  walletWebhook,
);
router.post("/testWalletWebhook", testWalletRecharge);
router.get("/wallet", getWalletBalance);

//transaction
router.get("/transaction", getTransactionHistory);

//chat
router.get("/chatRequest", getChatRequests);
router.get("/chatSession", getChatSession);
router.get("/chatSessionAll", getAllChatSession);
router.get("/mySession", mySession);
router.get("/sessionMessage/:id", getSessionMessage);
router.get("/notRespond/:id", setNotRespond);
router.get("/activeSession", getUserActiveChatSession);

//universal search
router.get("/universalSearch", universalSearch);

//horoscope
router.get("/horoscopePlan", getAllPlans);
router.get("/horoscopePlan/:id", getPlan);

// horoscope order
router.post("/horoscopeTransaction", createHoroscopeTransaction);
router.post(
  "/verifyHoroscopeTransaction",
  verifyIndiconnectHoroscopeTransaction,
);
// router.post(
//   "/horoscopeTransactionWebhook",
//   bodyParser.raw({ type: "application/json" }),
//   horoscopeWebhook,
// );

router.route("/platform").get(getPlatformSetting);
router.get("/freeChatEligibility", userAuthenticate, checkFreeChatEligibility);

//request member
router
  .route("/requestMember")
  .post(createRequestMember)
  .get(getAllRequestMembers);

router
  .route("/requestMember/:id")
  .get(getRequestMember)
  .patch(updateRequestMember)
  .delete(deleteRequestMember);

// Notify
router.post("/notifyAstrologer", userAuthenticate, notifyAstrologer);

//category
router.get("/category", getAllCategories);
router.get("/category/:id", getCategory);

//sub category
router.get("/subCategory", getAllSubCategories);
router.get("/subcategory/category/:categoryId", getSubCategoriesByCategory);
router.get("/subCategory/:id", getSubCategory);

//product
router.get("/product", getAllProducts);
router.get("/product/:id", getProduct);

//pooja category
router.get("/poojaCategory", getAllPoojaCategories);
router.get("/poojaCategory/:id", getPoojaCategory);

//pooja
router.get("/pooja", getAllPoojas);
router.get("/upcomingGroupPooja", getUpcomingGroupPoojas);
router.get("/pooja/:id", getPooja);
router.route("/poojaSamagriByPooja/:poojaId").get(getSamagriByPooja);
router.route("/astrologerByPooja/:poojaId").get(getAstrologersByPooja);
router.route("/upcomingAstrologerSlots").get(getUpcomingAstrologerSlots); // slots (new)
router.get("/poojaScheduleByPooja/:poojaId", getAllPoojaSchedulesByPooja); // not being used
router
  .route("/poojaRquest")
  .post(
    fileUploader([{ name: "images", maxCount: 5 }], "PoojaRequest"), // max 5 images
    createPoojaRequestForm,
  )
  .get(getMyPoojaRequests);

router
  .route("/poojaRquest/:id")
  .get(getPoojaRequest)
  .delete(deletePoojaRequest);

router
  .route("/poojaTransaction")
  .post(userAuthenticate, createPoojaTransaction)
  .get(userAuthenticate, getMyPoojaTransactions);

router
  .route("/poojaTransaction/:id")
  .get(userAuthenticate, getMyPoojaTransaction);

router.route("/verifyPoojaTransaction").post(testWebhookPooja); // verifyPoojaTransaction

// Reschedule / reassign proposed → user accept
router.post(
  "/poojaTransaction/:id/accept-action",
  userAuthenticate,
  userAcceptPoojaAction,
);

// Reschedule / reassign proposed → user reject → cancel + full refund
router.post(
  "/poojaTransaction/:id/reject-action",
  userAuthenticate,
  userRejectPoojaAction,
);

// User khud cancel (cancel charge apply ho sakta hai)
router.post("/poojaTransaction/:id/cancel", userAuthenticate, userCancelPooja);

router.post(
  "/poojaTransactionWebhook",
  bodyParser.raw({ type: "application/json" }),
  poojaTransactionWebhook,
);

// router.post("/verifyPoojaTransaction", handleManualPoojaSuccess);

//rating
router.post("/createRating", createRating);
router.get("/astrologerRating/:id", getAstroRating);

//product cart
router.route("/cart").post(addToCart).get(getCart);

router.route("/cart/quantity").patch(updateCartQuantity); // Update quantity
router.route("/cart/remove").post(removeFromCart); // Remove single item
router.route("/cart/clear").post(clearCart);

//shipping
router.route("/shipping").post(createShipping).get(getAllShippings);

router
  .route("/shipping/:id")
  .get(getShipping)
  .patch(updateShipping)
  .delete(deleteShipping);

//notification
router.get("/notification", getUserNotifications);
router.get("/notification/markAllAsRead", markAllUserNotificationsAsRead);
router.get("/notification/:id", getUserNotificationDetail);
router.delete("/notification/:id", deleteUserNotification);

//product transaction
router
  .route("/productTransaction")
  .post(createProductTransaction)
  .get(getAllProductTransactions);

router.route("/productTransaction/:id").get(getProductTransaction);
router.route("/productTransaction/cancel/:id").get(cancelProductTransaction);
router.get("/productTransaction/track/:id", trackOrder);
router.post(
  "/shipping/tracking-updates",
  shiprocketAuthenticate,
  shiprocketWebhook,
);

router.post(
  "/productTransactionWebhook",
  bodyParser.raw({ type: "application/json" }),
  productTransactionWebhook,
);

router.post("/verifyProductTransaction", handleManualOrderSuccess);

//reikiHealing
router.get("/reikiHealing", getAllReikiHealings);
router.get("/reikiHealing/:id", getReikiHealing);

router
  .route("/reikiHealingTransaction")
  .post(createReikiHealingTransaction)
  .get(getAllReikiHealingTransactions);

router
  .route("/reikiHealingTransaction/:id")
  .get(getReikiHealingTransaction)
  .patch(updateReikiHealingTransaction);

// ── Payment gateway callback (no auth — called by Indiconnect) ───────────────
router.post(
  "/verifyReikiHealingTransaction",
  verifyIndiconnectReikiHealingTransaction,
);

//vhirgu vastu
router.get("/vhirguVastu", getAllVhirguVastu);
router.get("/vhirguVastu/:id", getVhirguVastu);

// ── User routes (protected) ──────────────────────────────────────────────────
router
  .route("/vhirguVastuTransaction")
  .post(createVhirguVastuTransaction)
  .get(getAllVhirguVastuTransactions);

router
  .route("/vhirguVastuTransaction/:id")
  .get(getVhirguVastuTransaction)
  .patch(updateVhirguVastuTransaction);

// ── Payment gateway callback (no auth — called by Indiconnect) ───────────────
router.post(
  "/verifyVhirguVastuTransaction",
  verifyIndiconnectVhirguVastuTransaction,
);

router.get("/liveAsterologer", getLiveAstrologers);

//  astrologerslots
router.get("/astrologerSlots", getAstrologerSlots); // consultation slots
router.post("/bookSlot", bookConsultationSlots);
router.post("/cancelSlot", cancelConsultationBooking);
router.get("/historySlot", getMyBookingHistory);

//palmDocument
router
  .route("/palmDocument")
  .post(
    fileUploader(
      [
        { name: "rightPalmImage", maxCount: 1 },
        { name: "leftPalmImage", maxCount: 1 },
        { name: "faceImage", maxCount: 1 },
      ],
      "PalmDocument",
    ),
    uploadPalmDocument,
  )
  .get(getMyPalmDocuments);

router
  .route("/palmDocument/:id")
  .get(getPalmDocument)
  .delete(deletePalmDocument);

//tarrot category
router.get("/tarrotCategory", getAllTarrotCategories);
router.get("/tarrotCategory/:id", getTarrotCategory);

//tarrot
router.get("/tarrot", getAllTarrots);
router.get("/tarrot/:id", getTarrot);

// reportCategory
router.route("/reportCategory").get(getAllReportCategories);
router.route("/reportCategory/:id").get(getReportCategory);

// reportPackage
router.route("/reportPackage").get(getAllReportPackages);
router.route("/reportPackage/:id").get(getReportPackage);

// reportPackage variant
router.route("/reportPackageVariant").get(getAllVariants);
router.route("/reportPackageVariant/:id").get(getVariant);

// report subtypes
router.route("/reportSubtype").get(getAllReportSubTypes);
router.route("/reportSubtype/:id").get(getReportSubType);

//suggestions
router.get("/suggestions", getMySuggestions);
router.get("/suggestions/:id", getMySuggestion);

// virtual temple category
router.route("/virtualTempleCategory").get(getAllVirtualTempleCategories);
router.route("/virtualTempleCategory/:id").get(getVirtualTempleCategory);

// virtual temple
router.route("/virtualTemple").get(getAllVirtualTemples);
router.route("/virtualTemple/:id").get(getVirtualTemple);

//spirtual
router.route("/spirtual").get(getAllSpirtualItems);

router.get("/spirtual/:id", getSpirtual);

// report package transaction
router
  .route("/reportPackageTransaction")
  .post(createReportPackageTransaction)
  .get(getMyReportPackageTransactions);
router.route("/reportPackageTransaction/:id").get(getReportPackageTransaction);
router.post(
  "/reportPackageTransactionWebhook",
  bodyParser.raw({ type: "application/json" }),
  reportTransactionWebhook,
);
router.post(
  "/testReportPackageTransactionWebhook",
  testReportPackageTransaction,
);
router.get("/generateReportPackage/:id", generatePdfForTransaction);

router.post("/knowlarityWebhook", knowlarityWebhook);

router.post(
  "/supportTicket",
  fileUploader([{ name: "images", maxCount: 5 }]),
  createSupportTicket,
);

// Get My All Tickets
router.get("/supportTicket", getMySupportTickets);

// Get Single Ticket Detail
router.get("/supportTicket/:id", getSupportTicketDetail);

// whatsapp
router.post("/createWhatsappChatSession", createChatSessionForWhatsapp);
router.post("/mesageSentByUser", whatsApiAuth, sendMessageThroughWhatsapp);

// notification settings
router
  .route("/notificationSettings")
  .put(updateNotificationSettings)
  .get(getNotificationSettings);

// favoourite Astrologer
router.post(
  "/favouriteAstrologer",
  userAuthenticate,
  createOrRemoveFavouriteAstrologer,
);
router.get("/favouriteAstrologer", userAuthenticate, getFavouriteAstrologers);

// report astrologer
router
  .route("/reportAstrologer")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "ReportAstrologer"),
    createReportAstrologer,
  );

// mandatory update
router.route("/mandatoryUpdate/:type").get(getMandatoryUpdate);
router.get("/appService", getAllAppServices);

// bot
router.get("/bot/all", getAllBots);
router.get("/bot/all/:id", getBotById);
// router.post("/bot/init", initEmbed);
// router.get("/bot/turn-credentials/:session_token", getTurnCredentials);
router.post("/bot/init-with-credentials", initEmbedWithCredentials);
router.post("/bot/send-message", sendChatbotMessage);
router.get("/bot/messages", getUserChatbotMessages);

// bot speciality
router.get("/botSpeciality", getAllBotSpecialities);
router.get("/botSpeciality/:id", getBotSpeciality);

// bot rating
router.post("/createBotRating", createBotRating);
router.get("/getBotRating/:id", getBotRating);

// favourite bot
router.post("/favouriteBot/:id", toggleFavouriteBot);
router.get("/favouriteBot", getMyFavouriteBots);

//consultation support
router.get("/consultation-support/status", getConsultationSupportStatus);

router.post("/consultation-support", createConsultationSupport);

//support session message

// Get all messages
router.get("/support-session/:supportSessionId/messages", getSupportMessages);

// Send text + files
router.post(
  "/support-session/:supportSessionId/messages",
  fileUploader([{ name: "media", maxCount: 10 }], "SupportChat"),
  sendSupportMessage,
);

// Delete for me
router.delete("/support-message/:messageId", deleteSupportMessageForMe);
router.get("/poojaSlot", getPoojaSlots); // pooja slots

// coupons
router.get("/coupon", getAllCoupons);

// numerology
router.post("/numerology/coreNumbers", getCoreNumbers);

router.post("/numerology/nameCorrection", getNameCorrection);
router.post("/numerology/loshuGrid", getLoshuGrid);
router.post("/numerology/zodiacPlanetNumber", getZodiacPlanetNumber);
router.post("/numerology/luckNumerology", getLuckNumerology);
router.post("/numerology/nameNumber", getNameNumber);
router.post("/numerology/birthdayNumber", getBirthdayNumber);
router.post("/numerology/missingNumbers", getMissingNumbers);
router.post(
  "/numerology/driverAndConductorNumbers",
  getDriverAndConductorNumbers,
);
router.post("/numerology/twoNumbersArrows", getTwoNumbersArrows);
router.post("/numerology/threeNumbersArrows", getThreeNumbersArrows);
router.post("/numerology/repeatingNumbers", getRepeatingNumbers);
router.post("/numerology/yearlyPrediction", getYearlyPrediction);
router.post("/numerology/gemstones", getNumerologyGemstones);
router.post("/numerology/businessNameCorrection", getBusinessNameCorrection);

router.post("/numerology/newMobileNumber", getNewMobileNumber);
router.post("/numerology/analyzeMobileNumber", analyzeMobileNumber);

// Tags
router.get("/tagText", getAllTagsText);
router.get("/tagText/:id", getTagText);

// City
router.route("/city").get(getAllCities);
router.route("/city/:id").get(getCity);

// pooja support message
router
  .route("/poojaSupportMessage")
  .post(sendUserPoojaSupportMessage)
  .get(getUserPoojaSupportMessages);

module.exports = router;
