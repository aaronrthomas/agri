import { BillingUnit } from '../types/enums';
import { roundMoney } from '../utils/response';

export interface JobBillingCalculationInput {
  billingUnit: BillingUnit;
  agreedRate: number;
  startHourMeter: number;
  endHourMeter: number;
  /** Agreed machine stoppage, not charged on hourly jobs */
  downtimeHours?: number;
  completedAreaAcres: number;
  rentalDays?: number;
  additionalCharges?: number;
  discountAmount?: number;
  taxApplicable?: boolean;
  taxRatePercent?: number;
  depositAdjustment?: number;
}

export interface JobBillingCalculationResult {
  totalOperatingHours: number;
  billableQuantity: number;
  unitLabel: string;
  rentalAmount: number;
  additionalCharges: number;
  discountAmount: number;
  taxAmount: number;
  depositAdjustment: number;
  totalAmount: number;
}

export function calculateJobBilling(input: JobBillingCalculationInput): JobBillingCalculationResult {
  const totalOperatingHours = roundMoney(Math.max(0, input.endHourMeter - input.startHourMeter));

  let billableQuantity = 0;
  let unitLabel = 'UNIT';

  if (input.billingUnit === BillingUnit.HOUR) {
    billableQuantity = roundMoney(Math.max(0, totalOperatingHours - (input.downtimeHours ?? 0)));
    unitLabel = 'HOUR';
  } else if (input.billingUnit === BillingUnit.ACRE) {
    billableQuantity = roundMoney(Math.max(0, input.completedAreaAcres));
    unitLabel = 'ACRE';
  } else {
    billableQuantity = Math.max(1, input.rentalDays ?? 1);
    unitLabel = 'DAY';
  }

  const rentalAmount = roundMoney(billableQuantity * input.agreedRate);
  const additionalCharges = roundMoney(Math.max(0, input.additionalCharges ?? 0));
  const discountAmount = roundMoney(Math.max(0, input.discountAmount ?? 0));
  const taxableSubtotal = Math.max(0, rentalAmount + additionalCharges - discountAmount);

  const taxApplicable = Boolean(input.taxApplicable);
  const taxRatePercent = taxApplicable ? Math.max(0, input.taxRatePercent ?? 0) : 0;
  const taxAmount = taxApplicable ? roundMoney((taxableSubtotal * taxRatePercent) / 100) : 0;

  const depositAdjustment = roundMoney(Math.max(0, input.depositAdjustment ?? 0));
  const totalAmount = roundMoney(Math.max(0, taxableSubtotal + taxAmount - depositAdjustment));

  return {
    totalOperatingHours,
    billableQuantity,
    unitLabel,
    rentalAmount,
    additionalCharges,
    discountAmount,
    taxAmount,
    depositAdjustment,
    totalAmount,
  };
}

export interface ToolReturnCalculationInput {
  dailyRate: number;
  lateFeePerDay: number;
  depositAmount: number;
  issueDate: Date;
  expectedReturnDate: Date;
  actualReturnDate: Date;
  damageCharge: number;
}

export interface ToolReturnCalculationResult {
  rentalDays: number;
  lateDays: number;
  baseRentalCharge: number;
  lateFeeAmount: number;
  damageCharge: number;
  totalCharges: number;
  depositDeducted: number;
  refundableBalance: number;
  additionalDue: number;
}

export function calculateToolReturnCharges(input: ToolReturnCalculationInput): ToolReturnCalculationResult {
  const msPerDay = 1000 * 60 * 60 * 24;
  const rentalDays = Math.max(
    1,
    Math.ceil((input.actualReturnDate.getTime() - input.issueDate.getTime()) / msPerDay),
  );
  const lateMs = input.actualReturnDate.getTime() - input.expectedReturnDate.getTime();
  const lateDays = lateMs > 0 ? Math.ceil(lateMs / msPerDay) : 0;

  const baseRentalCharge = roundMoney(rentalDays * input.dailyRate);
  const lateFeeAmount = roundMoney(lateDays * input.lateFeePerDay);
  const damageCharge = roundMoney(Math.max(0, input.damageCharge));
  const totalCharges = roundMoney(baseRentalCharge + lateFeeAmount + damageCharge);

  const depositDeducted = roundMoney(Math.min(input.depositAmount, totalCharges));
  const refundableBalance = roundMoney(Math.max(0, input.depositAmount - totalCharges));
  const additionalDue = roundMoney(Math.max(0, totalCharges - input.depositAmount));

  return {
    rentalDays,
    lateDays,
    baseRentalCharge,
    lateFeeAmount,
    damageCharge,
    totalCharges,
    depositDeducted,
    refundableBalance,
    additionalDue,
  };
}
