const axios = require("axios");

const deleteOldFiles = async (fileUrl) => {
  const BUNNY_STORAGE_ZONE = process.env.BUNNY_STORAGE_ZONE;
  const BUNNY_API_KEY = process.env.BUNNY_API_KEY;
  const BUNNY_PUBLIC_URL = process.env.BUNNY_PUBLIC_URL;
  if (!fileUrl) return;

  const filePath = fileUrl.split(`${BUNNY_PUBLIC_URL}/`)[1];
  const bunnyDeleteUrl = `https://sg.storage.bunnycdn.com/${BUNNY_STORAGE_ZONE}/${filePath}`;

  try {
    await axios.delete(bunnyDeleteUrl, {
      headers: {
        AccessKey: BUNNY_API_KEY,
      },
    });
    console.log("🗑️ Deleted old image from Bunny:", filePath);
  } catch (err) {
    console.error("⚠️ Bunny delete error:", err.response?.data || err.message);
  }
};

module.exports = deleteOldFiles;
