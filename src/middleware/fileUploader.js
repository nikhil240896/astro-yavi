// const multer = require("multer");
// const fs = require("fs");
// const AppError = require("../utils/AppError");
// const crypto = require("crypto");

// const allowedMimeTypes = [
//   "image/png",
//   "image/jpeg",
//   "image/jpg",
//   "image/webp",
//   "image/gif",
//   "video/mp4",
//   "video/quicktime",
//   "video/x-msvideo",
//   "video/x-matroska",
//   "video/webm",
//   "video/ogg",
//   "application/pdf",
//   "application/msword",
//   "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
//   "text/csv",
//   "application/vnd.ms-excel",
// ];

// const fileUploader = (field, folder) => {
//   const storage = multer.diskStorage({
//     destination: function (req, file, cb) {
//       if (!fs.existsSync(`public/${folder}`)) {
//         fs.mkdirSync(`public/${folder}`, { recursive: true });
//       }
//       cb(null, `public/${folder}`);
//     },
//     filename: function (req, file, cb) {
//       const { originalname, fieldname } = file;
//       const extI = originalname.lastIndexOf(".");
//       const fileExt =
//         extI !== -1 ? originalname.substring(extI).toLowerCase() : ".jpeg";

//       // Generate unique suffix using timestamp + random string
//       const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;

//       const fileName = `${folder}-${fieldname}-${uniqueSuffix}${fileExt}`;
//       cb(null, fileName);
//     },
//   });

//   const upload = multer({
//     storage: storage,
//     fileFilter: (req, file, cb) => {
//       console.log(file.mimetype,"dlsjdflsdjflsdjf")
//       allowedMimeTypes.includes(file.mimetype)
//         ? cb(null, true)
//         : cb(new AppError("Invalid file type", 400));
//     },
//     // Optional: file size limit
//     // limits: {
//     //   fileSize: 10 * 1024 * 1024, // 10 MB
//     // },
//   }).fields([...field]);

//   return upload;
// };

// module.exports = fileUploader;



const multer = require("multer");
const AppError = require("../utils/AppError");
const uploadToBunny = require("../utils/bunnyUploader");

const allowedMimeTypes = [
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/quicktime",
  "video/x-msvideo",
  "video/x-matroska",
  "video/webm",
  "video/ogg",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/csv",
  "application/vnd.ms-excel", // .xls (old Excel)
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx ✅
  "application/vnd.ms-excel.sheet.macroEnabled.12", // .xlsm (optional)
];

const fileUploader = (field, folder) => {
  const storage = multer.memoryStorage(); // store files in memory temporarily

  const upload = multer({
    storage,
    fileFilter: (req, file, cb) => {
      if (!allowedMimeTypes.includes(file.mimetype)) {
        return cb(new AppError("Invalid file type", 400));
      }
      cb(null, true);
    },
  }).fields([...field]);

  // Middleware chain: multer first, then Bunny upload
  return [
    upload,
    async (req, res, next) => {
      if (!req.files) return next();

      const uploadedFiles = {};
      for (const key in req.files) {
        const files = req.files[key];
        uploadedFiles[key] = [];

        for (const file of files) {
          const cdnUrl = await uploadToBunny(folder, file);
          uploadedFiles[key].push({ cdnUrl });
        }
      }

      req.uploadedFiles = uploadedFiles; // store in request for controller
      next();
    },
  ];
};

module.exports = fileUploader;
