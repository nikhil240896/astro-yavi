const User = require("../../../models/user");
const catchAsync = require("../../../utils/catchAsync");
const DeleteUser = require("../../../models/deleteUser"); // Import the DeleteUser model
const AppError = require("../../../utils/AppError");

exports.deleteAccount = catchAsync(async (req, res, next) => {
  const userId = req.user._id;

  // Find the user to get their name and mobile
  const user = await User.findById(userId);
  if (!user) {
    return next(new AppError("User not found", 404));
  }

  // Save user details to DeleteUser collection
  await DeleteUser.create({
    mobile: user.mobile || "",
    name: user.name || "",
    createdAt: new Date(),
  });

  // Delete the user from the User collection
  await User.findByIdAndDelete(userId);

  res.status(200).json({
    status: true,
    message: "Account deleted successfully",
  });
});
