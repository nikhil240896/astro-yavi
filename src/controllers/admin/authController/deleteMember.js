const Admin = require("../../../models/admin");
const catchAsync = require("../../../utils/catchAsync");
const AppError = require("../../../utils/AppError");

exports.deleteMember = catchAsync(async (req, res, next) => {
  if (req.user.id === req.params.id) {
    return next(new AppError("You cannot delete your own account.", 400));
  }

  const admin = await Admin.findById(req.params.id);

  if (!admin || admin.isDelete) {
    return next(new AppError("Member not found.", 404));
  }

  admin.isDelete = true;
  await admin.save();

  res.status(200).json({
    status: true,
    message: "Member deleted successfully.",
  });
});
