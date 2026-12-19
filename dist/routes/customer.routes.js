"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const zod_1 = require("zod");
const db_1 = require("../config/db");
const rateLimit_middleware_1 = require("../middleware/rateLimit.middleware");
const validate_middleware_1 = require("../middleware/validate.middleware");
const booking_service_1 = require("../services/booking.service");
const codeGenerator_1 = require("../utils/codeGenerator");
const date_1 = require("../utils/date");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const enums_1 = require("../types/enums");
const router = (0, express_1.Router)();
const lookupSchema = zod_1.z.object({
    mobileNumber: zod_1.z.string().trim().min(10, 'Enter a valid 10-digit mobile number').max(20),
});
const registerCustomerSchema = zod_1.z.object({
    fullName: zod_1.z.string().trim().min(2).max(150),
    mobileNumber: zod_1.z.string().trim().min(10).max(20),
    villageId: zod_1.z.string().uuid(),
    preferredLanguage: zod_1.z.nativeEnum(enums_1.Language).default(enums_1.Language.HI),
    fieldName: zod_1.z.string().trim().min(1).max(150).optional(),
    areaValue: zod_1.z.coerce.number().positive().optional(),
    areaUnit: zod_1.z.nativeEnum(enums_1.AreaUnit).default(enums_1.AreaUnit.ACRE),
    cropType: zod_1.z.nativeEnum(enums_1.CropType).default(enums_1.CropType.WHEAT),
});
const createCustomerBookingSchema = zod_1.z.object({
    farmerId: zod_1.z.string().uuid(),
    fieldId: zod_1.z.string().uuid(),
    rentalServiceId: zod_1.z.string().uuid(),
    requestedEquipmentId: zod_1.z.string().uuid().optional().nullable(),
    requiredDate: zod_1.z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format'),
    preferredStartTime: zod_1.z.string().min(4).max(40),
    estimatedDurationMins: zod_1.z.coerce.number().int().min(30).max(1440).default(120),
    cropType: zod_1.z.nativeEnum(enums_1.CropType).default(enums_1.CropType.WHEAT),
    season: zod_1.z.nativeEnum(enums_1.SeasonType).default(enums_1.SeasonType.RABI),
    specialInstructions: zod_1.z.string().max(500).optional().nullable(),
});
// Public catalog: services, rates, equipment summary, and villages
router.get('/catalog', (0, date_1.asyncHandler)(async (_req, res) => {
    const [servicesRes, equipmentRes, villagesRes] = await Promise.all([
        (0, db_1.query)(`SELECT rs.id, rs.code, rs.name, rs.description, rs.billing_unit AS "billingUnit",
                COALESCE(
                  (SELECT rc.rate_amount FROM rate_cards rc
                   WHERE rc.rental_service_id = rs.id AND rc.farmer_group_id IS NULL AND rc.is_active = true
                   ORDER BY rc.effective_from DESC LIMIT 1),
                  0
                ) AS "rateAmount",
                COALESCE(
                  (SELECT rc.deposit_amount FROM rate_cards rc
                   WHERE rc.rental_service_id = rs.id AND rc.farmer_group_id IS NULL AND rc.is_active = true
                   ORDER BY rc.effective_from DESC LIMIT 1),
                  0
                ) AS "depositAmount"
         FROM rental_services rs
         WHERE rs.is_active = true
         ORDER BY rs.name ASC`),
        (0, db_1.query)(`SELECT e.id, e.equipment_code AS "equipmentCode", e.name, e.brand, e.model_name AS "modelName",
                e.status, c.name AS "categoryName", c.code AS "categoryCode", c.is_small_tool AS "isSmallTool"
         FROM equipment e
         JOIN equipment_categories c ON c.id = e.category_id
         WHERE e.is_active = true AND e.status <> 'OUT_OF_SERVICE'
         ORDER BY c.name ASC, e.name ASC`),
        (0, db_1.query)(`SELECT id, name, district, state, bigha_to_acre_factor AS "bighaToAcreFactor"
         FROM villages
         WHERE is_active = true
         ORDER BY name ASC`),
    ]);
    return (0, response_1.sendSuccess)(res, {
        services: servicesRes.rows,
        equipment: equipmentRes.rows,
        villages: villagesRes.rows,
    });
}));
// Lookup customer (farmer) portal view by mobile number
router.post('/lookup', rateLimit_middleware_1.authRateLimiter, (0, validate_middleware_1.validate)({ body: lookupSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const mobile = req.body.mobileNumber.replace(/\s+/g, '');
    const farmer = await (0, db_1.queryOne)(`SELECT f.id, f.farmer_code AS "farmerCode", f.full_name AS "fullName",
              f.mobile_number AS "mobileNumber", f.preferred_language AS "preferredLanguage",
              f.outstanding_balance AS "outstandingBalance", f.status,
              v.id AS "villageId", v.name AS "villageName", v.district
       FROM farmers f
       JOIN villages v ON v.id = f.village_id
       WHERE f.mobile_number = $1 OR RIGHT(REGEXP_REPLACE(f.mobile_number, '\\D', '', 'g'), 10) = RIGHT(REGEXP_REPLACE($1, '\\D', '', 'g'), 10)
       LIMIT 1`, [mobile]);
    if (!farmer) {
        throw new errors_1.NotFoundError('No farmer account found with this mobile number. Register below to get started.');
    }
    const [fieldsRes, bookingsRes, invoicesRes] = await Promise.all([
        (0, db_1.query)(`SELECT id, field_code AS "fieldCode", name, area_acres AS "areaAcres",
                crop_type AS "cropType", village_id AS "villageId"
         FROM fields
         WHERE farmer_id = $1
         ORDER BY created_at DESC`, [farmer.id]),
        (0, db_1.query)(`SELECT b.id, b.booking_code AS "bookingCode", b.required_date AS "requiredDate",
                b.preferred_start_time AS "preferredStartTime", b.preferred_end_time AS "preferredEndTime",
                b.field_area_acres AS "fieldAreaAcres", b.crop_type AS "cropType",
                b.billing_unit AS "billingUnit", b.agreed_rate AS "agreedRate", b.status,
                b.special_instructions AS "specialInstructions",
                fld.name AS "fieldName", rs.name AS "serviceName",
                eq.name AS "equipmentName"
         FROM bookings b
         JOIN fields fld ON fld.id = b.field_id
         JOIN rental_services rs ON rs.id = b.rental_service_id
         LEFT JOIN equipment eq ON eq.id = b.requested_equipment_id
         WHERE b.farmer_id = $1
         ORDER BY b.created_at DESC
         LIMIT 50`, [farmer.id]),
        (0, db_1.query)(`SELECT id, invoice_number AS "invoiceNumber", invoice_date AS "invoiceDate",
                due_date AS "dueDate", source_type AS "sourceType", status,
                total_amount AS "totalAmount", amount_paid AS "amountPaid",
                outstanding_balance AS "outstandingBalance"
         FROM invoices
         WHERE farmer_id = $1
         ORDER BY invoice_date DESC
         LIMIT 50`, [farmer.id]),
    ]);
    return (0, response_1.sendSuccess)(res, {
        farmer,
        fields: fieldsRes.rows,
        bookings: bookingsRes.rows,
        invoices: invoicesRes.rows,
    });
}));
// Self-registration for a new farmer (+ optional first field)
router.post('/register', rateLimit_middleware_1.authRateLimiter, (0, validate_middleware_1.validate)({ body: registerCustomerSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const data = req.body;
    const village = await (0, db_1.queryOne)('SELECT * FROM villages WHERE id = $1 AND is_active = true', [
        data.villageId,
    ]);
    if (!village)
        throw new errors_1.NotFoundError('Selected village not found');
    const existing = await (0, db_1.queryOne)(`SELECT id FROM farmers
       WHERE RIGHT(REGEXP_REPLACE(mobile_number, '\\D', '', 'g'), 10) = RIGHT(REGEXP_REPLACE($1, '\\D', '', 'g'), 10)
       LIMIT 1`, [data.mobileNumber]);
    if (existing) {
        throw new errors_1.ConflictError('A farmer account with this mobile number already exists. Use lookup instead.');
    }
    const result = await (0, db_1.withTransaction)(async (client) => {
        const farmerCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'FRM');
        const farmer = await (0, db_1.queryOne)(`INSERT INTO farmers (farmer_code, full_name, mobile_number, village_id, preferred_language, status)
         VALUES ($1, $2, $3, $4, $5, 'ACTIVE')
         RETURNING id, farmer_code AS "farmerCode", full_name AS "fullName",
                   mobile_number AS "mobileNumber", preferred_language AS "preferredLanguage",
                   outstanding_balance AS "outstandingBalance", status, village_id AS "villageId"`, [farmerCode, data.fullName, data.mobileNumber, data.villageId, data.preferredLanguage], client);
        let field = null;
        if (data.fieldName && data.areaValue) {
            const factor = (0, response_1.toNum)(village.bigha_to_acre_factor, 0.62);
            const areaAcres = data.areaUnit === enums_1.AreaUnit.BIGHA ? Math.round(data.areaValue * factor * 10000) / 10000 : data.areaValue;
            const fieldCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'FLD');
            field = await (0, db_1.queryOne)(`INSERT INTO fields (field_code, farmer_id, village_id, name, area_acres, original_input_value, original_input_unit, conversion_factor_used, crop_type)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING id, field_code AS "fieldCode", name, area_acres AS "areaAcres", crop_type AS "cropType", village_id AS "villageId"`, [
                fieldCode,
                farmer.id,
                data.villageId,
                data.fieldName,
                areaAcres,
                data.areaValue,
                data.areaUnit,
                data.areaUnit === enums_1.AreaUnit.BIGHA ? factor : null,
                data.cropType,
            ], client);
        }
        return {
            farmer: { ...farmer, villageName: village.name, district: village.district },
            fields: field ? [field] : [],
        };
    });
    return (0, response_1.sendCreated)(res, result, 'Farmer account registered successfully');
}));
// Submit a booking request from the customer portal
router.post('/bookings', rateLimit_middleware_1.authRateLimiter, (0, validate_middleware_1.validate)({ body: createCustomerBookingSchema }), (0, date_1.asyncHandler)(async (req, res) => {
    const data = req.body;
    const [farmer, field, service] = await Promise.all([
        (0, db_1.queryOne)('SELECT * FROM farmers WHERE id = $1', [data.farmerId]),
        (0, db_1.queryOne)('SELECT * FROM fields WHERE id = $1', [data.fieldId]),
        (0, db_1.queryOne)('SELECT * FROM rental_services WHERE id = $1 AND is_active = true', [
            data.rentalServiceId,
        ]),
    ]);
    if (!farmer)
        throw new errors_1.NotFoundError('Farmer not found');
    if (!field)
        throw new errors_1.NotFoundError('Field not found');
    if (field.farmer_id !== farmer.id) {
        throw new errors_1.BadRequestError('Selected field does not belong to this farmer');
    }
    if (!service)
        throw new errors_1.NotFoundError('Rental service not found or inactive');
    const resolved = await booking_service_1.bookingService.resolveRate(service.id, farmer.farmer_group_id);
    const startDate = data.preferredStartTime.includes('T')
        ? new Date(data.preferredStartTime)
        : new Date(`${data.requiredDate}T${data.preferredStartTime}:00`);
    if (Number.isNaN(startDate.getTime())) {
        throw new errors_1.BadRequestError('Invalid preferred start time');
    }
    const endDate = new Date(startDate.getTime() + data.estimatedDurationMins * 60000);
    const booking = await (0, db_1.withTransaction)(async (client) => {
        const bookingCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'BKG');
        return (0, db_1.queryOne)(`INSERT INTO bookings (
           booking_code, farmer_id, field_id, village_id, rental_service_id,
           requested_equipment_id, required_date, preferred_start_time,
           estimated_duration_mins, preferred_end_time, field_area_acres,
           crop_type, season, billing_unit, agreed_rate, rate_source,
           status, priority_score, special_instructions
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,'PENDING',0,$17)
         RETURNING id, booking_code AS "bookingCode", required_date AS "requiredDate",
                   preferred_start_time AS "preferredStartTime", preferred_end_time AS "preferredEndTime",
                   field_area_acres AS "fieldAreaAcres", crop_type AS "cropType",
                   billing_unit AS "billingUnit", agreed_rate AS "agreedRate", status`, [
            bookingCode,
            farmer.id,
            field.id,
            field.village_id,
            service.id,
            data.requestedEquipmentId ?? null,
            data.requiredDate,
            startDate,
            data.estimatedDurationMins,
            endDate,
            field.area_acres,
            data.cropType,
            data.season,
            resolved.billingUnit,
            resolved.rate,
            resolved.source,
            data.specialInstructions ?? null,
        ], client);
    });
    return (0, response_1.sendCreated)(res, booking, 'Booking request submitted. Our team will confirm shortly.');
}));
exports.default = router;
//# sourceMappingURL=customer.routes.js.map