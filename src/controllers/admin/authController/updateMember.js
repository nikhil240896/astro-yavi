const Admin = require("../../../models/admin");
const Role = require("../../../models/role");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");
const deleteOldFiles = require("../../../utils/deleteOldFiles");


exports.updateMember = catchAsync(async (req, res, next) => {
  const { email, password, userName, role, status } = req.body;

  // if (req.user.id === req.params.id) {
  //   return next(new AppError("You cannot update your own account.", 400));
  // }

  const admin = await Admin.findById(req.params.id).select("+password");

  if (!admin || admin.isDelete) {
    return next(new AppError("Member not found.", 404));
  }

  // Check duplicate email
  if (email && email !== admin.email) {
    const existing = await Admin.findOne({
      email: { $regex: new RegExp(`^${email}$`, "i") },
      _id: { $ne: req.params.id },
      isDelete: false,
    });

    if (existing) {
      return next(new AppError("Email already in use.", 400));
    }

    admin.email = email.trim().toLowerCase();
  }

  // Username validation
  if (userName && userName !== admin.userName) {
    const existingUserName = await Admin.findOne({
      userName: { $regex: new RegExp(`^${userName}$`, "i") },
      _id: { $ne: req.params.id },
      isDelete: false,
    });

    if (existingUserName) {
      return next(new AppError("Username already in use.", 400));
    }

    admin.userName = userName.trim();
  }

  // Check role exists
  if (role && role.toString() !== admin.role?.toString()) {
    const roleExist = await Role.findById(role);

    if (!roleExist) {
      return next(new AppError("Role not found.", 404));
    }

    admin.role = role;
  }

  if (password) {
    admin.password = password;
  }

  if (status !== undefined) {
    admin.status = status;
  }

  let newProfileImage;

  try {
    if (req.uploadedFiles?.profileImage?.[0]?.cdnUrl) {
      newProfileImage = req.uploadedFiles.profileImage[0].cdnUrl;

      if (admin.profileImage) {
        await deleteOldFiles(admin.profileImage).catch((err) =>
          console.error("Delete old image failed:", err)
        );
      }

      admin.profileImage = newProfileImage;
    }

    await admin.save();

    const response = admin.toObject();
    delete response.password;

    res.status(200).json({
      status: true,
      message: "Member updated successfully.",
      data: response,
    });
  } catch (err) {
    if (newProfileImage) {
      await deleteOldFiles(newProfileImage).catch((e) =>
        console.error("Rollback failed:", e)
      );
    }

    return next(err);
  }
});