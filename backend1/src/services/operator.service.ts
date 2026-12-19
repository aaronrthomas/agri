import { query, queryOne, withTransaction } from '../config/db';
import { EmploymentStatus, OperatorPaymentStatus, WageType } from '../types/enums';
import { generateDocumentCode } from '../utils/codeGenerator';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { roundMoney, toNum } from '../utils/response';
import { auditService } from './audit.service';
import { deleteRecord } from './deleteRecord';

export function calculateOperatorJobWage(params: {
  wageType: WageType;
  hourlyWage: number;
  dailyWage: number;
  hoursWorked: number;
}): number {
  if (params.wageType === WageType.HOURLY) {
    return roundMoney(Math.max(0, params.hoursWorked) * params.hourlyWage);
  }
  if (params.wageType === WageType.DAILY) {
    return roundMoney(params.dailyWage);
  }
  return 0;
}

export const operatorService = {
  async listOperators(params: Record<string, unknown>) {
    const conds: string[] = [];
    const values: unknown[] = [];
    if (typeof params.employmentStatus === 'string') {
      values.push(params.employmentStatus as EmploymentStatus);
      conds.push(`o.employment_status = $${values.length}`);
    }
    if (params.isAvailable === 'true' || params.isAvailable === 'false') {
      values.push(params.isAvailable === 'true');
      conds.push(`o.is_available = $${values.length}`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query(
      `SELECT o.id, o.operator_code AS "operatorCode", o.user_id AS "userId", o.full_name AS "fullName",
              o.mobile_number AS "mobileNumber", o.address, o.license_number AS "licenseNumber",
              o.employment_status AS "employmentStatus", o.wage_type AS "wageType",
              o.base_salary AS "baseSalary", o.hourly_wage AS "hourlyWage", o.daily_wage AS "dailyWage",
              o.is_available AS "isAvailable", o.joining_date AS "joiningDate",
              CASE WHEN e.id IS NOT NULL THEN json_build_object('id', e.id, 'equipmentCode', e.equipment_code, 'name', e.name, 'status', e.status) ELSE NULL END AS "defaultEquipment",
              (SELECT COUNT(*)::int FROM jobs j WHERE j.operator_id = o.id) AS "jobsCount",
              (SELECT COUNT(*)::int FROM jobs j WHERE j.operator_id = o.id AND j.status IN ('ASSIGNED', 'IN_PROGRESS')) AS "activeJobsCount",
              (SELECT COUNT(*)::int FROM jobs j WHERE j.operator_id = o.id AND j.status = 'COMPLETED') AS "completedJobsCount",
              unpaid.hours AS "unpaidHours", unpaid.wage AS "unpaidWage", unpaid.first AS "unpaidFrom", unpaid.last AS "unpaidTo",
              (SELECT MAX(p.period_end) FROM operator_payments p WHERE p.operator_id = o.id AND p.status = 'PAID') AS "paidUntil"
       FROM operators o
       LEFT JOIN equipment e ON e.id = o.default_equipment_id
       CROSS JOIN LATERAL (
         SELECT COALESCE(SUM(hours_worked), 0) AS hours, COALESCE(SUM(calculated_wage), 0) AS wage,
                MIN(work_date) AS first, MAX(work_date) AS last
         FROM operator_work_logs WHERE operator_id = o.id AND is_settled = false
       ) unpaid
       ${where}
       ORDER BY o.operator_code ASC`,
      values,
    );
    return res.rows;
  },

  async getOperatorById(id: string) {
    const op = await queryOne<any>('SELECT * FROM operators WHERE id = $1', [id]);
    if (!op) throw new NotFoundError('Operator not found');
    const [logs, payments] = await Promise.all([
      query('SELECT * FROM operator_work_logs WHERE operator_id = $1 ORDER BY work_date DESC LIMIT 30', [id]),
      query('SELECT * FROM operator_payments WHERE operator_id = $1 ORDER BY period_end DESC LIMIT 12', [id]),
    ]);
    return { ...op, workLogs: logs.rows, operatorPayments: payments.rows };
  },

  async createOperator(data: any, actorId?: string) {
    const op = await withTransaction(async (client) => {
      const code = data.operatorCode || (await generateDocumentCode(client, 'OP'));
      return queryOne<any>(
        `INSERT INTO operators (
           operator_code, user_id, full_name, mobile_number, address, license_number,
           employment_status, wage_type, base_salary, hourly_wage, daily_wage, default_equipment_id, is_available
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         RETURNING id, operator_code AS "operatorCode", full_name AS "fullName", wage_type AS "wageType",
                   employment_status AS "employmentStatus", is_available AS "isAvailable"`,
        [
          code, data.userId ?? null, data.fullName, data.mobileNumber, data.address ?? null,
          data.licenseNumber ?? null, data.employmentStatus ?? 'ACTIVE', data.wageType ?? 'MONTHLY_SALARY',
          data.baseSalary ?? 0, data.hourlyWage ?? 0, data.dailyWage ?? 0, data.defaultEquipmentId ?? null,
          data.isAvailable ?? true,
        ],
        client,
      );
    });
    await auditService.log({ userId: actorId, action: 'CREATE_OPERATOR', entityType: 'OPERATOR', entityId: op?.id, newValues: op });
    return op;
  },

  async updateOperator(id: string, data: any, actorId?: string) {
    const existing = await queryOne<any>('SELECT * FROM operators WHERE id = $1', [id]);
    if (!existing) throw new NotFoundError('Operator not found');

    const updated = await queryOne<any>(
      `UPDATE operators
       SET full_name = COALESCE($1, full_name),
           mobile_number = COALESCE($2, mobile_number),
           address = COALESCE($3, address),
           license_number = COALESCE($4, license_number),
           employment_status = COALESCE($5, employment_status),
           wage_type = COALESCE($6, wage_type),
           base_salary = COALESCE($7, base_salary),
           hourly_wage = COALESCE($8, hourly_wage),
           daily_wage = COALESCE($9, daily_wage),
           default_equipment_id = COALESCE($10, default_equipment_id),
           is_available = COALESCE($11, is_available),
           updated_at = NOW()
       WHERE id = $12
       RETURNING id, operator_code AS "operatorCode", full_name AS "fullName",
                 employment_status AS "employmentStatus", is_available AS "isAvailable"`,
      [
        data.fullName ?? null, data.mobileNumber ?? null, data.address ?? null, data.licenseNumber ?? null,
        data.employmentStatus ?? null, data.wageType ?? null, data.baseSalary ?? null,
        data.hourlyWage ?? null, data.dailyWage ?? null, data.defaultEquipmentId ?? null,
        data.isAvailable ?? null, id,
      ],
    );
    await auditService.log({
      userId: actorId,
      action: 'UPDATE_OPERATOR',
      entityType: 'OPERATOR',
      entityId: id,
      oldValues: { employmentStatus: existing.employment_status, isAvailable: existing.is_available },
      newValues: { employmentStatus: updated?.employmentStatus, isAvailable: updated?.isAvailable },
    });
    return updated;
  },

  async deleteOperator(id: string, actorId: string) {
    return deleteRecord(id, actorId, {
      table: 'operators', entityType: 'OPERATOR', label: 'Operator', nameColumn: 'full_name',
      links: [
        ['bookings', 'preferred_operator_id', 'booking(s)'],
        ['jobs', 'operator_id', 'job(s)'],
        ['fuel_records', 'operator_id', 'fuel record(s)'],
        ['operator_payments', 'operator_id', 'payment(s)'],
      ],
    });
  },

  async getOperatorJobHistory(id: string) {
    const op = await queryOne('SELECT id FROM operators WHERE id = $1', [id]);
    if (!op) throw new NotFoundError('Operator not found');
    const res = await query(
      `SELECT j.*, b.booking_code AS "bookingCode", f.full_name AS "farmerName", v.name AS "villageName",
              e.equipment_code AS "equipmentCode", e.name AS "equipmentName",
              jm.total_operating_hours AS "totalOperatingHours", owl.calculated_wage AS "calculatedWage"
       FROM jobs j
       JOIN bookings b ON b.id = j.booking_id
       JOIN farmers f ON f.id = b.farmer_id
       JOIN villages v ON v.id = b.village_id
       JOIN equipment e ON e.id = j.equipment_id
       LEFT JOIN job_measurements jm ON jm.job_id = j.id
       LEFT JOIN operator_work_logs owl ON owl.job_id = j.id
       WHERE j.operator_id = $1 ORDER BY j.created_at DESC`,
      [id],
    );
    return res.rows;
  },

  async createOperatorPayment(
    data: {
      operatorId: string;
      periodStart: string;
      periodEnd: string;
      bonusAmount: number;
      deductionAmount: number;
      paymentMethod: string;
      transactionRef?: string | null;
      markPaid: boolean;
      remarks?: string | null;
    },
    actorId: string,
  ) {
    const start = new Date(data.periodStart);
    const end = new Date(data.periodEnd);
    if (end < start) throw new BadRequestError('periodEnd must be on or after periodStart');

    

    return withTransaction(async (client) => {
      // The lock stops a double click from paying the same hours twice
      const op = await queryOne<any>('SELECT * FROM operators WHERE id = $1 FOR UPDATE', [data.operatorId], client);
      if (!op) throw new NotFoundError('Operator not found');
      const isSalaried = op.wage_type === WageType.MONTHLY_SALARY;

      if (isSalaried) {
        const paid = await queryOne<{ payment_code: string }>(
          `SELECT payment_code FROM operator_payments
           WHERE operator_id = $1 AND status = 'PAID' AND period_start <= $3 AND period_end >= $2 LIMIT 1`,
          [data.operatorId, start, end],
          client,
        );
        if (paid) throw new ConflictError(`Salary for this period is already paid (${paid.payment_code})`);
      }

      const logsRes = await query<any>(
        `SELECT id, hours_worked, calculated_wage FROM operator_work_logs
         WHERE operator_id = $1 AND is_settled = false AND work_date >= $2 AND work_date <= $3`,
        [data.operatorId, start, end],
        client,
      );
      const logs = logsRes.rows;
      const totalHours = roundMoney(logs.reduce((a, l) => a + toNum(l.hours_worked), 0));
      const wages = logs.reduce((a, l) => a + toNum(l.calculated_wage), 0);
      const baseAmount = roundMoney(wages + (isSalaried ? toNum(op.base_salary) : 0));
      const netAmount = roundMoney(baseAmount + data.bonusAmount - data.deductionAmount);
      if (netAmount <= 0) throw new BadRequestError('Nothing to pay: no unpaid wages in this period, or the deduction is too large');
        
      const paymentCode = await generateDocumentCode(client, 'OPAY');

      const payment = await queryOne<any>(
        `INSERT INTO operator_payments (
           payment_code, operator_id, period_start, period_end, total_hours, base_amount,
           bonus_amount, deduction_amount, net_amount, payment_method, transaction_ref,
           status, paid_at, processed_by_id, remarks
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         RETURNING *`,
        [
          paymentCode, data.operatorId, start, end, totalHours, baseAmount,
          data.bonusAmount, data.deductionAmount, netAmount, data.paymentMethod,
          data.transactionRef ?? null,
          data.markPaid ? OperatorPaymentStatus.PAID : OperatorPaymentStatus.PENDING,
          data.markPaid ? new Date() : null, actorId, data.remarks ?? null,
        ],
        client,
      );

      if (logs.length > 0 && data.markPaid) {
        await query(
          `UPDATE operator_work_logs SET is_settled = true, operator_payment_id = $1, updated_at = NOW()
           WHERE id = ANY($2::uuid[])`,
          [payment.id, logs.map((l) => l.id)],
          client,
        );
      }

      await auditService.log(
        { userId: actorId, action: 'CREATE_OPERATOR_PAYMENT', entityType: 'OPERATOR_PAYMENT', entityId: payment.id, newValues: { netAmount, totalHours } },
        client,
      );
      return payment;
    });
  },

  async getOperatorPaymentReport(params: { startDate?: string; endDate?: string }) {
    const conds: string[] = [];
    const values: unknown[] = [];
    if (params.startDate && params.endDate) {
      values.push(new Date(params.startDate), new Date(params.endDate));
      conds.push(`p.period_start >= $1 AND p.period_end <= $2`);
    }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query<any>(
      `SELECT p.*, o.operator_code AS "operatorCode", o.full_name AS "fullName", o.wage_type AS "wageType"
       FROM operator_payments p JOIN operators o ON o.id = p.operator_id
       ${where} ORDER BY p.created_at DESC`,
      values,
    );
    const totalPaid = roundMoney(
      res.rows.filter((p) => p.status === 'PAID').reduce((a, p) => a + toNum(p.net_amount), 0),
    );
    return { totalPaid, count: res.rows.length, payments: res.rows };
  },
};
