const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema({
  product: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Product",
    required: true,
  },
  productVariant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ProductVariant",
    required: true,
  },
  quantity: {
    type: Number,
    required: true,
    min: 1,
  },
  price: {
    // Price at time of purchase
    type: Number,
    required: true,
  },
  sellPrice: {
    type: Number,
    required: true,
  },
  gstAmount: {
    type: Number,
    default: 0,
  },
  // Addons: sirf addon id + uski price (per unit, order ke time ki)
  productAddons: [
    {
      addon: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ProductAddon",
        required: true,
      },
      price: {
        type: Number,
        default: 0,
      },
      _id: false,
    },
  ],
});

const productTransactionSchema = new mongoose.Schema({
  transactionId: {
    type: String,
    unique: true,
    sparse: true,
  },
  orderId: {
    type: String,
    unique: true,
    sparse: true,
  },

  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },

  // Shipping Details
  shipping: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Shipping",
    required: true,
  },

  // Multiple Products Support
  items: [orderItemSchema],

  deliverStatus: {
    type: String,
    enum: ["pending", "dispatched", "delivered", "cancelled"],
    default: "pending",
  },

  PaymentMethod: {
    type: String,
    enum: ["wallet", "online", "cod"],
    default: "online",
  },

  astrologer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Astrologer",
  },

  // Total Amounts
  totalAmount: {
    type: Number,
    required: true,
  },
  totalGstAmount: {
    type: Number,
    default: 0,
  },
  shippingCharge: {
    type: Number,
    default: 0,
  },
  bagCharge: {
    type: Number,
    default: 0,
  },
  grandTotal: {
    type: Number,
    required: true,
  },

  referralCode: {
    type: String,
    default: "",
  },
  referralAmount: {
    type: Number,
    default: 0,
  },

  isSettled: { type: Boolean, default: false },
  isView: { type: Boolean, default: false },

  paymentStatus: {
    type: String,
    enum: ["pending", "success", "failed"],
    default: "pending",
  },

  commissionAmount: {
    type: Number,
    default: 0,
  },

  // ==================== SHIPROCKET FIELDS ====================

  // Shiprocket ka order_id (Create Order API response se aata hai)
  shiprocketOrderId: {
    type: Number,
    default: null,
  },

  // Shiprocket ka shipment_id (Create Order API response se aata hai) - Assign AWB & Pickup ke liye zaroori
  shiprocketShipmentId: {
    type: Number,
    default: null,
  },

  // AWB / Tracking number (Assign AWB API se milta hai)
  awbCode: {
    type: String,
    default: null,
  },

  // Courier company ka naam (Assign AWB response se)
  courierName: {
    type: String,
    default: null,
  },

  // Courier company ID (Assign AWB response se)
  courierCompanyId: {
    type: Number,
    default: null,
  },

  // Detailed shipping status from Shiprocket (webhook / tracking se update hoga)
  // Examples: NEW, PICKED UP, IN TRANSIT, OUT FOR DELIVERY, DELIVERED, RTO, CANCELLED etc.
  shippingStatus: {
    type: String,
    default: "pending",
  },

  // Estimated Delivery Date (Shiprocket se milta hai)
  estimatedDelivery: {
    type: Date,
    default: null,
  },

  // Pickup scheduled date (Generate Pickup API se)
  pickupScheduledDate: {
    type: Date,
    default: null,
  },

  // Label PDF URL (Generate Label API se - optional)
  labelUrl: {
    type: String,
    default: null,
  },

  // Tracking history / scans (Webhook se aane wale scans save karne ke liye - optional)
  trackingHistory: {
    type: Array,
    default: [],
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Update timestamp
productTransactionSchema.pre("save", function (next) {
  this.updatedAt = Date.now();
  next();
});

const ProductTransaction = mongoose.model(
  "ProductTransaction",
  productTransactionSchema,
);

module.exports = ProductTransaction;