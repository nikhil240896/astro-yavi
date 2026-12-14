const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]); // ← Force Google DNS
dns.setDefaultResultOrder("ipv4first");

const mongoose = require("mongoose");
const dotenv = require("dotenv");
const http = require("http");
const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");
const { createClient } = require("redis");
const axios = require("axios");
const app = require("./src/app");
const User = require("./src/models/user");
// const ChatRequest = require("./src/models/chatRequest");
const ChatSession = require("./src/models/chatSession");
const AppError = require("./src/utils/AppError");
const LiveSession = require("./src/models/liveSession");
const LiveSessionViewer = require("./src/models/liveSessionViewer");
const LiveSessionMessage = require("./src/models/liveSessionMessage");
const {
  chatNotificaion,
} = require("./src/controllers/firebaseNotification/chatNotification");
const {
  statusNotification,
} = require("./src/controllers/firebaseNotification/statusNotification");
const Admin = require("./src/models/admin");
const {
  sendSupportMessage,
  editSupportMessage,
  deleteSupportMessage,
  markSupportMessagesAsRead,
} = require("./src/controllers/user/supportMessageOperation");
const Platform = require("./src/models/platformSetting");
const Astrologer = require("./src/models/asteroLogerSchema");
const { RtcTokenBuilder, RtcRole } = require("agora-access-token");
const os = require("os");
const crypto = require("crypto");

// ── Services ──────────────────────────────────────────────────────────────────
const createChatService = require("./services/chatService");
const {
  endChatSessionLogic,
  calculateTotalActiveDuration,
  calculateRemainingTime,
} = require("./services/chatService");
const createVideoService = require("./services/videoService");
const createVoiceService = require("./services/voiceService");
const createPoojaLiveService = require("./services/poojaLiveService");
const createPoojaSlotLiveService = require("./services/poojaSlotLiveService");
const ScheduleSession = require("./src/models/scheduleSession");

const createConsultChatService = require("./services/consultationChatService");
const createConsultVideoService = require("./services/consultationvideoservice");
const createConsultVoiceService = require("./services/consultationVoiceService");

dotenv.config({ path: "config.env" });

// =================== INSTANCE ID GENERATION ===================
const generateInstanceId = () => {
  if (process.env.EC2_INSTANCE_ID) return process.env.EC2_INSTANCE_ID;
  const hostname = os.hostname();
  if (hostname && hostname !== "localhost") return hostname;
  try {
    const networkInterfaces = os.networkInterfaces();
    const macAddress = Object.values(networkInterfaces)
      .flat()
      .find((i) => !i.internal && i.mac && i.mac !== "00:00:00:00:00:00")?.mac;
    if (macAddress) {
      return `instance-${crypto.createHash("md5").update(macAddress).digest("hex").substr(0, 8)}`;
    }
  } catch (err) {
    console.error("Failed to get MAC address:", err.message);
  }
  return `instance-${crypto.randomBytes(4).toString("hex")}`;
};

const INSTANCE_ID = generateInstanceId();
process.env.INSTANCE_ID = INSTANCE_ID;

console.log(`
╔════════════════════════════════════════════════════════╗
║  🏷️  INSTANCE INFORMATION                              ║
╠════════════════════════════════════════════════════════╣
║  Instance ID:  ${INSTANCE_ID.padEnd(37)}║
║  Hostname:     ${os.hostname().padEnd(37)}║
║  Platform:     ${os.platform().padEnd(37)}║
║  Node Version: ${process.version.padEnd(37)}║
╚════════════════════════════════════════════════════════╝
`);

const {
  PORT = 8968,
  DB_URL,
  REDIS_HOST,
  REDIS_PORT,
  REDIS_PASSWORD = "",
  AGORA_APP_ID,
  AGORA_APP_CERTIFICATE,
  REDIS_TLS_ENABLED,
} = process.env;

// =================== REDIS SETUP ===================
let redisClient, redisPubClient, redisSubClient;

const initializeRedis = async () => {
  console.log(
    `🔗 [${INSTANCE_ID}] Connecting to Redis: ${REDIS_HOST}:${REDIS_PORT}`,
  );
  try {
    const clientConfig = {
      socket: {
        host: REDIS_HOST,
        port: REDIS_PORT,
        tls: REDIS_TLS_ENABLED,
        reconnectStrategy: (retries) => {
          if (retries > 20) {
            console.error(`❌ [${INSTANCE_ID}] Redis max retries exceeded`);
            return false;
          }
          const delay = Math.min(retries * 100, 3000);
          console.log(
            `🔄 [${INSTANCE_ID}] Redis reconnect attempt ${retries} in ${delay}ms`,
          );
          return delay;
        },
        connectTimeout: 15000,
        keepAlive: 30000,
      },
    };
    if (REDIS_PASSWORD) clientConfig.password = REDIS_PASSWORD;

    redisClient = createClient(clientConfig);
    redisPubClient = createClient(clientConfig);
    redisSubClient = redisPubClient.duplicate();

    redisClient.on("error", (err) =>
      console.error(`❌ [${INSTANCE_ID}] Redis Client Error:`, err.message),
    );
    redisPubClient.on("error", (err) =>
      console.error(`❌ [${INSTANCE_ID}] Redis Pub Error:`, err.message),
    );
    redisSubClient.on("error", (err) =>
      console.error(`❌ [${INSTANCE_ID}] Redis Sub Error:`, err.message),
    );
    redisClient.on("ready", () =>
      console.log(`✅ [${INSTANCE_ID}] Redis Client Ready`),
    );
    redisPubClient.on("ready", () =>
      console.log(`✅ [${INSTANCE_ID}] Redis Pub Ready`),
    );
    redisSubClient.on("ready", () =>
      console.log(`✅ [${INSTANCE_ID}] Redis Sub Ready`),
    );

    await Promise.race([
      Promise.all([
        redisClient.connect(),
        redisPubClient.connect(),
        redisSubClient.connect(),
      ]),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Redis connection timeout")), 20000),
      ),
    ]);

    await redisClient.ping();
    console.log(`✅ [${INSTANCE_ID}] Redis Cluster connected successfully`);
    return true;
  } catch (error) {
    console.error(
      `❌ [${INSTANCE_ID}] Redis connection failed:`,
      error.message,
    );
    console.log(`⚠️ [${INSTANCE_ID}] Server will continue without Redis`);
    try {
      if (redisClient?.isOpen) await redisClient.quit();
      if (redisPubClient?.isOpen) await redisPubClient.quit();
      if (redisSubClient?.isOpen) await redisSubClient.quit();
    } catch (e) {
      console.error("Cleanup error:", e.message);
    }
    redisClient = redisPubClient = redisSubClient = null;
    return false;
  }
};

// =================== MONGODB SETUP ===================
const connectDB = async () => {
  try {
    await mongoose.connect(DB_URL, {
      maxPoolSize: 50,
      minPoolSize: 10,
      socketTimeoutMS: 45000,
      serverSelectionTimeoutMS: 10000,
      heartbeatFrequencyMS: 5000,
    });
    console.log(`✅ [${INSTANCE_ID}] MongoDB connected`);
    return true;
  } catch (err) {
    console.error(`❌ [${INSTANCE_ID}] MongoDB failed:`, err.message);
    return false;
  }
};

