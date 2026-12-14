


// const axios = require("axios");
// const FormData = require("form-data");
// const ReportPackageTransaction = require("../models/reportPackageTranasaction");

// const COMPANY_DETAILS = {
//   company_name: "Astro Yavi",
//   company_url: "https://www.astroyavi.com",
//   company_email: "support@astroyavi.com",
//   company_mobile: "7028157100",
//   company_bio:
//     "Astro Yavi is your all-in-one destination for understanding the flow of universal energy and bringing clarity, balance, and mindfulness into your life. Combining the wisdom of the stars with modern spiritual practices, astroyavi empowers you to align your inner world with cosmic rhythms and live with greater purpose.",
//   logo_url: "https://astrology-matrix-pullzone.b-cdn.net/User/astroyavi.png",
//   footer_text: "Astro Yavi - A Astrology Platform",
// };

// const buildSingleFields = (m) => ({
//   full_name: m.fullName,
//   day: Number(m.day),
//   month: Number(m.month),
//   year: Number(m.year),
//   hour: Number(m.hour ?? 12),
//   min: Number(m.min ?? 0),
//   sec: Number(m.sec ?? 0),
//   gender: m.gender || "male",
//   place: m.place,
//   lat: Number(m.lat),
//   lon: Number(m.lon),
//   tzone: Number(m.tzone ?? 5.5),
// });

// const buildCoupleFields = (m1, m2) => ({
//   p1_full_name: m1.fullName,
//   p1_day: Number(m1.day),
//   p1_month: Number(m1.month),
//   p1_year: Number(m1.year),
//   p1_hour: Number(m1.hour ?? 12),
//   p1_min: Number(m1.min ?? 0),
//   p1_sec: Number(m1.sec ?? 0),
//   p1_gender: m1.gender || "male",
//   p1_place: m1.place,
//   p1_lat: Number(m1.lat),
//   p1_lon: Number(m1.lon),
//   p1_tzone: Number(m1.tzone ?? 5.5),

//   p2_full_name: m2.fullName,
//   p2_day: Number(m2.day),
//   p2_month: Number(m2.month),
//   p2_year: Number(m2.year),
//   p2_hour: Number(m2.hour ?? 12),
//   p2_min: Number(m2.min ?? 0),
//   p2_sec: Number(m2.sec ?? 0),
//   p2_gender: m2.gender || "female",
//   p2_place: m2.place,
//   p2_lat: Number(m2.lat),
//   p2_lon: Number(m2.lon),
//   p2_tzone: Number(m2.tzone ?? 5.5),
// });

// const extractPdfUrl = (resData) => {
//   if (!resData) return "";
//   const d = resData.data || {};
//   return (
//     d.download_url ||
//     d.pdf_url ||
//     d.pdfUrl ||
//     d.url ||
//     d.report_url ||
//     resData.download_url ||
//     resData.pdfUrl ||
//     resData.pdf_url ||
//     (typeof d === "string" ? d : "") ||
//     ""
//   );
// };

// /**
//  * @param {String} transactionId - ReportPackageTransaction _id
//  * @param {Object} opts - { force: Boolean } true karne se already-generated bhi dobara banega
//  */
// exports.generateReport = async (transactionId, opts = {}) => {
//   let transaction;

//   try {
//     // BUG FIX: findOne(transactionId) -> findById(transactionId)
//     transaction = await ReportPackageTransaction.findById(transactionId)
//       .populate("reportPackage")
//       .populate("reportPackageVariant");

//     if (!transaction) {
//       console.error("generateReport: transaction not found", transactionId);
//       return { success: false, message: "Transaction not found", code: 404 };
//     }

//     if (
//       !opts.force &&
//       transaction.reportStatus === "generated" &&
//       transaction.reportUrl
//     ) {
//       return { success: true, url: transaction.reportUrl, skipped: true };
//     }

//     if (transaction.status !== "success") {
//       return {
//         success: false,
//         message: "Payment not successful for this transaction",
//         code: 400,
//       };
//     }

//     const variant = transaction.reportPackageVariant;
//     const pkg = transaction.reportPackage;

//     if (!variant?.url) {
//       throw new Error("Variant URL not configured");
//     }

//     const members = transaction.members || [];
//     const personCount = pkg?.personCount || 1;

//     if (personCount === 2 && members.length < 2) {
//       throw new Error("This report requires details of two persons");
//     }
//     if (members.length < 1) {
//       throw new Error("Member details are missing");
//     }

