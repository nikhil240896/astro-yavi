const express = require("express");

const { register } = require("../controllers/admin/authController/register");
const { login } = require("../controllers/admin/authController/login");
const {
  adminGetAllConsultationBookings,
  adminGetConsultationBookingDetail,
} = require("../controllers/admin/consultation/consultation");
const {
  addOrUpdateAvailability,
  getAvailability,
} = require("../controllers/asterologer/astrologerAvailability/astrologerAvailability");
const {
  adminAuthenticate,
} = require("../controllers/admin/authController/adminAuthenticate");
const fileUploader = require("../middleware/fileUploader");
const { profile } = require("../controllers/admin/authController/profile");
const {
  updateAdminProfile,
} = require("../controllers/admin/authController/updateProfile");
const {
  updatePassword,
} = require("../controllers/admin/authController/updatePassword");
const {
  getAllMember,
  getMember,
} = require("../controllers/admin/authController/getAllMember");
const {
  updateMember,
} = require("../controllers/admin/authController/updateMember");
const {
  deleteMember,
} = require("../controllers/admin/authController/deleteMember");
const {
  createPoojaCustomization,
  getAllPoojaCustomizations,
  getPoojaCustomization,
  updatePoojaCustomization,
  deletePoojaCustomization,
} = require("../controllers/admin/poojaCustomization/poojaCustomization");
const {
  createAstrologer,
  getAllAstrologers,
  getAllAstrologersExcel,
  getAstrologer,
  updateAstrologer,
  deleteAstrologer,
  restoreAstrologer,
} = require("../controllers/admin/asterologer/asterologer");
const {
  createUser,
  getAllUsers,
  getAllUsersExcel,
  adminManageWallet,
  getUser,
  updateUser,
  deleteUser,
} = require("../controllers/admin/user/user");

const {
  createBlog,
  getAllBlogs,
  getBlog,
  updateBlog,
  deleteBlog,
} = require("../controllers/admin/blog/blog");
const {
  createLanguage,
  getAllLanguages,
  getAllLanguagesExcel,
  getLanguage,
  updateLanguage,
  deleteLanguage,
} = require("../controllers/admin/language/language");

const {
  getAllFaqs,
  createFaq,
  updateFaq,
  deleteFaq,
  getFaq,
} = require("../controllers/admin/faq/faq");
const {
  createSpeciality,
  getAllSpecialities,
  getSpeciality,
  updateSpeciality,
  deleteSpeciality,
} = require("../controllers/admin/speciality/speciality");
const {
  createAboutUs,
  getAllAboutUs,
  getAboutUs,
  updateAboutUs,
  deleteAboutUs,
} = require("../controllers/admin/aboutUs/aboutUs");
const {
  createPrivacyPolicy,
  getAllPrivacyPolicies,
  getPrivacyPolicy,
  updatePrivacyPolicy,
  deletePrivacyPolicy,
} = require("../controllers/admin/privacyPolicy/privacyPolicy");
const {
  createTermsAndConditions,
  getAllTermsAndConditions,
  getTermsAndConditions,
  updateTermsAndConditions,
  deleteTermsAndConditions,
} = require("../controllers/admin/termsAndCondition/termsAndCondition");
const {
  createRefundCancellationPolicy,
  getAllRefundCancellationPolicies,
  getRefundCancellationPolicy,
  updateRefundCancellationPolicy,
  deleteRefundCancellationPolicy,
} = require("../controllers/admin/refundCancellationPolicy/refundCancellationPolicy");
const {
  createContactUs,
  getAllContactUs,
  getContactUs,
  updateContactUs,
  deleteContactUs,
} = require("../controllers/admin/contactUs/contactUs");
const {
  createProductAndServices,
  getAllProductAndServices,
  getProductAndServices,
  updateProductAndServices,
  deleteProductAndServices,
} = require("../controllers/admin/productAndServices/productAndServices");
const {
  createGrievanceManagement,
  getAllGrievanceManagement,
  getGrievanceManagement,
  updateGrievanceManagement,
  deleteGrievanceManagement,
} = require("../controllers/admin/grievanceManagement/grievanceManagement");
const {
  getAllPriceRequests,
  getPriceRequest,
  updatePriceRequest,
  deletePriceRequest,
  createPriceRequest,
} = require("../controllers/admin/priceRequest/priceRequest");
const { createRole } = require("../controllers/admin/role/createRole");
const { getAllRoles } = require("../controllers/admin/role/getAllRole");
const { getRoleById } = require("../controllers/admin/role/getRole");
const { updateRole } = require("../controllers/admin/role/updateRole");
const { deleteRole } = require("../controllers/admin/role/deleteRole");
const {
  updateRoleStatus,
} = require("../controllers/admin/role/updateRoleStatus");
const {
  createBanner,
  getAllBanners,
  getBanner,
  updateBanner,
  deleteBanner,
} = require("../controllers/admin/banner/banner");
const {
  createGiftCard,
  getAllGiftCards,
  getGiftCard,
  updateGiftCard,
  deleteGiftCard,
} = require("../controllers/admin/giftCard/giftCard");
const {
  createService,
  getAllServices,
  getService,
  updateService,
  deleteService,
} = require("../controllers/admin/service/service");
const {
  createRechargePlan,
  getAllRechargePlans,
  getRechargePlan,
  updateRechargePlan,
  deleteRechargePlan,
} = require("../controllers/admin/rechargePlan/rechargePlan");
const {
  createPooja,
  getAllPoojas,
  getPooja,
  updatePooja,
  deletePooja,
  getPoojaCustomizations,
  addPoojaCustomizations,
  setPoojaCustomizations,
  removePoojaCustomizations,
} = require("../controllers/admin/pooja/pooja");

