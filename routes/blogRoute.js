import express from "express";
import mongoose from "mongoose";
import slugify from "slugify";
import axios from "axios";
import { Timestamp } from "../models/Timestamp.js";
import verifyToken from "../middleware/verifyToken.js";
import { upload, uploadToCloudinary } from "../resources/multer.js";
import { Blog } from "../models/Blog.js";
import { BlogComment } from "../models/BlogComment.js";

const router = express.Router();

const isAdmin = (req, res, next) => {
  if (req.user?.role !== "Admin") {
    return res.status(403).json({
      error: true,
      message: "Not authorized to access this route.",
    });
  }
  next();
};

const parseArrayField = (field) =>
  Array.isArray(field) ? field : field ? [field] : [];

router.post(
  "/store",
  verifyToken,
  isAdmin,
  upload.fields([{ name: "thumbnail" }, { name: "images" }]),
  async (req, res) => {
    try {
      const { title, author, excerpt, content, category, status } = req.body;

      const tags = parseArrayField(req.body.tags);

      const thumbnailFile = req.files?.thumbnail
        ? req.files.thumbnail[0]
        : null;
      const imageFiles = req.files?.images || [];

      let thumbnail = null;
      if (thumbnailFile) {
        thumbnail = await uploadToCloudinary(thumbnailFile.buffer, "blogs");
      }

      const images = await Promise.all(
        imageFiles.map((file) => uploadToCloudinary(file.buffer, "blogs")),
      );

      const slug = `${slugify(title, { lower: true, strict: true })}-${Date.now().toString(36)}`;

      const resolvedStatus = status || "pending";

      await Blog.create({
        title,
        slug,
        author,
        excerpt,
        content,
        thumbnail,
        images,
        category: category || "General",
        tags,
        status: resolvedStatus,
        publishedAt: resolvedStatus === "published" ? new Date() : undefined,
      });

      await Timestamp.updateMany(
        { type: { $in: ["admin", "blog"] } },
        { $set: { updatedAt: new Date() } },
      );

      return res
        .status(201)
        .json({ error: false, message: "Blog post successfully created." });
    } catch (error) {
      console.error("Error creating blog post:", error);
      return res.status(500).json({
        error: true,
        message: "Unable to create blog post. Please try again.",
        details: error.message,
      });
    }
  },
);

router.get("/fetch/single/:id", async (req, res) => {
  try {
    const blog = await Blog.findOneAndUpdate(
      { slug: req.params.id },
      { $inc: { views: 1 } },
      { new: true },
    );

    if (!blog) {
      return res
        .status(404)
        .json({ error: true, message: "Blog post not found." });
    }

    const comments = await BlogComment.find({
      blog: blog._id,
      status: "published",
    }).sort({ createdAt: -1 });

    return res.status(200).json({
      error: false,
      message: "Blog details and comments fetched successfully.",
      blog,
      comments,
    });
  } catch (error) {
    console.error("Error retrieving blog post:", error);
    res.status(500).json({
      error: true,
      message: "Error retrieving blog post.",
      details: error.message,
    });
  }
});

router.get("/edit/:id", verifyToken, isAdmin, async (req, res) => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ error: true, message: "Invalid blog ID." });
  }

  try {
    const blog = await Blog.findById(id).lean();

    if (!blog) {
      return res
        .status(404)
        .json({ error: true, message: "Blog post not found." });
    }

    res.status(200).json({ error: false, blog });
  } catch (error) {
    console.error("Error fetching blog for edit:", error);
    res.status(500).json({
      error: true,
      message: "Unable to fetch blog post.",
      details: error.message,
    });
  }
});

router.get("/fetch/admin", verifyToken, isAdmin, async (req, res) => {
  try {
    const blogs = await Blog.find().sort({ createdAt: -1 }).lean();
    res.status(200).json({ error: false, blogs });
  } catch (err) {
    console.error("Error fetching blogs:", err);
    res.status(500).json({ error: true, message: "Failed to fetch blogs." });
  }
});

router.get("/fetch", async (req, res) => {
  try {
    const blogs = await Blog.find({ status: "published" })
      .sort({ createdAt: -1 })
      .limit(6);
    res.status(200).json(blogs);
  } catch (err) {
    res.status(500).json({ error: true, message: "Failed to fetch blogs." });
  }
});