//     transaction.reportStatus = "processing";
//     transaction.reportAttempts = (transaction.reportAttempts || 0) + 1;
//     await transaction.save({ validateBeforeSave: false });

//     let reportName = "";
//     if (pkg?.title) {
//       reportName =
//         (pkg.title instanceof Map
//           ? pkg.title.get(transaction.lan) || pkg.title.get("en")
//           : pkg.title?.[transaction.lan] || pkg.title?.en) || "";
//     }

//     const DIVINE_API_KEY = process.env.DEVINE_API_KEY;
//     const DIVINE_BEARER_TOKEN = process.env.DEVINE_ACCESS_TOKEN;

//     console.log("💕😎✔😘😎😊", DIVINE_API_KEY, DIVINE_BEARER_TOKEN)

//     const fields = {
//       api_key: DIVINE_API_KEY,
//       ...(personCount === 2
//         ? buildCoupleFields(members[0], members[1])
//         : buildSingleFields(members[0])),
//       lan: transaction.lan || "en",
//       ...COMPANY_DETAILS,
//     };

//     if (reportName) fields.report_name = reportName;

//     // FormData -> purana working flow yahi use karta tha
//     const form = new FormData();
//     Object.keys(fields).forEach((key) => {
//       if (fields[key] !== undefined && fields[key] !== null) {
//         form.append(key, String(fields[key]));
//       }
//     });

//     console.log(
//       `Generating report | txn: ${transaction._id} | url: ${variant.url} | persons: ${personCount}`
//     );

//     const response = await axios.post(variant.url, form, {
//       headers: {
//         ...form.getHeaders(),
//         Authorization: `Bearer ${DIVINE_BEARER_TOKEN}`,
//       },
//       timeout: 120000,
//     });

//     console.log("Divine API response:", JSON.stringify(response.data));

//     if (
//       response.data?.success !== undefined &&
//       Number(response.data.success) !== 1
//     ) {
//       throw new Error(
//         response.data?.message || "Divine API returned unsuccessful response"
//       );
//     }

//     const pdfUrl = extractPdfUrl(response.data);

//     if (!pdfUrl) {
//       throw new Error("PDF URL not found in Divine API response");
//     }

//     transaction.reportUrl = pdfUrl;
//     transaction.reportStatus = "generated";
//     transaction.reportGeneratedAt = new Date();
//     transaction.reportError = "";
//     await transaction.save({ validateBeforeSave: false });

//     return { success: true, url: pdfUrl, transaction };
//   } catch (error) {
//     const message =
//       error.response?.data?.message ||
//       error.message ||
//       "Report generation failed";

//     console.error("generateReport error:", {
//       transactionId,
//       error: error.response?.data || message,
//     });

//     if (transaction) {
//       transaction.reportStatus = "failed";
//       transaction.reportError = String(message).slice(0, 500);
//       await transaction
//         .save({ validateBeforeSave: false })
//         .catch(console.error);
//     }

//     return { success: false, message, code: 502 };
//   }
// };



console.log("generateReport.js loaded successfully");






// const axios = require("axios");
// const FormData = require("form-data");
// const ReportPackageTransaction = require("../models/reportPackageTranasaction");

// const COMPANY_DETAILS = {
//   company_name: "Astro Yavi",
//   company_url: "https://www.astroyavi.com",
//   company_email: "support@astroyavi.com",
//   company_mobile: "7028157100",
//   company_bio:
//     "Astro Yavi is your all-in-one destination for understanding the flow of universal energy and bringing clarity, balance, and mindfulness into your life. Combining the wisdom of the stars with modern spiritual practices, astroyavi empowers you to align your inner world with cosmic rhythms and live with greater purpose.",
//   logo_url: "https://astrology-matrix-pullzone.b-cdn.net/User/astroyavi.png",
//   footer_text: "Astro Yavi - A Astrology Platform",
// };

// // Naye JSON-based API (pdf.divineapi.com) wale reports
// const JSON_API_REPORT_TYPES = ["vedic_numerology_v2", "western_reports_v2"];

// // Agar Divine ko report_type ka naam alag chahiye (jaise "vedic-career-report"
// // style slug), to yahan map kar do. Map mein na ho to pkg.reportType hi jayega.
// const DIVINE_REPORT_TYPE_MAP = {
//   // vedic_numerology_v2: "vedic-numerology-report",
//   // western_reports_v2: "western-astrology-report",
// };

