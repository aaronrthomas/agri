import { z } from 'zod';
import { AreaUnit, CropType, FarmerStatus, Language } from '../types/enums';

export const createVillageSchema = z.object({
  name: z.string().min(2).max(120),
  district: z.string().min(2).max(120),
  state: z.string().min(2).max(100).default('Madhya Pradesh'),
  pinCode: z.string().max(10).optional().nullable(),
  bighaToAcreFactor: z.coerce.number().positive('Conversion factor must be greater than 0'),
  defaultTravelMins: z.coerce.number().int().min(0).default(20),
});

export const updateVillageSchema = createVillageSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const upsertTravelTimeSchema = z.object({
  fromVillageId: z.string().uuid(),
  toVillageId: z.string().uuid(),
  estimatedMinutes: z.coerce.number().int().min(0),
  distanceKm: z.coerce.number().min(0).optional().nullable(),
  symmetric: z.boolean().default(true),
});

export const createFarmerGroupSchema = z.object({
  code: z.string().min(2).max(40),
  name: z.string().min(2).max(150),
  description: z.string().optional().nullable(),
  contactPerson: z.string().max(120).optional().nullable(),
  contactMobile: z.string().max(20).optional().nullable(),
  priorityWeight: z.coerce.number().int().min(-50).max(100).default(0),
});

export const createFarmerSchema = z.object({
  fullName: z.string().min(2).max(150),
  mobileNumber: z.string().min(10).max(15),
  villageId: z.string().uuid(),
  address: z.string().optional().nullable(),
  farmerGroupId: z.string().uuid().optional().nullable(),
  preferredLanguage: z.nativeEnum(Language).default(Language.HI),
  notes: z.string().optional().nullable(),
});

export const updateFarmerSchema = createFarmerSchema.partial().extend({
  status: z.nativeEnum(FarmerStatus).optional(),
});

export const createFieldSchema = z.object({
  farmerId: z.string().uuid(),
  villageId: z.string().uuid(),
  name: z.string().min(1).max(150),
  areaValue: z.coerce.number().positive('Area must be greater than 0'),
  areaUnit: z.nativeEnum(AreaUnit).default(AreaUnit.ACRE),
  customBighaToAcreFactor: z.coerce.number().positive().optional(),
  cropType: z.nativeEnum(CropType).default(CropType.OTHERS),
  locationNotes: z.string().optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
});

export const updateFieldSchema = z.object({
  villageId: z.string().uuid().optional(),
  name: z.string().min(1).max(150).optional(),
  areaValue: z.coerce.number().positive().optional(),
  areaUnit: z.nativeEnum(AreaUnit).optional(),
  customBighaToAcreFactor: z.coerce.number().positive().optional(),
  cropType: z.nativeEnum(CropType).optional(),
  locationNotes: z.string().optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
});
