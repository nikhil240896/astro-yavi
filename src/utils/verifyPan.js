const axios = require("axios");

async function verifyPAN() {
  const url = "https://api.merchant.indiconnect.in/idverification/pan-detailed";

  const headers = {
    "Authorization": "x-api-access indc_live_bc805a8ed950d4:ac_live_ae857ca1def609",
    "service-key": "sk_live_85611f9481c659",
    "Content-Type": "application/json"
  };

  const data = {
    document_type: "pan comprehensive",
    id_number: "BMJPT8248F" // replace with dynamic PAN
  };

  try {
    const response = await axios.post(url, data, { headers });

    console.log("✅ PAN Verification Success:");
    console.log(response.data);

    // Example: Access specific fields
    console.log("Name:", response.data.data.full_name);
    console.log("DOB:", response.data.data.dob);
    console.log("PAN Status:", response.data.data.status);

  } catch (error) {
    console.error("❌ Error verifying PAN:");

    if (error.response) {
      console.error(error.response.data);
    } else {
      console.error(error.message);
    }
  }
}

// Call function
verifyPAN();