// const buildSingleFields = (m) => ({
//   full_name: m.fullName,
//   day: Number(m.day),
//   month: Number(m.month),
//   year: Number(m.year),
//   hour: Number(m.hour ?? 12),
//   min: Number(m.min ?? 0),
//   sec: Number(m.sec ?? 0),
//   gender: m.gender || "male",
//   place: m.place,
//   lat: Number(m.lat),
//   lon: Number(m.lon),
//   tzone: Number(m.tzone ?? 5.5),
// });

// const buildCoupleFields = (m1, m2) => ({
//   p1_full_name: m1.fullName,
//   p1_day: Number(m1.day),
//   p1_month: Number(m1.month),
//   p1_year: Number(m1.year),
//   p1_hour: Number(m1.hour ?? 12),
//   p1_min: Number(m1.min ?? 0),
//   p1_sec: Number(m1.sec ?? 0),
//   p1_gender: m1.gender || "male",
//   p1_place: m1.place,
//   p1_lat: Number(m1.lat),
//   p1_lon: Number(m1.lon),
//   p1_tzone: Number(m1.tzone ?? 5.5),

//   p2_full_name: m2.fullName,
//   p2_day: Number(m2.day),
//   p2_month: Number(m2.month),
//   p2_year: Number(m2.year),
//   p2_hour: Number(m2.hour ?? 12),
//   p2_min: Number(m2.min ?? 0),
//   p2_sec: Number(m2.sec ?? 0),
//   p2_gender: m2.gender || "female",
//   p2_place: m2.place,
//   p2_lat: Number(m2.lat),
//   p2_lon: Number(m2.lon),
//   p2_tzone: Number(m2.tzone ?? 5.5),
// });

// const extractPdfUrl = (resData) => {
//   if (!resData) return "";
//   const d = resData.data || {};
//   return (
//     d.download_url ||
//     d.pdf_url ||
//     d.pdfUrl ||
//     d.url ||
//     d.report_url ||
//     resData.download_url ||
//     resData.pdfUrl ||
//     resData.pdf_url ||
//     (typeof d === "string" ? d : "") ||
//     ""
//   );
// };

// // success flag explicitly fail ho tabhi error (naye API mein success: true/absent bhi ho sakta hai)
// const isExplicitFailure = (resData) => {
//   const s = resData?.success;
//   if (s === undefined || s === null) return false;
//   return s === false || s === 0 || s === "0" || s === "false";
// };

// /**
//  * @param {String} transactionId - ReportPackageTransaction _id
//  * @param {Object} opts - { force: Boolean } true karne se already-generated bhi dobara banega
//  */
// exports.generateReport = async (transactionId, opts = {}) => {
//   let transaction;

//   try {
//     transaction = await ReportPackageTransaction.findById(transactionId)
//       .populate("reportPackage")
//       .populate("reportPackageVariant");

//     if (!transaction) {
//       console.error("generateReport: transaction not found", transactionId);
//       return { success: false, message: "Transaction not found", code: 404 };
//     }

//     if (
//       !opts.force &&
//       transaction.reportStatus === "generated" &&
//       transaction.reportUrl
//     ) {
//       return { success: true, url: transaction.reportUrl, skipped: true };
//     }

//     if (transaction.status !== "success") {
//       return {
//         success: false,
//         message: "Payment not successful for this transaction",
//         code: 400,
//       };
//     }

//     const variant = transaction.reportPackageVariant;
//     const pkg = transaction.reportPackage;

//     if (!variant?.url) {
//       throw new Error("Variant URL not configured");
//     }

//     const members = transaction.members || [];
//     const personCount = pkg?.personCount || 1;

//     if (personCount === 2 && members.length < 2) {
//       throw new Error("This report requires details of two persons");
//     }
//     if (members.length < 1) {
//       throw new Error("Member details are missing");
//     }

//     transaction.reportStatus = "processing";
//     transaction.reportAttempts = (transaction.reportAttempts || 0) + 1;
//     await transaction.save({ validateBeforeSave: false });

//     let reportName = "";
//     if (pkg?.title) {
//       reportName =
//         (pkg.title instanceof Map
//           ? pkg.title.get(transaction.lan) || pkg.title.get("en")
//           : pkg.title?.[transaction.lan] || pkg.title?.en) || "";
//     }

//     const DIVINE_API_KEY = process.env.DEVINE_API_KEY;
//     const DIVINE_BEARER_TOKEN = process.env.DEVINE_ACCESS_TOKEN;

