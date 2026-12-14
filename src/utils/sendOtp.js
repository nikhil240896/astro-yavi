/* eslint-disable no-useless-catch */
const axios = require('axios');

async function sendOTP(mobile, otp) {
  try {
    const message = ` Welcome to AstroYavi! 

Your Login OTP is ${otp}. Please do not share this OTP with anyone. 

This OTP is valid for 5 minutes. 

Team - YDV Pvt Ltd.`;

    const response = await axios.post(
      'https://api.st-messaging.com/fe/api/v1/message',
      {
        extra: {
          dltContentId: process.env.DLT_CONTENT_ID,  // 1277179552652294467
          dltPrincipalEntityId: process.env.DLT_PRINCIPAL_ENTITY_ID  // 1201178938962391571
        },
        message: {
          recipient: `91${mobile}`,
          text: message
        },
        sender: process.env.SENDER_ID,
        unicode: false
      },
      {
        auth: {
          username: process.env.MSG_GATEWAY_USERNAME, // Yvda83
          password: process.env.MSG_GATEWAY_PASSWORD // Smart@2011
        },
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        }
      }
    );

    console.log("response:::::", response.data);
    return response.data;

  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    throw error;
  }
}

module.exports = sendOTP;