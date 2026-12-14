const axios = require("axios");
const fs = require("fs").promises;

const WHATSAPP_API_URL = "https://p7i81lult4.execute-api.ap-south-1.amazonaws.com/dev/api/v1/messages/send";


// function to generate base 64 from CDN URL
const getBase64FromUrl = async (imageUrl) => {
  try {
    const response = await axios.get(imageUrl, {
      responseType: 'arraybuffer'
    });

    const base64 = Buffer.from(response.data, 'binary').toString('base64');
    return base64;
  } catch (error) {
    console.error("CDN image download failed:", error.message);
    throw error;
  }
};


const sendWhatsappMessage = async ({
  mobile,
  type = "text",
  message,
  filePath, // local file 
  imageUrl, // ← CDN URL
  fileName,
  mimeType,
  caption,
  key = process.env.WHATSAPP_SECRET_KEY
}) => {

  // console.log(">>>>>>>>>>>>>>>>>>getting whatasapp mesage by astrologer=================")
  // console.log(">>>>>>>>>>>>>>>>>>message=================", typeof message);
  // console.log(">>>>>>>>>>>>>>>>>>message=================", message);

  try {
    let payload = { to: mobile, type };

    if (type !== "text") {
      let base64Data;

      if (imageUrl) {
        // generate Base64 from CDN URL
        base64Data = await getBase64FromUrl(imageUrl);
      }
      else if (filePath) {
        // generate Base64 from local file
        const fileBuffer = await fs.readFile(filePath);
        base64Data = fileBuffer.toString("base64");
      }
      else {
        throw new Error("Either filePath or imageUrl is required for media");
      }

      payload.fileName = fileName;
      payload.mimeType = mimeType;
      payload.buffer = base64Data;
      if (caption) payload.caption = caption;
    }
    else {
      payload.message = message;
    }

    await axios.post(WHATSAPP_API_URL, payload, {
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
      },
    });

    console.log("URL:", WHATSAPP_API_URL);
    console.log("Headers:", {
      "Content-Type": "application/json",
      "x-api-key": key,
    });
    console.log("Payload:", JSON.stringify(payload, null, 2));

    // console.log(`✅ WhatsApp ${type} sent to ${mobile}`);
    return true;

  } catch (error) {
    console.error(`❌ Error:`, error.response?.data || error.message);
    return false;
  }
};

module.exports = sendWhatsappMessage;