//     const packageReportType = pkg?.reportType || "";
//     const useJsonApi = JSON_API_REPORT_TYPES.includes(packageReportType);

//     let response;

//     // ============================================================
//     // CASE 1: Naya JSON API (vedic_numerology_v2, western_reports_v2)
//     // - api_key + token HEADERS mein
//     // - body mein single user data + report_type
//     // ============================================================
//     if (useJsonApi) {
//       const body = {
//         report_type:
//           DIVINE_REPORT_TYPE_MAP[packageReportType] || packageReportType,
//         ...buildSingleFields(members[0]),
//         lan: transaction.lan || "en",
//         ...COMPANY_DETAILS,
//       };

//       if (reportName) body.report_name = reportName;

//       console.log(
//         `Generating report (JSON API) | txn: ${transaction._id} | type: ${body.report_type} | url: ${variant.url}`
//       );

//       response = await axios.post(variant.url, body, {
//         headers: {
//           "Content-Type": "application/json",
//           Authorization: `Bearer ${DIVINE_BEARER_TOKEN}`,
//           "x-api-key": DIVINE_API_KEY,
//         },
//         timeout: 120000,
//       });
//     }
//     // ============================================================
//     // CASE 2: Purana FormData API (baaki saare reports - unchanged)
//     // ============================================================
//     else {
//       const fields = {
//         api_key: DIVINE_API_KEY,
//         ...(personCount === 2
//           ? buildCoupleFields(members[0], members[1])
//           : buildSingleFields(members[0])),
//         lan: transaction.lan || "en",
//         ...COMPANY_DETAILS,
//       };

//       if (reportName) fields.report_name = reportName;

//       const form = new FormData();
//       Object.keys(fields).forEach((key) => {
//         if (fields[key] !== undefined && fields[key] !== null) {
//           form.append(key, String(fields[key]));
//         }
//       });

//       console.log(
//         `Generating report (FormData API) | txn: ${transaction._id} | url: ${variant.url} | persons: ${personCount}`
//       );

//       response = await axios.post(variant.url, form, {
//         headers: {
//           ...form.getHeaders(),
//           Authorization: `Bearer ${DIVINE_BEARER_TOKEN}`,
//         },
//         timeout: 120000,
//       });
//     }

//     console.log("Divine API response:", JSON.stringify(response.data));

//     if (isExplicitFailure(response.data)) {
//       throw new Error(
//         response.data?.message || "Divine API returned unsuccessful response"
//       );
//     }

//     const pdfUrl = extractPdfUrl(response.data);

//     if (!pdfUrl) {
//       throw new Error("PDF URL not found in Divine API response");
//     }

//     transaction.reportUrl = pdfUrl;
//     transaction.reportStatus = "generated";
//     transaction.reportGeneratedAt = new Date();
//     transaction.reportError = "";
//     await transaction.save({ validateBeforeSave: false });

//     return { success: true, url: pdfUrl, transaction };
//   } catch (error) {
//     const rawMessage =
//       error.response?.data?.message ||
//       error.response?.data?.error ||
//       error.message ||
//       "Report generation failed";
//     const message =
//       typeof rawMessage === "string" ? rawMessage : JSON.stringify(rawMessage);

//     console.error("generateReport error:", {
//       transactionId,
//       error: error.response?.data || message,
//     });

//     if (transaction) {
//       transaction.reportStatus = "failed";
//       transaction.reportError = message.slice(0, 500);
//       await transaction
//         .save({ validateBeforeSave: false })
//         .catch(console.error);
//     }

//     return { success: false, message, code: 502 };
//   }
// };






// const axios = require("axios");
// const FormData = require("form-data");
// const ReportPackageTransaction = require("../models/reportPackageTranasaction");
// // populate("reportSubType") ke liye model register hona chahiye
// require("../models/reportSubType");

// const COMPANY_DETAILS = {
//   company_name: "Astro Yavi",
//   company_url: "https://www.astroyavi.com",
//   company_email: "support@astroyavi.com",
//   company_mobile: "7028157100",
//   company_bio:
//     "Astro Yavi is your all-in-one destination for understanding the flow of universal energy and bringing clarity, balance, and mindfulness into your life. Combining the wisdom of the stars with modern spiritual practices, astroyavi empowers you to align your inner world with cosmic rhythms and live with greater purpose.",
//   logo_url: "https://astrology-matrix-pullzone.b-cdn.net/User/astroyavi.png",
//   footer_text: "Astro Yavi - A Astrology Platform",
// };