const {
  createPlan,
  getAllPlans,
  getPlan,
  updatePlan,
  deletePlan,
} = require("../controllers/admin/horoscopePlan/horoscopePlan");

const {
  getAllHoroscopeTransactions,
  getSingleHoroscopeTransaction,
} = require("../controllers/admin/horoscopeTransaction/horoscopeTransaction");

const {
  getActiveUsersHoroscopes,
} = require("../controllers/admin/activeHoroscopeUsers/activeHoroscopeUsers");
const {
  createCategory,
  getAllCategories,
  getCategory,
  updateCategory,
  deleteCategory,
} = require("../controllers/admin/category/category");
const {
  createSubCategory,
  getAllSubCategories,
  getSubCategoriesByCategory,
  getSubCategory,
  updateSubCategory,
  deleteSubCategory,
} = require("../controllers/admin/subCategory/subCategory");
const {
  createProductVariant,
  getAllProductVariants,
  getAllProductVariantsExcel,
  getProductVariant,
  updateProductVariant,
  deleteProductVariant,
} = require("../controllers/admin/productVariant/productVariant");
const {
  createProductAddon,
  getAllProductAddons,
  getProductAddon,
  updateProductAddon,
  deleteProductAddon,
} = require("../controllers/admin/productAddon/productAddon");
const {
  createProduct,
  getAllProducts,
  getAllProductsExcel,
  getProduct,
  updateProduct,
  deleteProduct,
} = require("../controllers/admin/product/product");
const {
  createPoojaCategory,
  getAllPoojaCategories,
  getPoojaCategory,
  updatePoojaCategory,
  deletePoojaCategory,
} = require("../controllers/admin/poojaCategory/poojaCategory");
const {
  createPoojaSamagri,
  getAllPoojaSamagri,
  getPoojaSamagri,
  updatePoojaSamagri,
  deletePoojaSamagri,
} = require("../controllers/admin/poojaSamagri/poojaSamagri");
const {
  assignSamagriToPooja,
  assignMultipleSamagriToPooja,
  removeSamagriFromPooja,
  getSamagriByPooja,
} = require("../controllers/admin/assignPoojaSamagri/assignPoojaSamagri");
const {
  assignAstrologerToPooja,
  assignMultipleAstrologersToPooja,
  removeAstrologerFromPooja,
  getAstrologersByPooja,
  updatePoojaAssignmentPrices,
  assignOrUpdatePoojaAstrologer,
} = require("../controllers/admin/assignPoojaAstrologer/assignPoojaAstrologer");
const {
  createPoojaSchedule,
  getAllPoojaSchedules,
  getPoojaSchedule,
  updatePoojaSchedule,
  deletePoojaSchedule,
} = require("../controllers/admin/poojaSchedule/poojaSchedule");
const {
  createTarrotCategory,
  getAllTarrotCategories,
  getTarrotCategory,
  updateTarrotCategory,
  deleteTarrotCategory,
} = require("../controllers/admin/tarrotCategory/tarrotCategory");
const {
  createTarrot,
  getAllTarrots,
  getTarrot,
  updateTarrot,
  deleteTarrot,
} = require("../controllers/admin/tarrot/tarrot");
const {
  createReportCategory,
  getAllReportCategories,
  getReportCategory,
  updateReportCategory,
  deleteReportCategory,
} = require("../controllers/admin/reportCategory/reportCategory");

const {
  createReportPackage,
  getAllReportPackages,
  getReportPackage,
  updateReportPackage,
  deleteReportPackage,
} = require("../controllers/admin/reportPackage/reportPackage");

const {
  createReportSubType,
  getAllReportSubTypes,
  getReportSubType,
  updateReportSubType,
  deleteReportSubType,
} = require("../controllers/admin/reportSubType/reportSubType");

