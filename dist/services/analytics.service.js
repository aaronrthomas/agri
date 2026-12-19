"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.subsidyService = exports.analyticsService = void 0;
const db_1 = require("../config/db");
const enums_1 = require("../types/enums");
const codeGenerator_1 = require("../utils/codeGenerator");
const date_1 = require("../utils/date");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
const settings_service_1 = require("./settings.service");
exports.analyticsService = {
    async getDashboardStats(params) {
        const range = (0, date_1.resolveDateRange)(params);
        const [farmersCount, eqStatusRes, pendingBookings, completedBookings, invPeriodRes, unpaidRes, fuelRes, maintRes, opPayRes, subsidyRes,] = await Promise.all([
            (0, db_1.queryOne)('SELECT COUNT(*)::text AS count FROM farmers'),
            (0, db_1.query)('SELECT status, COUNT(*)::text AS count FROM equipment WHERE is_active = true GROUP BY status'),
            (0, db_1.queryOne)(`SELECT COUNT(*)::text AS count FROM bookings WHERE status = 'PENDING'`),
            (0, db_1.queryOne)(`SELECT COUNT(*)::text AS count FROM bookings WHERE status = 'COMPLETED' AND updated_at >= $1 AND updated_at <= $2`, [range.startDate, range.endDate]),
            (0, db_1.queryOne)(`SELECT COALESCE(SUM(total_amount), 0)::text AS total_rev, COALESCE(SUM(amount_paid), 0)::text AS total_paid
         FROM invoices WHERE invoice_date >= $1 AND invoice_date <= $2 AND status <> 'CANCELLED'`, [range.startDate, range.endDate]),
            (0, db_1.queryOne)(`SELECT COALESCE(SUM(outstanding_balance), 0)::text AS total FROM invoices WHERE outstanding_balance > 0 AND status <> 'CANCELLED'`),
            (0, db_1.queryOne)(`SELECT COALESCE(SUM(total_cost), 0)::text AS total FROM fuel_records WHERE refill_date >= $1 AND refill_date <= $2`, [range.startDate, range.endDate]),
            (0, db_1.queryOne)(`SELECT COALESCE(SUM(total_repair_cost), 0)::text AS total FROM maintenance_records WHERE reported_date >= $1 AND reported_date <= $2`, [range.startDate, range.endDate]),
            (0, db_1.queryOne)(`SELECT COALESCE(SUM(net_amount), 0)::text AS total FROM operator_payments WHERE status = 'PAID' AND paid_at >= $1 AND paid_at <= $2`, [range.startDate, range.endDate]),
            (0, db_1.queryOne)(`SELECT COUNT(*)::text AS claim_count, COALESCE(SUM(claim_amount), 0)::text AS claimed, COALESCE(SUM(amount_received), 0)::text AS received
         FROM subsidy_claims`),
        ]);
        const statusMap = new Map();
        let totalEquipment = 0;
        for (const r of eqStatusRes.rows) {
            const c = Number(r.count);
            statusMap.set(r.status, c);
            totalEquipment += c;
        }
        const totalRevenue = (0, response_1.roundMoney)((0, response_1.toNum)(invPeriodRes?.total_rev));
        const totalCollected = (0, response_1.roundMoney)((0, response_1.toNum)(invPeriodRes?.total_paid));
        const totalOutstandingDues = (0, response_1.roundMoney)((0, response_1.toNum)(unpaidRes?.total));
        const fuelExpenses = (0, response_1.roundMoney)((0, response_1.toNum)(fuelRes?.total));
        const maintenanceExpenses = (0, response_1.roundMoney)((0, response_1.toNum)(maintRes?.total));
        const operatorExpenses = (0, response_1.roundMoney)((0, response_1.toNum)(opPayRes?.total));
        const totalOperationalExpenses = (0, response_1.roundMoney)(fuelExpenses + maintenanceExpenses + operatorExpenses);
        const subsidyClaimed = (0, response_1.roundMoney)((0, response_1.toNum)(subsidyRes?.claimed));
        const subsidyReceived = (0, response_1.roundMoney)((0, response_1.toNum)(subsidyRes?.received));
        return {
            period: range,
            farmers: { totalRegistered: Number(farmersCount?.count ?? 0) },
            equipment: {
                total: totalEquipment,
                available: statusMap.get(enums_1.EquipmentStatus.AVAILABLE) ?? 0,
                reserved: statusMap.get(enums_1.EquipmentStatus.RESERVED) ?? 0,
                currentlyRented: statusMap.get(enums_1.EquipmentStatus.IN_USE) ?? 0,
                underMaintenance: statusMap.get(enums_1.EquipmentStatus.UNDER_MAINTENANCE) ?? 0,
                outOfService: statusMap.get(enums_1.EquipmentStatus.OUT_OF_SERVICE) ?? 0,
            },
            bookings: {
                pending: Number(pendingBookings?.count ?? 0),
                completed: Number(completedBookings?.count ?? 0),
            },
            financials: {
                totalRevenue, totalCollected, totalOutstandingDues,
                fuelExpenses, maintenanceExpenses, operatorExpenses, totalOperationalExpenses,
                netOperatingMargin: (0, response_1.roundMoney)(totalRevenue - totalOperationalExpenses),
            },
            subsidies: {
                claimCount: Number(subsidyRes?.claim_count ?? 0),
                totalClaimed: subsidyClaimed,
                totalReceived: subsidyReceived,
                totalPending: (0, response_1.roundMoney)(subsidyClaimed - subsidyReceived),
            },
        };
    },
    async getMachineAnalytics(params) {
        const range = (0, date_1.resolveDateRange)(params);
        const totalDays = Math.max(1, Math.ceil((range.endDate.getTime() - range.startDate.getTime()) / 86400000));
        const theoreticalAvailableHours = totalDays * 8;
        const res = await (0, db_1.query)(`SELECT e.id AS "equipmentId", e.equipment_code AS "equipmentCode", e.name,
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
       ORDER BY COALESCE(j_agg.revenue, 0) DESC`, [range.startDate, range.endDate]);
        const machines = res.rows.map((m) => {
            const rentalHours = (0, response_1.roundMoney)((0, response_1.toNum)(m.rentalHours));
            const revenue = (0, response_1.roundMoney)((0, response_1.toNum)(m.revenue));
            const fuelExpense = (0, response_1.roundMoney)((0, response_1.toNum)(m.fuelExpense));
            const maintenanceExpense = (0, response_1.roundMoney)((0, response_1.toNum)(m.maintenanceExpense));
            const utilizationPercent = (0, response_1.roundMoney)(Math.min(100, (rentalHours / theoreticalAvailableHours) * 100));
            const isIdle = m.jobCount === 0 && m.status === enums_1.EquipmentStatus.AVAILABLE;
            return {
                ...m, rentalHours, revenue, fuelExpense, maintenanceExpense,
                utilizationPercent, isIdle,
                profitContribution: (0, response_1.roundMoney)(revenue - fuelExpense - maintenanceExpense),
            };
        });
        return { period: range, idleEquipment: machines.filter((m) => m.isIdle), machines };
    },
    async getVillageAnalytics(params) {
        const range = (0, date_1.resolveDateRange)(params);
        const res = await (0, db_1.query)(`SELECT v.id AS "villageId", v.name AS "villageName", v.district,
              COUNT(i.id)::int AS "invoiceCount",
              COALESCE(SUM(i.total_amount), 0) AS revenue,
              COALESCE(SUM(i.outstanding_balance), 0) AS "outstandingDues"
       FROM invoices i
       JOIN farmers f ON f.id = i.farmer_id
       JOIN villages v ON v.id = f.village_id
       WHERE i.invoice_date >= $1 AND i.invoice_date <= $2 AND i.status <> 'CANCELLED'
       GROUP BY v.id, v.name, v.district
       ORDER BY SUM(i.total_amount) DESC`, [range.startDate, range.endDate]);
        return {
            period: range,
            byVillage: res.rows.map((r) => ({
                ...r,
                revenue: (0, response_1.roundMoney)((0, response_1.toNum)(r.revenue)),
                outstandingDues: (0, response_1.roundMoney)((0, response_1.toNum)(r.outstandingDues)),
            })),
        };
    },
    async getFarmerBalancesReport() {
        const res = await (0, db_1.query)(`SELECT f.id, f.farmer_code AS "farmerCode", f.full_name AS "fullName",
              f.mobile_number AS "mobileNumber", f.outstanding_balance AS "outstandingBalance",
              v.name AS "villageName", v.district, fg.name AS "farmerGroupName"
       FROM farmers f
       JOIN villages v ON v.id = f.village_id
       LEFT JOIN farmer_groups fg ON fg.id = f.farmer_group_id
       WHERE f.outstanding_balance > 0
       ORDER BY f.outstanding_balance DESC`);
        const totalDues = (0, response_1.roundMoney)(res.rows.reduce((a, r) => a + (0, response_1.toNum)(r.outstandingBalance), 0));
        return { count: res.rows.length, totalDues, farmers: res.rows };
    },
    async getOperatorHoursReport(params) {
        const range = (0, date_1.resolveDateRange)(params);
        const res = await (0, db_1.query)(`SELECT o.id AS "operatorId", o.operator_code AS "operatorCode", o.full_name AS "fullName",
              COUNT(owl.id)::int AS "jobsLogged",
              COALESCE(SUM(owl.hours_worked), 0) AS "totalHours",
              COALESCE(SUM(owl.calculated_wage), 0) AS "totalWage"
       FROM operator_work_logs owl
       JOIN operators o ON o.id = owl.operator_id
       WHERE owl.work_date >= $1 AND owl.work_date <= $2
       GROUP BY o.id, o.operator_code, o.full_name`, [range.startDate, range.endDate]);
        return {
            period: range,
            operators: res.rows.map((r) => ({
                ...r,
                totalHours: (0, response_1.roundMoney)((0, response_1.toNum)(r.totalHours)),
                totalWage: (0, response_1.roundMoney)((0, response_1.toNum)(r.totalWage)),
            })),
        };
    },
    async getMonthlyRevenueReport(year) {
        const targetYear = year ?? new Date().getFullYear();
        const res = await (0, db_1.query)(`SELECT EXTRACT(MONTH FROM invoice_date)::int AS month,
              COALESCE(SUM(total_amount), 0)::text AS revenue,
              COALESCE(SUM(amount_paid), 0)::text AS collected,
              COUNT(*)::text AS invoice_count
       FROM invoices
       WHERE EXTRACT(YEAR FROM invoice_date) = $1 AND status <> 'CANCELLED'
       GROUP BY EXTRACT(MONTH FROM invoice_date)`, [targetYear]);
        const byMonth = new Map(res.rows.map((r) => [r.month, r]));
        const months = Array.from({ length: 12 }, (_, idx) => {
            const m = idx + 1;
            const row = byMonth.get(m);
            return {
                month: m,
                revenue: (0, response_1.roundMoney)((0, response_1.toNum)(row?.revenue)),
                collected: (0, response_1.roundMoney)((0, response_1.toNum)(row?.collected)),
                invoiceCount: Number(row?.invoice_count ?? 0),
            };
        });
        return { year: targetYear, months };
    },
    async getSeasonalRevenueReport() {
        const res = await (0, db_1.query)(`SELECT b.season,
              COUNT(DISTINCT b.id)::text AS bookings_count,
              COALESCE(SUM(i.total_amount), 0)::text AS revenue,
              COALESCE(SUM(i.amount_paid), 0)::text AS collected
       FROM bookings b
       LEFT JOIN invoices i ON i.booking_id = b.id AND i.status <> 'CANCELLED'
       GROUP BY b.season`);
        const map = new Map(res.rows.map((r) => [r.season, r]));
        const seasons = ['KHARIF', 'RABI', 'ZAID'].map((s) => {
            const row = map.get(s);
            return {
                season: s,
                bookingsCount: Number(row?.bookings_count ?? 0),
                revenue: (0, response_1.roundMoney)((0, response_1.toNum)(row?.revenue)),
                collected: (0, response_1.roundMoney)((0, response_1.toNum)(row?.collected)),
            };
        });
        return { seasons };
    },
};
exports.subsidyService = {
    async listClaims() {
        const res = await (0, db_1.query)(`SELECT sc.*, json_build_object('id', e.id, 'equipmentCode', e.equipment_code, 'name', e.name, 'purchaseCost', e.purchase_cost) AS equipment
       FROM subsidy_claims sc JOIN equipment e ON e.id = sc.equipment_id
       ORDER BY sc.created_at DESC`);
        const claims = res.rows;
        const summary = {
            totalClaimAmount: (0, response_1.roundMoney)(claims.reduce((a, c) => a + (0, response_1.toNum)(c.claim_amount), 0)),
            totalReceived: (0, response_1.roundMoney)(claims.reduce((a, c) => a + (0, response_1.toNum)(c.amount_received), 0)),
            totalPending: (0, response_1.roundMoney)(claims.reduce((a, c) => a + (0, response_1.toNum)(c.pending_amount), 0)),
        };
        return { summary, claims };
    },
    async createClaim(data, actorId) {
        const eq = await (0, db_1.queryOne)('SELECT id FROM equipment WHERE id = $1', [data.equipmentId]);
        if (!eq)
            throw new errors_1.NotFoundError('Equipment not found');
        const defaultPct = await settings_service_1.settingsService.getNumber('subsidy.harvester_default_percent', 40);
        const subsidyPercent = data.subsidyPercent ?? defaultPct;
        const claimAmount = (0, response_1.roundMoney)((data.purchaseCost * subsidyPercent) / 100);
        return (0, db_1.withTransaction)(async (client) => {
            const claimCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'SUB');
            return (0, db_1.queryOne)(`INSERT INTO subsidy_claims (
           claim_code, equipment_id, scheme_name, eligibility_basis, purchase_cost, subsidy_percent,
           claim_amount, amount_received, pending_amount, application_ref, application_date, status, remarks, created_by_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,0,$7,$8,$9,$10,$11,$12) RETURNING *`, [
                claimCode, data.equipmentId, data.schemeName, data.eligibilityBasis, data.purchaseCost,
                subsidyPercent, claimAmount, data.applicationRef ?? null,
                data.applicationDate ? new Date(data.applicationDate) : null,
                data.applicationDate ? enums_1.SubsidyStatus.APPLIED : enums_1.SubsidyStatus.DRAFT,
                data.remarks ?? null, actorId,
            ], client);
        });
    },
    async updateClaim(id, data) {
        const existing = await (0, db_1.queryOne)('SELECT * FROM subsidy_claims WHERE id = $1', [id]);
        if (!existing)
            throw new errors_1.NotFoundError('Subsidy claim not found');
        const claimAmount = (0, response_1.toNum)(existing.claim_amount);
        const amountReceived = data.amountReceived !== undefined ? data.amountReceived : (0, response_1.toNum)(existing.amount_received);
        if (amountReceived > claimAmount) {
            throw new errors_1.BadRequestError(`Received amount (₹${amountReceived}) cannot exceed claim amount (₹${claimAmount})`);
        }
        const pendingAmount = (0, response_1.roundMoney)(claimAmount - amountReceived);
        return (0, db_1.queryOne)(`UPDATE subsidy_claims
       SET status = COALESCE($1, status),
           application_ref = COALESCE($2, application_ref),
           approval_date = COALESCE($3, approval_date),
           remarks = COALESCE($4, remarks),
           amount_received = $5,
           pending_amount = $6,
           updated_at = NOW()
       WHERE id = $7 RETURNING *`, [
            data.status ?? null, data.applicationRef ?? null,
            data.approvalDate ? new Date(data.approvalDate) : null,
            data.remarks ?? null, amountReceived, pendingAmount, id,
        ]);
    },
};
//# sourceMappingURL=analytics.service.js.map