// // Yeh 2 package types naye JSON API (headers mein auth) use karte hain
// const JSON_API_PACKAGE_TYPES = ["vedic_numerology_v2", "western_reports_v2"];

// const buildSingleFields = (m) => ({
//   full_name: m.fullName,
//   day: Number(m.day),
//   month: Number(m.month),
//   year: Number(m.year),
//   hour: Number(m.hour ?? 12),
//   min: Number(m.min ?? 0),
//   sec: Number(m.sec ?? 0),
//   gender: m.gender || "male",
//   place: m.place,
//   lat: Number(m.lat),
//   lon: Number(m.lon),
//   tzone: Number(m.tzone ?? 5.5),
// });

// const buildCoupleFields = (m1, m2) => ({
//   p1_full_name: m1.fullName,
//   p1_day: Number(m1.day),
//   p1_month: Number(m1.month),
//   p1_year: Number(m1.year),
//   p1_hour: Number(m1.hour ?? 12),
//   p1_min: Number(m1.min ?? 0),
//   p1_sec: Number(m1.sec ?? 0),
//   p1_gender: m1.gender || "male",
//   p1_place: m1.place,
//   p1_lat: Number(m1.lat),
//   p1_lon: Number(m1.lon),
//   p1_tzone: Number(m1.tzone ?? 5.5),

//   p2_full_name: m2.fullName,
//   p2_day: Number(m2.day),
//   p2_month: Number(m2.month),
//   p2_year: Number(m2.year),
//   p2_hour: Number(m2.hour ?? 12),
//   p2_min: Number(m2.min ?? 0),
//   p2_sec: Number(m2.sec ?? 0),
//   p2_gender: m2.gender || "female",
//   p2_place: m2.place,
//   p2_lat: Number(m2.lat),
//   p2_lon: Number(m2.lon),
//   p2_tzone: Number(m2.tzone ?? 5.5),
// });

// const extractPdfUrl = (resData) => {
//   if (!resData) return "";
//   const d = resData.data || {};
//   return (
//     d.download_url ||
//     d.pdf_url ||
//     d.pdfUrl ||
//     d.url ||
//     d.report_url ||
//     resData.download_url ||
//     resData.pdfUrl ||
//     resData.pdf_url ||
//     (typeof d === "string" ? d : "") ||
//     ""
//   );
// };

// // Sirf explicit failure pe error (naye API mein success flag na bhi aaye)
// const isExplicitFailure = (resData) => {
//   const s = resData?.success;
//   if (s === undefined || s === null) return false;
//   return s === false || s === 0 || s === "0" || s === "false";
// };

// const getLocalized = (map, lang) => {
//   if (!map) return "";
//   if (map instanceof Map) return map.get(lang) || map.get("en") || "";
//   return map?.[lang] || map?.en || "";
// };

// /**
//  * @param {String} transactionId - ReportPackageTransaction _id
//  * @param {Object} opts - { force: Boolean }
//  */
// exports.generateReport = async (transactionId, opts = {}) => {
//   let transaction;

//   try {
//     transaction = await ReportPackageTransaction.findById(transactionId)
//       .populate("reportPackage")
//       .populate("reportPackageVariant")
//       .populate("reportSubType");

//     if (!transaction) {
//       console.error("generateReport: transaction not found", transactionId);
//       return { success: false, message: "Transaction not found", code: 404 };
//     }

//     if (
//       !opts.force &&
//       transaction.reportStatus === "generated" &&
//       transaction.reportUrl
//     ) {
//       return { success: true, url: transaction.reportUrl, skipped: true };
//     }

//     if (transaction.status !== "success") {
//       return {
//         success: false,
//         message: "Payment not successful for this transaction",
//         code: 400,
//       };
//     }

//     const variant = transaction.reportPackageVariant;
//     const pkg = transaction.reportPackage;
//     const subType = transaction.reportSubType;

//     if (!variant?.url) {
//       throw new Error("Variant URL not configured");
//     }

//     const members = transaction.members || [];
//     const personCount = pkg?.personCount || 1;

//     if (personCount === 2 && members.length < 2) {
//       throw new Error("This report requires details of two persons");
//     }
//     if (members.length < 1) {
//       throw new Error("Member details are missing");
//     }

//     const useJsonApi = JSON_API_PACKAGE_TYPES.includes(pkg?.reportType);