const {
  createVariant,
  getAllVariants,
  getVariant,
  updateVariant,
  deleteVariant,
} = require("../controllers/admin/reportPackageVariant/reportPackageVariant");
const {
  getAllRatings,
  getRatingById,
  updateRatingStatus,
} = require("../controllers/admin/rating/rating");
const {
  getAllBotRatings,
  getBotRatingById,
  updateBotRatingStatus,
} = require("../controllers/admin/botRating/botRating");
const {
  createReikiHealing,
  getAllReikiHealings,
  getReikiHealing,
  updateReikiHealing,
  deleteReikiHealing,
} = require("../controllers/admin/reikiHealing/reikiHealing");
const {
  createVhirguVastu,
  getAllVhirguVastu,
  getVhirguVastu,
  updateVhirguVastu,
  deleteVhirguVastu,
} = require("../controllers/admin/vhirguVastu/vhirguVastu");
const {
  createTag,
  getAllTags,
  getTag,
  updateTag,
  deleteTag,
} = require("../controllers/admin/liveSessionTag/liveSessionTag");
const {
  createVirtualTempleCategory,
  getAllVirtualTempleCategories,
  getVirtualTempleCategory,
  updateVirtualTempleCategory,
  deleteVirtualTempleCategory,
} = require("../controllers/admin/virtualTempleCategory/virtualTempleCategory");
const {
  createVirtualTemple,
  getAllVirtualTemples,
  getVirtualTemple,
  updateVirtualTemple,
  deleteVirtualTemple,
} = require("../controllers/admin/virtualTemple/virtualTemple");
const {
  getAllPoojaTransactionsAdmin,
  getAllPoojaTransactionsAdminExcel,
  getPoojaTransactionAdmin,
  adminApproveReject,
  adminDenyReject,
  adminProposeChange,
} = require("../controllers/admin/poojaTransaction/poojaTransaction");
const {
  getAllProductTransactions,
  getSingleProductTransaction,
  updateProductDeliveryStatus,
} = require("../controllers/admin/productTransaction/productTransaction");
const {
  getAllReikiHealingTransactions,
  getSingleReikiHealingTransaction,
} = require("../controllers/admin/reikiHealingTransaction/reikiHealingTransaction");
const {
  getAllVhirguVastuTransactions,
  getSingleVhirguVastuTransaction,
} = require("../controllers/admin/vhirguVastuTransaction/vhirguVastuTransaction");
const {
  getAllReportPackageTransactions,
  getSingleReportPackageTransaction,
} = require("../controllers/admin/reportPackageTransaction/reportPackageTransaction");
const {
  getAllTransactions,
  getSingleTransaction,
} = require("../controllers/admin/transaction/transaction");
const {
  getAllChatSessions,
  getSingleChatSession,
  getAllWhatsappSessions,
  getSingleWhatsappSession,
} = require("../controllers/admin/chatSession/chatSession");
const {
  getDashboardStats,
  getDashboardTrends,
  getWalletStats,
} = require("../controllers/admin/dashboard/dashboard");
const {
  getAllSettlements,
  getSettlementDetail,
  completeSettlement,
  bulkSettleRecords,
  getAllSettlementsExcell,
} = require("../controllers/admin/settlement/settlement");
const {
  createSpirtual,
  getSpirtual,
  updateSpirtual,
  deleteSpirtual,
  getAllSpirtualItems,
} = require("../controllers/admin/spirtual/spirtual");
const {
  createZodiacImage,
  getAllZodiacImages,
  getZodiacImage,
  updateZodiacImage,
  deleteZodiacImage,
} = require("../controllers/admin/zodiacImage/zodiacImage");
const {
  getSessions,
} = require("../controllers/admin/liveAstrologer/liveAstrologer");
const {
  getOpsDashboard,
  getWithdrawalRequests,
  getWithdrawalRequestDetail,
  getBatches,
  getBatchDetail,
  generateBankExcel,
  downloadBatchExcel,
  getReportsSummary,
  exportGstrSummary,
  exportForm26Q,
  getForm16AEligible,
  generateForm16A,
  exportPayoutLedger,
} = require("../controllers/admin/ops/payout");
const {
  getImportableBatches,
  previewBankImport,
  confirmBankImport,
  getReconBatches,
  getReconciliation,
  closeReconciliation,
  flagReconciliationForOps,
} = require("../controllers/admin/batches/batches");
// const {
//   getAccountsDashboard,
// } = require("../controllers/admin/account/account");
const {
  getGstTdsLedger,
  exportGstTdsLedgerCsv,
  getLedgerAccounts,
  getLedgerBook,
  getAstrologerPayableLedgerApi,
  getGstPayableLedgerApi,
  getTdsPayableLedgerApi,
  getBankPayableLedgerApi,
} = require("../controllers/admin/ledger/ledger");
// const { getImportableBatches, previewBankImport, confirmBankImport, getReconBatches, getReconciliation, closeReconciliation, flagReconciliationForOps } = require("../controllers/admin/batches/batches");
const {
  getAccountsDashboard,
} = require("../controllers/admin/account/account");
// const { getGstTdsLedger, exportGstTdsLedgerCsv, getLedgerAccounts, getLedgerBook, getAstrologerPayableLedgerApi, getGstPayableLedgerApi, getTdsPayableLedgerApi, getBankPayableLedgerApi } = require("../controllers/admin/ledger/ledger");
const {
  updateMandatoryUpdate,
  getMandatoryUpdate,
} = require("../controllers/admin/mandatoryUpdate/mandatoryUpdate");
const {
  createAppService,
  getAllAppServices,
  getAppService,
  updateAppService,
  deleteAppService,
} = require("../controllers/admin/appService/appService");
const {
  getAllBankRequests,
  getBankRequestDetail,
  acceptBankRequest,
  rejectBankRequest,
} = require("../controllers/admin/bankRequest/bankRequest");
// const { createAppService, getAllAppServices, getAppService, updateAppService, deleteAppService } = require("../controllers/admin/appService/appService");
const {
  createBot,
  getAllBots,
  getBot,
  updateBot,
  deleteBot,
} = require("../controllers/admin/bot/bot");
const {
  createBotSpeciality,
  getAllBotSpecialities,
  getBotSpeciality,
  updateBotSpeciality,
  deleteBotSpeciality,
} = require("../controllers/admin/botSpeciality/botSpeciality");
const {
  getAllBotSessions,
  getSingleBotSession,
} = require("../controllers/admin/botSession/botSession");
const {
  createPricingManagement,
  getAllPricingManagement,
  getPricingManagement,
  updatePricingManagement,
  deletePricingManagement,
} = require("../controllers/admin/pricingManagement/pricingManagement");

