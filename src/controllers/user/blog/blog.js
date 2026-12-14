const Blog = require("../../../models/blog");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const getLocalizedValue = require("../../../utils/getLocalizedValue");

exports.getAllBlogs = catchAsync(async (req, res) => {
  const { search } = req.query;

  let query = {};

  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "title.en": regex },
      { "title.hi": regex },
      { "description.en": regex },
      { "description.hi": regex },
    ];
  }

  const blogs = await Blog.find(query).sort({ priority: -1, createdAt: -1 });

  const preferredLang = req.user?.preferredLanguage || "en";

  console.log(preferredLang, "langualdfjlfsd");

  const flattened = blogs.map((blog) => {
    const obj = blog.toObject();

    obj.title = getLocalizedValue(blog.title, preferredLang) || "";
    obj.description = getLocalizedValue(blog.description, preferredLang) || "";
    obj.duration = getLocalizedValue(blog.duration, preferredLang) || "";
    console.log(obj.title, "title");

    return obj;
  });

  res.status(200).json({
    status: true,
    message: "Blogs fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

exports.getBlog = catchAsync(async (req, res, next) => {
  const blog = await Blog.findById(req.params.id).lean();

  const preferredLang = req.user?.preferredLanguage || "en";

  const flat = { ...blog };

  flat.title = getLocalizedValue(blog.title, preferredLang) || "";
  flat.description = getLocalizedValue(blog.description, preferredLang) || "";
  flat.duration = getLocalizedValue(blog.duration, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Blog fetched successfully",
    data: flat,
    usedLanguage: preferredLang,
  });
});