router.put(
  "/edit/save/:id",
  verifyToken,
  isAdmin,
  upload.fields([{ name: "thumbnail" }, { name: "images" }]),
  async (req, res) => {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ error: true, message: "Invalid blog ID." });
    }

    try {
      const blog = await Blog.findById(id);
      if (!blog) {
        return res
          .status(404)
          .json({ error: true, message: "Blog post not found." });
      }

      const {
        title,
        author,
        excerpt,
        content,
        category,
        status,
        existingImages,
        removeThumbnail,
      } = req.body;

      const tags = parseArrayField(req.body.tags);

      const thumbnailFile = req.files?.thumbnail
        ? req.files.thumbnail[0]
        : null;
      const imageFiles = req.files?.images || [];

      let thumbnail = blog.thumbnail;

      if (thumbnailFile) {
        thumbnail = await uploadToCloudinary(thumbnailFile.buffer, "blogs");
      } else if (removeThumbnail === "true") {
        thumbnail = undefined;
      }

      const parsedExistingImages = JSON.parse(existingImages || "[]");

      const newImages = await Promise.all(
        imageFiles.map((file) => uploadToCloudinary(file.buffer, "blogs")),
      );

      const finalImages = [...parsedExistingImages, ...newImages];
      const wasPublished = blog.status === "published";
      const willBePublished = status === "published";

      await Blog.findByIdAndUpdate(
        id,
        {
          title,
          author,
          excerpt,
          content,
          category: category || blog.category,
          tags,
          thumbnail,
          images: finalImages,
          status: status || blog.status,
          ...(!wasPublished && willBePublished
            ? { publishedAt: new Date() }
            : {}),
        },
        { new: true, runValidators: true },
      );

      await Timestamp.updateMany(
        { type: { $in: ["admin", "blog"] } },
        { $set: { updatedAt: new Date() } },
      );

      return res.status(200).json({
        error: false,
        message: "Blog post updated successfully.",
      });
    } catch (error) {
      console.error("Error updating blog post:", error);
      res.status(500).json({
        error: true,
        message: "Unable to update blog post. Please try again.",
        details: error.message,
      });
    }
  },
);

// STATUS - update blog status
router.put("/status", verifyToken, isAdmin, async (req, res) => {
  try {
    const { blogId, status } = req.body;

    const validStatuses = ["pending", "published", "archived"];

    if (!mongoose.Types.ObjectId.isValid(blogId)) {
      return res
        .status(400)
        .json({ error: true, message: "Invalid blog ID supplied." });
    }

    if (!validStatuses.includes(status)) {
      return res
        .status(400)
        .json({ error: true, message: "Invalid status provided." });
    }

    const blogExists = await Blog.findById(blogId);
    if (!blogExists) {
      return res.status(404).json({
        error: true,
        message: "The requested blog could not be found.",
      });
    }

    const wasPublished = blogExists.status === "published";
    const willBePublished = status === "published";

    await Blog.findByIdAndUpdate(
      blogId,
      {
        status,
        ...(!wasPublished && willBePublished
          ? { publishedAt: new Date() }
          : {}),
      },
      { new: true },
    );

    await Timestamp.updateMany(
      { type: { $in: ["admin", "blog"] } },
      { $set: { updatedAt: new Date() } },
    );

    const blogs = await Blog.find().sort({ createdAt: -1 });

    return res.status(200).json({
      error: false,
      message: "Blog status updated successfully.",
      blogs,
      lastUpdated: Date.now(),
    });
  } catch (err) {
    console.error("Error updating blog status:", err);
    res.status(500).json({
      error: true,
      message: "Unable to update blog status. Please try again.",
      details: err.message,
    });
  }
});

// DELETE blog
router.post("/delete", verifyToken, isAdmin, async (req, res) => {
  const { blogId } = req.body;

  try {
    if (!mongoose.Types.ObjectId.isValid(blogId)) {
      return res
        .status(400)
        .json({ error: true, message: "Invalid blog ID supplied." });
    }

    const blogToDelete = await Blog.findByIdAndDelete(blogId);
    if (!blogToDelete) {
      return res.status(404).json({
        error: true,
        message: "The requested blog could not be found.",
      });
    }

    await BlogComment.deleteMany({ blog: blogId });

    await Timestamp.updateMany(
      { type: { $in: ["admin", "blog"] } },
      { $set: { updatedAt: new Date() } },
    );

    const blogs = await Blog.find().sort({ createdAt: -1 });

    res.status(200).json({
      error: false,
      message: "Blog deleted successfully.",
      blogs,
      lastUpdated: Date.now(),
    });
  } catch (error) {
    console.error("Blog delete error:", error);
    res.status(500).json({
      error: true,
      message: "Unable to delete blog. Please try again later.",
      details: error.message,
    });
  }
});

