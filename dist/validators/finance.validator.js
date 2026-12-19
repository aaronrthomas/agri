"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reversePaymentSchema = exports.recordPaymentSchema = exports.generateJobInvoiceSchema = exports.returnToolSchema = exports.checkoutToolSchema = void 0;
const zod_1 = require("zod");
const enums_1 = require("../types/enums");
exports.checkoutToolSchema = zod_1.z.object({
    equipmentId: zod_1.z.string().uuid(),
    farmerId: zod_1.z.string().uuid(),
    issueDate: zod_1.z.string().datetime().optional(),
    expectedReturnDate: zod_1.z.string().datetime(),
    dailyRateOverride: zod_1.z.coerce.number().min(0).optional(),
    lateFeePerDayOverride: zod_1.z.coerce.number().min(0).optional(),
    depositAmountOverride: zod_1.z.coerce.number().min(0).optional(),
    checkoutCondition: zod_1.z.nativeEnum(enums_1.EquipmentCondition).default(enums_1.EquipmentCondition.GOOD),
    checkoutRemarks: zod_1.z.string().optional().nullable(),
});
exports.returnToolSchema = zod_1.z.object({
    actualReturnDate: zod_1.z.string().datetime().optional(),
    returnCondition: zod_1.z.nativeEnum(enums_1.EquipmentCondition).default(enums_1.EquipmentCondition.GOOD),
    damageCharge: zod_1.z.coerce.number().min(0).default(0),
    returnRemarks: zod_1.z.string().optional().nullable(),
    autoGenerateInvoice: zod_1.z.boolean().default(true),
});
exports.generateJobInvoiceSchema = zod_1.z.object({
    jobId: zod_1.z.string().uuid(),
    additionalCharges: zod_1.z.coerce.number().min(0).default(0),
    discountAmount: zod_1.z.coerce.number().min(0).default(0),
    taxApplicableOverride: zod_1.z.boolean().optional(),
    taxRatePercentOverride: zod_1.z.coerce.number().min(0).max(100).optional(),
    notes: zod_1.z.string().optional().nullable(),
});
exports.recordPaymentSchema = zod_1.z.object({
    farmerId: zod_1.z.string().uuid(),
    invoiceId: zod_1.z.string().uuid().optional().nullable(),
    amountPaid: zod_1.z.coerce.number().positive('Payment amount must be greater than 0'),
    paymentMethod: zod_1.z.nativeEnum(enums_1.PaymentMethod),
    transactionRef: zod_1.z.string().max(120).optional().nullable(),
    paymentDate: zod_1.z.string().datetime().optional(),
    remarks: zod_1.z.string().optional().nullable(),
});
exports.reversePaymentSchema = zod_1.z.object({
    reason: zod_1.z.string().min(5, 'Reversal reason is mandatory for audit trail'),
});
//# sourceMappingURL=finance.validator.js.map