"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.jobService = void 0;
const db_1 = require("../config/db");
const enums_1 = require("../types/enums");
const area_1 = require("../utils/area");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const audit_service_1 = require("./audit.service");
const operator_service_1 = require("./operator.service");
const notification_service_1 = require("./notification.service");
const settings_service_1 = require("./settings.service");
exports.jobService = {
    async listJobs(params, user) {
        const conds = [];
        const values = [];
        if (typeof params.status === 'string') {
            values.push(params.status);
            conds.push(`j.status = $${values.length}`);
        }
        if (user.role === enums_1.RoleName.OPERATOR) {
            values.push(user.operatorId ?? '00000000-0000-0000-0000-000000000000');
            conds.push(`j.operator_id = $${values.length}`);
        }
        else if (typeof params.operatorId === 'string') {
            values.push(params.operatorId);
            conds.push(`j.operator_id = $${values.length}`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await (0, db_1.query)(`SELECT j.*, b.booking_code AS "bookingCode", b.billing_unit AS "billingUnit", b.agreed_rate AS "agreedRate",
              f.full_name AS "farmerName", f.mobile_number AS "farmerMobile",
              fld.name AS "fieldName", fld.area_acres AS "fieldAreaAcres", fld.crop_type AS "cropType",
              v.name AS "villageName", rs.name AS "serviceName",
              e.equipment_code AS "equipmentCode", e.name AS "equipmentName",
              o.operator_code AS "operatorCode", o.full_name AS "operatorName",
              jm.start_hour_meter AS "startHourMeter", jm.end_hour_meter AS "endHourMeter",
              jm.total_operating_hours AS "totalOperatingHours", jm.completed_area_acres AS "completedAreaAcres",
              fc.status AS "confirmationStatus"
       FROM jobs j
       JOIN bookings b ON b.id = j.booking_id
       JOIN farmers f ON f.id = b.farmer_id
       JOIN fields fld ON fld.id = b.field_id
       JOIN villages v ON v.id = b.village_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       JOIN equipment e ON e.id = j.equipment_id
       JOIN operators o ON o.id = j.operator_id
       LEFT JOIN job_measurements jm ON jm.job_id = j.id
       LEFT JOIN farmer_confirmations fc ON fc.job_id = j.id
       ${where}
       ORDER BY j.created_at DESC`, values);
        return res.rows;
    },
    async getJobById(id, user) {
        const job = await (0, db_1.queryOne)('SELECT * FROM jobs WHERE id = $1', [id]);
        if (!job)
            throw new errors_1.NotFoundError('Job not found');
        if (user.role === enums_1.RoleName.OPERATOR && user.operatorId && job.operator_id !== user.operatorId) {
            throw new errors_1.ForbiddenError('Operators can only access their own assigned jobs');
        }
        const [measurement, photos, confirmation, fuelRecords, invoices] = await Promise.all([
            (0, db_1.queryOne)('SELECT * FROM job_measurements WHERE job_id = $1', [id]),
            (0, db_1.query)('SELECT * FROM job_photos WHERE job_id = $1 ORDER BY uploaded_at DESC', [id]),
            (0, db_1.queryOne)('SELECT * FROM farmer_confirmations WHERE job_id = $1', [id]),
            (0, db_1.query)('SELECT * FROM fuel_records WHERE job_id = $1', [id]),
            (0, db_1.query)('SELECT * FROM invoices WHERE job_id = $1', [id]),
        ]);
        return { ...job, measurement, photos: photos.rows, confirmation, fuelRecords: fuelRecords.rows, invoices: invoices.rows };
    },
    async startJob(jobId, data, user) {
        const job = await (0, db_1.queryOne)('SELECT * FROM jobs WHERE id = $1', [jobId]);
        if (!job)
            throw new errors_1.NotFoundError('Job not found');
        if (user.role === enums_1.RoleName.OPERATOR && user.operatorId && job.operator_id !== user.operatorId) {
            throw new errors_1.ForbiddenError('You are not assigned to this job');
        }
        if (job.status !== enums_1.JobStatus.ASSIGNED)
            throw new errors_1.BadRequestError(`Job cannot be started from status ${job.status}`);
        const startTime = data.actualStartTime ? new Date(data.actualStartTime) : new Date();
        const updated = await (0, db_1.withTransaction)(async (client) => {
            await (0, db_1.query)(`INSERT INTO job_measurements (job_id, start_hour_meter)
         VALUES ($1, $2) ON CONFLICT (job_id) DO UPDATE SET start_hour_meter = EXCLUDED.start_hour_meter, updated_at = NOW()`, [jobId, data.startHourMeter], client);
            await (0, db_1.query)(`UPDATE equipment SET status = 'IN_USE', updated_at = NOW() WHERE id = $1`, [job.equipment_id], client);
            await (0, db_1.query)(`UPDATE bookings SET status = 'IN_PROGRESS', updated_at = NOW() WHERE id = $1`, [job.booking_id], client);
            return (0, db_1.queryOne)(`UPDATE jobs SET status = 'IN_PROGRESS', actual_start_time = $1, operator_remarks = COALESCE($2, operator_remarks), updated_at = NOW()
         WHERE id = $3 RETURNING *`, [startTime, data.operatorRemarks ?? null, jobId], client);
        });
        await audit_service_1.auditService.log({ userId: user.id, action: 'START_JOB', entityType: 'JOB', entityId: jobId, newValues: { startHourMeter: data.startHourMeter } });
        return updated;
    },
    async submitJob(jobId, data, user) {
        const job = await (0, db_1.queryOne)(`SELECT j.*, b.billing_unit, b.field_area_acres, b.village_id, b.farmer_id,
              v.bigha_to_acre_factor, f.mobile_number AS farmer_mobile, f.preferred_language AS farmer_lang,
              e.hour_meter_reading, e.equipment_code, e.name AS equipment_name, e.status AS eq_status,
              e.next_service_due_hours, o.wage_type, o.hourly_wage, o.daily_wage,
              jm.start_hour_meter
       FROM jobs j
       JOIN bookings b ON b.id = j.booking_id
       JOIN villages v ON v.id = b.village_id
       JOIN farmers f ON f.id = b.farmer_id
       JOIN equipment e ON e.id = j.equipment_id
       JOIN operators o ON o.id = j.operator_id
       LEFT JOIN job_measurements jm ON jm.job_id = j.id
       WHERE j.id = $1`, [jobId]);
        if (!job)
            throw new errors_1.NotFoundError('Job not found');
        if (user.role === enums_1.RoleName.OPERATOR && user.operatorId && job.operator_id !== user.operatorId) {
            throw new errors_1.ForbiddenError('You are not assigned to this job');
        }
        if (job.status !== enums_1.JobStatus.IN_PROGRESS)
            throw new errors_1.BadRequestError(`Job must be IN_PROGRESS before submission (current: ${job.status})`);
        if (job.start_hour_meter === null)
            throw new errors_1.BadRequestError('Starting hour meter reading is missing');
        const startMeter = (0, response_1.toNum)(job.start_hour_meter);
        if (data.endHourMeter < startMeter) {
            throw new errors_1.BadRequestError(`Ending hour meter (${data.endHourMeter}) cannot be less than starting meter (${startMeter})`);
        }
        const totalHours = (0, response_1.roundMoney)(data.endHourMeter - startMeter);
        const billableHours = job.billing_unit === enums_1.BillingUnit.HOUR ? totalHours : totalHours;
        let completedAreaAcres = (0, response_1.toNum)(job.field_area_acres);
        if (data.completedAreaValue > 0) {
            const converted = (0, area_1.convertAreaToAcres)(data.completedAreaValue, data.completedAreaUnit, data.completedAreaUnit === enums_1.AreaUnit.BIGHA ? (0, response_1.toNum)(job.bigha_to_acre_factor) : null);
            completedAreaAcres = converted.areaAcres;
        }
        const endTime = data.actualEndTime ? new Date(data.actualEndTime) : new Date();
        const wage = (0, operator_service_1.calculateOperatorJobWage)({
            wageType: job.wage_type, hourlyWage: (0, response_1.toNum)(job.hourly_wage), dailyWage: (0, response_1.toNum)(job.daily_wage), hoursWorked: totalHours,
        });
        const updated = await (0, db_1.withTransaction)(async (client) => {
            await (0, db_1.query)(`UPDATE job_measurements
         SET end_hour_meter = $1, total_operating_hours = $2, billable_hours = $3,
             completed_area_acres = $4, billable_acres = $4, original_area_input = $5,
             original_area_unit = $6, updated_at = NOW()
         WHERE job_id = $7`, [data.endHourMeter, totalHours, billableHours, completedAreaAcres, data.completedAreaValue > 0 ? data.completedAreaValue : completedAreaAcres, data.completedAreaUnit, jobId], client);
            const newMeter = Math.max((0, response_1.toNum)(job.hour_meter_reading), data.endHourMeter);
            await (0, db_1.query)(`UPDATE equipment
         SET hour_meter_reading = $1, current_village_id = $2,
             status = CASE WHEN status = 'IN_USE' THEN 'AVAILABLE' ELSE status END,
             updated_at = NOW()
         WHERE id = $3`, [newMeter, job.village_id, job.equipment_id], client);
            if (job.allocation_id) {
                await (0, db_1.query)(`UPDATE booking_allocations SET status = 'COMPLETED', updated_at = NOW() WHERE id = $1`, [job.allocation_id], client);
            }
            await (0, db_1.query)(`INSERT INTO operator_work_logs (operator_id, job_id, work_date, hours_worked, calculated_wage, remarks)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (job_id) DO UPDATE SET hours_worked = EXCLUDED.hours_worked, calculated_wage = EXCLUDED.calculated_wage, updated_at = NOW()`, [job.operator_id, jobId, endTime, totalHours, wage, `Auto-logged from job ${job.job_code}`], client);
            return (0, db_1.queryOne)(`UPDATE jobs
         SET status = 'SUBMITTED', actual_end_time = $1, downtime_minutes = $2, downtime_reason = $3,
             submitted_at = NOW(), operator_remarks = COALESCE($4, operator_remarks),
             ready_for_billing = true, updated_at = NOW()
         WHERE id = $5 RETURNING *`, [endTime, data.downtimeMinutes, data.downtimeReason ?? null, data.operatorRemarks ?? null, jobId], client);
        });
        const warnHours = await settings_service_1.settingsService.getNumber('maintenance.service_due_warning_hours', 25);
        if (job.next_service_due_hours !== null && data.endHourMeter >= (0, response_1.toNum)(job.next_service_due_hours) - warnHours) {
            const tpl = notification_service_1.notificationTemplates.maintenanceDue({
                equipmentCode: job.equipment_code, equipmentName: job.equipment_name,
                currentHours: data.endHourMeter, dueHours: (0, response_1.toNum)(job.next_service_due_hours),
            });
            await notification_service_1.notificationService.notifyRoles([enums_1.RoleName.ADMIN, enums_1.RoleName.MANAGER], {
                type: enums_1.NotificationType.MAINTENANCE_DUE, title: tpl.title, message: tpl.message,
                entityType: 'EQUIPMENT', entityId: job.equipment_id,
            });
        }
        const farmerTpl = notification_service_1.notificationTemplates.jobCompleted({ jobCode: job.job_code, language: job.farmer_lang });
        await notification_service_1.notificationService.send({
            type: enums_1.NotificationType.JOB_COMPLETED, recipientFarmerId: job.farmer_id,
            recipientPhone: job.farmer_mobile, title: farmerTpl.title, message: farmerTpl.message,
            language: job.farmer_lang, entityType: 'JOB', entityId: jobId,
        });
        return updated;
    },
    async addPhotos(jobId, files, caption, userId) {
        const job = await (0, db_1.queryOne)('SELECT id FROM jobs WHERE id = $1', [jobId]);
        if (!job)
            throw new errors_1.NotFoundError('Job not found');
        return Promise.all(files.map((f) => (0, db_1.queryOne)(`INSERT INTO job_photos (job_id, file_path, original_name, mime_type, file_size, caption, uploaded_by_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`, [jobId, f.path, f.originalname, f.mimetype, f.size, caption ?? null, userId])));
    },
    async recordFarmerConfirmation(jobId, data, actorId) {
        const job = await (0, db_1.queryOne)(`SELECT j.*, b.farmer_id FROM jobs j JOIN bookings b ON b.id = j.booking_id WHERE j.id = $1`, [jobId]);
        if (!job)
            throw new errors_1.NotFoundError('Job not found');
        if (job.status !== enums_1.JobStatus.SUBMITTED && job.status !== enums_1.JobStatus.DISPUTED) {
            throw new errors_1.BadRequestError(`Job is not awaiting confirmation (status: ${job.status})`);
        }
        if (data.status === enums_1.ConfirmationStatus.DISPUTED && !data.disputeReason) {
            throw new errors_1.BadRequestError('Dispute reason is required when marking a job as disputed');
        }
        return (0, db_1.withTransaction)(async (client) => {
            const confirmation = await (0, db_1.queryOne)(`INSERT INTO farmer_confirmations (job_id, farmer_id, status, dispute_reason, remarks, recorded_method)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (job_id) DO UPDATE
           SET status = EXCLUDED.status, dispute_reason = EXCLUDED.dispute_reason, remarks = EXCLUDED.remarks,
               recorded_method = EXCLUDED.recorded_method, confirmed_at = NOW()
         RETURNING *`, [jobId, job.farmer_id, data.status, data.disputeReason ?? null, data.remarks ?? null, data.recordedMethod], client);
            const nextStatus = data.status === enums_1.ConfirmationStatus.APPROVED ? enums_1.JobStatus.COMPLETED : enums_1.JobStatus.DISPUTED;
            const updatedJob = await (0, db_1.queryOne)(`UPDATE jobs SET status = $1, completed_at = CASE WHEN $1 = 'COMPLETED' THEN NOW() ELSE completed_at END, updated_at = NOW()
         WHERE id = $2 RETURNING *`, [nextStatus, jobId], client);
            if (nextStatus === enums_1.JobStatus.COMPLETED) {
                await (0, db_1.query)(`UPDATE bookings SET status = 'COMPLETED', updated_at = NOW() WHERE id = $1`, [job.booking_id], client);
            }
            await audit_service_1.auditService.log({ userId: actorId, action: 'FARMER_CONFIRMATION', entityType: 'JOB', entityId: jobId, newValues: { status: data.status } }, client);
            return { confirmation, job: updatedJob };
        });
    },
};
//# sourceMappingURL=job.service.js.map