const {
  createCoupon,
  getAllCoupons,
  getCoupon,
  updateCoupon,
  deleteCoupon,
} = require("../controllers/admin/coupon/coupon");
const {
  createShubhMuhurat,
  getAllShubhMuhurat,
  getShubhMuhuratByDate,
  getShubhMuhurat,
  updateShubhMuhurat,
  deleteShubhMuhurat,
} = require("../controllers/admin/shubhMuhurat/shubhMuhurat");

const {
  createCity,
  getAllCities,
  getCity,
  updateCity,
  deleteCity,
} = require("../controllers/admin/city/city");

const {
  createTagText,
  getAllTagsText,
  getTagText,
  updateTagText,
  deleteTagText,
} = require("../controllers/admin/tag/tag");

const { getFreeAstrologers } = require("../controllers/admin/freeAstrologers/freeAstrologers");

const {
  getAllAstrologerReassignmentRequests,
  getAstrologerReassignmentRequest,
  updateAstrologerReassignmentRequest,
} = require("../controllers/admin/astrologerReassignmentRequest/astrologerReassignmentRequest");

const {
  createAssignPoojaAstrologerSlot,
  getAllAssignPoojaAstrologerSlots,
  getAssignPoojaAstrologerSlot,
  updateAssignPoojaAstrologerSlot,
  deleteAssignPoojaAstrologerSlot,
} = require("../controllers/admin/assignPoojaAstrologerSlot/assignPoojaAstrologerSlot");

const router = express.Router();

router.post("/dashboard", getDashboardStats);
router.post("/trends", getDashboardTrends);
router.post("/walletStats", getWalletStats);

//Authentication
router.post(
  "/register",
  fileUploader([{ name: "profileImage", maxCount: 1 }], "admin"),
  register,
);
router.post("/login", login);

// about us
router.route("/aboutUs").post(createAboutUs).get(getAllAboutUs);

router
  .route("/aboutUs/:id")
  .get(getAboutUs)
  .patch(updateAboutUs)
  .delete(deleteAboutUs);

//privacy policy
router
  .route("/privacyPolicy")
  // .post(createPrivacyPolicy)
  .get(getAllPrivacyPolicies);

router
  .route("/privacyPolicy/:id")
  .get(getPrivacyPolicy)
  .patch(updatePrivacyPolicy)
  .delete(deletePrivacyPolicy);

// terms & conditions
router
  .route("/termsAndConditions")
  // .post(createTermsAndConditions)
  .get(getAllTermsAndConditions);

router
  .route("/termsAndConditions/:id")
  .get(getTermsAndConditions)
  .patch(updateTermsAndConditions)
  .delete(deleteTermsAndConditions);

// refund / cancellation policy
router
  .route("/refundCancellationPolicy")
  .post(createRefundCancellationPolicy)
  .get(getAllRefundCancellationPolicies);

router
  .route("/refundCancellationPolicy/:id")
  .get(getRefundCancellationPolicy)
  .patch(updateRefundCancellationPolicy)
  .delete(deleteRefundCancellationPolicy);

// contact us
router.route("/contactUs").post(createContactUs).get(getAllContactUs);

router
  .route("/contactUs/:id")
  .get(getContactUs)
  .patch(updateContactUs)
  .delete(deleteContactUs);

// product & services
router
  .route("/productAndServices")
  .post(createProductAndServices)
  .get(getAllProductAndServices);

router
  .route("/productAndServices/:id")
  .get(getProductAndServices)
  .patch(updateProductAndServices)
  .delete(deleteProductAndServices);

// grievance management
router
  .route("/grievanceManagement")
  .post(createGrievanceManagement)
  .get(getAllGrievanceManagement);

router
  .route("/grievanceManagement/:id")
  .get(getGrievanceManagement)
  .patch(updateGrievanceManagement)
  .delete(deleteGrievanceManagement);

router
  .route("/pricingManagement")
  .post(createPricingManagement)
  .get(getAllPricingManagement);

router
  .route("/pricingManagement/:id")
  .get(getPricingManagement)
  .patch(updatePricingManagement)
  .delete(deletePricingManagement);

router.use(adminAuthenticate);

router.get("/profile", profile);
router.patch(
  "/profile",
  fileUploader([{ name: "profileImage", maxCount: 1 }], "admin"),
  updateAdminProfile,
);
router.patch("/passwordUpdate", updatePassword);
router.get("/member", getAllMember);
router
  .route("/member/:id")
  .get(getMember)
  .patch(
    fileUploader([{ name: "profileImage", maxCount: 1 }], "admin"),
    updateMember,
  )
  .delete(deleteMember);

//astorloger
router
  .route("/astrologer")
  .post(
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
    createAstrologer,
  )
  .get(getAllAstrologers);

  router.route("/astrologerExcell").get(getAllAstrologersExcel);

router
  .route("/astrologer/:id")
  .get(getAstrologer)
  .patch(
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
    updateAstrologer,
  )
  .delete(deleteAstrologer);

  router.patch("/astrologerRestore/:id", restoreAstrologer)

//user
router
  .route("/user")
  .post(
    fileUploader([{ name: "profileImage", maxCount: 1 }], "User"),
    createUser,
  )
  .get(getAllUsers);

  router.route("/userExcell").get(getAllUsersExcel);

router.post("/wallet", adminManageWallet);

router
  .route("/user/:id")
  .get(getUser)
  .patch(
    fileUploader([{ name: "profileImage", maxCount: 1 }], "User"),
    updateUser,
  )
  .delete(deleteUser);

