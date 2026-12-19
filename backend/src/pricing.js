/** Invoice totals in integer paise; quantity is in thousandths of the billing unit. */
export function calculateAmountPaise(ratePaise, quantityThousandths, discountPaise = 0) {
  if (![ratePaise, quantityThousandths, discountPaise].every(Number.isSafeInteger) ||
      ratePaise < 0 || quantityThousandths < 0 || discountPaise < 0) throw new Error('Invalid pricing inputs');
  const raw = Math.round(ratePaise * quantityThousandths / 1000);
  if (!Number.isSafeInteger(raw)) throw new Error('Amount exceeds safe numeric range');
  return Math.max(0, raw - discountPaise);
}
