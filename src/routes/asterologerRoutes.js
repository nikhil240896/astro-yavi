const express = require("express");
const {
  otpVerify,
} = require("../controllers/asterologer/authController/otpVerify");
const { signUp } = require("../controllers/asterologer/authController/signUp");
const {
  getProfile,
} = require("../controllers/asterologer/authController/getProfile");
const {
  asterologerAuthenticate,
} = require("../controllers/asterologer/authController/userAuthenticate");

const fileUploader = require("../middleware/fileUploader");
const {
  updateProfile,
  getPriceHistory,
  toggleAvailability,
} = require("../controllers/asterologer/authController/updateProfile");
const {
  deleteAccount,
} = require("../controllers/asterologer/authController/deleteAccount");
const {
  getAllFaqsForAstrologer,
} = require("../controllers/asterologer/faq/faq");
const {
  getAllSpecialities,
} = require("../controllers/admin/speciality/speciality");
const { getAllLanguages } = require("../controllers/admin/language/language");
const {
  getAllPrivacyPolicies,
} = require("../controllers/admin/privacyPolicy/privacyPolicy");
const {
  getAllTermsAndConditions,
} = require("../controllers/admin/termsAndCondition/termsAndCondition");
const {
  sendDeleteAccountOtp,
  verifyDeleteAccountOtp,
} = require("../controllers/admin/deleteAccount/deleteAccount");
const {
  getAstrologerPoojaTransactions,
  getAstrologerPoojaTransaction,
  astrologerAcceptPooja,
  astrologerRequestReject,
  astrologerProposeReschedule,
  astrologerStartPooja,
  astrologerCompletePooja,
} = require("../controllers/asterologer/poojaTransaction/poojaTransaction");
const {
  getChatRequests,
  getChatSession,
  getSessionMessage,
  getAstrologerActiveChatSession,
  getAstrologerActiveWhatsappChatSession,
  getAstrologerStats,
  getAstrologerStatsNew,
  getAstrologerEarningTransactions,
} = require("../controllers/asterologer/chat/chat");
const {
  userNotifyList,
  notifyToUser,
} = require("../controllers/asterologer/notify/notify");
const {
  verifyPan,
} = require("../controllers/asterologer/authController/panVerify");
const {
  verifyBank,
} = require("../controllers/asterologer/authController/bankVerify");
const {
  generateAadhaarOtp,
  verifyAadhaarOtp,
} = require("../controllers/asterologer/authController/aadhaarVerify");
const {
  getTransactionHistory,
  getPoojaTransactionHistory,
  getPoojaTransactionById,
  getAstrologerDateWiseStats,
} = require("../controllers/asterologer/transaction/transaction");
const { getAllServices } = require("../controllers/user/service/service");
const {
  createScheduleSession,
  getAllScheduleSessions,
  getScheduleSession,
  updateScheduleSession,
  deleteScheduleSession,
} = require("../controllers/asterologer/scheduleSession/scheduleSession");
const {
  createTag,
  getAllTags,
} = require("../controllers/asterologer/liveSessionTag/liveSessionTag");
const {
  getMyApprovedRatings,
  replyToRating,
} = require("../controllers/asterologer/rating/rating");
const {
  getAadhaarDetails,
} = require("../controllers/asterologer/authController/getAadhaarDetails");
const {
  createSuggestedProduct,
  getMySuggestedProducts,
  getSuggestedProduct,
} = require("../controllers/asterologer/suggestProduct/suggestProduct");
const { getRemedyByType } = require("../controllers/asterologer/remedy/remedy");
const {
  createPriceRequest,
  getAllPriceRequests,
  getPriceRequest,
  updatePriceRequest,
  updateOwnServices,
} = require("../controllers/asterologer/priceRequest/priceRequest");
const {
  createSupportTicket,
  getMySupportTickets,
  getSupportTicketDetail,
} = require("../controllers/asterologer/support/support");
const {
  getAstrologerNotifications,
  getAstrologerNotificationDetail,
  markAllAstrologerNotificationsAsRead,
  deleteAstrologerNotification,
} = require("../controllers/asterologer/notification/notification");
const {
  addOrUpdateAvailability,
  getAvailability,
} = require("../controllers/asterologer/astrologerAvailability/astrologerAvailability");
const {
  requestWithdrawal,
  getPayoutHistory,
  getWithdrawalDetail,
} = require("../controllers/asterologer/withdrawal/withdrawal");
const {
  getMandatoryUpdate,
} = require("../controllers/admin/mandatoryUpdate/mandatoryUpdate");
const {
  startPooja,
  notifyPoojaSchedule,
  completePooja, getPoojasByAstrologer
} = require("../controllers/asterologer/pooja/pooja");

