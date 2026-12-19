import { AreaUnit } from '../types/enums';
import { BadRequestError } from './errors';

export interface AreaConversionResult {
  areaAcres: number;
  originalInputValue: number;
  originalInputUnit: AreaUnit;
  conversionFactorUsed: number | null;
}

/**
 * Permanently normalizes field measurements into acres.
 * When unit is BIGHA, requires a positive village/district-specific conversion factor
 * (1 Bigha = factor Acres). Never assumes a universal bigha size.
 */
export function convertAreaToAcres(
  value: number,
  unit: AreaUnit,
  bighaToAcreFactor?: number | null,
): AreaConversionResult {
  if (!Number.isFinite(value) || value <= 0) {
    throw new BadRequestError('Field area must be a positive number');
  }

  if (unit === AreaUnit.ACRE) {
    return {
      areaAcres: Math.round((value + Number.EPSILON) * 10000) / 10000,
      originalInputValue: value,
      originalInputUnit: AreaUnit.ACRE,
      conversionFactorUsed: null,
    };
  }

  if (!bighaToAcreFactor || !Number.isFinite(bighaToAcreFactor) || bighaToAcreFactor <= 0) {
    throw new BadRequestError(
      'Village/district-specific bigha-to-acre conversion factor is required to convert bigha to acres',
    );
  }

  const acres = value * bighaToAcreFactor;
  return {
    areaAcres: Math.round((acres + Number.EPSILON) * 10000) / 10000,
    originalInputValue: value,
    originalInputUnit: AreaUnit.BIGHA,
    conversionFactorUsed: bighaToAcreFactor,
  };
}
