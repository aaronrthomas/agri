import { query, queryOne, withTransaction } from '../config/db';
import {
  AreaUnit,
  BillingUnit,
  ConfirmationStatus,
  JobStatus,
  NotificationType,
  RoleName,
  WageType,
} from '../types/enums';
import { AuthUser } from '../types';
import { convertAreaToAcres } from '../utils/area';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors';
import { roundMoney, toNum } from '../utils/response';
import { auditService } from './audit.service';
import { calculateOperatorJobWage } from './operator.service';
import { notificationService, notificationTemplates } from './notification.service';
import { settingsService } from './settings.service';

export const jobService = {
  async listJobs(params: Record<string, unknown>, user: AuthUser) {
    const conds: string[] = [];
    const values: unknown[] = [];

    if (typeof params.status === 'string') { values.push(params.status); conds.push(`j.status = $${values.length}`); }
    if (user.role === RoleName.OPERATOR) {
      values.push(user.operatorId ?? '00000000-0000-0000-0000-000000000000');
      conds.push(`j.operator_id = $${values.length}`);
    } else if (typeof params.operatorId === 'string') {
      values.push(params.operatorId);
      conds.push(`j.operator_id = $${values.length}`);
    }

    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query(
      `SELECT j.*, b.booking_code AS "bookingCode", b.billing_unit AS "billingUnit", b.agreed_rate AS "agreedRate",
              f.full_name AS "farmerName", f.mobile_number AS "farmerMobile",
              fld.name AS "fieldName", fld.area_acres AS "fieldAreaAcres", fld.crop_type AS "cropType",
              v.name AS "villageName", rs.name AS "serviceName",
              e.equipment_code AS "equipmentCode", e.name AS "equipmentName",
              o.operator_code AS "operatorCode", o.full_name AS "operatorName",
              jm.start_hour_meter AS "startHourMeter", jm.end_hour_meter AS "endHourMeter",
              jm.total_operating_hours AS "totalOperatingHours", jm.completed_area_acres AS "completedAreaAcres",
              fc.status AS "confirmationStatus", b.farmer_id AS "farmerId",
              ba.scheduled_start AS "scheduledStart", ba.scheduled_end AS "scheduledEnd",
              e.hour_meter_reading AS "equipmentHourMeter", e.status AS "equipmentStatus",
              i.id AS "invoiceId", i.invoice_number AS "invoiceNumber", i.total_amount AS "invoiceTotal"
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
       LEFT JOIN booking_allocations ba ON ba.id = j.allocation_id
       LEFT JOIN invoices i ON i.job_id = j.id AND i.status <> 'CANCELLED'
       ${where}
       ORDER BY COALESCE(j.submitted_at, j.created_at) DESC`,
      values,
    );
    return res.rows;
  },

  async getJobById(id: string, user: AuthUser) {
    const job = await queryOne<any>('SELECT * FROM jobs WHERE id = $1', [id]);
    if (!job) throw new NotFoundError('Job not found');
    if (user.role === RoleName.OPERATOR && user.operatorId && job.operator_id !== user.operatorId) {
      throw new ForbiddenError('Operators can only access their own assigned jobs');
    }
    const [measurement, photos, confirmation, fuelRecords, invoices] = await Promise.all([
      queryOne('SELECT * FROM job_measurements WHERE job_id = $1', [id]),
      query('SELECT * FROM job_photos WHERE job_id = $1 ORDER BY uploaded_at DESC', [id]),
      queryOne('SELECT * FROM farmer_confirmations WHERE job_id = $1', [id]),
      query('SELECT * FROM fuel_records WHERE job_id = $1', [id]),
      query('SELECT * FROM invoices WHERE job_id = $1', [id]),
    ]);
    return { ...job, measurement, photos: photos.rows, confirmation, fuelRecords: fuelRecords.rows, invoices: invoices.rows };
  },

  async startJob(jobId: string, data: { actualStartTime?: string; startHourMeter: number; operatorRemarks?: string | null }, user: AuthUser) {
    const job = await queryOne<any>('SELECT * FROM jobs WHERE id = $1', [jobId]);
    if (!job) throw new NotFoundError('Job not found');
    if (user.role === RoleName.OPERATOR && user.operatorId && job.operator_id !== user.operatorId) {
      throw new ForbiddenError('You are not assigned to this job');
    }
    if (job.status !== JobStatus.ASSIGNED) throw new BadRequestError(`Job cannot be started from status ${job.status}`);

    const startTime = data.actualStartTime ? new Date(data.actualStartTime) : new Date();
    const updated = await withTransaction(async (client) => {
      await query(
        `INSERT INTO job_measurements (job_id, start_hour_meter)
         VALUES ($1, $2) ON CONFLICT (job_id) DO UPDATE SET start_hour_meter = EXCLUDED.start_hour_meter, updated_at = NOW()`,
        [jobId, data.startHourMeter],
        client,
      );
      await query(`UPDATE equipment SET status = 'IN_USE', updated_at = NOW() WHERE id = $1`, [job.equipment_id], client);
      await query(`UPDATE bookings SET status = 'IN_PROGRESS', updated_at = NOW() WHERE id = $1`, [job.booking_id], client);
      return queryOne(
        `UPDATE jobs SET status = 'IN_PROGRESS', actual_start_time = $1, operator_remarks = COALESCE($2, operator_remarks), updated_at = NOW()
         WHERE id = $3 RETURNING *`,
        [startTime, data.operatorRemarks ?? null, jobId],
        client,
      );
    });

    await auditService.log({ userId: user.id, action: 'START_JOB', entityType: 'JOB', entityId: jobId, newValues: { startHourMeter: data.startHourMeter } });
    return updated;
  },

  async submitJob(
    jobId: string,
    data: {
      actualEndTime?: string; endHourMeter: number; completedAreaValue: number;
      completedAreaUnit: AreaUnit; downtimeMinutes: number; downtimeReason?: string | null;
      operatorRemarks?: string | null;
    },
    user: AuthUser,
  ) {
    const job = await queryOne<any>(
      `SELECT j.*, b.billing_unit, b.field_area_acres, b.village_id, b.farmer_id,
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
       WHERE j.id = $1`,
      [jobId],
    );
    if (!job) throw new NotFoundError('Job not found');
    if (user.role === RoleName.OPERATOR && user.operatorId && job.operator_id !== user.operatorId) {
      throw new ForbiddenError('You are not assigned to this job');
    }
    if (job.status !== JobStatus.IN_PROGRESS) throw new BadRequestError(`Job must be IN_PROGRESS before submission (current: ${job.status})`);
    if (job.start_hour_meter === null) throw new BadRequestError('Starting hour meter reading is missing');

    const startMeter = toNum(job.start_hour_meter);
    if (data.endHourMeter < startMeter) {
      throw new BadRequestError(`Ending hour meter (${data.endHourMeter}) cannot be less than starting meter (${startMeter})`);
    }

    const totalHours = roundMoney(data.endHourMeter - startMeter);
    const downtimeHours = data.downtimeMinutes / 60;
    if (job.billing_unit === BillingUnit.HOUR && downtimeHours > totalHours) {
      throw new BadRequestError('Downtime cannot be longer than the hours worked');
    }
    const billableHours = roundMoney(Math.max(0, totalHours - downtimeHours));
    let completedAreaAcres = toNum(job.field_area_acres);
    if (data.completedAreaValue > 0) {
      const converted = convertAreaToAcres(
        data.completedAreaValue, data.completedAreaUnit,
        data.completedAreaUnit === AreaUnit.BIGHA ? toNum(job.bigha_to_acre_factor) : null,
      );
      completedAreaAcres = converted.areaAcres;
    }

    const endTime = data.actualEndTime ? new Date(data.actualEndTime) : new Date();
    let wage = calculateOperatorJobWage({
      wageType: job.wage_type, hourlyWage: toNum(job.hourly_wage), dailyWage: toNum(job.daily_wage), hoursWorked: totalHours,
    });

    const updated = await withTransaction(async (client) => {
      await query(
        `UPDATE job_measurements
         SET end_hour_meter = $1, total_operating_hours = $2, billable_hours = $3,
             completed_area_acres = $4, billable_acres = $4, original_area_input = $5,
             original_area_unit = $6, updated_at = NOW()
         WHERE job_id = $7`,
        [data.endHourMeter, totalHours, billableHours, completedAreaAcres, data.completedAreaValue > 0 ? data.completedAreaValue : completedAreaAcres, data.completedAreaUnit, jobId],
        client,
      );

      const newMeter = Math.max(toNum(job.hour_meter_reading), data.endHourMeter);
      await query(
        `UPDATE equipment
         SET hour_meter_reading = $1, current_village_id = $2,
             status = CASE WHEN status = 'IN_USE' THEN 'AVAILABLE' ELSE status END,
             updated_at = NOW()
         WHERE id = $3`,
        [newMeter, job.village_id, job.equipment_id],
        client,
      );

      if (job.allocation_id) {
        await query(`UPDATE booking_allocations SET status = 'COMPLETED', updated_at = NOW() WHERE id = $1`, [job.allocation_id], client);
      }

            // A daily wage is earned once a day, however many jobs are done that day
      if (job.wage_type === WageType.DAILY) {
        const paidDay = await queryOne(
          `SELECT id FROM operator_work_logs
           WHERE operator_id = $1 AND job_id IS DISTINCT FROM $2 AND work_date::date = $3::timestamp::date AND calculated_wage > 0
           LIMIT 1`,
          [job.operator_id, jobId, endTime],
          client,
        );
        if (paidDay) wage = 0;
      }
      
      await query(
        `INSERT INTO operator_work_logs (operator_id, job_id, work_date, hours_worked, calculated_wage, remarks)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (job_id) DO UPDATE SET hours_worked = EXCLUDED.hours_worked, calculated_wage = EXCLUDED.calculated_wage, updated_at = NOW()`,
        [job.operator_id, jobId, endTime, totalHours, wage, `Auto-logged from job ${job.job_code}`],
        client,
      );

      return queryOne(
        `UPDATE jobs
         SET status = 'SUBMITTED', actual_end_time = $1, downtime_minutes = $2, downtime_reason = $3,
             submitted_at = NOW(), operator_remarks = COALESCE($4, operator_remarks),
             ready_for_billing = true, updated_at = NOW()
         WHERE id = $5 RETURNING *`,
        [endTime, data.downtimeMinutes, data.downtimeReason ?? null, data.operatorRemarks ?? null, jobId],
        client,
      );
    });

    const warnHours = await settingsService.getNumber('maintenance.service_due_warning_hours', 25);
    if (job.next_service_due_hours !== null && data.endHourMeter >= toNum(job.next_service_due_hours) - warnHours) {
      const tpl = notificationTemplates.maintenanceDue({
        equipmentCode: job.equipment_code, equipmentName: job.equipment_name,
        currentHours: data.endHourMeter, dueHours: toNum(job.next_service_due_hours),
      });
      await notificationService.notifyRoles([RoleName.ADMIN, RoleName.MANAGER], {
        type: NotificationType.MAINTENANCE_DUE, title: tpl.title, message: tpl.message,
        entityType: 'EQUIPMENT', entityId: job.equipment_id,
      });
    }

    const farmerTpl = notificationTemplates.jobCompleted({ jobCode: job.job_code, language: job.farmer_lang });
    await notificationService.send({
      type: NotificationType.JOB_COMPLETED, recipientFarmerId: job.farmer_id,
      recipientPhone: job.farmer_mobile, title: farmerTpl.title, message: farmerTpl.message,
      language: job.farmer_lang, entityType: 'JOB', entityId: jobId,
    });

    return updated;
  },

  /** Corrects a submitted job. Once it has an invoice, the figures are final. */
  async correctJob(
    jobId: string,
    data: { completedAreaAcres?: number | null; downtimeMinutes?: number; operatorRemarks?: string | null },
    actorId: string,
  ) {
    const job = await queryOne<any>(
      `SELECT j.*, jm.total_operating_hours, jm.completed_area_acres, b.billing_unit, i.invoice_number
       FROM jobs j
       JOIN bookings b ON b.id = j.booking_id
       LEFT JOIN job_measurements jm ON jm.job_id = j.id
       LEFT JOIN invoices i ON i.job_id = j.id AND i.status <> 'CANCELLED'
       WHERE j.id = $1`,
      [jobId],
    );
    if (!job) throw new NotFoundError('Job not found');
    if (!job.submitted_at) throw new BadRequestError('Only completed jobs can be corrected');
    if (job.invoice_number) throw new BadRequestError(`This job is already billed on invoice ${job.invoice_number}`);

    const acres = data.completedAreaAcres ?? toNum(job.completed_area_acres);
    const downtimeMinutes = data.downtimeMinutes ?? job.downtime_minutes;
    const totalHours = toNum(job.total_operating_hours);
    if (job.billing_unit === BillingUnit.HOUR && downtimeMinutes / 60 > totalHours) {
      throw new BadRequestError('Downtime cannot be longer than the hours worked');
    }

    return withTransaction(async (client) => {
      await query(
        `UPDATE job_measurements
         SET completed_area_acres = $1, billable_acres = $1, billable_hours = $2, updated_at = NOW()
         WHERE job_id = $3`,
        [acres, roundMoney(Math.max(0, totalHours - downtimeMinutes / 60)), jobId],
        client,
      );
      const updated = await queryOne(
        `UPDATE jobs SET downtime_minutes = $1, operator_remarks = COALESCE($2, operator_remarks), updated_at = NOW()
         WHERE id = $3 RETURNING *`,
        [downtimeMinutes, data.operatorRemarks ?? null, jobId],
        client,
      );
      await auditService.log(
        {
          userId: actorId, action: 'CORRECT_JOB', entityType: 'JOB', entityId: jobId,
          oldValues: { completedAreaAcres: toNum(job.completed_area_acres), downtimeMinutes: job.downtime_minutes },
          newValues: { completedAreaAcres: acres, downtimeMinutes },
        },
        client,
      );
      return updated;
    });
  },

  async addPhotos(jobId: string, files: Array<{ path: string; originalname: string; mimetype: string; size: number }>, caption: string | undefined, userId: string) {
    const job = await queryOne('SELECT id FROM jobs WHERE id = $1', [jobId]);
    if (!job) throw new NotFoundError('Job not found');
    return Promise.all(
      files.map((f) =>
        queryOne(
          `INSERT INTO job_photos (job_id, file_path, original_name, mime_type, file_size, caption, uploaded_by_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
          [jobId, f.path, f.originalname, f.mimetype, f.size, caption ?? null, userId],
        ),
      ),
    );
  },

  async recordFarmerConfirmation(
    jobId: string,
    data: { status: ConfirmationStatus; disputeReason?: string | null; remarks?: string | null; recordedMethod: string },
    actorId: string,
  ) {
    const job = await queryOne<any>(
      `SELECT j.*, b.farmer_id FROM jobs j JOIN bookings b ON b.id = j.booking_id WHERE j.id = $1`,
      [jobId],
    );
    if (!job) throw new NotFoundError('Job not found');
    if (job.status !== JobStatus.SUBMITTED && job.status !== JobStatus.DISPUTED) {
      throw new BadRequestError(`Job is not awaiting confirmation (status: ${job.status})`);
    }
    if (data.status === ConfirmationStatus.DISPUTED && !data.disputeReason) {
      throw new BadRequestError('Dispute reason is required when marking a job as disputed');
    }

    return withTransaction(async (client) => {
      const confirmation = await queryOne(
        `INSERT INTO farmer_confirmations (job_id, farmer_id, status, dispute_reason, remarks, recorded_method)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (job_id) DO UPDATE
           SET status = EXCLUDED.status, dispute_reason = EXCLUDED.dispute_reason, remarks = EXCLUDED.remarks,
               recorded_method = EXCLUDED.recorded_method, confirmed_at = NOW()
         RETURNING *`,
        [jobId, job.farmer_id, data.status, data.disputeReason ?? null, data.remarks ?? null, data.recordedMethod],
        client,
      );

      const nextStatus = data.status === ConfirmationStatus.APPROVED ? JobStatus.COMPLETED : JobStatus.DISPUTED;
      const updatedJob = await queryOne(
        `UPDATE jobs SET status = $1, completed_at = CASE WHEN $1::"JobStatus" = 'COMPLETED' THEN NOW() ELSE completed_at END, updated_at = NOW()
         WHERE id = $2 RETURNING *`,
        [nextStatus, jobId],
        client,
      );
      if (nextStatus === JobStatus.COMPLETED) {
        await query(`UPDATE bookings SET status = 'COMPLETED', updated_at = NOW() WHERE id = $1`, [job.booking_id], client);
      }

      await auditService.log(
        { userId: actorId, action: 'FARMER_CONFIRMATION', entityType: 'JOB', entityId: jobId, newValues: { status: data.status } },
        client,
      );
      return { confirmation, job: updatedJob };
    });
  },
};
