/* eslint-disable no-else-return */

const isInternationalUser = (countryCode) => {
  return countryCode !== "+91";
};

const createTransactionData = ({
  userPrice,        // USD or INR (per min)
  astroPrice,       // Always INR (per min) - admin set
  isInternational,
  minutes,
  userId,
  astrologerId,
  description,
  astroDescription,
  type,
  gstAmount = 0,
  internationalGstAmount = 0,
  commissionAmount,
  commission,
  platFormCommissionPercent,
  astrologerCommissionPercent,
  platFormCommissionAmount,
  astrologerCommissionAmount,

  // Support both session types
  chatSession = null,           // ObjectId for normal ChatSession
  chatSessionForWhatsapp = null // ObjectId for WhatsApp ChatSession

}) => {
  const transactionData = {
    user: userId,
    astrologer: astrologerId,
    description,
    astroDescription,
    status: "success",
    type,
    duration: minutes,
    gstAmount,
    internationalGstAmount,
    commissionAmount,
    commission,
    chatSession,
    chatSessionForWhatsapp,
    platFormCommissionPercent,
    astrologerCommissionPercent,
    platFormCommissionAmount,
    astrologerCommissionAmount,
  };

  if (isInternational) {
    transactionData.internationalAmount = userPrice * minutes; // USD
    transactionData.amount = astroPrice * minutes;             // INR (admin set)
    transactionData.currency = "USD";
  } else {
    transactionData.amount = astroPrice * minutes;             // INR
    transactionData.internationalAmount = 0;
    transactionData.currency = "INR";
  }

  return transactionData;
};

module.exports = {
  isInternationalUser,
  createTransactionData,
};
