function calculateHoroscopeExpiryDate(duration, unit) {
  let totalDays = duration;

  if (unit === "month") {
    totalDays = duration * 30;
  }

  if (unit === "year") {
    totalDays = duration * 365;
  }

  const expiryDate = new Date();

  // include today as day 1
  expiryDate.setDate(expiryDate.getDate() + totalDays - 1);

  return expiryDate;
}

module.exports = calculateHoroscopeExpiryDate;