const axios = require("axios");

async function generateAadhaarConsent() {
  const url = "https://api.staging.indiconnect.in/idverification/aadhaar/consent";

  const headers = {
    "service-key": "sk_test_ba66c355f55242",
    "Authorization": "x-api-access indc_test_a94a0623cb64b5:ac_test_a5f8b0bd2b92f2",
    "Content-Type": "application/json"
  };

  const data = {
    id_number: "840892214518", // Aadhaar number
    document_type: "Aadhaar Verification",
    redirect_url: "https://dev.admin.ccs.indiconnect.in"
  };

  try {
    const response = await axios.post(url, data, { headers });

    console.log("✅ Consent Generated Successfully:");
    console.log(response.data);

    // Important fields
    const { url: consentUrl, token, client_id } = response.data.data;

    console.log("🔗 Redirect user to:", consentUrl);
    console.log("Client ID:", client_id);
    console.log("Token:", token);

  } catch (error) {
    console.error("❌ Error generating consent:");

    if (error.response) {
      console.error(error.response.data);
    } else {
      console.error(error.message);
    }
  }
}

generateAadhaarConsent();