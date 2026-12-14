const express = require("express");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const morgan = require("morgan");
const cron = require("node-cron");
const Sentry = require("@sentry/node");

const { appRoutes } = require("./routes/appRoutes");
const AppError = require("./utils/AppError");
const globalErrorHandler = require("./controllers/errorController");

const app = express();

//body parser middleware
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: true }));

//cors middleware
// app.use(cors());
const allowedOrigins = [
  "https://teknikoglobal.com",
  "https://astroyavi.com",
  "https://admin.astroyavi.com",
  "https://www.teknikoglobal.com",
  "http://teknikoglobal.com",
  "http://www.teknikoglobal.com",
  "http://localhost:3000",
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:3000",
  "http://160.187.87.138:9070",
  "http://160.187.87.138:3020",
  "http://127.0.0.1:3000",
  "http://160.187.87.138:860",
  " http://160.187.87.138:9859",
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.log("❌ Blocked by CORS: ", origin);
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Accept",
    ],
    exposedHeaders: ["Content-Length", "X-Request-ID"],
  }),
);

// Preflight requests ke liye
app.options("*", cors());
app.use(morgan("dev"));

//cookie parser middleware
app.use(cookieParser());

// testing middleware
app.use("/", async (req, res, next) => {
  next();
});

//routes
appRoutes(app);

// unhandle route middleware
app.all("*", (req, res, next) => {
  return next(
    new AppError(`The route ${req.originalUrl} not run on this server.`, 404),
  );
});

// ✅ SENTRY ERROR HANDLER - Modern way
Sentry.setupExpressErrorHandler(app);

// global error middleware
app.use(globalErrorHandler);

module.exports = app;
