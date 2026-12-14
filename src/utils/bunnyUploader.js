// utils/bunnyUploader.js
const axios = require("axios");
const AppError = require("./AppError");

const uploadToBunny = async (folder, file) => {
  const BUNNY_STORAGE_ZONE = process.env.BUNNY_STORAGE_ZONE; // e.g. cosmicuploads
  const BUNNY_API_KEY = process.env.BUNNY_API_KEY; // your storage API key
  const BUNNY_BASE_URL = `https://sg.storage.bunnycdn.com/${BUNNY_STORAGE_ZONE}`;
  const BUNNY_PUBLIC_URL = process.env.BUNNY_PUBLIC_URL; // e.g. https://cosmiccdn.b-cdn.net
  try {
    const filePath = `${folder}/${file.originalname}`;
    const uploadUrl = `${BUNNY_BASE_URL}/${filePath}`;

    await axios.put(uploadUrl, file.buffer, {
      headers: {
        AccessKey: BUNNY_API_KEY,
        "Content-Type": file.mimetype,
      },
      maxBodyLength: Infinity,
    });

    // Return public CDN URL
    return `${BUNNY_PUBLIC_URL}/${filePath}`;
  } catch (err) {
    console.error("Bunny upload failed:", err.response?.data || err.message);
    throw new AppError("Failed to upload file to BunnyCDN", 500);
  }
};

module.exports = uploadToBunny;
