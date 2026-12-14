const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const moment = require("moment-timezone");
const numberToWords = require("number-to-words");
const InvoiceCount = require("../../models/invoiceCount"); // Adjust path as needed
const AppError = require("../../utils/AppError");
const Settlement = require("../../models/settlement");

moment.tz.setDefault("Asia/Kolkata");

// Function to generate settlement invoice number
const getSettlementInvoiceNumber = async () => {
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const financialYear =
    currentDate.getMonth() >= 3 ? currentYear : currentYear - 1;

  const invoiceCount = await InvoiceCount.findById("67f37a017cf4b997067a59a4");
  if (!invoiceCount) {
    throw new AppError("Invoice count not found", 500);
  }
  const sequence = (+invoiceCount.settlementInvoiceCount + 1)
    .toString()
    .padStart(4, "0");
  invoiceCount.settlementInvoiceCount =
    +invoiceCount.settlementInvoiceCount + 1;
  await invoiceCount.save();
  return `SETTLE${financialYear}${sequence}`; // e.g., SETTLE20250001
};

// Function to generate settlement invoice HTML
const generateSettlementInvoiceHtml = (settlement, invoiceNo, astrologer) => {
  const totalSettlement = settlement.totalSettlementAmount.toFixed(2);
  const totalInWords = numberToWords
    .toWords(totalSettlement)
    .replace(/\b\w/g, (l) => l.toUpperCase());
  const invoiceDate = moment().format("DD-MMMM-YYYY");
  const settledDate = moment(settlement.settledAt).format("DD-MMMM-YYYY");
  const startDate = moment(settlement.startDate).format("DD-MMM-YYYY");
  const endDate = moment(settlement.endDate).format("DD-MMM-YYYY");
  const astrologerName = astrologer.name || "Unknown";
  const settlementTypeLabel =
    settlement.settlementType.charAt(0).toUpperCase() +
    settlement.settlementType.slice(1);

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Settlement Invoice</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            margin: 0;
            padding: 0;
        }
        .container {
            width: 90%;
            margin: 20px auto;
            padding: 20px;
        }
        .header {
            text-align: center;
            margin-bottom: 20px;
        }
        .header img {
            width: 100px;
        }
        .header h2 {
            margin: 0;
            font-size: 24px;
        }
        .header p {
            margin: 5px 0;
            font-size: 14px;
        }
        .details {
            display: flex;
            justify-content: space-between;
            margin-bottom: 20px;
        }
        .details div {
            width: 48%;
        }
        table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 20px;
        }
        table, th, td {
            border: 1px solid #000;
        }
        th, td {
            padding: 10px;
            text-align: left;
        }
        .total-table {
            width: 100%;
            border-collapse: collapse;
        }
        .total-table td {
            border: 1px solid #000;
            padding: 10px;
        }
        .total-label {
            width: 70%;
        }
        .total-amount {
            width: 30%;
            text-align: center;
        }
        .other-details {
            margin-top: 20px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <img src="https://www.astrokashi.in/_next/static/media/logo.edad0068.png" alt="Astro Kashi Logo">
            <h2>Settlement Invoice</h2>
            <p>(Original for recipient)</p>
            <p>M/S Astro Kashi Services Private Limited (Formerly Codeyeit Software Solutions Pvt. Ltd.)</p>
            <p>Supplier GSTIN: 09AAGCC0196A1ZZ, Website: www.astrokashi.com</p>
            <p>Address - 3RD FLOOR, SUITE NO. D/1, B-8, SECTOR 2, NOIDA, Gautam Buddha Nagar, Uttar Pradesh, 201301</p>
        </div>
        <div class="details">
            <div>
                <p><strong>Recipient Details:</strong></p>
                <p>${astrologerName}</p>
                <p>${astrologer.mobile || "Not Provided"}</p>
                <p><strong>Type:</strong> Astrologer</p>
            </div>
            <div>
                <p><strong>Settlement Id:</strong> ${settlement._id}</p>
                <p><strong>Settlement Type:</strong> ${settlementTypeLabel}</p>
                <p><strong>Period:</strong> ${startDate} to ${endDate}</p>
                <p><strong>Invoice No:</strong> ${invoiceNo}</p>
                <p><strong>Invoice Date:</strong> ${invoiceDate}</p>
                <p><strong>Settled Date:</strong> ${settledDate}</p>
            </div>
        </div>
        <table>
            <tr>
                <th>Description</th>
                <th>Total</th>
                <th>Commission</th>
                <th>TDS (10%)</th>
                <th>Net Settlement</th>
            </tr>
            <tr>
                <td>${settlement.description}</td>
                <td>${settlement.totalAmount.toFixed(2)}</td>
                <td>${settlement.totalCommission.toFixed(2)}</td>
                <td>${settlement.tdsAmount.toFixed(2)}</td>
                <td>${totalSettlement}</td>
            </tr>
        </table>
        <table class="total-table">
            <tr>
                <td class="total-label">Total Settlement Amount (in words)</td>
                <td class="total-amount">INR ${totalInWords} Only</td>
            </tr>
            <tr>
                <td class="total-label">Total amount settled</td>
                <td class="total-amount">INR ${totalSettlement}</td>
            </tr>
        </table>
        <div class="other-details">
            <p><strong>Other details:</strong></p>
            <p><strong>HSN/SAC:</strong> 999799</p>
            <p><strong>Whether tax is payable on reverse charge basis:</strong> No</p>
            <p><strong>PAN Number:</strong> AAGCC0196A</p>
            <p>This is a computer generated settlement invoice, no signatures required</p>
            ${
              settlement.remark
                ? `<p><strong>Remark:</strong> ${settlement.remark}</p>`
                : ""
            }
        </div>
    </div>
</body>
</html>
  `;
};

// Function to generate settlement invoice PDF
exports.generateSettlementInvoice = async (settlementId) => {
  try {
    // Fetch settlement with populated data
    const settlement = await Settlement.findById(settlementId).populate(
      "astrologer",
      "name mobile"
    );

    if (!settlement) {
      throw new AppError("Settlement not found", 404);
    }

    // Generate invoice number
    const invoiceNo = await getSettlementInvoiceNumber();

    // Define file paths
    const invoicePath = path.join(
      __dirname,
      `../../../public/settlement-invoices/Settlement_Invoice_${invoiceNo}.pdf`
    );

    // Ensure settlement-invoices directory exists
    const invoicesDir = path.join(
      __dirname,
      "../../../public/settlement-invoices"
    );
    if (!fs.existsSync(invoicesDir)) {
      fs.mkdirSync(invoicesDir, { recursive: true });
    }

    // Generate HTML content
    const htmlContent = generateSettlementInvoiceHtml(
      settlement,
      invoiceNo,
      settlement.astrologer
    );

    // Launch Puppeteer
    const browser = await puppeteer.launch({
      headless: true,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });
    const page = await browser.newPage();

    // Set HTML content
    await page.setContent(htmlContent, { waitUntil: "networkidle0" });

    // Generate PDF
    await page.pdf({
      path: invoicePath,
      format: "A4",
      printBackground: true,
      margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
    });

    // Close browser
    await browser.close();

    // Update settlement with invoice path
    settlement.invoice = `public/settlement-invoices/Settlement_Invoice_${invoiceNo}.pdf`;
    await settlement.save();

    console.log(`Settlement invoice generated at ${invoicePath}`);
    return invoicePath;
  } catch (error) {
    console.error("Error generating settlement invoice:", error.message);
    throw error;
  }
};
