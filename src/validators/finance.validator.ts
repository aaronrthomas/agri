import { z } from 'zod';
import { EquipmentCondition, PaymentMethod } from '../types/enums';

export const checkoutToolSchema = z.object({
  equipmentId: z.string().uuid(),
  farmerId: z.string().uuid(),
  issueDate: z.string().datetime().optional(),
  expectedReturnDate: z.string().datetime(),
  dailyRateOverride: z.coerce.number().min(0).optional(),
  lateFeePerDayOverride: z.coerce.number().min(0).optional(),
  depositAmountOverride: z.coerce.number().min(0).optional(),
  checkoutCondition: z.nativeEnum(EquipmentCondition).default(EquipmentCondition.GOOD),
  checkoutRemarks: z.string().optional().nullable(),
});

export const returnToolSchema = z.object({
  actualReturnDate: z.string().datetime().optional(),
  returnCondition: z.nativeEnum(EquipmentCondition).default(EquipmentCondition.GOOD),
  damageCharge: z.coerce.number().min(0).default(0),
  returnRemarks: z.string().optional().nullable(),
  autoGenerateInvoice: z.boolean().default(true),
});

export const generateJobInvoiceSchema = z.object({
  jobId: z.string().uuid(),
  additionalCharges: z.coerce.number().min(0).default(0),
  discountAmount: z.coerce.number().min(0).default(0),
  taxApplicableOverride: z.boolean().optional(),
  taxRatePercentOverride: z.coerce.number().min(0).max(100).optional(),
  notes: z.string().optional().nullable(),
});

export const recordPaymentSchema = z.object({
  farmerId: z.string().uuid(),
  invoiceId: z.string().uuid().optional().nullable(),
  amountPaid: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentMethod: z.nativeEnum(PaymentMethod),
  transactionRef: z.string().max(120).optional().nullable(),
  paymentDate: z.string().datetime().optional(),
  remarks: z.string().optional().nullable(),
});

export const reversePaymentSchema = z.object({
  reason: z.string().min(5, 'Reversal reason is mandatory for audit trail'),
});