const {
  createBankRequest,
  getMyBankRequests,
  getMyBankRequestDetail,
} = require("../controllers/asterologer/bankRequest/bankRequest");
const {
  createLeave,
  getLeaves,
  getLeave,
  deleteLeave,
} = require("../controllers/asterologer/leave/leave");
const {
  getAstrologerSlots,
  getAstrologerBookingHistory,
  notifyStartConsultation,
} = require("../controllers/user/consultation/consultation");
const {
  getConsultationSupportStatus,
  createConsultationSupport,
} = require("../controllers/user/consultationSupport/consultationSupport");
const {
  getSupportMessagesAstrologer,
  sendSupportMessageAstrologer,
  deleteSupportMessageForMeAstrologer,
} = require("../controllers/asterologer/sessionSupportMessage/sessionSupportMessage");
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
const { getKaalChakraDasha } = require("../controllers/user/kundli/kaalChakraDasha");
const { getYogas } = require("../controllers/user/kundli/yogas");
const { getSadheSati } = require("../controllers/user/kundli/sadheSati");
const { getPitraDosha } = require("../controllers/user/kundli/pitraDosha");
const { getRudrakshaSuggestion } = require("../controllers/user/kundli/rudrakshaSuggestion");
const { getGemstoneSuggestion } = require("../controllers/user/kundli/gemstoneSuggestion"); // 
const { getSudarshanaChakra } = require("../controllers/user/kundli/sudarshanChakra");
const { getShadbala } = require("../controllers/user/kundli/shadbala");
const { getYoginiDasha } = require("../controllers/user/kundli/yoginiDasha");
const { getVargottamaPlanets } = require("../controllers/user/kundli/vargottamaPlanets");
const { getBhavBala } = require("../controllers/user/kundli/bhavBala");
const { getShaniAshtamShani } = require("../controllers/user/kundli/shaniAshtamShani");
const { getBhavaAnalysis } = require("../controllers/user/kundli/bhavaAnalysis");
const { getPlanetRemedies } = require("../controllers/user/kundli/planetRemedies");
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
  getSubPlanetPositions,
  getSubPlanetChart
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
  createKundliProfile,
  getMyKundliProfiles,
  getKundliProfileById,
  updateKundliProfile,
  deleteKundliProfile,
} = require("../controllers/user/kundliProfile/kundliProfile")
const {
  createKundliMatchProfile,
  getAllKundliMatchProfilesByUserId,
  getKundliMatchProfileById,
  updateKundliMatchProfile,
  deleteKundliMatchProfile,
} = require("../controllers/user/kundliMatchProfile/kundliMatchProfile");
const { getCoreNumbers } = require("../controllers/user/numerology/coreNumbers");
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
  analyzeMobileNumber
} = require("../controllers/user/numerology/mobileNumerology");

const {
  getAllTagsText,
  getTagText,
} = require("../controllers/asterologer/tag/tag");
const {
  getAllCities,
  getCity,
} = require("../controllers/asterologer/city/city");

const {
  createAssignPoojaAstrologerSlot,
  getAllAssignPoojaAstrologerSlots,
  getAssignPoojaAstrologerSlot,
  updateAssignPoojaAstrologerSlot,
  deleteAssignPoojaAstrologerSlot,
} = require("../controllers/asterologer/assignPoojaAstrologerSlot/assignPoojaAstrologerSlot");

const { 
  checkAstrologerAvailability,
  updatePoojaSchedule,
 } = require("../controllers/asterologer/checkAvailability/checkAvailability");

const {
  sendAstrologerPoojaSupportMessage,
  getAstrologerPoojaSupportMessages,
} = require("../controllers/asterologer/poojaSupportMessage/poojaSupportMessage");

const {
  createAstrologerReassignmentRequest,
  getAllAstrologerReassignmentRequests,
  getAstrologerReassignmentRequest,
} = require("../controllers/asterologer/astrologerReassignmentRequest/astrologerReassignmentRequest");

const router = express.Router();

//Authentication
router.post("/signUp", signUp);
router.post("/verifyOtp", otpVerify);

router.post("/verifyPan", verifyPan);

router.post("/aadhaar/otp/generate", generateAadhaarOtp);
router.post("/aadhaar/otp/verify", verifyAadhaarOtp);

router.route("/speciality").get(getAllSpecialities);
router.route("/language").get(getAllLanguages);

//faq
router.get("/faq", getAllFaqsForAstrologer);

