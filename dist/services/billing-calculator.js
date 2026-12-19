"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.calculateJobBilling = calculateJobBilling;
exports.calculateToolReturnCharges = calculateToolReturnCharges;
const enums_1 = require("../types/enums");
const response_1 = require("../utils/response");
function calculateJobBilling(input) {
    const totalOperatingHours = (0, response_1.roundMoney)(Math.max(0, input.endHourMeter - input.startHourMeter));
    let billableQuantity = 0;
    let unitLabel = 'UNIT';
    if (input.billingUnit === enums_1.BillingUnit.HOUR) {
        billableQuantity = totalOperatingHours;
        unitLabel = 'HOUR';
    }
    else if (input.billingUnit === enums_1.BillingUnit.ACRE) {
        billableQuantity = (0, response_1.roundMoney)(Math.max(0, input.completedAreaAcres));
        unitLabel = 'ACRE';
    }
    else {
        billableQuantity = Math.max(1, input.rentalDays ?? 1);
        unitLabel = 'DAY';
    }
    const rentalAmount = (0, response_1.roundMoney)(billableQuantity * input.agreedRate);
    const additionalCharges = (0, response_1.roundMoney)(Math.max(0, input.additionalCharges ?? 0));
    const discountAmount = (0, response_1.roundMoney)(Math.max(0, input.discountAmount ?? 0));
    const taxableSubtotal = Math.max(0, rentalAmount + additionalCharges - discountAmount);
    const taxApplicable = Boolean(input.taxApplicable);
    const taxRatePercent = taxApplicable ? Math.max(0, input.taxRatePercent ?? 0) : 0;
    const taxAmount = taxApplicable ? (0, response_1.roundMoney)((taxableSubtotal * taxRatePercent) / 100) : 0;
    const depositAdjustment = (0, response_1.roundMoney)(Math.max(0, input.depositAdjustment ?? 0));
    const totalAmount = (0, response_1.roundMoney)(Math.max(0, taxableSubtotal + taxAmount - depositAdjustment));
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
function calculateToolReturnCharges(input) {
    const msPerDay = 1000 * 60 * 60 * 24;
    const rentalDays = Math.max(1, Math.ceil((input.actualReturnDate.getTime() - input.issueDate.getTime()) / msPerDay));
    const lateMs = input.actualReturnDate.getTime() - input.expectedReturnDate.getTime();
    const lateDays = lateMs > 0 ? Math.ceil(lateMs / msPerDay) : 0;
    const baseRentalCharge = (0, response_1.roundMoney)(rentalDays * input.dailyRate);
    const lateFeeAmount = (0, response_1.roundMoney)(lateDays * input.lateFeePerDay);
    const damageCharge = (0, response_1.roundMoney)(Math.max(0, input.damageCharge));
    const totalCharges = (0, response_1.roundMoney)(baseRentalCharge + lateFeeAmount + damageCharge);
    const depositDeducted = (0, response_1.roundMoney)(Math.min(input.depositAmount, totalCharges));
    const refundableBalance = (0, response_1.roundMoney)(Math.max(0, input.depositAmount - totalCharges));
    const additionalDue = (0, response_1.roundMoney)(Math.max(0, totalCharges - input.depositAmount));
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
//# sourceMappingURL=billing-calculator.js.map