//     // JSON API wale reports mein subtype zaroori hai (usse report_type milta hai)
//     if (useJsonApi && !subType?.reportType) {
//       throw new Error("Report subtype is missing for this transaction");
//     }

//     transaction.reportStatus = "processing";
//     transaction.reportAttempts = (transaction.reportAttempts || 0) + 1;
//     await transaction.save({ validateBeforeSave: false });

//     const lan = transaction.lan || "en";

//     // report_name: subtype ho to uska title, warna package ka title
//     const reportName =
//       (subType && getLocalized(subType.title, lan)) ||
//       getLocalized(pkg?.title, lan) ||
//       "";

//     const DIVINE_API_KEY = process.env.DEVINE_API_KEY;
//     const DIVINE_BEARER_TOKEN = process.env.DEVINE_ACCESS_TOKEN;

//     let response;

//     // ============================================================
//     // CASE 1: vedic_numerology_v2 / western_reports_v2
//     // api_key + token HEADERS mein, body mein user data + report_type
//     // ============================================================
//     if (useJsonApi) {
//       const body = {
//         report_type: subType.reportType, // e.g. vedic-career-report
//         ...buildSingleFields(members[0]),
//         lan,
//         ...COMPANY_DETAILS,
//       };

//       if (reportName) body.report_name = reportName;

//       console.log(
//         `Generating report (JSON API) | txn: ${transaction._id} | report_type: ${body.report_type} | url: ${variant.url}`
//       );

//       response = await axios.post(variant.url, body, {
//         headers: {
//           "Content-Type": "application/json",
//           Authorization: `Bearer ${DIVINE_BEARER_TOKEN}`,
//           "x-api-key": DIVINE_API_KEY,
//         },
//         timeout: 120000,
//       });
//     }
//     // ============================================================
//     // CASE 2: Baaki 11 reports - purana FormData flow (unchanged)
//     // ============================================================
//     else {
//       const fields = {
//         api_key: DIVINE_API_KEY,
//         ...(personCount === 2
//           ? buildCoupleFields(members[0], members[1])
//           : buildSingleFields(members[0])),
//         lan,
//         ...COMPANY_DETAILS,
//       };

//       if (reportName) fields.report_name = reportName;

//       const form = new FormData();
//       Object.keys(fields).forEach((key) => {
//         if (fields[key] !== undefined && fields[key] !== null) {
//           form.append(key, String(fields[key]));
//         }
//       });

//       console.log(
//         `Generating report (FormData API) | txn: ${transaction._id} | url: ${variant.url} | persons: ${personCount}`
//       );

//       response = await axios.post(variant.url, form, {
//         headers: {
//           ...form.getHeaders(),
//           Authorization: `Bearer ${DIVINE_BEARER_TOKEN}`,
//         },
//         timeout: 120000,
//       });
//     }

//     console.log("Divine API response:", JSON.stringify(response.data));

//     if (isExplicitFailure(response.data)) {
//       throw new Error(
//         response.data?.message || "Divine API returned unsuccessful response"
//       );
//     }

//     const pdfUrl = extractPdfUrl(response.data);

//     if (!pdfUrl) {
//       throw new Error("PDF URL not found in Divine API response");
//     }

//     transaction.reportUrl = pdfUrl;
//     transaction.reportStatus = "generated";
//     transaction.reportGeneratedAt = new Date();
//     transaction.reportError = "";
//     await transaction.save({ validateBeforeSave: false });

//     return { success: true, url: pdfUrl, transaction };
//   } catch (error) {
//     const rawMessage =
//       error.response?.data?.message ||
//       error.response?.data?.error ||
//       error.message ||
//       "Report generation failed";
//     const message =
//       typeof rawMessage === "string" ? rawMessage : JSON.stringify(rawMessage);

//     console.error("generateReport error:", {
//       transactionId,
//       error: error.response?.data || message,
//     });

//     if (transaction) {
//       transaction.reportStatus = "failed";
//       transaction.reportError = message.slice(0, 500);
//       await transaction.save({ validateBeforeSave: false }).catch(console.error);
//     }

//     return { success: false, message, code: 502 };
//   }
// };




const axios = require("axios");
const FormData = require("form-data");
const ReportPackageTransaction = require("../models/reportPackageTranasaction");
// populate("reportSubType") ke liye model register hona chahiye
require("../models/reportSubType");