//Blog
router
  .route("/blog")
  .post(
    fileUploader(
      [
        { name: "thumbImage", maxCount: 1 },
        { name: "image", maxCount: 10 },
      ],
      "Blog",
    ),
    createBlog,
  )
  .get(getAllBlogs);

router
  .route("/blog/:id")
  .get(getBlog)
  .patch(
    fileUploader(
      [
        { name: "thumbImage", maxCount: 1 },
        { name: "image", maxCount: 10 },
      ],
      "Blog",
    ),
    updateBlog,
  )
  .delete(deleteBlog);

//language
router.route("/language").post(createLanguage).get(getAllLanguages);
router.route("/languageExcell").get(getAllLanguagesExcel);
router
  .route("/language/:id")
  .get(getLanguage)
  .patch(updateLanguage)
  .delete(deleteLanguage);

//faq
router.route("/faq").post(createFaq).get(getAllFaqs);
router.route("/faq/:id").get(getFaq).patch(updateFaq).delete(deleteFaq);

//specialty
router.route("/speciality").post(createSpeciality).get(getAllSpecialities);

router
  .route("/speciality/:id")
  .get(getSpeciality)
  .patch(updateSpeciality)
  .delete(deleteSpeciality);

//role
router.route("/role").post(createRole).get(getAllRoles);
router.route("/role/:id").get(getRoleById).patch(updateRole).delete(deleteRole);
router.route("/role/toggleRoleStatus/:id").patch(updateRoleStatus);

//Banner
router
  .route("/banner")
  .post(fileUploader([{ name: "image", maxCount: 1 }], "Banner"), createBanner)
  .get(getAllBanners);
router
  .route("/banner/:id")
  .get(getBanner)
  .patch(fileUploader([{ name: "image", maxCount: 1 }], "Banner"), updateBanner)
  .delete(deleteBanner);

//gift card
router
  .route("/giftCard")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "GiftCard"),
    createGiftCard,
  )
  .get(getAllGiftCards);

router
  .route("/giftCard/:id")
  .get(getGiftCard)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "GiftCard"),
    updateGiftCard,
  )
  .delete(deleteGiftCard);

//rechargePlan
router.route("/rechargePlan").post(createRechargePlan).get(getAllRechargePlans);

router
  .route("/rechargePlan/:id")
  .get(getRechargePlan)
  .patch(updateRechargePlan)
  .delete(deleteRechargePlan);

// Service
router
  .route("/service")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "Service"),
    createService,
  )
  .get(getAllServices);

router
  .route("/service/:id")
  .get(getService)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "Service"),
    updateService,
  )
  .delete(deleteService);

//price change request
router.route("/priceRequest").post(createPriceRequest).get(getAllPriceRequests); // admin / superuser sees all

router
  .route("/priceRequest/:id")
  .get(getPriceRequest)
  .patch(updatePriceRequest);

// Horoscope Plan
router.route("/horoscopePlan").post(createPlan).get(getAllPlans);

router
  .route("/horoscopePlan/:id")
  .get(getPlan)
  .patch(updatePlan)
  .delete(deletePlan);

// horoscope transactions
router.route("/horoscopeTransactions").get(getAllHoroscopeTransactions);
router.route("/horoscopeTransaction/:id").get(getSingleHoroscopeTransaction);

// active horoscope users
router.get("/activeUsersHoroscopes", getActiveUsersHoroscopes);

//category
router
  .route("/category")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "Category"),
    createCategory,
  )
  .get(getAllCategories);

router
  .route("/category/:id")
  .get(getCategory)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "Category"),
    updateCategory,
  )
  .delete(deleteCategory);

// sub category
router
  .route("/subCategory")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "SubCategory"),
    createSubCategory
  )
  .get(getAllSubCategories);

router.get("/subcategory/category/:categoryId", getSubCategoriesByCategory);

router
  .route("/subCategory/:id")
  .get(getSubCategory)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "SubCategory"),
    updateSubCategory
  )
  .delete(deleteSubCategory);

//product variant
router
  .route("/productVariant")
  .post(createProductVariant)
  .get(getAllProductVariants);

  router.route("/productVariant/export").get(getAllProductVariantsExcel);

router
  .route("/productVariant/:id")
  .get(getProductVariant)
  .patch(updateProductVariant)
  .delete(deleteProductVariant);

// product addon
router
  .route("/productAddon")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "ProductAddon"),
    createProductAddon,
  )
  .get(getAllProductAddons);

router
  .route("/productAddon/:id")
  .get(getProductAddon)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "ProductAddon"),
    updateProductAddon,
  )
  .delete(deleteProductAddon);

//product
router
  .route("/product")
  .post(
    fileUploader(
      [
        { name: "thumbImage", maxCount: 1 },
        { name: "image", maxCount: 10 },
      ],
      "Product",
    ),
    createProduct,
  )
  .get(getAllProducts);

  router.route("/productExcell").get(getAllProductsExcel);

router
  .route("/product/:id")
  .get(getProduct)
  .patch(
    fileUploader(
      [
        { name: "thumbImage", maxCount: 1 },
        { name: "image", maxCount: 10 },
      ],
      "Product",
    ),
    updateProduct,
  )
  .delete(deleteProduct);

//pooja category
router
  .route("/poojaCategory")
  .post(createPoojaCategory)
  .get(getAllPoojaCategories);

router
  .route("/poojaCategory/:id")
  .get(getPoojaCategory)
  .patch(updatePoojaCategory)
  .delete(deletePoojaCategory);

