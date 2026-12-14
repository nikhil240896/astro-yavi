const Admin = require("../../../models/admin");
const catchAsync = require("../../../utils/catchAsync");
const createToken = require("../../../utils/createToken");
const deleteOldFiles = require("../../../utils/deleteOldFiles");

exports.register = catchAsync(async (req, res, next) => {
  const obj = {};
  obj.userName = req.body.userName;
  obj.password = req.body.password;
  obj.email = req.body.email;
  obj.role=req.body.role;

  let profileImagePath;

  try {
     if (req.uploadedFiles && req.uploadedFiles.profileImage) {
      const url = req.uploadedFiles.profileImage[0].cdnUrl;
      obj.profileImage = url;
      profileImagePath = url;
    }

    const newUser = await Admin.create(obj);
    newUser.password = undefined;
    createToken(newUser, 201, res);
  } catch (error) {
    if (profileImagePath) {
      await deleteOldFiles(profileImagePath).catch((err) => {
        console.error("Failed to delete profile image:", err);
      });
    }
    return next(error);
  }
});
