import streamifier from "streamifier";
import multer from "multer";
import cloudinary from "../config/cloudinary.js";
import sharp from "sharp";

const allowedGalleryTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

export const upload = multer({
  storage: multer.memoryStorage(),
});

export const galleryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 100,
    fileSize: 80 * 1024 * 1024,
  },
  fileFilter: (_req, file, callback) => {
    if (allowedGalleryTypes.has(file.mimetype)) {
      callback(null, true);
      return;
    }
    callback(new Error("Only images and videos can be added to the gallery."));
  },
});

const compressBuffer = async (buffer) =>
  sharp(buffer)
    .resize({ width: 1200, withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();

const uploadToCloudinaryOnce = (fileBuffer, folder, resourceType) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        timeout: resourceType === "video" ? 300000 : 120000,
        resource_type: resourceType,
      },
      (error, result) => {
        if (error) return reject(error);

        resolve({
          url: result.secure_url,
          public_id: result.public_id,
        });
      },
    );

    streamifier.createReadStream(fileBuffer).pipe(stream);
  });

export const uploadToCloudinary = async (
  fileBuffer,
  folder = "profiles",
  retries = 3,
  options = {},
) => {
  const resourceType = options.resourceType === "video" ? "video" : "image";
  let payload = fileBuffer;

  if (resourceType === "image") {
    try {
      payload = await compressBuffer(fileBuffer);
    } catch {
      payload = fileBuffer;
    }
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await uploadToCloudinaryOnce(payload, folder, resourceType);
    } catch (err) {
      console.error(
        `Cloudinary attempt ${attempt}/${retries} failed:`,
        err.message,
      );

      if (attempt === retries) throw err;

      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }
};

export const deleteFromCloudinary = async (public_id, resourceType = "image") => {
  try {
    await cloudinary.uploader.destroy(public_id, {
      resource_type: resourceType === "video" ? "video" : "image",
    });
    return { success: true };
  } catch (error) {
    console.error(`Error deleting image with public_id: ${public_id}`, error);

    return { success: false, error };
  }
};