const COMPANY_DETAILS = {
  company_name: "Astro Yavi",
  company_url: "https://www.astroyavi.com",
  company_email: "support@astroyavi.com",
  company_mobile: "7028157100",
  company_bio:
    "Astro Yavi is your all-in-one destination for understanding the flow of universal energy and bringing clarity, balance, and mindfulness into your life. Combining the wisdom of the stars with modern spiritual practices, astroyavi empowers you to align your inner world with cosmic rhythms and live with greater purpose.",
  logo_url: "https://astrology-matrix-pullzone.b-cdn.net/User/astroyavi.png",
  footer_text: "Astro Yavi - A Astrology Platform",
};

// Yeh 2 package types naye JSON API (headers mein auth) use karte hain
const JSON_API_PACKAGE_TYPES = ["vedic_numerology_v2", "western_reports_v2"];

const buildSingleFields = (m) => ({
  full_name: m.fullName,
  day: Number(m.day),
  month: Number(m.month),
  year: Number(m.year),
  hour: Number(m.hour ?? 12),
  min: Number(m.min ?? 0),
  sec: Number(m.sec ?? 0),
  gender: m.gender || "male",
  place: m.place,
  lat: Number(m.lat),
  lon: Number(m.lon),
  tzone: Number(m.tzone ?? 5.5),
});

const buildCoupleFields = (m1, m2) => ({
  p1_full_name: m1.fullName,
  p1_day: Number(m1.day),
  p1_month: Number(m1.month),
  p1_year: Number(m1.year),
  p1_hour: Number(m1.hour ?? 12),
  p1_min: Number(m1.min ?? 0),
  p1_sec: Number(m1.sec ?? 0),
  p1_gender: m1.gender || "male",
  p1_place: m1.place,
  p1_lat: Number(m1.lat),
  p1_lon: Number(m1.lon),
  p1_tzone: Number(m1.tzone ?? 5.5),

  p2_full_name: m2.fullName,
  p2_day: Number(m2.day),
  p2_month: Number(m2.month),
  p2_year: Number(m2.year),
  p2_hour: Number(m2.hour ?? 12),
  p2_min: Number(m2.min ?? 0),
  p2_sec: Number(m2.sec ?? 0),
  p2_gender: m2.gender || "female",
  p2_place: m2.place,
  p2_lat: Number(m2.lat),
  p2_lon: Number(m2.lon),
  p2_tzone: Number(m2.tzone ?? 5.5),
});

const extractPdfUrl = (resData) => {
  if (!resData) return "";
  const d = resData.data || {};
  return (
    d.download_url ||
    d.pdf_url ||
    d.pdfUrl ||
    d.url ||
    d.report_url ||
    resData.download_url ||
    resData.pdfUrl ||
    resData.pdf_url ||
    (typeof d === "string" ? d : "") ||
    ""
  );
};

// Sirf explicit failure pe error (naye API mein success flag na bhi aaye)
const isExplicitFailure = (resData) => {
  const s = resData?.success;
  if (s === undefined || s === null) return false;
  return s === false || s === 0 || s === "0" || s === "false";
};

const getLocalized = (map, lang) => {
  if (!map) return "";
  if (map instanceof Map) return map.get(lang) || map.get("en") || "";
  return map?.[lang] || map?.en || "";
};

/**
 * @param {String} transactionId - ReportPackageTransaction _id
 * @param {Object} opts - { force: Boolean }
 */
