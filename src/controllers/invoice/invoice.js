

const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");
const moment = require("moment-timezone");
const numberToWords = require("number-to-words");
const InvoiceCount = require("../../models/invoiceCount");
const Transaction = require("../../models/transaction");
const AppError = require("../../utils/AppError");
const RechargePlan = require("../../models/rechargePlan");

moment.tz.setDefault("Asia/Kolkata");

// Function to generate invoice number
const getInvoiceNumber = async () => {
  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const financialYear =
    currentDate.getMonth() >= 3 ? currentYear : currentYear - 1;

  const invoiceCount = await InvoiceCount.findById("67f37a017cf4b997067a59a4");
  if (!invoiceCount) {
    throw new AppError("Invoice count not found", 500);
  }
  const sequence = (+invoiceCount.invoiceCount + 1).toString().padStart(4, "0");
  invoiceCount.invoiceCount = +invoiceCount.invoiceCount + 1;
  await invoiceCount.save();
  return `AK${financialYear}${sequence}`; // e.g., XC20250001
};

// Function to generate invoice HTML based on transaction data
const generateInvoiceHtml = (transaction, invoiceNo, user, offerValue) => {
  const totalAmount = (
    transaction.amount + (transaction.gstAmount || 0)
  ).toFixed(2);
  const totalInWords = numberToWords
    .toWords(totalAmount)
    .replace(/\b\w/g, (l) => l.toUpperCase());
  const invoiceDate = moment(transaction.createdAt).format("DD-MMMM-YYYY");
  const description =
    transaction.description ||
    `Wallet Recharge on ${moment(transaction.createdAt).format(
      "DD MMMM YYYY"
    )}`;
  const taxableValue = transaction.amount.toFixed(2);
  const igstAmount = transaction.gstAmount
    ? transaction.gstAmount.toFixed(2)
    : "0.00";

  return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Invoice Voucher</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            margin: 0;
            padding: 0;
        }
        .container {
            width: 90%;
            margin: 20px auto;
            // border: 2px solid #000;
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
            <h2>Invoice Voucher</h2>
            <p>(Original for recipient)</p>
            <p>M/S Astro Kashi Services Private Limited</p>
            <p>Supplier GSTIN: 09AANCR9898M1ZX, Website: www.astrokashi.com</p>
            <p>Office - 207, JOP PLAZA P-2, SECTOR 18, NOIDA, UP 201301</p>
        </div>
        <div class="details">
            <div>
                <p><strong>Customer Address:</strong></p>
                <p>${user.name || "Unknown"}</p>
                <p>${user.mobile || "Not Provided"}</p>
               
            </div>
            <div>
                <p><strong>Transaction Id:</strong> ${
                  transaction.transactionId || "N/A"
                }</p>
                <p><strong>Payment Id:</strong> ${
                  transaction.orderId || "N/A"
                }</p>
                <p><strong>Recipient GSTIN:</strong> CYV${invoiceNo}</p>
                <p><strong>Invoice Voucher No:</strong> ${invoiceNo}</p>
                <p><strong>Invoice Voucher Date:</strong> ${invoiceDate}</p>
            </div>
        </div>
        <table>
            <tr>
                <th>Description</th>
                <th>Total</th>
                <th>Discount</th>
                <th>Taxable Value</th>
                <th>SGST</th>
                <th>CGST</th>
                <th>IGST</th>
            </tr>
            <tr>
                <td>${description}</td>
                <td>${transaction.amount.toFixed(2)}</td>
                <td>0.0</td>
                <td>${taxableValue}</td>
                <td>Rate 0.0% Amount 0.0</td>
                <td>Rate 0.0% Amount 0.0</td>
                <td>Rate 18.0% Amount ${igstAmount}</td>
            </tr>
            <tr>
                <td>Platform Fee</td>
                <td>0.0</td>
                <td>0.0</td>
                <td>0.0</td>
                <td>Rate 0.0% Amount 0.0</td>
                <td>Rate 0.0% Amount 0.0</td>
                <td>Rate 18.0% Amount 0.0</td>
            </tr>
        </table>
        <table class="total-table">
            <tr>
                <td class="total-label">Total Tax</td>
                <td class="total-amount">INR ${igstAmount}</td>
            </tr>
            <tr>
                <td class="total-label">Total amount</td>
                <td class="total-amount">INR ${totalAmount}</td>
            </tr>
            <tr>
                <td class="total-label">Total amount(in words)</td>
                <td class="total-amount">INR ${totalInWords} Only</td>
            </tr>
            <tr>
                <td class="total-label">Total amount received</td>
                <td class="total-amount">INR ${totalAmount}</td>
            </tr>
        </table>
        <div class="other-details">
            <p><strong>Other details:</strong></p>
            <p><strong>HSN/SAC :</strong>998399</p>
            <p><strong>Whether tax is payable on reverse charge basis :</strong> No</p>
            <p><strong>PAN Number :</strong> AANCR9898M</p>
            <p>This is a computer generated invoice voucher, no signatures required</p>
        </div>
    </div>
</body>
</html>
  `;
};

exports.generateTransactionInvoice = async (transactionId) => {
  try {
    // Fetch transaction with populated data
    const transaction = await Transaction.findById(transactionId)
      .populate("user", "name email mobile address")
      .populate("astrologer", "name email mobile");

    if (!transaction) {
      throw new AppError("Transaction not found", 404);
    }

    // Calculate offer value if applicable
    let offerValue = transaction.amount;
    const rechargePlan = await RechargePlan.findOne({
      rechargeAmount: transaction.amount,
    });
    if (rechargePlan) {
      if (rechargePlan.offerType === "fixed") {
        offerValue = transaction.amount + rechargePlan.offerValue;
        transaction.description = `Wallet recharge of ${transaction.amount} with fixed offer of ${rechargePlan.offerValue}`;
      } else if (rechargePlan.offerType === "percentage") {
        const offerAmount =
          (transaction.amount * rechargePlan.offerValue) / 100;
        offerValue = transaction.amount + offerAmount;
        transaction.description = `Wallet recharge of ${transaction.amount} with ${rechargePlan.offerValue}% offer`;
      }
      await transaction.save();
    }

    // Generate invoice number
    const invoiceNo = await getInvoiceNumber();

    // Define file paths
    const invoicePath = path.join(
      __dirname,
      `../../../public/invoices/Invoice_${invoiceNo}.pdf`
    );

    // Ensure invoices directory exists
    const invoicesDir = path.join(__dirname, "../../../public/invoices");
    if (!fs.existsSync(invoicesDir)) {
      fs.mkdirSync(invoicesDir, { recursive: true });
    }

    // Generate HTML content
    const htmlContent = generateInvoiceHtml(
      transaction,
      invoiceNo,
      transaction.user,
      offerValue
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
      format: "A3",
      printBackground: true,
      margin: { top: "20px", right: "20px", bottom: "20px", left: "20px" },
    });

    // Close browser
    await browser.close();

    // Update transaction with invoice path
    transaction.invoice = `public/invoices/Invoice_${invoiceNo}.pdf`;
    await transaction.save();

    console.log(`Invoice generated at ${invoicePath}`);
    return invoicePath;
  } catch (error) {
    console.error("Error generating invoice:", error.message);
    throw error;
  }
};
