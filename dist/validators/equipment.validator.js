"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createOperatorPaymentSchema = exports.updateOperatorSchema = exports.createOperatorSchema = exports.updateEquipmentSchema = exports.createEquipmentSchema = void 0;
const zod_1 = require("zod");
const enums_1 = require("../types/enums");
exports.createEquipmentSchema = zod_1.z.object({
    equipmentCode: zod_1.z.string().min(2).max(40).optional(),
    name: zod_1.z.string().min(2).max(150),
    categoryId: zod_1.z.string().uuid(),
    registrationNumber: zod_1.z.string().max(80).optional().nullable(),
    serialNumber: zod_1.z.string().max(80).optional().nullable(),
    brand: zod_1.z.string().max(80).optional().nullable(),
    modelName: zod_1.z.string().max(80).optional().nullable(),
    purchaseDate: zod_1.z.string().datetime().or(zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional().nullable(),
    purchaseCost: zod_1.z.coerce.number().min(0).optional().nullable(),
    condition: zod_1.z.nativeEnum(enums_1.EquipmentCondition).default(enums_1.EquipmentCondition.GOOD),
    status: zod_1.z.nativeEnum(enums_1.EquipmentStatus).default(enums_1.EquipmentStatus.AVAILABLE),
    currentLocation: zod_1.z.string().max(150).optional().nullable(),
    currentVillageId: zod_1.z.string().uuid().optional().nullable(),
    hourMeterReading: zod_1.z.coerce.number().min(0).default(0),
    serviceIntervalHrs: zod_1.z.coerce.number().positive().optional().nullable(),
    lastServiceDate: zod_1.z.string().datetime().or(zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional().nullable(),
    nextServiceDueHours: zod_1.z.coerce.number().min(0).optional().nullable(),
    defaultDepositAmt: zod_1.z.coerce.number().min(0).optional().nullable(),
    notes: zod_1.z.string().optional().nullable(),
});
exports.updateEquipmentSchema = exports.createEquipmentSchema.partial().extend({
    isActive: zod_1.z.boolean().optional(),
});
exports.createOperatorSchema = zod_1.z.object({
    operatorCode: zod_1.z.string().min(2).max(40).optional(),
    userId: zod_1.z.string().uuid().optional().nullable(),
    fullName: zod_1.z.string().min(2).max(150),
    mobileNumber: zod_1.z.string().min(10).max(15),
    address: zod_1.z.string().optional().nullable(),
    licenseNumber: zod_1.z.string().max(60).optional().nullable(),
    employmentStatus: zod_1.z.nativeEnum(enums_1.EmploymentStatus).default(enums_1.EmploymentStatus.ACTIVE),
    wageType: zod_1.z.nativeEnum(enums_1.WageType).default(enums_1.WageType.MONTHLY_SALARY),
    baseSalary: zod_1.z.coerce.number().min(0).default(0),
    hourlyWage: zod_1.z.coerce.number().min(0).default(0),
    dailyWage: zod_1.z.coerce.number().min(0).default(0),
    defaultEquipmentId: zod_1.z.string().uuid().optional().nullable(),
    isAvailable: zod_1.z.boolean().default(true),
});
exports.updateOperatorSchema = exports.createOperatorSchema.partial();
exports.createOperatorPaymentSchema = zod_1.z.object({
    operatorId: zod_1.z.string().uuid(),
    periodStart: zod_1.z.string(),
    periodEnd: zod_1.z.string(),
    bonusAmount: zod_1.z.coerce.number().min(0).default(0),
    deductionAmount: zod_1.z.coerce.number().min(0).default(0),
    paymentMethod: zod_1.z.nativeEnum(enums_1.PaymentMethod).default(enums_1.PaymentMethod.CASH),
    transactionRef: zod_1.z.string().max(120).optional().nullable(),
    markPaid: zod_1.z.boolean().default(true),
    remarks: zod_1.z.string().optional().nullable(),
});
//# sourceMappingURL=equipment.validator.js.map