//pooja Samagri
router
  .route("/poojaSamagri")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "PoojaSamagri"),
    createPoojaSamagri,
  )
  .get(getAllPoojaSamagri);

router
  .route("/poojaSamagri/:id")
  .get(getPoojaSamagri)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "PoojaSamagri"),
    updatePoojaSamagri,
  )
  .delete(deletePoojaSamagri);

//pooja Assign Samagri
router.route("/assignPoojaSamagri").post(assignSamagriToPooja);
router.route("/assignPoojaSamagri/multiple").post(assignMultipleSamagriToPooja);
router.route("/assignPoojaSamagri/remove").post(removeSamagriFromPooja);

router.route("/poojaSamagriByPooja/:poojaId").get(getSamagriByPooja);

//pooja assign astrologer
router.route("/assignPoojaAstrologer").post(assignAstrologerToPooja);
router
  .route("/assignPoojaAstrologer/multiple")
  .post(assignMultipleAstrologersToPooja);
router
  .route("/assignPoojaAstrologer/prices")
  .patch(updatePoojaAssignmentPrices);
router.route("/assignPoojaAstrologer/remove").post(removeAstrologerFromPooja);
router.route("/astrologerByPooja/:poojaId").get(getAstrologersByPooja);
router.patch("/assignOrUpdatePoojaAstrologer", assignOrUpdatePoojaAstrologer);

//pooja schedule
router
  .route("/poojaSchedule")
  .post(createPoojaSchedule)
  .get(getAllPoojaSchedules);
router
  .route("/poojaSchedule/:id")
  .get(getPoojaSchedule)
  .patch(updatePoojaSchedule)
  .delete(deletePoojaSchedule);

//pooja
router
  .route("/pooja")
  .post(
    fileUploader(
      [
        { name: "image", maxCount: 1 },
        { name: "gallery", maxCount: 10 },
      ],
      "Pooja",
    ),
    createPooja,
  )
  .get(getAllPoojas);

router
  .route("/pooja/:id")
  .get(getPooja)
  .patch(
    fileUploader(
      [
        { name: "image", maxCount: 1 },
        { name: "gallery", maxCount: 10 },
      ],
      "Pooja",
    ),
    updatePooja,
  )
  .delete(deletePooja);

//rating
router.route("/ratings").get(getAllRatings);
router.route("/ratings/:id").get(getRatingById).patch(updateRatingStatus);

//reiki healing
router
  .route("/reikiHealing")
  .post(
    fileUploader(
      [
        { name: "thumbImage", maxCount: 1 },
        { name: "image", maxCount: 10 },
      ],
      "ReikiHealing",
    ),
    createReikiHealing,
  )
  .get(getAllReikiHealings);

router
  .route("/reikiHealing/:id")
  .get(getReikiHealing)
  .patch(
    fileUploader(
      [
        { name: "thumbImage", maxCount: 1 },
        { name: "image", maxCount: 10 },
      ],
      "ReikiHealing",
    ),
    updateReikiHealing,
  )
  .delete(deleteReikiHealing);

//vhirgu vastu
router
  .route("/vhirguVastu")
  .post(
    fileUploader(
      [
        { name: "thumbImage", maxCount: 1 },
        { name: "image", maxCount: 10 },
      ],
      "VhirguVastu",
    ),
    createVhirguVastu,
  )
  .get(getAllVhirguVastu);

router
  .route("/vhirguVastu/:id")
  .get(getVhirguVastu)
  .patch(
    fileUploader(
      [
        { name: "thumbImage", maxCount: 1 },
        { name: "image", maxCount: 10 },
      ],
      "VhirguVastu",
    ),
    updateVhirguVastu,
  )
  .delete(deleteVhirguVastu);

// live, scheduled and ended sessions
router.route("/getSessions").get(getSessions);

// live session tags
router.route("/liveSessionTag").post(createTag).get(getAllTags);

// live session tags
router.route("/liveSessionTag").post(createTag).get(getAllTags);

router
  .route("/liveSessionTag/:id")
  .get(getTag)
  .patch(updateTag)
  .delete(deleteTag);

// virtual temple category
router
  .route("/virtualTempleCategory")
  .post(createVirtualTempleCategory)
  .get(getAllVirtualTempleCategories);

router
  .route("/virtualTempleCategory/:id")
  .get(getVirtualTempleCategory)
  .patch(updateVirtualTempleCategory)
  .delete(deleteVirtualTempleCategory);

// virtual temple
router
  .route("/virtualTemple")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "VirtualTemple"),
    createVirtualTemple,
  )
  .get(getAllVirtualTemples);

router
  .route("/virtualTemple/:id")
  .get(getVirtualTemple)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "VirtualTemple"),
    updateVirtualTemple,
  )
  .delete(deleteVirtualTemple);

//tarrot category
router
  .route("/tarrotCategory")
  .post(createTarrotCategory)
  .get(getAllTarrotCategories);

router
  .route("/tarrotCategory/:id")
  .get(getTarrotCategory)
  .patch(updateTarrotCategory)
  .delete(deleteTarrotCategory);

//tarrot
router
  .route("/tarrot")
  .post(
    fileUploader([{ name: "thumbImage", maxCount: 1 }], "Tarrot"),
    createTarrot,
  )
  .get(getAllTarrots);

router
  .route("/tarrot/:id")
  .get(getTarrot)
  .patch(
    fileUploader([{ name: "thumbImage", maxCount: 1 }], "Tarrot"),
    updateTarrot,
  )
  .delete(deleteTarrot);

