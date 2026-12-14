const axios = require('axios');


async function getShiprocketToken() {
  try {
    const response = await axios.post(
      'https://apiv2.shiprocket.in/v1/external/auth/login',
      {
        email: process.env.SHIPROCKET_EMAIL,
        password: process.env.SHIPROCKET_PASSWORD,
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    return response.data.token;
  } catch (error) {
    console.error('Shiprocket login failed:', error.response?.data || error.message);
    throw error;
  }
}


async function createShiprocketOrder(orderData, token) {
  try {
    const payload = {
      order_id: orderData.orderId, // apna unique order ID
      order_date: orderData.orderDate || new Date().toISOString().slice(0, 19).replace('T', ' '),
      pickup_location: orderData.pickupLocation || "Primary", // Shiprocket panel mein jo pickup location hai
      billing_customer_name: orderData.customerName,
      billing_last_name: orderData.customerLastName || "",
      billing_address: orderData.address,
      billing_address_2: orderData.address2 || "",
      billing_city: orderData.city,
      billing_pincode: orderData.pincode,
      billing_state: orderData.state,
      billing_country: orderData.country || "India",
      billing_email: orderData.email,
      billing_phone: orderData.phone,
      shipping_is_billing: true,    // agar shipping = billing address hai
      order_items: orderData.items.map(item => ({
        name: item.name,
        sku: item.sku,
        units: item.quantity,
        selling_price: item.price,
        // discount: item.discount || "",
        // tax: item.tax || "",
        // hsn: item.hsn || ""
      })),
      payment_method: orderData.paymentMethod,       // "Prepaid" ya "COD"
      sub_total: orderData.subTotal,
      length: orderData.length || 10,                 // cm
      breadth: orderData.breadth || 10,               // cm
      height: orderData.height || 5,                  // cm
      weight: orderData.weight || 0.5                 // kg
    };

    const response = await axios.post(
      'https://apiv2.shiprocket.in/v1/external/orders/create/adhoc',
      payload,
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      }
    );

    console.log("first+++++++++++++++++++++++++")

    return response.data; // { order_id, shipment_id, status, ... }
  } catch (error) {
    console.error('Shiprocket Create Order failed:', error.response?.data || error.message);
    throw error;
  }
}


async function cancelShiprocketOrder(shiprocketOrderIds, token) {
  try {
    // Single ID aaye toh array bana do
    const ids = Array.isArray(shiprocketOrderIds)
      ? shiprocketOrderIds
      : [shiprocketOrderIds];

    const response = await axios.post(
      'https://apiv2.shiprocket.in/v1/external/orders/cancel',
      {
        ids: ids
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      }
    );

    return response.data;
  } catch (error) {
    console.error('Shiprocket Cancel Order failed:', error.response?.data || error.message);
    throw error;
  }
}


async function assignAWB(shipmentId, token, courierId = null) {
  try {
    const payload = {
      shipment_id: shipmentId
    };

    // Agar specific courier dena ho
    if (courierId) {
      payload.courier_id = courierId;
    }

    const response = await axios.post(
      'https://apiv2.shiprocket.in/v1/external/courier/assign/awb',
      payload,
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      }
    );

    console.log("second+++++++++++++++++++++++++")

    return response.data;
  } catch (error) {
    console.error('Shiprocket Assign AWB failed:', error.response?.data || error.message);
    throw error;
  }
}


async function generatePickup(shipmentIds, token) {
  try {

    // Single ID aaye toh array bana do (API array expect karta hai)
    const ids = Array.isArray(shipmentIds) ? shipmentIds : [shipmentIds];

    const response = await axios.post(
      'https://apiv2.shiprocket.in/v1/external/courier/generate/pickup',
      {
        shipment_id: ids
      },
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      }
    );

    console.log("third+++++++++++++++++++++++++")

    return response.data;
  } catch (error) {
    console.error('Shiprocket Generate Pickup failed:', error.response?.data || error.message);
    throw error;
  }
}


async function trackShipmentByAWB(awbCode, token) {
  try {
      const response = await axios.get(
      `https://apiv2.shiprocket.in/v1/external/courier/track/awb/${awbCode}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      }
    );

    return response.data;
  } catch (error) {
    console.error('Shiprocket Track by AWB failed:', error.response?.data || error.message);
    throw error;
  }
}


async function trackShipmentById(shipmentId, token) {
  try {
    const response = await axios.get(
      `https://apiv2.shiprocket.in/v1/external/courier/track/shipment/${shipmentId}`,
      {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        }
      }
    );

    return response.data;
  } catch (error) {
    console.error('Shiprocket Track by Shipment ID failed:', error.response?.data || error.message);
    throw error;
  }
}


module.exports = {
  getShiprocketToken,
  createShiprocketOrder,
  cancelShiprocketOrder,
  assignAWB,
  generatePickup,
  trackShipmentByAWB, // AWB assign hone ke baad hi chalega, Better + Full tracking history
  trackShipmentById, // AWB assign hone se pehle bhi chalega, Limited info
};

/*
1. Create Order
      ↓
   (shipment_id milta hai)
      ↓
2. Assign AWB
      ↓
   (awb_code + courier milta hai)
      ↓
3. Generate Pickup
      ↓
   (courier pickup ke liye schedule hota hai)
      ↓
4. Track (AWB ya Shipment ID se)
*/