exports.generateReport = async (transactionId, opts = {}) => {
  let transaction;

  try {
    transaction = await ReportPackageTransaction.findById(transactionId)
      .populate("reportPackage")
      .populate("reportPackageVariant")
      .populate("reportSubType");

    if (!transaction) {
      console.error("generateReport: transaction not found", transactionId);
      return { success: false, message: "Transaction not found", code: 404 };
    }

    if (
      !opts.force &&
      transaction.reportStatus === "generated" &&
      transaction.reportUrl
    ) {
      return { success: true, url: transaction.reportUrl, skipped: true };
    }

    if (transaction.status !== "success") {
      return {
        success: false,
        message: "Payment not successful for this transaction",
        code: 400,
      };
    }

    const variant = transaction.reportPackageVariant;
    const pkg = transaction.reportPackage;
    const subType = transaction.reportSubType;

    if (!variant?.url) {
      throw new Error("Variant URL not configured");
    }

    const members = transaction.members || [];
    const personCount = pkg?.personCount || 1;

    if (personCount === 2 && members.length < 2) {
      throw new Error("This report requires details of two persons");
    }
    if (members.length < 1) {
      throw new Error("Member details are missing");
    }

    const useJsonApi = JSON_API_PACKAGE_TYPES.includes(pkg?.reportType);

    // JSON API wale reports mein subtype zaroori hai (usse report_type milta hai)
    if (useJsonApi && !subType?.reportType) {
      throw new Error("Report subtype is missing for this transaction");
    }

    transaction.reportStatus = "processing";
    transaction.reportAttempts = (transaction.reportAttempts || 0) + 1;
    await transaction.save({ validateBeforeSave: false });

    const lan = transaction.lan || "en";

    // report_name: subtype ho to uska title, warna package ka title
    const reportName =
      (subType && getLocalized(subType.title, lan)) ||
      getLocalized(pkg?.title, lan) ||
      "";

    const DIVINE_API_KEY = process.env.DEVINE_REPORT_API_KEY;
    const DIVINE_BEARER_TOKEN = process.env.DEVINE_REPORT_ACCESS_TOKEN;

    let response;

    // ============================================================
    // CASE 1: vedic_numerology_v2 / western_reports_v2
    // api_key + token HEADERS mein, body mein user data + report_type
    // ============================================================
    if (useJsonApi) {
      const body = {
        report_type: subType.reportType, // e.g. vedic-career-report
        ...buildSingleFields(members[0]),
        lan,
        ...COMPANY_DETAILS,
      };

      if (reportName) body.report_name = reportName;

      console.log(
        `Generating report (JSON API) | txn: ${transaction._id} | report_type: ${body.report_type} | url: ${variant.url}`
      );

      response = await axios.post(variant.url, body, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${DIVINE_BEARER_TOKEN}`,
          "x-api-key": DIVINE_API_KEY,
        },
        timeout: 120000,
      });
    }
    // ============================================================
    // CASE 2: Baaki 11 reports - purana FormData flow (unchanged)
    // ============================================================
    else {

      const DIVINE_API_KEY = process.env.DEVINE_REPORT_API_KEY;
      const DIVINE_BEARER_TOKEN = process.env.DEVINE_REPORT_ACCESS_TOKEN;

      const fields = {
        api_key: DIVINE_API_KEY,
        ...(personCount === 2
          ? buildCoupleFields(members[0], members[1])
          : buildSingleFields(members[0])),
        lan,
        ...COMPANY_DETAILS,
      };

      if (reportName) fields.report_name = reportName;

      const form = new FormData();
      Object.keys(fields).forEach((key) => {
        if (fields[key] !== undefined && fields[key] !== null) {
          form.append(key, String(fields[key]));
        }
      });

      console.log(
        `Generating report (FormData API) | txn: ${transaction._id} | url: ${variant.url} | persons: ${personCount}`
      );

      console.log("=============form===============", form)
      console.log(">>>>>>>>>>>>>>>>api-key>>>>>>>>>>>>>", DIVINE_API_KEY)
      console.log("+++++++++++++++++++api-token++++++++++++++++", DIVINE_BEARER_TOKEN)

      response = await axios.post(variant.url, form, {
        headers: {
          ...form.getHeaders(),
          Authorization: `Bearer ${DIVINE_BEARER_TOKEN}`,
        },
        timeout: 120000,
      });
    }

    console.log("Divine API response:", JSON.stringify(response.data));

    if (isExplicitFailure(response.data)) {
      throw new Error(
        response.data?.message || "Divine API returned unsuccessful response"
      );
    }

    const pdfUrl = extractPdfUrl(response.data);

    if (!pdfUrl) {
      throw new Error("PDF URL not found in Divine API response");
    }

    transaction.reportUrl = pdfUrl;
    transaction.reportStatus = "generated";
    transaction.reportGeneratedAt = new Date();
    transaction.reportError = "";
    await transaction.save({ validateBeforeSave: false });

    return { success: true, url: pdfUrl, transaction };
  } catch (error) {
    const rawMessage =
      error.response?.data?.message ||
      error.response?.data?.error ||
      error.message ||
      "Report generation failed";
    const message =
      typeof rawMessage === "string" ? rawMessage : JSON.stringify(rawMessage);

    console.error("generateReport error:", {
      transactionId,
      error: error.response?.data || message,
    });

    if (transaction) {
      transaction.reportStatus = "failed";
      transaction.reportError = message.slice(0, 500);
      await transaction.save({ validateBeforeSave: false }).catch(console.error);
    }

    return { success: false, message, code: 502 };
  }
};