// PUBLIC - submit comment
router.post("/comment/store", async (req, res) => {
  const { name, email, comment, captchaToken, blogId } = req.body;

  try {
    if (!mongoose.Types.ObjectId.isValid(blogId)) {
      return res
        .status(400)
        .json({ error: true, message: "Invalid blog reference." });
    }

    const secretKey = process.env.RECAPTCHA_SECRET_KEY;
    const captchaResponse = await axios.post(
      `https://www.google.com/recaptcha/api/siteverify?secret=${secretKey}&response=${captchaToken}`,
    );
    const captchaData = captchaResponse.data;

    if (!captchaData.success) {
      return res.status(401).json({
        error: true,
        message: "Recaptcha verification failed. Please try again.",
      });
    }

    let country = "Nigeria";
    try {
      const ipAddress = req.ip;
      const response = await fetch(`http://ip-api.com/json/${ipAddress}`);
      const data = await response.json();
      country = data.country || "Nigeria";
    } catch {
      // ip lookup best-effort - fall back to default
    }

    await BlogComment.create({ name, email, comment, country, blog: blogId });

    await Timestamp.updateMany(
      { type: { $in: ["admin", "blog"] } },
      { $set: { updatedAt: new Date() } },
    );

    return res.status(200).json({
      error: false,
      message: "Your comment has been submitted and is awaiting approval.",
    });
  } catch (error) {
    console.error("Comment submission error:", error);
    return res.status(500).json({
      error: true,
      message:
        "An error occurred while submitting your comment. Please try again later.",
    });
  }
});

// ADMIN - fetch all comments (moderation)
router.get("/comment/fetch", verifyToken, isAdmin, async (req, res) => {
  try {
    const comments = await BlogComment.find()
      .sort({ createdAt: -1 })
      .populate("blog", "title slug")
      .lean();

    res.status(200).json({ error: false, comments });
  } catch (err) {
    console.error("Error fetching comments:", err);
    res.status(500).json({ error: true, message: "Failed to fetch comments." });
  }
});

// ADMIN - update comment status (approve/reject/spam)
router.put("/comment/status", verifyToken, isAdmin, async (req, res) => {
  const { commentId, status } = req.body;

  const validStatuses = ["pending", "published", "rejected", "spam"];

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res
      .status(400)
      .json({ error: true, message: "Invalid comment ID." });
  }

  if (!validStatuses.includes(status)) {
    return res
      .status(400)
      .json({ error: true, message: "Invalid status provided." });
  }

  try {
    const commentExists = await BlogComment.findById(commentId);
    if (!commentExists) {
      return res
        .status(404)
        .json({ error: true, message: "Comment not found." });
    }

    await BlogComment.findByIdAndUpdate(commentId, { status }, { new: true });

    await Timestamp.updateMany(
      { type: { $in: ["admin", "blog"] } },
      { $set: { updatedAt: new Date() } },
    );

    const comments = await BlogComment.find()
      .sort({ createdAt: -1 })
      .populate("blog", "title slug")
      .lean();

    res.status(200).json({
      error: false,
      message: "Comment status updated successfully.",
      comments,
      lastUpdated: Date.now(),
    });
  } catch (err) {
    console.error("Error updating comment status:", err);
    res.status(500).json({
      error: true,
      message: "Unable to update comment status.",
      details: err.message,
    });
  }
});

// ADMIN - delete comment
router.post("/comment/delete", verifyToken, isAdmin, async (req, res) => {
  const { commentId } = req.body;

  if (!mongoose.Types.ObjectId.isValid(commentId)) {
    return res
      .status(400)
      .json({ error: true, message: "Invalid comment ID." });
  }

  try {
    const deletedComment = await BlogComment.findByIdAndDelete(commentId);

    if (!deletedComment) {
      return res
        .status(404)
        .json({ error: true, message: "Comment not found." });
    }

    await Timestamp.updateMany(
      { type: { $in: ["admin", "blog"] } },
      { $set: { updatedAt: new Date() } },
    );

    const comments = await BlogComment.find()
      .sort({ createdAt: -1 })
      .populate("blog", "title slug")
      .lean();

    res.status(200).json({
      error: false,
      message: "Comment deleted successfully.",
      comments,
      lastUpdated: Date.now(),
    });
  } catch (error) {
    console.error("Comment delete error:", error);
    res.status(500).json({
      error: true,
      message: "Unable to delete comment. Please try again later.",
      details: error.message,
    });
  }
});

export default router;
