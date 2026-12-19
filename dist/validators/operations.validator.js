"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createFuelRecordSchema = exports.farmerConfirmationSchema = exports.submitJobSchema = exports.startJobSchema = exports.rescheduleAllocationSchema = exports.allocateBookingSchema = exports.overridePrioritySchema = exports.cancelBookingSchema = exports.updateBookingSchema = exports.createBookingSchema = exports.createRateCardSchema = void 0;
const zod_1 = require("zod");
const enums_1 = require("../types/enums");
exports.createRateCardSchema = zod_1.z.object({
    rentalServiceId: zod_1.z.string().uuid(),
    farmerGroupId: zod_1.z.string().uuid().optional().nullable(),
    billingUnit: zod_1.z.nativeEnum(enums_1.BillingUnit),
    rateAmount: zod_1.z.coerce.number().min(0),
    depositAmount: zod_1.z.coerce.number().min(0).default(0),
    effectiveFrom: zod_1.z.string().optional(),
    effectiveTo: zod_1.z.string().optional().nullable(),
    notes: zod_1.z.string().optional().nullable(),
});
exports.createBookingSchema = zod_1.z.object({
    farmerId: zod_1.z.string().uuid(),
    fieldId: zod_1.z.string().uuid(),
    rentalServiceId: zod_1.z.string().uuid(),
    requestedEquipmentId: zod_1.z.string().uuid().optional().nullable(),
    preferredOperatorId: zod_1.z.string().uuid().optional().nullable(),
    requiredDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
    preferredStartTime: zod_1.z.string().datetime(),
    estimatedDurationMins: zod_1.z.coerce.number().int().min(30).max(1440).default(120),
    cropType: zod_1.z.nativeEnum(enums_1.CropType).optional(),
    season: zod_1.z.nativeEnum(enums_1.SeasonType).optional(),
    agreedRateOverride: zod_1.z.coerce.number().min(0).optional(),
    specialInstructions: zod_1.z.string().optional().nullable(),
});
exports.updateBookingSchema = zod_1.z.object({
    requestedEquipmentId: zod_1.z.string().uuid().optional().nullable(),
    preferredOperatorId: zod_1.z.string().uuid().optional().nullable(),
    requiredDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    preferredStartTime: zod_1.z.string().datetime().optional(),
    estimatedDurationMins: zod_1.z.coerce.number().int().min(30).max(1440).optional(),
    specialInstructions: zod_1.z.string().optional().nullable(),
    status: zod_1.z.nativeEnum(enums_1.BookingStatus).optional(),
});
exports.cancelBookingSchema = zod_1.z.object({
    reason: zod_1.z.string().min(3, 'Cancellation reason is required'),
});
exports.overridePrioritySchema = zod_1.z.object({
    priorityScore: zod_1.z.coerce.number().min(0).max(200),
    reason: zod_1.z.string().min(5, 'Reason for manual priority override is required'),
});
exports.allocateBookingSchema = zod_1.z.object({
    bookingId: zod_1.z.string().uuid(),
    equipmentId: zod_1.z.string().uuid(),
    operatorId: zod_1.z.string().uuid(),
    scheduledStart: zod_1.z.string().datetime(),
    scheduledEnd: zod_1.z.string().datetime(),
    overrideReason: zod_1.z.string().optional().nullable(),
});
exports.rescheduleAllocationSchema = zod_1.z.object({
    equipmentId: zod_1.z.string().uuid().optional(),
    operatorId: zod_1.z.string().uuid().optional(),
    scheduledStart: zod_1.z.string().datetime(),
    scheduledEnd: zod_1.z.string().datetime(),
    reason: zod_1.z.string().min(3, 'Reschedule reason is required'),
});
exports.startJobSchema = zod_1.z.object({
    actualStartTime: zod_1.z.string().datetime().optional(),
    startHourMeter: zod_1.z.coerce.number().min(0),
    operatorRemarks: zod_1.z.string().optional().nullable(),
});
exports.submitJobSchema = zod_1.z.object({
    actualEndTime: zod_1.z.string().datetime().optional(),
    endHourMeter: zod_1.z.coerce.number().min(0),
    completedAreaValue: zod_1.z.coerce.number().min(0).default(0),
    completedAreaUnit: zod_1.z.nativeEnum(enums_1.AreaUnit).default(enums_1.AreaUnit.ACRE),
    downtimeMinutes: zod_1.z.coerce.number().int().min(0).default(0),
    downtimeReason: zod_1.z.string().optional().nullable(),
    operatorRemarks: zod_1.z.string().optional().nullable(),
});
exports.farmerConfirmationSchema = zod_1.z.object({
    status: zod_1.z.nativeEnum(enums_1.ConfirmationStatus),
    disputeReason: zod_1.z.string().optional().nullable(),
    remarks: zod_1.z.string().optional().nullable(),
    recordedMethod: zod_1.z.string().max(40).default('IN_APP'),
    autoGenerateInvoice: zod_1.z.boolean().default(true),
});
exports.createFuelRecordSchema = zod_1.z.object({
    equipmentId: zod_1.z.string().uuid(),
    jobId: zod_1.z.string().uuid().optional().nullable(),
    operatorId: zod_1.z.string().uuid().optional().nullable(),
    refillDate: zod_1.z.string().datetime().optional(),
    quantityLiters: zod_1.z.coerce.number().positive(),
    ratePerLiter: zod_1.z.coerce.number().min(0).optional().nullable(),
    totalCost: zod_1.z.coerce.number().min(0),
    meterReading: zod_1.z.coerce.number().min(0),
    supplierName: zod_1.z.string().max(150).optional().nullable(),
    remarks: zod_1.z.string().optional().nullable(),
});
//# sourceMappingURL=operations.validator.js.map