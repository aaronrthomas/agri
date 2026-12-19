"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.convertAreaToAcres = convertAreaToAcres;
const enums_1 = require("../types/enums");
const errors_1 = require("./errors");
/**
 * Permanently normalizes field measurements into acres.
 * When unit is BIGHA, requires a positive village/district-specific conversion factor
 * (1 Bigha = factor Acres). Never assumes a universal bigha size.
 */
function convertAreaToAcres(value, unit, bighaToAcreFactor) {
    if (!Number.isFinite(value) || value <= 0) {
        throw new errors_1.BadRequestError('Field area must be a positive number');
    }
    if (unit === enums_1.AreaUnit.ACRE) {
        return {
            areaAcres: Math.round((value + Number.EPSILON) * 10000) / 10000,
            originalInputValue: value,
            originalInputUnit: enums_1.AreaUnit.ACRE,
            conversionFactorUsed: null,
        };
    }
    if (!bighaToAcreFactor || !Number.isFinite(bighaToAcreFactor) || bighaToAcreFactor <= 0) {
        throw new errors_1.BadRequestError('Village/district-specific bigha-to-acre conversion factor is required to convert bigha to acres');
    }
    const acres = value * bighaToAcreFactor;
    return {
        areaAcres: Math.round((acres + Number.EPSILON) * 10000) / 10000,
        originalInputValue: value,
        originalInputUnit: enums_1.AreaUnit.BIGHA,
        conversionFactorUsed: bighaToAcreFactor,
    };
}
//# sourceMappingURL=area.js.map