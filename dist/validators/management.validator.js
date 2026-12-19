"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateSettingSchema = exports.updateSubsidySchema = exports.createSubsidySchema = exports.sendNotificationSchema = exports.adjustStockSchema = exports.createSparePartSchema = exports.useSparePartSchema = exports.updateMaintenanceSchema = exports.createMaintenanceSchema = void 0;
const zod_1 = require("zod");
const enums_1 = require("../types/enums");
exports.createMaintenanceSchema = zod_1.z.object({
    equipmentId: zod_1.z.string().uuid(),
    maintenanceType: zod_1.z.nativeEnum(enums_1.MaintenanceType).default(enums_1.MaintenanceType.BREAKDOWN),
    problemDescription: zod_1.z.string().min(3),
    assignedMechanic: zod_1.z.string().max(150).optional().nullable(),
    mechanicPhone: zod_1.z.string().max(20).optional().nullable(),
    meterReadingAtReport: zod_1.z.coerce.number().min(0).optional().nullable(),
    markOutOfService: zod_1.z.boolean().default(true),
});
exports.updateMaintenanceSchema = zod_1.z.object({
    assignedMechanic: zod_1.z.string().max(150).optional().nullable(),
    mechanicPhone: zod_1.z.string().max(20).optional().nullable(),
    status: zod_1.z.nativeEnum(enums_1.MaintenanceStatus).optional(),
    laborCost: zod_1.z.coerce.number().min(0).optional(),
    resolutionNotes: zod_1.z.string().optional().nullable(),
    nextServiceDueHours: zod_1.z.coerce.number().min(0).optional().nullable(),
});
exports.useSparePartSchema = zod_1.z.object({
    sparePartId: zod_1.z.string().uuid(),
    quantityUsed: zod_1.z.coerce.number().positive(),
    remarks: zod_1.z.string().optional().nullable(),
});
exports.createSparePartSchema = zod_1.z.object({
    partCode: zod_1.z.string().min(2).max(40),
    name: zod_1.z.string().min(2).max(150),
    category: zod_1.z.string().max(80).optional().nullable(),
    unit: zod_1.z.string().max(20).default('PCS'),
    currentStock: zod_1.z.coerce.number().min(0).default(0),
    minStockLevel: zod_1.z.coerce.number().min(0).default(2),
    unitCost: zod_1.z.coerce.number().min(0).default(0),
    supplierName: zod_1.z.string().max(150).optional().nullable(),
    storageLocation: zod_1.z.string().max(100).optional().nullable(),
});
exports.adjustStockSchema = zod_1.z.object({
    delta: zod_1.z.coerce.number().refine((v) => v !== 0, 'Adjustment delta cannot be 0'),
    unitCost: zod_1.z.coerce.number().min(0).optional(),
    reason: zod_1.z.string().min(3),
});
exports.sendNotificationSchema = zod_1.z.object({
    type: zod_1.z.nativeEnum(enums_1.NotificationType).default(enums_1.NotificationType.GENERAL),
    channel: zod_1.z.nativeEnum(enums_1.NotificationChannel).default(enums_1.NotificationChannel.IN_APP),
    recipientUserId: zod_1.z.string().uuid().optional().nullable(),
    recipientFarmerId: zod_1.z.string().uuid().optional().nullable(),
    recipientPhone: zod_1.z.string().max(20).optional().nullable(),
    title: zod_1.z.string().min(1).max(200),
    message: zod_1.z.string().min(1),
});
exports.createSubsidySchema = zod_1.z.object({
    equipmentId: zod_1.z.string().uuid(),
    schemeName: zod_1.z.string().min(3).max(200),
    eligibilityBasis: zod_1.z.string().min(5),
    purchaseCost: zod_1.z.coerce.number().positive(),
    subsidyPercent: zod_1.z.coerce.number().gt(0).max(100).optional(),
    applicationRef: zod_1.z.string().max(120).optional().nullable(),
    applicationDate: zod_1.z.string().optional().nullable(),
    remarks: zod_1.z.string().optional().nullable(),
});
exports.updateSubsidySchema = zod_1.z.object({
    status: zod_1.z.nativeEnum(enums_1.SubsidyStatus).optional(),
    amountReceived: zod_1.z.coerce.number().min(0).optional(),
    applicationRef: zod_1.z.string().max(120).optional().nullable(),
    approvalDate: zod_1.z.string().optional().nullable(),
    remarks: zod_1.z.string().optional().nullable(),
});
exports.updateSettingSchema = zod_1.z.object({
    value: zod_1.z.string(),
    description: zod_1.z.string().optional(),
    category: zod_1.z.string().optional(),
});
//# sourceMappingURL=management.validator.js.map