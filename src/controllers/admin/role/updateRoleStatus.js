const Role = require("../../../models/role");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");


exports.updateRoleStatus = catchAsync(async (req, res, next) => {
  const role = await Role.findById(req.params.id);

  if (!role) {
    return next(new AppError("Role not found", 404));
  }

  // Reverse current status
  role.status = !role.status;

  await role.save({ validateBeforeSave: false });

  res.status(200).json({
    status: true,
    message: "Role status updated successfully",
    data: role,
  });
});