//reportCategory
router
  .route("/reportCategory")
  // .post(
  //   fileUploader([{ name: "thumbImage", maxCount: 1 }], "ReportCategory"),
  //   createReportCategory,
  // )
  .post(createReportCategory)
  .get(getAllReportCategories);

router
  .route("/reportCategory/:id")
  .get(getReportCategory)
  // .patch(
  //   fileUploader([{ name: "thumbImage", maxCount: 1 }], "ReportCategory"),
  //   updateReportCategory,
  // )
  .patch(updateReportCategory)
  .delete(deleteReportCategory);

//reportPackage
router
  .route("/reportPackage")
  .post(
    fileUploader([{ name: "thumbImage", maxCount: 1 }], "ReportPackage"),
    createReportPackage,
  )
  .get(getAllReportPackages);

router
  .route("/reportPackage/:id")
  .get(getReportPackage)
  .patch(
    fileUploader([{ name: "thumbImage", maxCount: 1 }], "ReportPackage"),
    updateReportPackage,
  )
  .delete(deleteReportPackage);

// report subtypes
router
  .route("/reportSubType")
  .post(createReportSubType)
  .get(getAllReportSubTypes);

router
  .route("/reportSubType/:id")
  .get(getReportSubType)
  .patch(updateReportSubType)
  .delete(deleteReportSubType);

//report package variant
router.route("/reportPackageVariant").post(createVariant).get(getAllVariants);

router
  .route("/reportPackageVariant/:id")
  .get(getVariant)
  .patch(updateVariant)
  .delete(deleteVariant);

// pooja transaction
router.route("/poojaTransaction").get(getAllPoojaTransactionsAdmin);
router.route("/poojaTransactionExcell").get(getAllPoojaTransactionsAdminExcel);

router.route("/poojaTransaction/:id").get(getPoojaTransactionAdmin);

// Astrologer reject request → approve (cancel + full refund)
router.post(
  "/poojaTransaction/:id/approve-reject",

  adminApproveReject,
);

// Astrologer reject request → deny (back to accepted)
router.post(
  "/poojaTransaction/:id/deny-reject",

  adminDenyReject,
);

// Reschedule and/or reassign new astrologer → user accept/reject
router.post(
  "/poojaTransaction/:id/propose-change",

  adminProposeChange,
);

// product transaction
router.route("/productTransactions").get(getAllProductTransactions);
router
  .route("/productTransaction/:id")
  .get(getSingleProductTransaction)
  .patch(updateProductDeliveryStatus);

// reiki healing transaction
router.route("/reikiHealingTransactions").get(getAllReikiHealingTransactions);
router
  .route("/reikiHealingTransaction/:id")
  .get(getSingleReikiHealingTransaction);

// vhirgu vastu transaction
router.route("/vhirguVastuTransactions").get(getAllVhirguVastuTransactions);
router
  .route("/vhirguVastuTransaction/:id")
  .get(getSingleVhirguVastuTransaction);

// report package transaction
router.route("/reportPackageTransactions").get(getAllReportPackageTransactions);
router
  .route("/reportPackageTransaction/:id")
  .get(getSingleReportPackageTransaction);

// transactions
router.route("/transactions").get(getAllTransactions);
router.route("/transaction/:id").get(getSingleTransaction);

// chat sessions
router.route("/chatSessions").get(getAllChatSessions);
router.route("/chatSession/:id").get(getSingleChatSession);
router.get("/whatsappSessions", getAllWhatsappSessions);
router.route("/whatsappSession/:id").get(getSingleWhatsappSession);

//settlement
router.route("/settlement").post(getAllSettlements);
router.post("/settlementExcell", getAllSettlementsExcell);
router
  .route("/settlement/:id")
  .get(getSettlementDetail)
  .patch(
    fileUploader([{ name: "receiptImage", maxCount: 1 }], "Settlement"),
    completeSettlement,
  );

router.post("/bulkSettledRecord", bulkSettleRecords);

//spirtual
router
  .route("/spirtual")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "Spirtual"),
    createSpirtual,
  )
  .get(getAllSpirtualItems);

router
  .route("/spirtual/:id")
  .get(getSpirtual)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "Spirtual"),
    updateSpirtual,
  )
  .delete(deleteSpirtual);

router
  .route("/zodiacImage")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "ZodiacImage"),
    createZodiacImage,
  )
  .get(getAllZodiacImages);

router
  .route("/zodiacImage/:id")
  .get(getZodiacImage)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "ZodiacImage"),
    updateZodiacImage,
  )
  .delete(deleteZodiacImage);

//ops
router.get("/dashboardOps", getOpsDashboard);
router.get("/withdrawalRequests", getWithdrawalRequests);
router.get("/withdrawalRequests/:id", getWithdrawalRequestDetail);

router.post("/batches/generate", generateBankExcel);
router.get("/batches", getBatches);
router.get("/batches/:id", getBatchDetail);
router.get("/batches/:id/download", downloadBatchExcel);

// ─── Import ───
router.get("/import/batches", getImportableBatches);
router.post(
  "/import/:batchId/preview",
  fileUploader([{ name: "file", maxCount: 1 }], "BankImport"),
  previewBankImport,
);
router.post("/import/:batchId/confirm", confirmBankImport);

//account dashboard
router.get("/dashboardAccount", getAccountsDashboard);

router.get("/gstTdsLedger", getGstTdsLedger);
router.get("/gstTdsLedger/export", exportGstTdsLedgerCsv);

