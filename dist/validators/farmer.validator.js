"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateFieldSchema = exports.createFieldSchema = exports.updateFarmerSchema = exports.createFarmerSchema = exports.createFarmerGroupSchema = exports.upsertTravelTimeSchema = exports.updateVillageSchema = exports.createVillageSchema = void 0;
const zod_1 = require("zod");
const enums_1 = require("../types/enums");
exports.createVillageSchema = zod_1.z.object({
    name: zod_1.z.string().min(2).max(120),
    district: zod_1.z.string().min(2).max(120),
    state: zod_1.z.string().min(2).max(100).default('Madhya Pradesh'),
    pinCode: zod_1.z.string().max(10).optional().nullable(),
    bighaToAcreFactor: zod_1.z.coerce.number().positive('Conversion factor must be greater than 0'),
    defaultTravelMins: zod_1.z.coerce.number().int().min(0).default(20),
});
exports.updateVillageSchema = exports.createVillageSchema.partial().extend({
    isActive: zod_1.z.boolean().optional(),
});
exports.upsertTravelTimeSchema = zod_1.z.object({
    fromVillageId: zod_1.z.string().uuid(),
    toVillageId: zod_1.z.string().uuid(),
    estimatedMinutes: zod_1.z.coerce.number().int().min(0),
    distanceKm: zod_1.z.coerce.number().min(0).optional().nullable(),
    symmetric: zod_1.z.boolean().default(true),
});
exports.createFarmerGroupSchema = zod_1.z.object({
    code: zod_1.z.string().min(2).max(40),
    name: zod_1.z.string().min(2).max(150),
    description: zod_1.z.string().optional().nullable(),
    contactPerson: zod_1.z.string().max(120).optional().nullable(),
    contactMobile: zod_1.z.string().max(20).optional().nullable(),
    priorityWeight: zod_1.z.coerce.number().int().min(-50).max(100).default(0),
});
exports.createFarmerSchema = zod_1.z.object({
    fullName: zod_1.z.string().min(2).max(150),
    mobileNumber: zod_1.z.string().min(10).max(15),
    villageId: zod_1.z.string().uuid(),
    address: zod_1.z.string().optional().nullable(),
    farmerGroupId: zod_1.z.string().uuid().optional().nullable(),
    preferredLanguage: zod_1.z.nativeEnum(enums_1.Language).default(enums_1.Language.HI),
    notes: zod_1.z.string().optional().nullable(),
});
exports.updateFarmerSchema = exports.createFarmerSchema.partial().extend({
    status: zod_1.z.nativeEnum(enums_1.FarmerStatus).optional(),
});
exports.createFieldSchema = zod_1.z.object({
    farmerId: zod_1.z.string().uuid(),
    villageId: zod_1.z.string().uuid(),
    name: zod_1.z.string().min(1).max(150),
    areaValue: zod_1.z.coerce.number().positive('Area must be greater than 0'),
    areaUnit: zod_1.z.nativeEnum(enums_1.AreaUnit).default(enums_1.AreaUnit.ACRE),
    customBighaToAcreFactor: zod_1.z.coerce.number().positive().optional(),
    cropType: zod_1.z.nativeEnum(enums_1.CropType).default(enums_1.CropType.OTHERS),
    locationNotes: zod_1.z.string().optional().nullable(),
    latitude: zod_1.z.coerce.number().min(-90).max(90).optional().nullable(),
    longitude: zod_1.z.coerce.number().min(-180).max(180).optional().nullable(),
});
exports.updateFieldSchema = zod_1.z.object({
    villageId: zod_1.z.string().uuid().optional(),
    name: zod_1.z.string().min(1).max(150).optional(),
    areaValue: zod_1.z.coerce.number().positive().optional(),
    areaUnit: zod_1.z.nativeEnum(enums_1.AreaUnit).optional(),
    customBighaToAcreFactor: zod_1.z.coerce.number().positive().optional(),
    cropType: zod_1.z.nativeEnum(enums_1.CropType).optional(),
    locationNotes: zod_1.z.string().optional().nullable(),
    latitude: zod_1.z.coerce.number().min(-90).max(90).optional().nullable(),
    longitude: zod_1.z.coerce.number().min(-180).max(180).optional().nullable(),
});
//# sourceMappingURL=farmer.validator.js.map