//delete account
router.post("/deleteAccount/sendOtp", sendDeleteAccountOtp);
router.post("/deleteAccount/verifyOtp", verifyDeleteAccountOtp);

//privacy policy
router.get("/privacyPolicy", getAllPrivacyPolicies);

// terms and condition
router.get("/termsAndCondition", getAllTermsAndConditions);

// mandatory update
router.route("/mandatoryUpdate/:type").get(getMandatoryUpdate);

//auth middleware
router.use(asterologerAuthenticate);

router.post("/verifyBank", verifyBank);

router.get("/astrologerAadhaarData", getAadhaarDetails);
router.get("/profile", getProfile);
router.patch("/deleteAccoutnt", deleteAccount);
router.patch(
  "/profile",
  fileUploader(
    [
      { name: "profileImage", maxCount: 1 },
      { name: "adharFrontImage", maxCount: 1 },
      { name: "adharBackImage", maxCount: 1 },
      { name: "panImage", maxCount: 1 },
      { name: "bankPassbookImage", maxCount: 1 },
      { name: "cancelChecqueImage", maxCount: 1 },
      { name: "gallery", maxCount: 10 },
      { name: "achivmentImage", maxCount: 10 },
    ],
    "Astrologer",
  ),
  updateProfile,
);

router.get("/priceHistory", getPriceHistory);

//chat
router.get("/chatRequest", getChatRequests);
router.get("/chatSession", getChatSession);
router.get("/sessionMessage/:id", getSessionMessage);
router.get("/activeSession", getAstrologerActiveChatSession);
router.get("/activeWhatsappSession", getAstrologerActiveWhatsappChatSession);
router.get("/consultationStats", getAstrologerStats);
router.get("/consultationStatsNew", getAstrologerStatsNew);
router.get("/earningsTransactions", getAstrologerEarningTransactions);
router.get("/consultationStatsDatewise", getAstrologerDateWiseStats);
router.get("/transaction", getTransactionHistory);
router.route("/poojaTransaction").get(getAstrologerPoojaTransactions);
router.route("/poojaTransaction/:id").get(getAstrologerPoojaTransaction);

router.post("/poojaTransaction/:id/start", astrologerStartPooja);

router.post("/poojaTransaction/:id/complete", astrologerCompletePooja);

// Accept booking
router.post(
  "/poojaTransaction/:id/accept",

  astrologerAcceptPooja,
);

// Reject request → admin approval
router.post(
  "/poojaTransaction/:id/request-reject",

  astrologerRequestReject,
);

// Propose new date/time → user accept/reject
router.post("/poojaTransaction/:id/reschedule", astrologerProposeReschedule);

//notify
router.get("/userNotifyList", userNotifyList);
router.post("/userNotifyList", notifyToUser);

//services
router.get("/service", getAllServices);

//schedule session
router
  .route("/scheduleSession")
  .post(asterologerAuthenticate, createScheduleSession)
  .get(asterologerAuthenticate, getAllScheduleSessions);

router
  .route("/scheduleSession/:id")
  .get(asterologerAuthenticate, getScheduleSession)
  .patch(asterologerAuthenticate, updateScheduleSession)
  .delete(asterologerAuthenticate, deleteScheduleSession);

// live session tags
router.route("/liveSessionTag").post(createTag).get(getAllTags);

//rating
router.get("/rating", getMyApprovedRatings);
router.patch("/rating/:id", replyToRating);

// remedy by type
router.get("/getRemedy", getRemedyByType);

// suggested remedy
router.post("/suggestedProduct", createSuggestedProduct);
router.get("/suggestedProduct", getMySuggestedProducts);
router.get("/suggestedProduct/:id", getSuggestedProduct);

router.get("/toggleAvailability", toggleAvailability);

//price change request
router.route("/priceRequest").post(createPriceRequest).get(getAllPriceRequests); // admin / superuser sees all

router
  .route("/priceRequest/:id")
  .get(getPriceRequest)
  .patch(updatePriceRequest);

router.post("/updateOwnServices", updateOwnServices);

router.post(
  "/supportTicket",
  fileUploader([{ name: "images", maxCount: 5 }]),
  createSupportTicket,
);

// Get My All Tickets
router.get("/supportTicket", getMySupportTickets);

// Get Single Ticket Detail
router.get("/supportTicket/:id", getSupportTicketDetail);

//notification
router.get("/notification", getAstrologerNotifications);
router.get("/notification/:id", getAstrologerNotificationDetail);
router.patch(
  "/notification/markAllAsRead",
  markAllAstrologerNotificationsAsRead,
);
router.delete("/notification/:id", deleteAstrologerNotification);

