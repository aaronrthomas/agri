import { z } from 'zod';
import {
  MaintenanceStatus,
  MaintenanceType,
  NotificationChannel,
  NotificationType,
  SubsidyStatus,
} from '../types/enums';

export const createMaintenanceSchema = z.object({
  equipmentId: z.string().uuid(),
  maintenanceType: z.nativeEnum(MaintenanceType).default(MaintenanceType.BREAKDOWN),
  problemDescription: z.string().min(3),
  assignedMechanic: z.string().max(150).optional().nullable(),
  mechanicPhone: z.string().max(20).optional().nullable(),
  meterReadingAtReport: z.coerce.number().min(0).optional().nullable(),
  markOutOfService: z.boolean().default(true),
  laborCost: z.coerce.number().min(0).default(0),
  /** The work is already finished, so the record is saved as completed */
  completed: z.boolean().default(false),
});

export const updateMaintenanceSchema = z.object({
  assignedMechanic: z.string().max(150).optional().nullable(),
  mechanicPhone: z.string().max(20).optional().nullable(),
  status: z.nativeEnum(MaintenanceStatus).optional(),
  laborCost: z.coerce.number().min(0).optional(),
  resolutionNotes: z.string().optional().nullable(),
  nextServiceDueHours: z.coerce.number().min(0).optional().nullable(),
});

export const useSparePartSchema = z.object({
  sparePartId: z.string().uuid(),
  quantityUsed: z.coerce.number().positive(),
  remarks: z.string().optional().nullable(),
});

export const createSparePartSchema = z.object({
  partCode: z.string().min(2).max(40).optional(),
  name: z.string().min(2).max(150),
  category: z.string().max(80).optional().nullable(),
  unit: z.string().max(20).default('PCS'),
  currentStock: z.coerce.number().min(0).default(0),
  minStockLevel: z.coerce.number().min(0).default(2),
  unitCost: z.coerce.number().min(0).default(0),
  supplierName: z.string().max(150).optional().nullable(),
  storageLocation: z.string().max(100).optional().nullable(),
});

export const updateSparePartSchema = z.object({
  name: z.string().min(2).max(150).optional(),
  category: z.string().max(80).optional().nullable(),
  unit: z.string().min(1).max(20).optional(),
  currentStock: z.coerce.number().min(0).optional(),
  minStockLevel: z.coerce.number().min(0).optional(),
  unitCost: z.coerce.number().min(0).optional(),
});

export const usePartOnEquipmentSchema = z.object({
  equipmentId: z.string().uuid(),
  quantityUsed: z.coerce.number().positive(),
  remarks: z.string().max(500).optional().nullable(),
});

export const adjustStockSchema = z.object({
  delta: z.coerce.number().refine((v) => v !== 0, 'Adjustment delta cannot be 0'),
  unitCost: z.coerce.number().min(0).optional(),
  reason: z.string().min(3),
});

export const sendNotificationSchema = z.object({
  type: z.nativeEnum(NotificationType).default(NotificationType.GENERAL),
  channel: z.nativeEnum(NotificationChannel).default(NotificationChannel.IN_APP),
  recipientUserId: z.string().uuid().optional().nullable(),
  recipientFarmerId: z.string().uuid().optional().nullable(),
  recipientPhone: z.string().max(20).optional().nullable(),
  title: z.string().min(1).max(200),
  message: z.string().min(1),
});

export const createSubsidySchema = z.object({
  equipmentId: z.string().uuid(),
  schemeName: z.string().min(3).max(200),
  eligibilityBasis: z.string().min(5),
  purchaseCost: z.coerce.number().positive(),
  subsidyPercent: z.coerce.number().gt(0).max(100).optional(),
  applicationRef: z.string().max(120).optional().nullable(),
  applicationDate: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
});

export const updateSubsidySchema = z.object({
  status: z.nativeEnum(SubsidyStatus).optional(),
  amountReceived: z.coerce.number().min(0).optional(),
  applicationRef: z.string().max(120).optional().nullable(),
  applicationDate: z.string().optional().nullable(),
  approvalDate: z.string().optional().nullable(),
  remarks: z.string().optional().nullable(),
});

export const updateSettingSchema = z.object({
  value: z.string(),
  description: z.string().optional(),
  category: z.string().optional(),
});
