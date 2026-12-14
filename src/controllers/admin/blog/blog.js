const Blog = require("../../../models/blog");
const AppError = require("../../../utils/AppError");
const catchAsync = require("../../../utils/catchAsync");
const deleteOldFiles = require("../../../utils/deleteOldFiles");
const pagination = require("../../../utils/pagination");
const getLocalizedValue = require("../../../utils/getLocalizedValue");


exports.createBlog = catchAsync(async (req, res, next) => {
  const {
    title,
    description,
    duration,
    status = true,
    priority,
    lang = "en", 
  } = req.body;

  if (!title || !description) {
    return next(new AppError("Title and description are required", 400));
  }

  // Helper to create Map
  const strToMap = (value) =>
    value && String(value).trim()
      ? new Map([[lang, String(value).trim()]])
      : new Map();

  const blogData = {
    title: strToMap(title),
    description: strToMap(description),
    duration: strToMap(duration),
    status: Boolean(status),
    priority: priority ? Number(priority) : undefined,
  };

  let thumbImagePath = null;
  let galleryImagePaths = [];

  try {
    // Thumbnail (required)
    if (!req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      return next(new AppError("Thumbnail image is required", 400));
    }
    blogData.thumbImage = req.uploadedFiles.thumbImage[0].cdnUrl;
    thumbImagePath = blogData.thumbImage;

    // Gallery images (optional)
    if (req.uploadedFiles?.image?.length) {
      blogData.image = req.uploadedFiles.image.map((f) => f.cdnUrl);
      galleryImagePaths = [...blogData.image];
    }

    const newBlog = await Blog.create(blogData);

    // Flatten response
    const responseLang = lang || "en";
    const flat = newBlog.toObject();

    flat.title = getLocalizedValue(newBlog.title, responseLang) || "";
    flat.description =
      getLocalizedValue(newBlog.description, responseLang) || "";
    flat.duration = getLocalizedValue(newBlog.duration, responseLang) || "";

    res.status(201).json({
      status: true,
      message: "Blog created successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    // Cleanup on error
    if (thumbImagePath) {
      await deleteOldFiles(thumbImagePath).catch((e) =>
        console.error("Cleanup thumb failed:", e),
      );
    }
    if (galleryImagePaths.length) {
      await Promise.all(
        galleryImagePaths.map((p) =>
          deleteOldFiles(p).catch((e) =>
            console.error("Cleanup gallery failed:", e),
          ),
        ),
      );
    }
    return next(err);
  }
});

// ─── GET ALL BLOGS ───────────────────────────────────────────────────────────
exports.getAllBlogs = catchAsync(async (req, res) => {
  const {
    search,
    status,
    page: currentPage,
    limit: currentLimit,
    lang = "en",
  } = req.query;

  let query = { status: status !== undefined ? status === "true" : true };

  // Search across languages + fallback
  if (search && search.trim()) {
    const regex = { $regex: search.trim(), $options: "i" };
    query.$or = [
      { "title.en": regex },
      { "title.hi": regex },
      // Add more languages if you support them: "title.pa", "title.bn", etc.
      { "description.en": regex },
      { "description.hi": regex },
    ];
  }

  const { limit, skip, totalResult, totalPage } = await pagination(
    currentPage,
    currentLimit,
    Blog,
    null,
    query,
  );

  const blogs = await Blog.find(query)
    .sort({ priority: 1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  const preferredLang = lang || "en";

  const flattened = blogs.map((blog) => {
    const obj = blog.toObject();

    obj.title = getLocalizedValue(blog.title, preferredLang) || "";
    obj.description = getLocalizedValue(blog.description, preferredLang) || "";
    obj.duration = getLocalizedValue(blog.duration, preferredLang) || "";

    return obj;
  });

  res.status(200).json({
    status: true,
    totalResult,
    totalPage,
    message: "Blogs fetched successfully",
    data: flattened,
    usedLanguage: preferredLang,
  });
});

// ─── GET SINGLE BLOG ─────────────────────────────────────────────────────────
exports.getBlog = catchAsync(async (req, res, next) => {
  const { lang = "en" } = req.query;

  const blog = await Blog.findById(req.params.id);

  if (!blog) {
    return next(new AppError("Blog not found", 404));
  }

  const obj = blog.toObject();
  const preferredLang = lang || "en";

  // Flatten translatable fields
  obj.title = getLocalizedValue(blog.title, preferredLang) || "";
  obj.description = getLocalizedValue(blog.description, preferredLang) || "";
  obj.duration = getLocalizedValue(blog.duration, preferredLang) || "";

  res.status(200).json({
    status: true,
    message: "Blog fetched successfully",
    data: obj,
    usedLanguage: preferredLang,
  });
});

// ─── UPDATE BLOG ─────────────────────────────────────────────────────────────
exports.updateBlog = catchAsync(async (req, res, next) => {
  const {
    title,
    description,
    duration,
    status,
    priority,
    lang = "en",
  } = req.body;

  const blog = await Blog.findById(req.params.id);
  if (!blog) {
    return next(new AppError("Blog not found", 404));
  }

  const blogData = {};

  // Helper to update Map field
  const updateMapField = (fieldName, value) => {
    if (value === undefined) return;
    const trimmed = String(value).trim();
    if (!trimmed) return;

    if (!blogData[fieldName]) {
      blogData[fieldName] = new Map(blog[fieldName] || []);
    }
    blogData[fieldName].set(lang, trimmed);
  };

  updateMapField("title", title);
  updateMapField("description", description);
  updateMapField("duration", duration);

  if (priority !== undefined) blogData.priority = Number(priority);
  if (status !== undefined) blogData.status = status;

  let newThumbPath = null;
  let newGalleryPaths = [];

  try {
    // Check duplicate title (simple check on English version - adjust if needed)
    if (title && lang === "en") {
      const existing = await Blog.findOne({ "title.en": title.trim() });
      if (existing && existing._id.toString() !== req.params.id) {
        return next(new AppError("A blog with this title already exists", 400));
      }
    }

    // Thumbnail update
    if (req.uploadedFiles?.thumbImage?.[0]?.cdnUrl) {
      const newUrl = req.uploadedFiles.thumbImage[0].cdnUrl;
      blogData.thumbImage = newUrl;
      newThumbPath = newUrl;

      if (blog.thumbImage) {
        await deleteOldFiles(blog.thumbImage).catch((e) =>
          console.error("Delete old thumb failed:", e),
        );
      }
    }

    // Gallery update (replace all)
    if (req.uploadedFiles?.image?.length) {
      const newImages = req.uploadedFiles.image.map((f) => f.cdnUrl);
      blogData.image = newImages;
      newGalleryPaths = [...newImages];

      // Delete old gallery images
      if (blog.image?.length) {
        await Promise.all(
          blog.image.map((p) =>
            deleteOldFiles(p).catch((e) =>
              console.error("Delete old gallery failed:", e),
            ),
          ),
        );
      }
    }

    const updatedBlog = await Blog.findByIdAndUpdate(req.params.id, blogData, {
      new: true,
      runValidators: true,
    });

    // Flatten response
    const responseLang = lang || "en";
    const flat = updatedBlog.toObject();

    flat.title = getLocalizedValue(updatedBlog.title, responseLang) || "";
    flat.description =
      getLocalizedValue(updatedBlog.description, responseLang) || "";
    flat.duration = getLocalizedValue(updatedBlog.duration, responseLang) || "";

    res.status(200).json({
      status: true,
      message: "Blog updated successfully",
      data: flat,
      usedLanguage: responseLang,
    });
  } catch (err) {
    // Rollback new uploads
    if (newThumbPath) {
      await deleteOldFiles(newThumbPath).catch((e) =>
        console.error("Rollback thumb failed:", e),
      );
    }
    if (newGalleryPaths.length) {
      await Promise.all(
        newGalleryPaths.map((p) =>
          deleteOldFiles(p).catch((e) =>
            console.error("Rollback gallery failed:", e),
          ),
        ),
      );
    }
    return next(err);
  }
});

exports.deleteBlog = catchAsync(async (req, res, next) => {
  const blog = await Blog.findById(req.params.id);

  if (!blog) {
    return next(new AppError("Blog not found", 404));
  }

  // Delete associated images
  if (blog.thumbImage) {
    await deleteOldFiles(blog.thumbImage).catch((err) => {
      console.error("Failed to delete thumbnail image:", err);
    });
  }
  if (blog.image && blog.image.length > 0) {
    await Promise.all(
      blog.image.map((path) =>
        deleteOldFiles(path).catch((err) => {
          console.error("Failed to delete image:", err);
        }),
      ),
    );
  }

  await Blog.findByIdAndDelete(req.params.id);

  res.status(200).json({
    status: true,
    message: "Blog deleted successfully",
    data: null,
  });
});
