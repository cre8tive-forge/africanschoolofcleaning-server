import streamifier from "streamifier";
import multer from "multer";
import cloudinary from "../config/cloudinary.js";
import sharp from "sharp";

export const upload = multer({
  storage: multer.memoryStorage(),
});

const compressBuffer = async (buffer) =>
  sharp(buffer)
    .resize({ width: 1200, withoutEnlargement: true })
    .jpeg({ quality: 80 })
    .toBuffer();

const uploadToCloudinaryOnce = (fileBuffer, folder) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        timeout: 120000,
        resource_type: "image",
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
) => {
  let compressed;

  try {
    compressed = await compressBuffer(fileBuffer);
  } catch {
    compressed = fileBuffer;
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await uploadToCloudinaryOnce(compressed, folder);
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

export const deleteFromCloudinary = async (public_id) => {
  try {
    await cloudinary.uploader.destroy(public_id);
    return { success: true };
  } catch (error) {
    console.error(`Error deleting image with public_id: ${public_id}`, error);

    return { success: false, error };
  }
};
