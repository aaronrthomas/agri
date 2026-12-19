"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateInvoicePdf = generateInvoicePdf;
exports.generateReceiptPdf = generateReceiptPdf;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pdfkit_1 = __importDefault(require("pdfkit"));
const env_1 = require("../config/env");
function ensureDir(dir) {
    if (!fs_1.default.existsSync(dir)) {
        fs_1.default.mkdirSync(dir, { recursive: true });
    }
}
async function generateInvoicePdf(data) {
    const dir = path_1.default.resolve(env_1.env.UPLOAD_DIR, 'invoices');
    ensureDir(dir);
    const fileName = `${data.invoiceNumber.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const fullPath = path_1.default.join(dir, fileName);
    await new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({ margin: 45, size: 'A4' });
        const stream = fs_1.default.createWriteStream(fullPath);
        doc.pipe(stream);
        doc.fontSize(18).text(data.orgName, { align: 'center' });
        doc.fontSize(10).text(data.orgAddress, { align: 'center' });
        doc.text(`Phone: ${data.orgPhone}`, { align: 'center' });
        doc.moveDown(1);
        doc.fontSize(14).text('RENTAL INVOICE', { align: 'center', underline: true });
        doc.moveDown(0.5);
        doc.fontSize(10);
        doc.text(`Invoice No: ${data.invoiceNumber}`);
        doc.text(`Date: ${data.invoiceDate.toISOString().split('T')[0]}`);
        if (data.dueDate)
            doc.text(`Due Date: ${data.dueDate.toISOString().split('T')[0]}`);
        doc.text(`Status: ${data.status}`);
        doc.moveDown(0.5);
        doc.text(`Farmer: ${data.farmerName} (${data.farmerCode})`);
        doc.text(`Mobile: ${data.farmerMobile} | Village: ${data.villageName}`);
        if (data.bookingCode)
            doc.text(`Booking: ${data.bookingCode}`);
        if (data.jobCode)
            doc.text(`Job: ${data.jobCode}`);
        if (data.equipmentName)
            doc.text(`Equipment: ${data.equipmentName}`);
        if (data.fieldAreaAcres != null)
            doc.text(`Field Area: ${data.fieldAreaAcres} acres`);
        if (data.totalOperatingHours != null)
            doc.text(`Operating Hours: ${data.totalOperatingHours} hrs`);
        doc.moveDown(0.8);
        doc.fontSize(11).text('Line Items:', { underline: true });
        doc.moveDown(0.3);
        doc.fontSize(9.5);
        for (const item of data.items) {
            doc.text(`${item.description}  —  ${item.quantity} ${item.unit} × ₹${item.unitRate.toFixed(2)} = ₹${item.amount.toFixed(2)}`);
        }
        doc.moveDown(0.8);
        doc.fontSize(10);
        doc.text(`Rental Subtotal: ₹${data.rentalAmount.toFixed(2)}`);
        if (data.additionalCharges > 0)
            doc.text(`Additional Charges: ₹${data.additionalCharges.toFixed(2)}`);
        if (data.discountAmount > 0)
            doc.text(`Discount: -₹${data.discountAmount.toFixed(2)}`);
        if (data.taxApplicable) {
            doc.text(`Tax (${data.taxRatePercent}%): ₹${data.taxAmount.toFixed(2)}`);
        }
        else {
            doc.text('Tax / GST: ₹0.00 (Not applicable under configured agricultural rental tax rule)');
        }
        if (data.depositAdjustment > 0) {
            doc.text(`Deposit Adjustment: -₹${data.depositAdjustment.toFixed(2)}`);
        }
        doc.moveDown(0.3);
        doc.fontSize(12).text(`Total Amount: ₹${data.totalAmount.toFixed(2)}`);
        doc.fontSize(10).text(`Amount Paid: ₹${data.amountPaid.toFixed(2)}`);
        doc.text(`Outstanding Balance: ₹${data.outstandingBalance.toFixed(2)}`);
        if (data.notes) {
            doc.moveDown(0.8);
            doc.fontSize(9).text(`Notes: ${data.notes}`);
        }
        doc.moveDown(2);
        doc.fontSize(9).text('This is a computer-generated invoice from the local Agri Equipment Rental System.', {
            align: 'center',
        });
        doc.end();
        stream.on('finish', resolve);
        stream.on('error', reject);
    });
    return path_1.default.relative(process.cwd(), fullPath);
}
async function generateReceiptPdf(data) {
    const dir = path_1.default.resolve(env_1.env.UPLOAD_DIR, 'receipts');
    ensureDir(dir);
    const fileName = `${data.paymentCode.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const fullPath = path_1.default.join(dir, fileName);
    await new Promise((resolve, reject) => {
        const doc = new pdfkit_1.default({ margin: 45, size: 'A5' });
        const stream = fs_1.default.createWriteStream(fullPath);
        doc.pipe(stream);
        doc.fontSize(15).text(data.orgName, { align: 'center' });
        doc.fontSize(9).text(data.orgAddress, { align: 'center' });
        doc.moveDown(0.8);
        doc.fontSize(12).text('PAYMENT RECEIPT', { align: 'center', underline: true });
        doc.moveDown(0.6);
        doc.fontSize(10);
        doc.text(`Receipt No: ${data.paymentCode}`);
        doc.text(`Date: ${data.paymentDate.toISOString().split('T')[0]}`);
        doc.text(`Farmer: ${data.farmerName} (${data.farmerCode})`);
        if (data.invoiceNumber)
            doc.text(`Against Invoice: ${data.invoiceNumber}`);
        doc.text(`Amount Received: ₹${data.amountPaid.toFixed(2)}`);
        doc.text(`Method: ${data.paymentMethod}`);
        if (data.transactionRef)
            doc.text(`Reference: ${data.transactionRef}`);
        if (data.remarks)
            doc.text(`Remarks: ${data.remarks}`);
        doc.moveDown(1.5);
        doc.fontSize(9).text('Thank you for your payment!', { align: 'center' });
        doc.end();
        stream.on('finish', resolve);
        stream.on('error', reject);
    });
    return path_1.default.relative(process.cwd(), fullPath);
}
//# sourceMappingURL=pdf.js.map