router.get("/ledgerAccounts", getLedgerAccounts);
router.get("/ledger", getLedgerBook);
router.get("/ledger/astrologer-payable", getAstrologerPayableLedgerApi);
router.get("/ledger/gst-payable", getGstPayableLedgerApi);
router.get("/ledger/tds-payable", getTdsPayableLedgerApi);
router.get("/ledger/bank-payable", getBankPayableLedgerApi);

// Reconciliation
router.get("/reconciliation/batches", getReconBatches);
router.get("/reconciliation/:batchId", getReconciliation);
router.post("/reconciliation/:batchId/close", closeReconciliation);
router.post("/reconciliation/:batchId/flag", flagReconciliationForOps);

// Reports & Filing
router.get("/reports/summary", getReportsSummary);
router.get("/reports/gstr-summary", exportGstrSummary);
router.get("/reports/form-26q", exportForm26Q);
router.get("/reports/form-16a", getForm16AEligible);
router.post("/reports/form-16a/generate", generateForm16A);
router.get("/reports/payout-ledger", exportPayoutLedger);

// mandatory update
router.route("/mandatoryUpdate").put(updateMandatoryUpdate);
router.route("/mandatoryUpdate/:type").get(getMandatoryUpdate);

router
  .route("/appService")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "AppService"),
    createAppService,
  )
  .get(getAllAppServices);

router
  .route("/appService/:id")
  .get(getAppService)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "AppService"),
    updateAppService,
  )
  .delete(deleteAppService);

//bank requests
router.get("/bank-requests", getAllBankRequests);
router.get("/bank-requests/:id", getBankRequestDetail);
router.patch("/bank-requests/:id/accept", acceptBankRequest);
router.patch("/bank-requests/:id/reject", rejectBankRequest);
// bot
router
  .route("/bot")
  .post(fileUploader([{ name: "profileImage", maxCount: 1 }], "Bot"), createBot)
  .get(getAllBots);

router
  .route("/bot/:id")
  .get(getBot)
  .patch(
    fileUploader([{ name: "profileImage", maxCount: 1 }], "Bot"),
    updateBot,
  )
  .delete(deleteBot);

// bot speciality
router
  .route("/bot-speciality")
  .post(createBotSpeciality)
  .get(getAllBotSpecialities);

router
  .route("/bot-speciality/:id")
  .get(getBotSpeciality)
  .patch(updateBotSpeciality)
  .delete(deleteBotSpeciality);

// bot rating
router.route("/bot-ratings").get(getAllBotRatings);
router
  .route("/bot-ratings/:id")
  .get(getBotRatingById)
  .patch(updateBotRatingStatus);

// bot session
router.route("/bot-sessions").get(getAllBotSessions);
router.route("/bot-sessions/:id").get(getSingleBotSession);

//pooja custamization
router
  .route("/poojaCustomization")
  .post(
    fileUploader([{ name: "image", maxCount: 1 }], "PoojaCustomization"),
    createPoojaCustomization,
  )
  .get(getAllPoojaCustomizations);

router
  .route("/poojaCustomization/:id")
  .get(getPoojaCustomization)
  .patch(
    fileUploader([{ name: "image", maxCount: 1 }], "PoojaCustomization"),
    updatePoojaCustomization,
  )
  .delete(deletePoojaCustomization);

//pooja custaminzation

router
  .route("/pooja/:id/customizations")
  .get(getPoojaCustomizations)
  .post(addPoojaCustomizations)
  .patch(setPoojaCustomizations)
  .delete(removePoojaCustomizations);

//consultation
router.get("/consultation-bookings", adminGetAllConsultationBookings);
router.get(
  "/consultation-bookings/:bookingId",
  adminGetConsultationBookingDetail,
);

// coupon
router.route("/coupon").post(createCoupon).get(getAllCoupons);

router
  .route("/coupon/:id")
  .get(getCoupon)
  .patch(updateCoupon)
  .delete(deleteCoupon);

router.put("/availableSlot", addOrUpdateAvailability);
router.get("/availableSlot", getAvailability);

//subah muhrat
router.route("/shubhMuhurat").post(createShubhMuhurat).get(getAllShubhMuhurat);

// Get by Date
router.get("/shubhMuhurat/by-date", getShubhMuhuratByDate);

// Single document
router
  .route("/shubhMuhurat/:id")
  .get(getShubhMuhurat)
  .patch(updateShubhMuhurat)
//   .delete(deleteShubhMuhurat);

// city
router
  .route("/city")
  .post(createCity)
  .get(getAllCities);

router
  .route("/city/:id")
  .get(getCity)
  .patch(updateCity)
  .delete(deleteCity);

// Tags
router
  .route("/tagText")
  .post(
    fileUploader([{ name: "logo", maxCount: 1 }], "Tag"),
    createTagText,
  )
  .get(getAllTagsText);

router
  .route("/tagText/:id")
  .get(getTagText)
  .patch(
    fileUploader([{ name: "logo", maxCount: 1 }], "Tag"),
    updateTagText,
  )
  .delete(deleteTagText);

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

  // free astrologers
  router.get("/freeAstrologers", getFreeAstrologers);

  // astrologer reassignment request
    router
    .route("/reassignmentRequest")
    .get(getAllAstrologerReassignmentRequests);
  
    router.route("/reassignmentRequest/:id")
    .get(getAstrologerReassignmentRequest)
    .patch(updateAstrologerReassignmentRequest);

module.exports = router;