// astrologer availability
router.put("/availableSlot", addOrUpdateAvailability);
router.get("/availableSlot", getAvailability);

router.post("/withdrawal/request", requestWithdrawal);
router.get("/withdrawal/history", getPayoutHistory);
router.get("/withdrawal/:id", getWithdrawalDetail);

// astrologer pooja routes
router.patch("/startPooja/:id", startPooja);
router.post("/poojaNotify/:id", notifyPoojaSchedule);
router.patch("/poojaComplete/:id", completePooja); // offline pooja complete route

router.post(
  "/bank-request",
  fileUploader([{ name: "bankPassbookImage", maxCount: 1 }], "BankRequest"),
  createBankRequest,
);
router.get("/bank-request", getMyBankRequests);
router.get("/bank-request/:id", getMyBankRequestDetail);

//leave
router.route("/leave").post(createLeave).get(getLeaves);
router.route("/leave/:id").get(getLeave).delete(deleteLeave);
router.get("/astrologerSlots", getAstrologerSlots);
router.get("/historySlot", getAstrologerBookingHistory);
router.post("/notifyStartConsultation", notifyStartConsultation);

//consultation support
router.get("/consultation-support/status", getConsultationSupportStatus);

router.post("/consultation-support", createConsultationSupport);

router.get(
  "/support-session/:supportSessionId/messages",
  getSupportMessagesAstrologer,
);

// Send message (text + files)
router.post(
  "/support-session/:supportSessionId/messages",
  fileUploader([{ name: "media", maxCount: 10 }], "SupportChat"),
  sendSupportMessageAstrologer,
);

// Delete for me
router.delete(
  "/support-message/:messageId",
  deleteSupportMessageForMeAstrologer,
);

// kundli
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
router.post("/varshphalBasicAstroDetails", getVarshphalVarshphalBasicAstroDetails);
router.post("/varshphalPlanetaryPositions", getVarshphalVarshphalPlanetaryPositions);
router.post("/varshphalHoroscopeChart", getVarshphalVarshphalHoroscopeChart);
router.post("/varshphalTajikaAspect", getVarshphalVarshphalTajikaAspect);
router.post("/varshphalMuntha", getVarshphalVarshphalMuntha);
router.post("/varshphalPanchadhikari", getVarshphalVarshphalPanchadhikari);
router.post("/varshphalTriPatakiChakra", getVarshphalVarshphalTriPatakiChakra);
router.post("/varshphalMuddaDasha", getVarshphalVarshphalMuddaDasha);
router.post("/varshphalYoginiDasha", getVarshphalVarshphalYoginiDasha);
router.post("/varshphalPatyaniniDasha", getVarshphalVarshphalPatyaniniDasha);
router.post("/varshphalPlanetaryStrengths", getVarshphalVarshphalPlanetaryStrengths);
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

// numerology
router.post("/numerology/coreNumbers", getCoreNumbers);

router.post("/numerology/nameCorrection", getNameCorrection);
router.post("/numerology/loshuGrid", getLoshuGrid);
router.post("/numerology/zodiacPlanetNumber", getZodiacPlanetNumber);
router.post("/numerology/luckNumerology", getLuckNumerology);
router.post("/numerology/nameNumber", getNameNumber);
router.post("/numerology/birthdayNumber", getBirthdayNumber);
router.post("/numerology/missingNumbers", getMissingNumbers);
router.post("/numerology/driverAndConductorNumbers", getDriverAndConductorNumbers);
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
router.route("/city/:id").get(getCity)

router.route("/my-poojas").get(getPoojasByAstrologer);

// assign pooja astrologer slot
router
  .route("/assignPoojaAstrologerSlot")
  .post(createAssignPoojaAstrologerSlot)
  .get(getAllAssignPoojaAstrologerSlots);

router
  .route("/assignPoojaAstrologerSlot/:id")
  .get(getAssignPoojaAstrologerSlot)
  .patch(updateAssignPoojaAstrologerSlot)
  .delete(deleteAssignPoojaAstrologerSlot);

router.get("/checkPoojaSupportAvailability", checkAstrologerAvailability);
router.patch("/updatePoojaSchedule/:id", updatePoojaSchedule);

// pooja support message
router
  .route("/poojaSupportMessage")
  .post(sendAstrologerPoojaSupportMessage)
  .get(getAstrologerPoojaSupportMessages);

  // astrologer reassignment request
  router
  .route("/reassignmentRequest")
  .post(createAstrologerReassignmentRequest)
  .get(getAllAstrologerReassignmentRequests);

  router.route("/reassignmentRequest/:id")
  .get(getAstrologerReassignmentRequest);

module.exports = router;
