import { z } from 'zod';
import {
  EmploymentStatus,
  EquipmentCondition,
  EquipmentStatus,
  PaymentMethod,
  WageType,
} from '../types/enums';

export const createEquipmentSchema = z.object({
  equipmentCode: z.string().min(2).max(40).optional(),
  name: z.string().min(2).max(150),
  categoryId: z.string().uuid(),
  registrationNumber: z.string().max(80).optional().nullable(),
  serialNumber: z.string().max(80).optional().nullable(),
  brand: z.string().max(80).optional().nullable(),
  modelName: z.string().max(80).optional().nullable(),
  purchaseDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional().nullable(),
  purchaseCost: z.coerce.number().min(0).optional().nullable(),
  condition: z.nativeEnum(EquipmentCondition).default(EquipmentCondition.GOOD),
  status: z.nativeEnum(EquipmentStatus).default(EquipmentStatus.AVAILABLE),
  currentLocation: z.string().max(150).optional().nullable(),
  currentVillageId: z.string().uuid().optional().nullable(),
  hourMeterReading: z.coerce.number().min(0).default(0),
  serviceIntervalHrs: z.coerce.number().positive().optional().nullable(),
  lastServiceDate: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional().nullable(),
  nextServiceDueHours: z.coerce.number().min(0).optional().nullable(),
  defaultDepositAmt: z.coerce.number().min(0).optional().nullable(),
  notes: z.string().optional().nullable(),
});

export const updateEquipmentSchema = createEquipmentSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const createOperatorSchema = z.object({
  operatorCode: z.string().min(2).max(40).optional(),
  userId: z.string().uuid().optional().nullable(),
  fullName: z.string().min(2).max(150),
  mobileNumber: z.string().min(10).max(15),
  address: z.string().optional().nullable(),
  licenseNumber: z.string().max(60).optional().nullable(),
  employmentStatus: z.nativeEnum(EmploymentStatus).default(EmploymentStatus.ACTIVE),
  wageType: z.nativeEnum(WageType).default(WageType.MONTHLY_SALARY),
  baseSalary: z.coerce.number().min(0).default(0),
  hourlyWage: z.coerce.number().min(0).default(0),
  dailyWage: z.coerce.number().min(0).default(0),
  defaultEquipmentId: z.string().uuid().optional().nullable(),
  isAvailable: z.boolean().default(true),
});

export const updateOperatorSchema = createOperatorSchema.partial();

export const createOperatorPaymentSchema = z.object({
  operatorId: z.string().uuid(),
  periodStart: z.string(),
  periodEnd: z.string(),
  bonusAmount: z.coerce.number().min(0).default(0),
  deductionAmount: z.coerce.number().min(0).default(0),
  paymentMethod: z.nativeEnum(PaymentMethod).default(PaymentMethod.CASH),
  transactionRef: z.string().max(120).optional().nullable(),
  markPaid: z.boolean().default(true),
  remarks: z.string().optional().nullable(),
});
