const Admin = require("../../../models/admin");
const catchAsync = require("../../../utils/catchAsync");
const pagination = require("../../../utils/pagination");
const AppError = require("../../../utils/AppError");

exports.getAllMember = catchAsync(async (req, res) => {
  const { page: currentPage, limit: currentLimit, search, status } = req.query;

  const filterObj = { isDelete: false, status: status !== undefined ? status === "true" : true };

  if (search?.trim()) {
    filterObj.$or = [
      {
        userName: {
          $regex: search.trim(),
          $options: "i",
        },
      },
      {
        email: {
          $regex: search.trim(),
          $options: "i",
        },
      },
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Admin,
    null,
    filterObj
  );
  const user = await Admin.find(filterObj)
    .sort("-createdAt")
    .populate("role")
    .limit(limit)
    .skip(skip);

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    results: user.length,
    message: "admin fetched successfully",
    data: {
      user,
    },
  });
});

exports.getAllMemberExcell = catchAsync(async (req, res) => {
  const filterObj = { isDelete: false };

  const user = await Admin.find(filterObj)
    .sort("-createdAt")
    .populate("role")

  res.status(200).json({
    status: true,

    results: user.length,
    message: "admin fetched successfully",
    data: {
      user,
    },
  });
});

exports.getMember = catchAsync(async (req, res, next) => {
  const member = await Admin.findOne({
    _id: req.params.id,
    isDelete: false,
  }).populate("role");

  if (!member) {
    return next(new AppError("Member not found.", 404));
  }

  res.status(200).json({
    status: true,
    message: "Member fetched successfully.",
    data: {
      member,
    },
  });
});