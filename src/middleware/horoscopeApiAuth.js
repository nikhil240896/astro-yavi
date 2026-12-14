const AppError = require('../utils/AppError'); // Adjust path if needed

const horoscopeApiAuth = (req, res, next) => {
  const apiKey = req.headers['x-api-key'];

  if (!apiKey) {
    return next(new AppError('API Key is required. Please provide x-api-key in headers.', 401));
  }

  const secretKey = process.env.HOROSCOPE_SECRET_KEY;

  if (!secretKey) {
    return next(new AppError('Internal server error: API key not configured', 500));
  }

  if (apiKey !== secretKey) {
    return next(new AppError('Invalid API Key', 401));
  }

  next();
};

module.exports = horoscopeApiAuth;