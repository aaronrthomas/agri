import { query, queryOne, withTransaction } from '../config/db';
import { EquipmentStatus, SubsidyStatus } from '../types/enums';
import { generateDocumentCode } from '../utils/codeGenerator';
import { resolveDateRange } from '../utils/date';
import { BadRequestError, NotFoundError } from '../utils/errors';
import { roundMoney, toNum } from '../utils/response';
import { settingsService } from './settings.service';

export const analyticsService = {
  async getDashboardStats(params: { preset?: string; startDate?: string; endDate?: string }) {
    const range = resolveDateRange(params);

    const [
      farmersCount,
      eqStatusRes,
      pendingBookings,
      completedBookings,
      invPeriodRes,
      unpaidRes,
      fuelRes,
      maintRes,
      opPayRes,
      subsidyRes,
    ] = await Promise.all([
      queryOne<{ count: string }>('SELECT COUNT(*)::text AS count FROM farmers'),
      query<{ status: EquipmentStatus; count: string }>(
        'SELECT status, COUNT(*)::text AS count FROM equipment WHERE is_active = true GROUP BY status',
      ),
      queryOne<{ count: string }>(`SELECT COUNT(*)::text AS count FROM bookings WHERE status = 'PENDING'`),
      queryOne<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM bookings WHERE status = 'COMPLETED' AND updated_at >= $1 AND updated_at <= $2`,
        [range.startDate, range.endDate],
      ),
      queryOne<{ total_rev: string; total_paid: string }>(
        `SELECT COALESCE(SUM(total_amount), 0)::text AS total_rev, COALESCE(SUM(amount_paid), 0)::text AS total_paid
         FROM invoices WHERE invoice_date >= $1 AND invoice_date <= $2 AND status <> 'CANCELLED'`,
        [range.startDate, range.endDate],
      ),
      queryOne<{ total: string }>(
        `SELECT COALESCE(SUM(outstanding_balance), 0)::text AS total FROM invoices WHERE outstanding_balance > 0 AND status <> 'CANCELLED'`,
      ),
      queryOne<{ total: string }>(
        `SELECT COALESCE(SUM(total_cost), 0)::text AS total FROM fuel_records WHERE refill_date >= $1 AND refill_date <= $2`,
        [range.startDate, range.endDate],
      ),
      queryOne<{ total: string }>(
        `SELECT COALESCE(SUM(total_repair_cost), 0)::text AS total FROM maintenance_records WHERE reported_date >= $1 AND reported_date <= $2`,
        [range.startDate, range.endDate],
      ),
      queryOne<{ total: string }>(
        `SELECT COALESCE(SUM(net_amount), 0)::text AS total FROM operator_payments WHERE status = 'PAID' AND paid_at >= $1 AND paid_at <= $2`,
        [range.startDate, range.endDate],
      ),
      queryOne<{ claim_count: string; claimed: string; received: string }>(
        `SELECT COUNT(*)::text AS claim_count, COALESCE(SUM(claim_amount), 0)::text AS claimed, COALESCE(SUM(amount_received), 0)::text AS received
         FROM subsidy_claims`,
      ),
    ]);

    const statusMap = new Map<EquipmentStatus, number>();
    let totalEquipment = 0;
    for (const r of eqStatusRes.rows) {
      const c = Number(r.count);
      statusMap.set(r.status, c);
      totalEquipment += c;
    }

    const totalRevenue = roundMoney(toNum(invPeriodRes?.total_rev));
    const totalCollected = roundMoney(toNum(invPeriodRes?.total_paid));
    const totalOutstandingDues = roundMoney(toNum(unpaidRes?.total));
    const fuelExpenses = roundMoney(toNum(fuelRes?.total));
    const maintenanceExpenses = roundMoney(toNum(maintRes?.total));
    const operatorExpenses = roundMoney(toNum(opPayRes?.total));
    const totalOperationalExpenses = roundMoney(fuelExpenses + maintenanceExpenses + operatorExpenses);
    const subsidyClaimed = roundMoney(toNum(subsidyRes?.claimed));
    const subsidyReceived = roundMoney(toNum(subsidyRes?.received));

    return {
      period: range,
      farmers: { totalRegistered: Number(farmersCount?.count ?? 0) },
      equipment: {
        total: totalEquipment,
        available: statusMap.get(EquipmentStatus.AVAILABLE) ?? 0,
        reserved: statusMap.get(EquipmentStatus.RESERVED) ?? 0,
        currentlyRented: statusMap.get(EquipmentStatus.IN_USE) ?? 0,
        underMaintenance: statusMap.get(EquipmentStatus.UNDER_MAINTENANCE) ?? 0,
        outOfService: statusMap.get(EquipmentStatus.OUT_OF_SERVICE) ?? 0,
      },
      bookings: {
        pending: Number(pendingBookings?.count ?? 0),
        completed: Number(completedBookings?.count ?? 0),
      },
      financials: {
        totalRevenue, totalCollected, totalOutstandingDues,
        fuelExpenses, maintenanceExpenses, operatorExpenses, totalOperationalExpenses,
        netOperatingMargin: roundMoney(totalRevenue - totalOperationalExpenses),
      },
      subsidies: {
        claimCount: Number(subsidyRes?.claim_count ?? 0),
        totalClaimed: subsidyClaimed,
        totalReceived: subsidyReceived,
        totalPending: roundMoney(subsidyClaimed - subsidyReceived),
      },
    };
  },

  async getMachineAnalytics(params: { preset?: string; startDate?: string; endDate?: string }) {
    const range = resolveDateRange(params);
    const totalDays = Math.max(1, Math.ceil((range.endDate.getTime() - range.startDate.getTime()) / 86400000));
    const theoreticalAvailableHours = totalDays * 8;

    const res = await query<any>(
      `SELECT e.id AS "equipmentId", e.equipment_code AS "equipmentCode", e.name,
              c.name AS category, e.status,
              COALESCE(j_agg.job_count, 0)::int AS "jobCount",
              COALESCE(j_agg.rental_hours, 0) AS "rentalHours",
              COALESCE(j_agg.revenue, 0) AS revenue,
              COALESCE(f_agg.fuel_expense, 0) AS "fuelExpense",
              COALESCE(m_agg.maint_expense, 0) AS "maintenanceExpense"
       FROM equipment e
       JOIN equipment_categories c ON c.id = e.category_id
       LEFT JOIN (
         SELECT j.equipment_id,
                COUNT(DISTINCT j.id) AS job_count,
                COALESCE(SUM(jm.total_operating_hours), 0) AS rental_hours,
                COALESCE(SUM(inv.total_amount), 0) AS revenue
         FROM jobs j
         LEFT JOIN job_measurements jm ON jm.job_id = j.id
         LEFT JOIN invoices inv ON inv.job_id = j.id AND inv.status <> 'CANCELLED'
         WHERE j.created_at >= $1 AND j.created_at <= $2
         GROUP BY j.equipment_id
       ) j_agg ON j_agg.equipment_id = e.id
       LEFT JOIN (
         SELECT equipment_id, SUM(total_cost) AS fuel_expense
         FROM fuel_records WHERE refill_date >= $1 AND refill_date <= $2
         GROUP BY equipment_id
       ) f_agg ON f_agg.equipment_id = e.id
       LEFT JOIN (
         SELECT equipment_id, SUM(total_repair_cost) AS maint_expense
         FROM maintenance_records WHERE reported_date >= $1 AND reported_date <= $2
         GROUP BY equipment_id
       ) m_agg ON m_agg.equipment_id = e.id
       WHERE e.is_active = true
       ORDER BY COALESCE(j_agg.revenue, 0) DESC`,
      [range.startDate, range.endDate],
    );

    const machines = res.rows.map((m) => {
      const rentalHours = roundMoney(toNum(m.rentalHours));
      const revenue = roundMoney(toNum(m.revenue));
      const fuelExpense = roundMoney(toNum(m.fuelExpense));
      const maintenanceExpense = roundMoney(toNum(m.maintenanceExpense));
      const utilizationPercent = roundMoney(Math.min(100, (rentalHours / theoreticalAvailableHours) * 100));
      const isIdle = m.jobCount === 0 && m.status === EquipmentStatus.AVAILABLE;
      return {
        ...m, rentalHours, revenue, fuelExpense, maintenanceExpense,
        utilizationPercent, isIdle,
        profitContribution: roundMoney(revenue - fuelExpense - maintenanceExpense),
      };
    });

    return { period: range, idleEquipment: machines.filter((m) => m.isIdle), machines };
  },

  async getVillageAnalytics(params: { preset?: string; startDate?: string; endDate?: string }) {
    const range = resolveDateRange(params);
    const res = await query<any>(
      `SELECT v.id AS "villageId", v.name AS "villageName", v.district,
              COUNT(i.id)::int AS "invoiceCount",
              COALESCE(SUM(i.total_amount), 0) AS revenue,
              COALESCE(SUM(i.outstanding_balance), 0) AS "outstandingDues"
       FROM invoices i
       JOIN farmers f ON f.id = i.farmer_id
       JOIN villages v ON v.id = f.village_id
       WHERE i.invoice_date >= $1 AND i.invoice_date <= $2 AND i.status <> 'CANCELLED'
       GROUP BY v.id, v.name, v.district
       ORDER BY SUM(i.total_amount) DESC`,
      [range.startDate, range.endDate],
    );

    return {
      period: range,
      byVillage: res.rows.map((r) => ({
        ...r,
        revenue: roundMoney(toNum(r.revenue)),
        outstandingDues: roundMoney(toNum(r.outstandingDues)),
      })),
    };
  },

  async getFarmerBalancesReport() {
    const res = await query<any>(
      `SELECT f.id, f.farmer_code AS "farmerCode", f.full_name AS "fullName",
              f.mobile_number AS "mobileNumber", f.outstanding_balance AS "outstandingBalance",
              v.name AS "villageName", v.district, fg.name AS "farmerGroupName"
       FROM farmers f
       JOIN villages v ON v.id = f.village_id
       LEFT JOIN farmer_groups fg ON fg.id = f.farmer_group_id
       WHERE f.outstanding_balance > 0
       ORDER BY f.outstanding_balance DESC`,
    );
    const totalDues = roundMoney(res.rows.reduce((a, r) => a + toNum(r.outstandingBalance), 0));
    return { count: res.rows.length, totalDues, farmers: res.rows };
  },

  async getOperatorHoursReport(params: { preset?: string; startDate?: string; endDate?: string }) {
    const range = resolveDateRange(params);
    const res = await query<any>(
      `SELECT o.id AS "operatorId", o.operator_code AS "operatorCode", o.full_name AS "fullName",
              COUNT(owl.id)::int AS "jobsLogged",
              COALESCE(SUM(owl.hours_worked), 0) AS "totalHours",
              COALESCE(SUM(owl.calculated_wage), 0) AS "totalWage"
       FROM operator_work_logs owl
       JOIN operators o ON o.id = owl.operator_id
       WHERE owl.work_date >= $1 AND owl.work_date <= $2
       GROUP BY o.id, o.operator_code, o.full_name`,
      [range.startDate, range.endDate],
    );
    return {
      period: range,
      operators: res.rows.map((r) => ({
        ...r,
        totalHours: roundMoney(toNum(r.totalHours)),
        totalWage: roundMoney(toNum(r.totalWage)),
      })),
    };
  },

  async getMonthlyRevenueReport(year?: number) {
    const targetYear = year ?? new Date().getFullYear();
    const res = await query<{ month: number; revenue: string; collected: string; invoice_count: string }>(
      `SELECT EXTRACT(MONTH FROM invoice_date)::int AS month,
              COALESCE(SUM(total_amount), 0)::text AS revenue,
              COALESCE(SUM(amount_paid), 0)::text AS collected,
              COUNT(*)::text AS invoice_count
       FROM invoices
       WHERE EXTRACT(YEAR FROM invoice_date) = $1 AND status <> 'CANCELLED'
       GROUP BY EXTRACT(MONTH FROM invoice_date)`,
      [targetYear],
    );

    const byMonth = new Map(res.rows.map((r) => [r.month, r]));
    const months = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const row = byMonth.get(m);
      return {
        month: m,
        revenue: roundMoney(toNum(row?.revenue)),
        collected: roundMoney(toNum(row?.collected)),
        invoiceCount: Number(row?.invoice_count ?? 0),
      };
    });
    return { year: targetYear, months };
  },

  async getSeasonalRevenueReport() {
    const res = await query<{ season: string; bookings_count: string; revenue: string; collected: string }>(
      `SELECT b.season,
              COUNT(DISTINCT b.id)::text AS bookings_count,
              COALESCE(SUM(i.total_amount), 0)::text AS revenue,
              COALESCE(SUM(i.amount_paid), 0)::text AS collected
       FROM bookings b
       LEFT JOIN invoices i ON i.booking_id = b.id AND i.status <> 'CANCELLED'
       GROUP BY b.season`,
    );
    const map = new Map(res.rows.map((r) => [r.season, r]));
    const seasons = ['KHARIF', 'RABI', 'ZAID'].map((s) => {
      const row = map.get(s);
      return {
        season: s,
        bookingsCount: Number(row?.bookings_count ?? 0),
        revenue: roundMoney(toNum(row?.revenue)),
        collected: roundMoney(toNum(row?.collected)),
      };
    });
    return { seasons };
  },
};

export const subsidyService = {
  async listClaims() {
    const res = await query<any>(
      `SELECT sc.*, json_build_object('id', e.id, 'equipmentCode', e.equipment_code, 'name', e.name, 'purchaseCost', e.purchase_cost) AS equipment
       FROM subsidy_claims sc JOIN equipment e ON e.id = sc.equipment_id
       ORDER BY sc.created_at DESC`,
    );
    const claims = res.rows;
    const summary = {
      totalClaimAmount: roundMoney(claims.reduce((a, c) => a + toNum(c.claim_amount), 0)),
      totalReceived: roundMoney(claims.reduce((a, c) => a + toNum(c.amount_received), 0)),
      totalPending: roundMoney(claims.reduce((a, c) => a + toNum(c.pending_amount), 0)),
    };
    return { summary, claims };
  },

  async createClaim(data: any, actorId: string) {
    const eq = await queryOne('SELECT id FROM equipment WHERE id = $1', [data.equipmentId]);
    if (!eq) throw new NotFoundError('Equipment not found');

    const defaultPct = await settingsService.getNumber('subsidy.harvester_default_percent', 40);
    const subsidyPercent = data.subsidyPercent ?? defaultPct;
    const claimAmount = roundMoney((data.purchaseCost * subsidyPercent) / 100);

    return withTransaction(async (client) => {
      const claimCode = await generateDocumentCode(client, 'SUB');
      return queryOne(
        `INSERT INTO subsidy_claims (
           claim_code, equipment_id, scheme_name, eligibility_basis, purchase_cost, subsidy_percent,
           claim_amount, amount_received, pending_amount, application_ref, application_date, status, remarks, created_by_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,0,$7,$8,$9,$10,$11,$12) RETURNING *`,
        [
          claimCode, data.equipmentId, data.schemeName, data.eligibilityBasis, data.purchaseCost,
          subsidyPercent, claimAmount, data.applicationRef ?? null,
          data.applicationDate ? new Date(data.applicationDate) : null,
          data.applicationDate ? SubsidyStatus.APPLIED : SubsidyStatus.DRAFT,
          data.remarks ?? null, actorId,
        ],
        client,
      );
    });
  },

  async updateClaim(id: string, data: any) {
    const existing = await queryOne<any>('SELECT * FROM subsidy_claims WHERE id = $1', [id]);
    if (!existing) throw new NotFoundError('Subsidy claim not found');

    const claimAmount = toNum(existing.claim_amount);
    const amountReceived = data.amountReceived !== undefined ? data.amountReceived : toNum(existing.amount_received);
    if (amountReceived > claimAmount) {
      throw new BadRequestError(`Received amount (₹${amountReceived}) cannot exceed claim amount (₹${claimAmount})`);
    }
        // Once money arrives, the amount decides whether the claim is partly or fully received
    const { PARTIALLY_RECEIVED, RECEIVED, REJECTED, APPROVED } = SubsidyStatus;
    let status: SubsidyStatus = data.status ?? existing.status;
    if (status !== REJECTED) {
      if (amountReceived > 0) status = amountReceived >= claimAmount ? RECEIVED : PARTIALLY_RECEIVED;
      else if (status === RECEIVED || status === PARTIALLY_RECEIVED) status = APPROVED;
    }
    const pendingAmount = status === REJECTED ? 0 : roundMoney(claimAmount - amountReceived);

    return queryOne(
      `UPDATE subsidy_claims
       SET status = $1,
           application_ref = COALESCE($2, application_ref),
           application_date = COALESCE($3, application_date),
           approval_date = COALESCE($4, approval_date),
           remarks = COALESCE($5, remarks),
           amount_received = $6,
           pending_amount = $7,
           updated_at = NOW()
       WHERE id = $8 RETURNING *`,
      [
        status, data.applicationRef ?? null,
        data.applicationDate ? new Date(data.applicationDate) : null,
        data.approvalDate ? new Date(data.approvalDate) : null,
        data.remarks ?? null, amountReceived, pendingAmount, id,
      ],
    );
  },
};