// =================== SERVER SETUP ===================
const startServer = async () => {
  try {
    // ── RedisManager (defined early so endChatSessionLogic can ref it via closure) ──
    class RedisManager {
      static isConnected() {
        return redisClient && redisClient.isOpen;
      }

      static async setConnection(userId, socketId, type) {
        if (!this.isConnected()) return;
        try {
          await redisClient.set(`conn:${type}:${userId}`, socketId, {
            EX: 86400,
          });
          await redisClient.sAdd(`conns:${type}`, userId);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis setConnection error:`,
            err.message,
          );
        }
      }
      static async getConnection(userId, type) {
        if (!this.isConnected()) return null;
        try {
          return await redisClient.get(`conn:${type}:${userId}`);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis getConnection error:`,
            err.message,
          );
          return null;
        }
      }
      static async removeConnection(userId, type) {
        if (!this.isConnected()) return;
        try {
          await redisClient.del(`conn:${type}:${userId}`);
          await redisClient.sRem(`conns:${type}`, userId);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis removeConnection error:`,
            err.message,
          );
        }
      }
      static async getAllConnections(type) {
        if (!this.isConnected()) return [];
        try {
          return await redisClient.sMembers(`conns:${type}`);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis getAllConnections error:`,
            err.message,
          );
          return [];
        }
      }
      static async addSession(sessionId, data) {
        if (!this.isConnected()) return;
        try {
          const plainData = data.toObject ? data.toObject() : data;
          const sessionData = {
            ...plainData,
            startTime: Date.now().toString(),
            lastProcessedTime: Date.now().toString(),
          };
          await redisClient.hSet(
            `session:${sessionId}`,
            ...Object.entries(sessionData).flat(),
          );
          await redisClient.expire(`session:${sessionId}`, 86400);
          await redisClient.sAdd("sessions:active", sessionId);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis addSession error:`,
            err.message,
          );
        }
      }
      static async getSession(sessionId) {
        if (!this.isConnected()) return null;
        try {
          return await redisClient.hGetAll(`session:${sessionId}`);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis getSession error:`,
            err.message,
          );
          return null;
        }
      }
      static async removeSession(sessionId) {
        if (!this.isConnected()) return;
        try {
          await redisClient.del(`session:${sessionId}`);
          await redisClient.sRem("sessions:active", sessionId);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis removeSession error:`,
            err.message,
          );
        }
      }
      static async getAllSessions() {
        if (!this.isConnected()) return [];
        try {
          return await redisClient.sMembers("sessions:active");
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis getAllSessions error:`,
            err.message,
          );
          return [];
        }
      }
      static async updateSession(sessionId, field, value) {
        if (!this.isConnected()) return;
        try {
          await redisClient.hSet(
            `session:${sessionId}`,
            field,
            value.toString(),
          );
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis updateSession error:`,
            err.message,
          );
        }
      }
      static async incrSession(sessionId, field, value = 60) {
        if (!this.isConnected()) return;
        try {
          await redisClient.hIncrBy(`session:${sessionId}`, field, value);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis incrSession error:`,
            err.message,
          );
        }
      }
      static async cacheData(key, data, ttl = 3600) {
        if (!this.isConnected()) return;
        try {
          await redisClient.setEx(`cache:${key}`, ttl, JSON.stringify(data));
        } catch (err) {
          console.error(`[${INSTANCE_ID}] Redis cacheData error:`, err.message);
        }
      }
      static async getCached(key) {
        if (!this.isConnected()) return null;
        try {
          const data = await redisClient.get(`cache:${key}`);
          return data ? JSON.parse(data) : null;
        } catch (err) {
          console.error(`[${INSTANCE_ID}] Redis getCached error:`, err.message);
          return null;
        }
      }
      static async checkRate(key, limit = 10, window = 60) {
        if (!this.isConnected()) return true;
        try {
          const current = await redisClient.incr(`rate:${key}`);
          if (current === 1) await redisClient.expire(`rate:${key}`, window);
          return current <= limit;
        } catch (err) {
          console.error(`[${INSTANCE_ID}] Redis checkRate error:`, err.message);
          return true;
        }
      }
      static async acquireLock(key, ttl = 10) {
        if (!this.isConnected()) return false;
        try {
          const acquired = await redisClient.set(`lock:${key}`, "1", {
            NX: true,
            EX: ttl,
          });
          return acquired !== null;
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis acquireLock error:`,
            err.message,
          );
          return false;
        }
      }
      static async releaseLock(key) {
        if (!this.isConnected()) return;
        try {
          await redisClient.del(`lock:${key}`);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis releaseLock error:`,
            err.message,
          );
        }
      }
      static async setNextDeductAt(sessionId, atMs) {
        if (!this.isConnected()) return;
        try {
          await redisClient.set(`deductAt:${sessionId}`, String(atMs), {
            EX: 86400,
          });
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis setNextDeductAt error:`,
            err.message,
          );
        }
      }
      static async getNextDeductAt(sessionId) {
        if (!this.isConnected()) return 0;
        try {
          const v = await redisClient.get(`deductAt:${sessionId}`);
          return v ? Number(v) : 0;
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis getNextDeductAt error:`,
            err.message,
          );
          return 0;
        }
      }
      static async delNextDeductAt(sessionId) {
        if (!this.isConnected()) return;
        try {
          await redisClient.del(`deductAt:${sessionId}`);
        } catch (err) {
          console.error(
            `[${INSTANCE_ID}] Redis delNextDeductAt error:`,
            err.message,
          );
        }
      }
      static async delSessionExpiry(key) {
        if (!this.isConnected()) return;
        try {
          await redisClient.del(key);
        } catch (err) {
          console.error(`[${INSTANCE_ID}] Redis del error:`, err.message);
        }
      }

      // Subscribe to Redis key expiry → server-side session end
      static async subscribeToExpiry(io) {
        if (!this.isConnected()) return;
        const sub = redisClient.duplicate();
        await sub.connect();
        await sub.subscribe("__keyevent@0__:expired", async (key) => {
          if (key.startsWith("session:expire:")) {
            const sessionId = key.replace("session:expire:", "");
            const session =
              await ChatSession.findById(sessionId).populate("user astrologer");
            if (!session || session.status === "ended") return;
            console.log(
              `⏰ Server-side expiry triggered for session ${sessionId}`,
            );
            await endChatSessionLogic(
              sessionId,
              session.user._id,
              "user",
              "Balance exhausted - Server-side time expired",
              io,
              null,
              RedisManager,
              redisClient,
            );
          }
        });
      }
    }

    const instanceInfo = {
      id: INSTANCE_ID,
      az: process.env.EC2_AZ || "unknown",
      privateIp: process.env.EC2_PRIVATE_IP || "unknown",
      startTime: new Date().toISOString(),
    };

    console.log(`
╔════════════════════════════════════════════════════════╗
║  🚀 STARTING KASHI BACKEND SERVER                      ║
╠════════════════════════════════════════════════════════╣
║  Instance ID:  ${instanceInfo.id.padEnd(37)}           ║
║  AZ:           ${instanceInfo.az.padEnd(37)}║
║  Private IP:   ${instanceInfo.privateIp.padEnd(37)}║
║  Start Time:   ${instanceInfo.startTime.padEnd(37)}║
╚════════════════════════════════════════════════════════╝
  `);

    // Step 1: MongoDB (required)
    let mongoConnected = false,
      retries = 0;
    while (!mongoConnected && retries < 5) {
      mongoConnected = await connectDB();
      if (!mongoConnected) {
        retries++;
        console.log(`🔄 [${INSTANCE_ID}] MongoDB retry ${retries}/5 in 3s...`);
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }
    if (!mongoConnected) {
      console.error(
        `❌ [${INSTANCE_ID}] Cannot start without MongoDB. Exiting...`,
      );
      process.exit(1);
    }

    // Step 2: Redis (optional)
    const redisConnected = await initializeRedis();
    if (!redisConnected) {
      console.warn(
        `⚠️ [${INSTANCE_ID}] Redis unavailable - limited functionality`,
      );
      console.warn(`⚠️ [${INSTANCE_ID}] Cross-instance communication disabled`);
    }

    // Step 3: HTTP Server + Socket.IO
    const server = http.createServer(app);

    const ioConfig = {
      cors: {
        origin: "*",
        methods: ["GET", "POST", "PATCH", "DELETE"],
        credentials: true,
      },
      pingTimeout: 60000,
      pingInterval: 25000,
      transports: ["websocket", "polling"],
      allowEIO3: true,
    };

    if (redisConnected && redisPubClient && redisSubClient) {
      try {
        ioConfig.adapter = createAdapter(redisPubClient, redisSubClient);
        console.log(
          `✅ [${INSTANCE_ID}] Socket.IO using Redis adapter (multi-instance)`,
        );
      } catch (adapterError) {
        console.error(
          `❌ [${INSTANCE_ID}] Redis adapter failed:`,
          adapterError.message,
        );
      }
    } else {
      console.log(
        `⚠️ [${INSTANCE_ID}] Socket.IO using in-memory adapter (single-instance)`,
      );
    }

    const io = new Server(server, ioConfig);

    app.locals.io = io;
    app.locals.redisClient = redisClient;
    app.locals.RedisManager = RedisManager;
    app.locals.instanceId = INSTANCE_ID;

    // Agora token helper (for live sessions)
    const generateAgoraToken = (channelName, uid, role = RtcRole.PUBLISHER) => {
      const privExp = Math.floor(Date.now() / 1000) + 3600;
      return RtcTokenBuilder.buildTokenWithUid(
        AGORA_APP_ID,
        AGORA_APP_CERTIFICATE,
        channelName,
        uid,
        role,
        privExp,
      );
    };

    // Register instance + subscribe expiry
    if (redisConnected) {
      try {
        await redisClient.hSet(
          "instances:active",
          INSTANCE_ID,
          JSON.stringify({
            ...instanceInfo,
            socketAdapter: "redis",
            pid: process.pid,
          }),
        );
        await redisClient.expire("instances:active", 300);
        await RedisManager.subscribeToExpiry(io);
        setInterval(async () => {
          try {
            await redisClient.hSet(
              "instances:active",
              INSTANCE_ID,
              JSON.stringify({
                ...instanceInfo,
                lastHeartbeat: new Date().toISOString(),
                connections: io.engine.clientsCount,
                uptime: process.uptime(),
              }),
            );
          } catch (err) {
            console.error(`❌ [${INSTANCE_ID}] Heartbeat failed:`, err.message);
          }
        }, 30000);
        console.log(`✅ [${INSTANCE_ID}] Instance registered in Redis`);
      } catch (err) {
        console.error(
          `❌ [${INSTANCE_ID}] Failed to register in Redis:`,
          err.message,
        );
      }
    }

    // =================== HEALTH CHECK ===================
    app.get("/health", async (req, res) => {
      const health = {
        status: "healthy",
        instance: INSTANCE_ID,
        timestamp: new Date().toISOString(),
        uptime: Math.floor(process.uptime()),
        mongodb: mongoose.connection.readyState === 1,
        redis: redisClient?.isOpen || false,
        memory: {
          used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
          total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024),
        },
        connections: io.engine.clientsCount,
      };
      res.status(health.mongodb ? 200 : 503).json(health);
    });

    app.get("/status", async (req, res) => {
      try {
        let activeInstances = [];
        if (redisClient?.isOpen) {
          const instances = await redisClient.hGetAll("instances:active");
          activeInstances = Object.entries(instances).map(([id, data]) => {
            try {
              return { id, ...JSON.parse(data) };
            } catch {
              return { id, data };
            }
          });
        }
        res.json({
          currentInstance: {
            ...instanceInfo,
            uptime: Math.floor(process.uptime()),
            connections: io.engine.clientsCount,
            memory: process.memoryUsage(),
          },
          activeInstances,
          totalInstances: activeInstances.length,
          mongodb: {
            connected: mongoose.connection.readyState === 1,
            readyState: mongoose.connection.readyState,
          },
          redis: {
            connected: redisClient?.isOpen || false,
            adapter: redisConnected ? "redis" : "memory",
          },
        });
      } catch (err) {
        res.status(500).json({ error: err.message, instance: INSTANCE_ID });
      }
    });

    // =================== INIT SERVICES ===================
    const chatService = createChatService(io, RedisManager, redisClient);
    const videoService = createVideoService(io, RedisManager);
    const voiceService = createVoiceService(io, RedisManager);
    const poojaLiveService = createPoojaLiveService(io, RedisManager);
    const poojaSlotLiveService = createPoojaSlotLiveService(io, RedisManager);

    const consultChatService = createConsultChatService(
      io,
      RedisManager,
      redisClient,
    );
    const consultVideoService = createConsultVideoService(
      io,
      RedisManager,
      redisClient,
    );
    const consultVoiceService = createConsultVoiceService(
      io,
      RedisManager,
      redisClient,
    );

    // =================== SOCKET.IO EVENTS ===================
    io.on("connection", (socket) => {
      console.log(`🔌 [${INSTANCE_ID}] Client connected: ${socket.id}`);
      socket.emit("serverInfo", {
        instanceId: INSTANCE_ID,
        timestamp: new Date().toISOString(),
      });
      socket.on("ping", () => socket.emit("pong"));

      // ── join ──────────────────────────────────────────────────────────────
      socket.on("join", async ({ id, type }) => {
        if (mongoose.connection.readyState !== 1) {
          socket.emit("error", { message: "Database not connected" });
          return;
        }
        if (!RedisManager.isConnected()) {
          console.log(`⚠️❌ [${INSTANCE_ID}] Redis unavailable for user ${id}`);
        }

        const allowed = await RedisManager.checkRate(
          `join:${socket.id}`,
          5,
          10,
        );
        if (!allowed) {
          socket.emit("error", { message: "Too many requests" });
          return;
        }
        if (!id || !["user", "astrologer", "admin"].includes(type)) {
          socket.emit("error", { message: "Invalid id or type" });
          return;
        }

        try {
          if (type === "user") {
            const entity = await User.findById(id).lean();
            if (!entity) {
              socket.emit("error", { message: "User not found" });
              return;
            }
            await RedisManager.setConnection(id, socket.id, "user");
            socket.broadcast.emit("userStatus", {
              userId: id,
              status: "online",
            });
          } else if (type === "admin") {
            const entity = await Admin.findById(id).lean();
            if (!entity) {
              socket.emit("error", { message: "Admin not found" });
              return;
            }
            await RedisManager.setConnection(id, socket.id, "admin");
            socket.broadcast.emit("adminStatus", {
              adminId: id,
              status: "online",
            });
          } else {
            const entity = await Astrologer.findById(id).lean();
            if (!entity) {
              socket.emit("error", { message: "Astrologer not found" });
              return;
            }
            await RedisManager.setConnection(id, socket.id, "astrologer");
            socket.broadcast.emit("astrologerStatus", { astrologerId: id });
          }
          socket.emit("joinSuccess", {
            id,
            type,
            message: "Joined successfully",
            instanceId: INSTANCE_ID,
          });
          console.log(`✅ [${INSTANCE_ID}] ${type} ${id} joined successfully`);
        } catch (error) {
          console.error(`❌ [${INSTANCE_ID}] Join error:`, error.message);
          socket.emit("error", { message: `Failed to join: ${error.message}` });
        }
      });

      // ── Delegate to service files ─────────────────────────────────────────
      chatService(socket);
      videoService(socket);
      voiceService(socket);
      poojaLiveService(socket);
      consultChatService(socket);
      consultVideoService(socket);
      consultVoiceService(socket);
      poojaSlotLiveService(socket);

      // ── viewKundli ────────────────────────────────────────────────────────
      socket.on("viewKundli", async ({ astrologerId, userId }) => {
        try {
          const userSocket = await RedisManager.getConnection(userId, "user");
          if (userSocket)
            io.to(userSocket).emit("astrologerViewingKundli", {
              astrologerId,
              timestamp: new Date(),
            });
          socket.emit("kundliViewAcknowledged", { userId, status: "success" });
        } catch (error) {
          console.error("Error in viewKundli event:", error);
          socket.emit("kundliViewError", { error: error.message });
        }
      });

      // ── LIVE SESSIONS ─────────────────────────────────────────────────────
      // socket.on(
      //   "startLiveSession",
      //   async ({ astrologerId, title, description, startTime }) => {
      //     try {
      //       console.log(
      //         { astrologerId, title, description, startTime },
      //         "dsljfsldjfsldj",
      //       );
      //       if (!astrologerId || !title || !startTime)
      //         throw new AppError(
      //           "Astrologer ID, title, and start time required",
      //           400,
      //         );
      //       const astro = await Astrologer.findById(astrologerId).lean();
      //       if (!astro) throw new AppError("Astrologer not found", 404);
      //       if (astro.isBusy || astro.isLive)
      //         throw new AppError("Astrologer busy or live", 400);

      //       const channelName = `live_${astrologerId}_${Date.now()}`;
      //       const astroUid = parseInt(astrologerId.toString().slice(-6), 16);
      //       const token = generateAgoraToken(channelName, astroUid);

      //       const liveSess = await LiveSession.create({
      //         astrologer: astrologerId,
      //         title,
      //         description: description || "",
      //         startTime: new Date(startTime),
      //         channelName,
      //         status: "live",
      //       });

      //       await Astrologer.findByIdAndUpdate(astrologerId, {
      //         isLive: true,
      //         currentLiveSession: liveSess._id,
      //       });
      //       socket.join(channelName);
      //       socket.emit("liveSessionStarted", {
      //         liveSessionId: liveSess._id,
      //         channelName,
      //         token,
      //         uid: astroUid,
      //         title,
      //         description,
      //         startTime: liveSess.startTime,
      //       });
      //       io.emit("astrologerLiveStatus", {
      //         astrologerId,
      //         isLive: true,
      //         liveSessionId: liveSess._id,
      //         title,
      //         startTime: liveSess.startTime,
      //       });

      //       if (astro.fcmToken) {
      //         await statusNotification(
      //           astro.fcmToken,
      //           "Live Session Started",
      //           `Your live session "${title}" has started.`,
      //           {
      //             liveSessionId: liveSess._id.toString(),
      //             astrologerId: astrologerId.toString(),
      //             title,
      //           },
      //         );
      //       }
      //     } catch (error) {
      //       socket.emit("error", {
      //         message: `Failed to start live: ${error.message}`,
      //       });
      //     }
      //   },
      // );

      // socket.on("joinLiveSession", async ({ liveSessionId, userId }) => {
      //   console.log("livesession++++++++++++++++++++++", liveSessionId, userId);
      //   try {
      //     const liveSess =
      //       await LiveSession.findById(liveSessionId).populate("astrologer");
      //     if (!liveSess || liveSess.status !== "live")
      //       throw new AppError("Live session not found/not live", 404);
      //     const user = await User.findById(userId).lean();
      //     if (!user) throw new AppError("User not found", 404);

      //     const viewer = await LiveSessionViewer.findOne({
      //       liveSession: liveSessionId,
      //       user: userId,
      //       blocked: true,
      //     });
      //     if (viewer)
      //       throw new AppError("You are blocked from this live session", 403);

      //     const userUid = parseInt(userId.toString().slice(-6), 16);
      //     const token = generateAgoraToken(
      //       liveSess.channelName,
      //       userUid,
      //       RtcRole.SUBSCRIBER,
      //     );

      //     const existingViewer = await LiveSessionViewer.findOne({
      //       liveSession: liveSessionId,
      //       user: userId,
      //     });
      //     if (!existingViewer) {
      //       await LiveSessionViewer.create({
      //         liveSession: liveSessionId,
      //         user: userId,
      //         joinedAt: new Date(),
      //         blocked: false,
      //       });
      //       await LiveSession.findByIdAndUpdate(liveSessionId, {
      //         $inc: { viewCount: 1 },
      //       });
      //       await User.findByIdAndUpdate(userId, {
      //         $push: { liveSessionHistory: { liveSession: liveSessionId } },
      //       });
      //     } else if (existingViewer.leftAt) {
      //       existingViewer.joinedAt = new Date();
      //       existingViewer.leftAt = null;
      //       await existingViewer.save();
      //       await LiveSession.findByIdAndUpdate(liveSessionId, {
      //         $inc: { viewCount: 1 },
      //       });
      //     }

      //     socket.join(liveSess.channelName);
      //     socket.emit("liveSessionJoined", {
      //       liveSessionId,
      //       channelName: liveSess.channelName,
      //       token,
      //       uid: userUid,
      //       title: liveSess.title,
      //       astrologerName: liveSess.astrologer?.name?.en,
      //       viewCount: liveSess.viewCount,
      //     });
      //     socket.emit("userJoinNotification", {
      //       liveSessionId,
      //       channelName: liveSess.channelName,
      //       title: liveSess.title,
      //       message: `You have successfully joined the live session "${liveSess.title}" hosted by ${liveSess.astrologer?.name?.en}`,
      //       timestamp: new Date().toISOString(),
      //     });

      //     const viewerCount = await LiveSessionViewer.countDocuments({
      //       liveSession: liveSessionId,
      //       leftAt: null,
      //       blocked: false,
      //     });
      //     io.to(liveSess.channelName).emit("viewerCountUpdate", {
      //       liveSessionId,
      //       viewCount: viewerCount,
      //     });

      //     if (liveSess.astrologer.fcmToken) {
      //       await chatNotificaion(
      //         liveSess.astrologer.fcmToken,
      //         "New Viewer Joined",
      //         `${user?.name?.en || "A user"} joined your live session`,
      //         {
      //           liveSessionId: liveSess._id.toString(),
      //           userId,
      //           userName: user?.name?.en || "Unknown",
      //         },
      //       );
      //     }
      //   } catch (error) {
      //     console.error(error.message, "err msg");
      //     socket.emit("error", {
      //       message: `Failed to join live: ${error.message}`,
      //     });
      //   }
      // });

      socket.on(
        "startLiveSession",
        async ({
          astrologerId,
          title,
          description,
          startTime,
          scheduleSessionId,
        }) => {
          try {
            console.log(scheduleSessionId, "schedule sssion id");
            if (!astrologerId || !title || !startTime)
              throw new AppError(
                "Astrologer ID, title, and start time required",
                400,
              );
            const astro = await Astrologer.findById(astrologerId).lean();
            if (!astro) throw new AppError("Astrologer not found", 404);
            if (astro.isBusy || astro.isLive)
              throw new AppError("Astrologer busy or live", 400);

            const channelName = `live_${astrologerId}_${Date.now()}`;
            const astroUid = parseInt(astrologerId.toString().slice(-6), 16);
            const token = generateAgoraToken(channelName, astroUid);

            const liveSess = await LiveSession.create({
              astrologer: astrologerId,
              title,
              description: description || "",
              startTime: new Date(startTime),
              channelName,
              status: "live",
              scheduleSession: scheduleSessionId || null,
            });

            await Astrologer.findByIdAndUpdate(astrologerId, {
              isLive: true,
              currentLiveSession: liveSess._id,
            });

            // ✅ Astrologer ka socket channelName room mein join karo
            socket.join(channelName);

            // ✅ Astrologer ka socketId Redis mein save karo
            // taaki joinLiveSession mein getConnection se mil sake
            await RedisManager.setConnection(
              astrologerId,
              socket.id,
              "astrologer",
            );

            socket.emit("liveSessionStarted", {
              liveSessionId: liveSess._id,
              channelName,
              token,
              uid: astroUid,
              title,
              description,
              startTime: liveSess.startTime,
            });

            io.emit("astrologerLiveStatus", {
              astrologerId,
              isLive: true,
              liveSessionId: liveSess._id,
              title,
              startTime: liveSess.startTime,
            });

            if (astro.fcmToken) {
              await statusNotification(
                astro.fcmToken,
                "Live Session Started",
                `Your live session "${title}" has started.`,
                {
                  liveSessionId: liveSess._id.toString(),
                  astrologerId: astrologerId.toString(),
                  title,
                },
              );
            }
          } catch (error) {
            socket.emit("error", {
              message: `Failed to start live: ${error.message}`,
            });
          }
        },
      );

      socket.on("joinLiveSession", async ({ liveSessionId, userId }) => {
        console.log("livesession++++++++++++++++++++++", liveSessionId, userId);
        try {
          const liveSess =
            await LiveSession.findById(liveSessionId).populate("astrologer");
          if (!liveSess || liveSess.status !== "live")
            throw new AppError("Live session not found/not live", 404);

          const user = await User.findById(userId).lean();
          if (!user) throw new AppError("User not found", 404);

          // ✅ Block check
          const viewer = await LiveSessionViewer.findOne({
            liveSession: liveSessionId,
            user: userId,
            blocked: true,
          });
          if (viewer)
            throw new AppError("You are blocked from this live session", 403);

          const userUid = parseInt(userId.toString().slice(-6), 16);
          const token = generateAgoraToken(
            liveSess.channelName,
            userUid,
            RtcRole.SUBSCRIBER,
          );

          // ✅ Viewer tracking
          const existingViewer = await LiveSessionViewer.findOne({
            liveSession: liveSessionId,
            user: userId,
          });

          if (!existingViewer) {
            await LiveSessionViewer.create({
              liveSession: liveSessionId,
              user: userId,
              joinedAt: new Date(),
              blocked: false,
            });
            await LiveSession.findByIdAndUpdate(liveSessionId, {
              $inc: { viewCount: 1 },
            });
            await User.findByIdAndUpdate(userId, {
              $push: { liveSessionHistory: { liveSession: liveSessionId } },
            });
          } else if (existingViewer.leftAt) {
            existingViewer.joinedAt = new Date();
            existingViewer.leftAt = null;
            await existingViewer.save();
            await LiveSession.findByIdAndUpdate(liveSessionId, {
              $inc: { viewCount: 1 },
            });
          }

          // ✅ Room join
          socket.join(liveSess.channelName);

          // ✅ Fresh viewer count
          const viewerCount = await LiveSessionViewer.countDocuments({
            liveSession: liveSessionId,
            leftAt: null,
            blocked: false,
          });

          // ✅ User ko confirm karo
          socket.emit("liveSessionJoined", {
            liveSessionId,
            channelName: liveSess.channelName,
            token,
            uid: userUid,
            title: liveSess.title,
            astrologerName: liveSess.astrologer?.name?.en,
            viewCount: viewerCount,
          });

          socket.emit("userJoinNotification", {
            liveSessionId,
            channelName: liveSess.channelName,
            title: liveSess.title?.en || liveSess.title,
            message: `You have successfully joined the live session "${liveSess.title}" hosted by ${liveSess.astrologer?.name?.en}`,
            timestamp: new Date().toISOString(),
          });

          // ✅ Room mein sabko updated count
          io.to(liveSess.channelName).emit("viewerCountUpdate", {
            liveSessionId,
            viewCount: viewerCount,
          });

          // ✅ Astrologer ko separately notify karo
          const astroSocketId = await RedisManager.getConnection(
            liveSess.astrologer._id.toString(),
            "astrologer",
          );
          if (astroSocketId) {
            io.to(astroSocketId).emit("viewerCountUpdate", {
              liveSessionId,
              viewCount: viewerCount,
            });
            io.to(astroSocketId).emit("newViewerJoined", {
              liveSessionId,
              userId,
              userName: user?.name?.en || "Unknown",
              viewCount: viewerCount,
              timestamp: new Date().toISOString(),
            });
          }

          // ✅ FCM notification to astrologer
          if (liveSess.astrologer.fcmToken) {
            await chatNotificaion(
              liveSess.astrologer.fcmToken,
              "New Viewer Joined",
              `${user?.name?.en || "A user"} joined your live session`,
              {
                liveSessionId: liveSess._id.toString(),
                userId,
                userName: user?.name?.en || "Unknown",
              },
            );
          }
        } catch (error) {
          console.error(error.message, "err msg");
          socket.emit("error", {
            message: `Failed to join live: ${error.message}`,
          });
        }
      });

      // socket.on("joinLiveSession", async ({ liveSessionId, userId ,scheduleSessionId}) => {
      //   console.log("livesession++++++++++++++++++++++", liveSessionId, userId);
      //   try {
      //     const liveSess =
      //       await LiveSession.findById(liveSessionId).populate("astrologer");
      //     if (!liveSess || liveSess.status !== "live")
      //       throw new AppError("Live session not found/not live", 404);
      //     const user = await User.findById(userId).lean();
      //     if (!user) throw new AppError("User not found", 404);

      //     const viewer = await LiveSessionViewer.findOne({
      //       liveSession: liveSessionId,
      //       user: userId,
      //       blocked: true,
      //     });
      //     if (viewer)
      //       throw new AppError("You are blocked from this live session", 403);

      //     const userUid = parseInt(userId.toString().slice(-6), 16);
      //     const token = generateAgoraToken(
      //       liveSess.channelName,
      //       userUid,
      //       RtcRole.SUBSCRIBER,
      //     );

      //     const existingViewer = await LiveSessionViewer.findOne({
      //       liveSession: liveSessionId,
      //       user: userId,
      //     });

      //     if (!existingViewer) {
      //       await LiveSessionViewer.create({
      //         liveSession: liveSessionId,
      //         user: userId,
      //         joinedAt: new Date(),
      //         blocked: false,
      //       });
      //       await LiveSession.findByIdAndUpdate(liveSessionId, {
      //         $inc: { viewCount: 1 },
      //       });
      //       await User.findByIdAndUpdate(userId, {
      //         $push: { liveSessionHistory: { liveSession: liveSessionId } },
      //       });
      //     } else if (existingViewer.leftAt) {
      //       existingViewer.joinedAt = new Date();
      //       existingViewer.leftAt = null;
      //       await existingViewer.save();
      //       await LiveSession.findByIdAndUpdate(liveSessionId, {
      //         $inc: { viewCount: 1 },
      //       });
      //     }

      //     // ✅ Pehle user ko room mein join karo
      //     socket.join(liveSess.channelName);

      //     // ✅ Fresh viewerCount DB se lo (increment ke baad)
      //     const viewerCount = await LiveSessionViewer.countDocuments({
      //       liveSession: liveSessionId,
      //       leftAt: null,
      //       blocked: false,
      //     });

      //     socket.emit("liveSessionJoined", {
      //       liveSessionId,
      //       channelName: liveSess.channelName,
      //       token,
      //       uid: userUid,
      //       title: liveSess.title,
      //       astrologerName: liveSess.astrologer?.name?.en,
      //       viewCount: viewerCount, // ✅ Fresh count bhejo
      //     });

      //     socket.emit("userJoinNotification", {
      //       liveSessionId,
      //       channelName: liveSess.channelName,
      //       title: liveSess.title?.en  || liveSess.title,
      //       message: `You have successfully joined the live session "${liveSess.title}" hosted by ${liveSess.astrologer?.name?.en}`,
      //       timestamp: new Date().toISOString(),
      //     });

      //     // ✅ Room mein sabko (existing viewers) updated count bhejo
      //     io.to(liveSess.channelName).emit("viewerCountUpdate", {
      //       liveSessionId,
      //       viewCount: viewerCount,
      //     });

      //     // ✅ Astrologer ko SEPARATELY emit karo
      //     // (agar reconnect ki wajah se wo room mein na ho tab bhi mile)
      //     const astroSocketId = await RedisManager.getConnection(
      //       liveSess.astrologer._id.toString(),
      //       "astrologer",
      //     );
      //     if (astroSocketId) {
      //       io.to(astroSocketId).emit("viewerCountUpdate", {
      //         liveSessionId,
      //         viewCount: viewerCount,
      //       });

      //       // ✅ Astrologer ko yeh bhi batao kaun join hua
      //       io.to(astroSocketId).emit("newViewerJoined", {
      //         liveSessionId,
      //         userId,
      //         userName: user?.name?.en || "Unknown",
      //         viewCount: viewerCount,
      //         timestamp: new Date().toISOString(),
      //       });
      //     }

      //     if (liveSess.astrologer.fcmToken) {
      //       await chatNotificaion(
      //         liveSess.astrologer.fcmToken,
      //         "New Viewer Joined",
      //         `${user?.name?.en || "A user"} joined your live session`,
      //         {
      //           liveSessionId: liveSess._id.toString(),
      //           userId,
      //           userName: user?.name?.en || "Unknown",
      //         },
      //       );
      //     }
      //   } catch (error) {
      //     console.error(error.message, "err msg");
      //     socket.emit("error", {
      //       message: `Failed to join live: ${error.message}`,
      //     });
      //   }
      // });

      socket.on("leaveLiveSession", async ({ liveSessionId, userId }) => {
        try {
          const liveSess = await LiveSession.findById(liveSessionId).lean();
          if (!liveSess || liveSess.status !== "live")
            throw new AppError("Live session not found/not live", 404);

          const viewer = await LiveSessionViewer.findOne({
            liveSession: liveSessionId,
            user: userId,
            leftAt: null,
          });
          if (viewer) {
            viewer.leftAt = new Date();
            await viewer.save();
            await LiveSession.findByIdAndUpdate(liveSessionId, {
              $inc: { viewCount: -1 },
            });
          }

          socket.leave(liveSess.channelName);
          const viewerCount = await LiveSessionViewer.countDocuments({
            liveSession: liveSessionId,
            leftAt: null,
            blocked: false,
          });
          io.to(liveSess.channelName).emit("viewerCountUpdate", {
            liveSessionId,
            viewCount: viewerCount,
          });
          socket.emit("liveSessionLeft", {
            liveSessionId,
            message: "Left live session successfully",
          });
        } catch (error) {
          socket.emit("error", {
            message: `Failed to leave live: ${error.message}`,
          });
        }
      });

      // socket.on("endLiveSession", async ({ liveSessionId, astrologerId }) => {
      //   try {
      //     console.log({ liveSessionId, astrologerId }, "end live session");
      //     const liveSess =
      //       await LiveSession.findById(liveSessionId).populate("astrologer");
      //     if (!liveSess || liveSess.status !== "live")
      //       throw new AppError("Live session not found/not live", 404);
      //     if (liveSess.astrologer._id.toString() !== astrologerId)
      //       throw new AppError("Unauthorized", 403);

      //     liveSess.status = "ended";
      //     liveSess.endTime = new Date();
      //     await liveSess.save();
      //     await LiveSessionViewer.updateMany(
      //       { liveSession: liveSessionId, leftAt: null },
      //       { leftAt: new Date() },
      //     );
      //     await Astrologer.findByIdAndUpdate(astrologerId, {
      //       isLive: false,
      //       currentLiveSession: null,
      //     });

      //     io.to(liveSess.channelName).emit("liveSessionEnded", {
      //       liveSessionId,
      //       reason: "Session ended by astrologer",
      //     });
      //     io.emit("astrologerLiveStatus", {
      //       astrologerId,
      //       isLive: false,
      //       liveSessionId: null,
      //     });
      //     socket.emit("liveSessionEnded", {
      //       liveSessionId,
      //       message: "Live session ended successfully",
      //     });
      //   } catch (error) {
      //     socket.emit("error", {
      //       message: `Failed to end live: ${error.message}`,
      //     });
      //   }
      // });

      socket.on("endLiveSession", async ({ liveSessionId, astrologerId }) => {
        try {
          console.log({ liveSessionId, astrologerId }, "end live session");

          const liveSess =
            await LiveSession.findById(liveSessionId).populate("astrologer");
          if (!liveSess || liveSess.status !== "live")
            throw new AppError("Live session not found/not live", 404);
          if (liveSess.astrologer._id.toString() !== astrologerId)
            throw new AppError("Unauthorized", 403);

          const now = new Date();

          // ✅ End the live session
          liveSess.status = "ended";
          liveSess.endTime = now;
          await liveSess.save();

          // ✅ Mark all viewers as left
          await LiveSessionViewer.updateMany(
            { liveSession: liveSessionId, leftAt: null },
            { leftAt: now },
          );

          // ✅ Reset astrologer live status
          await Astrologer.findByIdAndUpdate(astrologerId, {
            isLive: false,
            currentLiveSession: null,
          });

          // ✅ Expire ScheduleSession — direct ID se (agar linked hai) ya fallback query se
          if (liveSess.scheduleSession) {
            // LiveSession mein scheduleSession linked hai — directly expire karo
            await ScheduleSession.findByIdAndUpdate(liveSess.scheduleSession, {
              $set: { isExpired: true },
            });
          } else {
            // Fallback: astrologer ke active schedule session dhundo
            await ScheduleSession.findOneAndUpdate(
              {
                astrologer: astrologerId,
                isExpired: false,
                scheduleTimeAndDate: { $lte: now },
                endTime: { $gt: now },
              },
              { $set: { isExpired: true } },
            );
          }

          // ✅ Notify room members
          io.to(liveSess.channelName).emit("liveSessionEnded", {
            liveSessionId,
            reason: "Session ended by astrologer",
          });

          // ✅ Notify all clients about astrologer status change
          io.emit("astrologerLiveStatus", {
            astrologerId,
            isLive: false,
            liveSessionId: null,
          });

          // ✅ Confirm to astrologer
          socket.emit("liveSessionEnded", {
            liveSessionId,
            message: "Live session ended successfully",
          });
        } catch (error) {
          socket.emit("error", {
            message: `Failed to end live: ${error.message}`,
          });
        }
      });

      socket.on(
        "sendLiveSessionMessage",
        async ({ liveSessionId, senderId, senderType, messageText }) => {
          try {
            const liveSess = await LiveSession.findById(liveSessionId).lean();
            if (!liveSess || liveSess.status !== "live")
              throw new AppError("Live session not found/not live", 404);

            const senderModel = senderType === "User" ? User : Astrologer;
            const sender = await senderModel.findById(senderId).lean();
            if (!sender) throw new AppError(`${senderType} not found`, 404);

            if (senderType === "User") {
              const viewer = await LiveSessionViewer.findOne({
                liveSession: liveSessionId,
                user: senderId,
                blocked: true,
              });
              if (viewer)
                throw new AppError(
                  "You are blocked from this live session",
                  403,
                );
            }

            const msg = await LiveSessionMessage.create({
              liveSession: liveSessionId,
              sender: senderId,
              senderModel: senderType,
              message: messageText,
              timestamp: new Date(),
            });
            const popMsg = await LiveSessionMessage.findById(msg._id)
              .populate("sender", "name profileImage")
              .lean();
            const msgData = {
              _id: popMsg._id,
              liveSession: popMsg.liveSession,
              sender: popMsg.sender,
              senderModel: popMsg.senderModel,
              message: popMsg.message,
              timestamp: popMsg.timestamp,
              senderName: popMsg.sender?.name || "Unknown",
              senderProfileImage: popMsg.sender?.profileImage || "",
            };

            io.to(liveSess.channelName).emit("liveSessionMessage", msgData);
            socket.emit("liveSessionMessageSent", msgData);
          } catch (error) {
            socket.emit("error", {
              message: `Failed to send live message: ${error.message}`,
            });
          }
        },
      );

      socket.on(
        "blockUserFromLiveSession",
        async ({ liveSessionId, astrologerId, userId }) => {
          try {
            const liveSess = await LiveSession.findById(liveSessionId).lean();
            if (!liveSess || liveSess.status !== "live")
              throw new AppError("Live session not found/not live", 404);
            if (liveSess.astrologer.toString() !== astrologerId)
              throw new AppError("Unauthorized", 403);

            const viewer = await LiveSessionViewer.findOne({
              liveSession: liveSessionId,
              user: userId,
            });
            if (viewer && !viewer.blocked) {
              viewer.blocked = true;
              viewer.leftAt = new Date();
              await viewer.save();
              await LiveSession.findByIdAndUpdate(liveSessionId, {
                $inc: { viewCount: -1 },
              });
            }

            const userSock = await RedisManager.getConnection(userId, "user");
            if (userSock) {
              io.to(userSock).emit("blockedFromLiveSession", {
                liveSessionId,
                message: "You have been blocked from this live session",
              });
              io.sockets.sockets.get(userSock)?.leave(liveSess.channelName);
            }

            const viewerCount = await LiveSessionViewer.countDocuments({
              liveSession: liveSessionId,
              leftAt: null,
              blocked: false,
            });
            io.to(liveSess.channelName).emit("viewerCountUpdate", {
              liveSessionId,
              viewCount: viewerCount,
            });
            socket.emit("userBlocked", {
              liveSessionId,
              userId,
              message: "User blocked successfully",
            });
          } catch (error) {
            socket.emit("error", {
              message: `Failed to block user: ${error.message}`,
            });
          }
        },
      );

      // ── SUPPORT MESSAGING ─────────────────────────────────────────────────
      socket.on("sendSupportMessage", async (data) => {
        const {
          senderId,
          recipientId,
          messageText,
          senderType,
          recipientType,
        } = data;
        try {
          const msgData = await sendSupportMessage(
            senderId,
            recipientId,
            messageText,
            senderType,
            recipientType,
            [],
            io,
            RedisManager,
          );
          socket.emit("supportMessageSent", msgData);
        } catch (error) {
          socket.emit("supportMessageError", {
            message: error.message || "Failed to send",
          });
        }
      });

      socket.on(
        "editSupportMessage",
        async ({ messageId, userId, newMessageText }) => {
          try {
            const msg = await editSupportMessage(
              messageId,
              userId,
              newMessageText,
            );
            if (msg.senderModel === "User") {
              const adminIds = await RedisManager.getAllConnections("admin");
              for (const adminId of adminIds) {
                const adminSock = await RedisManager.getConnection(
                  adminId,
                  "admin",
                );
                if (adminSock) {
                  io.to(adminSock).emit("supportMessageUpdated", msg);
                  io.to(adminSock).emit("supportUserListUpdate");
                }
              }
            } else {
              const recipSock = await RedisManager.getConnection(
                msg.recipient.toString(),
                "user",
              );
              if (recipSock)
                io.to(recipSock).emit("supportMessageUpdated", msg);
            }
            socket.emit("supportMessageEdited", msg);
          } catch (error) {
            socket.emit("supportMessageError", {
              message: `Failed to edit message: ${error.message}`,
            });
          }
        },
      );

      socket.on(
        "deleteSupportMessage",
        async ({ messageId, userId, forEveryone }) => {
          try {
            const msg = await deleteSupportMessage(
              messageId,
              userId,
              forEveryone,
            );
            if (msg.senderModel === "User") {
              const adminIds = await RedisManager.getAllConnections("admin");
              for (const adminId of adminIds) {
                const adminSock = await RedisManager.getConnection(
                  adminId,
                  "admin",
                );
                if (adminSock) {
                  io.to(adminSock).emit("supportMessageDeleted", {
                    messageId,
                    forEveryone: msg.deletedForEveryone,
                  });
                  if (msg.deletedForEveryone)
                    io.to(adminSock).emit("supportUserListUpdate");
                }
              }
            } else {
              const recipSock = await RedisManager.getConnection(
                msg.recipient.toString(),
                "user",
              );
              if (recipSock && msg.sender.toString() !== userId.toString()) {
                io.to(recipSock).emit("supportMessageDeleted", {
                  messageId,
                  forEveryone: msg.deletedForEveryone,
                });
              }
            }
            socket.emit("supportMessageDeleted", {
              messageId,
              forEveryone: msg.deletedForEveryone,
            });
          } catch (error) {
            socket.emit("supportMessageError", {
              message: `Failed to delete message: ${error.message}`,
            });
          }
        },
      );

      socket.on(
        "markSupportMessagesAsRead",
        async ({ senderId, recipientId }) => {
          try {
            await markSupportMessagesAsRead(senderId, recipientId);
            const senderSock = senderId
              ? (await RedisManager.getConnection(senderId, "user")) ||
                (await RedisManager.getConnection(senderId, "admin"))
              : null;
            if (senderSock)
              io.to(senderSock).emit("supportMessagesRead", { recipientId });
            socket.emit("supportMessagesMarkedAsRead", {
              senderId,
              recipientId,
            });
            const adminIds = await RedisManager.getAllConnections("admin");
            for (const adminId of adminIds) {
              const adminSock = await RedisManager.getConnection(
                adminId,
                "admin",
              );
              if (adminSock) io.to(adminSock).emit("supportUserListUpdate");
            }
          } catch (error) {
            socket.emit("supportMessageError", {
              message: `Failed to mark messages as read: ${error.message}`,
            });
          }
        },
      );

      socket.on(
        "supportTyping",
        async ({ senderId, recipientId, senderType }) => {
          if (senderType === "User") {
            const adminIds = await RedisManager.getAllConnections("admin");
            for (const adminId of adminIds) {
              const adminSock = await RedisManager.getConnection(
                adminId,
                "admin",
              );
              if (adminSock)
                io.to(adminSock).emit("supportUserTyping", { senderId });
            }
          } else {
            const recipSock = await RedisManager.getConnection(
              recipientId,
              "user",
            );
            if (recipSock)
              io.to(recipSock).emit("supportUserTyping", { senderId });
          }
        },
      );

      socket.on(
        "supportStopTyping",
        async ({ senderId, recipientId, senderType }) => {
          if (senderType === "User") {
            const adminIds = await RedisManager.getAllConnections("admin");
            for (const adminId of adminIds) {
              const adminSock = await RedisManager.getConnection(
                adminId,
                "admin",
              );
              if (adminSock)
                io.to(adminSock).emit("supportUserStoppedTyping", { senderId });
            }
          } else {
            const recipSock = await RedisManager.getConnection(
              recipientId,
              "user",
            );
            if (recipSock)
              io.to(recipSock).emit("supportUserStoppedTyping", { senderId });
          }
        },
      );

      // ── disconnect ────────────────────────────────────────────────────────
      socket.on("disconnect", async () => {
        console.log(`🔌 [${INSTANCE_ID}] Client disconnected: ${socket.id}`);
        if (!RedisManager.isConnected()) {
          console.log(
            `⚠️ [${INSTANCE_ID}] Redis not available during disconnect`,
          );
          return;
        }
        if (mongoose.connection.readyState !== 1) {
          console.log(
            `⚠️ [${INSTANCE_ID}] MongoDB not available during disconnect`,
          );
          return;
        }

        try {
          // User disconnect
          const userIds = await RedisManager.getAllConnections("user");
          for (const userId of userIds) {
            const sockId = await RedisManager.getConnection(userId, "user");
            if (sockId === socket.id) {
              await RedisManager.removeConnection(userId, "user");
              socket.broadcast.emit("userStatus", {
                userId,
                status: "offline",
              });

              try {
                const activeSess = await ChatSession.findOne({
                  user: userId,
                  status: "active",
                }).maxTimeMS(5000);
                if (activeSess) {
                  const currentActiveDuration =
                    calculateTotalActiveDuration(activeSess);
                  const currentRemainingTime =
                    calculateRemainingTime(activeSess);

                  activeSess.pauseEvents.push({
                    pausedAt: new Date(),
                    reason: "disconnect",
                  });
                  activeSess.status = "paused";
                  activeSess.totalActiveDuration = currentActiveDuration;
                  activeSess.maxWaitingTime = currentRemainingTime;
                  await activeSess.save();

                  const astroSock = await RedisManager.getConnection(
                    activeSess.astrologer.toString(),
                    "astrologer",
                  );
                  if (astroSock) {
                    io.to(astroSock).emit("chatSessionPaused", {
                      chatSessionId: activeSess._id,
                      reason: "User disconnected",
                      pausedAt: new Date().toISOString(),
                      totalActiveDuration: currentActiveDuration,
                      maxWaitingTime: currentRemainingTime,
                      message: "Chat session has been paused.",
                    });
                  }

                  const secondsJustUsed =
                    currentActiveDuration - activeSess.totalActiveDuration;
                  const newRemaining = Math.max(
                    0,
                    activeSess.maxWaitingTime - secondsJustUsed,
                  );
                  const newTTL = Math.ceil(newRemaining) + 60;
                  await redisClient.setEx(
                    `session:expire:${activeSess._id}`,
                    newTTL,
                    "paused",
                  );

                  console.log(
                    `⏸️ [${INSTANCE_ID}] Auto-paused session ${activeSess._id} (user disconnect)`,
                  );
                }
              } catch (sessionErr) {
                console.error(
                  `❌ [${INSTANCE_ID}] Error handling user session:`,
                  sessionErr.message,
                );
              }
              break;
            }
          }

          // Astrologer disconnect
          const astroIds = await RedisManager.getAllConnections("astrologer");
          for (const astroId of astroIds) {
            const sockId = await RedisManager.getConnection(
              astroId,
              "astrologer",
            );
            if (sockId === socket.id) {
              await RedisManager.removeConnection(astroId, "astrologer");
              socket.broadcast.emit("astrologerStatus", {
                astrologerId: astroId,
                isBusy: false,
              });

              try {
                const activeSess = await ChatSession.findOne({
                  astrologer: astroId,
                  status: "active",
                }).maxTimeMS(5000);
                if (activeSess) {
                  const currentActiveDuration =
                    calculateTotalActiveDuration(activeSess);
                  const currentRemainingTime =
                    calculateRemainingTime(activeSess);

                  activeSess.pauseEvents.push({
                    pausedAt: new Date(),
                    reason: "disconnect",
                  });
                  activeSess.status = "paused";
                  activeSess.totalActiveDuration = currentActiveDuration;
                  activeSess.maxWaitingTime = currentRemainingTime;
                  await activeSess.save();

                  const userSock = await RedisManager.getConnection(
                    activeSess.user.toString(),
                    "user",
                  );
                  if (userSock) {
                    io.to(userSock).emit("chatSessionPaused", {
                      chatSessionId: activeSess._id,
                      reason: "Astrologer disconnected",
                      pausedAt: new Date().toISOString(),
                      totalActiveDuration: currentActiveDuration,
                      maxWaitingTime: currentRemainingTime,
                      message: "Chat session has been paused.",
                    });
                  }

                  const secondsJustUsed =
                    currentActiveDuration - activeSess.totalActiveDuration;
                  const newRemaining = Math.max(
                    0,
                    activeSess.maxWaitingTime - secondsJustUsed,
                  );
                  const newTTL = Math.ceil(newRemaining) + 60;
                  await redisClient.setEx(
                    `session:expire:${activeSess._id}`,
                    newTTL,
                    "paused",
                  );

                  console.log(
                    `⏸️ [${INSTANCE_ID}] Auto-paused session ${activeSess._id} (astrologer disconnect)`,
                  );
                }
              } catch (sessionErr) {
                console.error(
                  `❌ [${INSTANCE_ID}] Error handling astrologer session:`,
                  sessionErr.message,
                );
              }
              break;
            }
          }

          // Admin disconnect
          const adminIds = await RedisManager.getAllConnections("admin");
          for (const adminId of adminIds) {
            const sockId = await RedisManager.getConnection(adminId, "admin");
            if (sockId === socket.id) {
              await RedisManager.removeConnection(adminId, "admin");
              socket.broadcast.emit("adminStatus", {
                adminId,
                status: "offline",
              });
              break;
            }
          }
        } catch (error) {
          console.error(`❌ [${INSTANCE_ID}] Disconnect error:`, error.message);
        }
      });

      socket.on("error", (err) =>
        console.error(`❌ [${INSTANCE_ID}] Socket error:`, err),
      );
    });

    // =================== START LISTENING ===================
    server.listen(PORT, "0.0.0.0", () => {
      console.log(`
╔════════════════════════════════════════════════════════╗
║  ✅ SERVER STARTED SUCCESSFULLY                        
╠════════════════════════════════════════════════════════╣
║  Instance:     ${INSTANCE_ID.padEnd(37)}║
║  Port:         ${String(PORT).padEnd(37)}║
║  MongoDB:      ${(mongoConnected ? "✅ Connected" : "❌ Disconnected").padEnd(37)}║
║  Redis:        ${(redisConnected ? "✅ Connected" : "⚠️  Memory Mode").padEnd(37)}║
║  Socket.IO:    ${(redisConnected ? "✅ Multi-instance" : "⚠️  Single-instance").padEnd(37)}║
║  PID:          ${String(process.pid).padEnd(37)}║
╚════════════════════════════════════════════════════════╝
    `);
      if (process.send) process.send("ready");
    });

    server.on("error", (err) => {
      console.error(`❌ [${INSTANCE_ID}] Server error:`, err.message);
      if (err.code === "EADDRINUSE") {
        console.error(`Port ${PORT} is already in use`);
        process.exit(1);
      }
    });

    // =================== GRACEFUL SHUTDOWN ===================
    const gracefulShutdown = async (signal) => {
      console.log(
        `\n🛑 [${INSTANCE_ID}] ${signal} received, shutting down gracefully...`,
      );
      server.close(async () => {
        try {
          if (redisClient?.isOpen) {
            await redisClient.hDel("instances:active", INSTANCE_ID);
            await redisClient.quit();
          }
          if (redisPubClient?.isOpen) await redisPubClient.quit();
          if (redisSubClient?.isOpen) await redisSubClient.quit();
          await mongoose.connection.close();
          console.log(`✅ [${INSTANCE_ID}] Graceful shutdown complete`);
          process.exit(0);
        } catch (err) {
          console.error(`❌ [${INSTANCE_ID}] Shutdown error:`, err);
          process.exit(1);
        }
      });
      setTimeout(() => {
        console.error(`❌ [${INSTANCE_ID}] Force shutdown after timeout`);
        process.exit(1);
      }, 30000);
    };

    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.on("SIGINT", () => gracefulShutdown("SIGINT"));

    process.on("unhandledRejection", async (err) => {
      console.error(
        `❌ [${INSTANCE_ID}] UNHANDLED REJECTION:`,
        err.name,
        err.message,
      );
      console.error(err.stack);
    });

    process.on("uncaughtException", async (err) => {
      console.error(
        `❌ [${INSTANCE_ID}] UNCAUGHT EXCEPTION:`,
        err.name,
        err.message,
      );
      console.error(err.stack);
      process.exit(1);
    });
  } catch (error) {
    console.error("❌ Server startup failed:", error.message);
  }
};

startServer().catch((err) => {
  console.error(`❌ [${INSTANCE_ID}] Fatal startup error:`, err);
  process.exit(1);
});
