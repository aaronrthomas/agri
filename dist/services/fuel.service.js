"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fuelService = void 0;
const db_1 = require("../config/db");
const codeGenerator_1 = require("../utils/codeGenerator");
const errors_1 = require("../utils/errors");
const response_1 = require("../utils/response");
exports.fuelService = {
    async listFuelRecords(params) {
        const conds = [];
        const values = [];
        if (typeof params.equipmentId === 'string') {
            values.push(params.equipmentId);
            conds.push(`fr.equipment_id = $${values.length}`);
        }
        if (typeof params.jobId === 'string') {
            values.push(params.jobId);
            conds.push(`fr.job_id = $${values.length}`);
        }
        if (typeof params.startDate === 'string' && typeof params.endDate === 'string') {
            values.push(new Date(params.startDate), new Date(params.endDate));
            conds.push(`fr.refill_date >= $${values.length - 1} AND fr.refill_date <= $${values.length}`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await (0, db_1.query)(`SELECT fr.*, e.equipment_code AS "equipmentCode", e.name AS "equipmentName",
              j.job_code AS "jobCode", o.operator_code AS "operatorCode", o.full_name AS "operatorName"
       FROM fuel_records fr
       JOIN equipment e ON e.id = fr.equipment_id
       LEFT JOIN jobs j ON j.id = fr.job_id
       LEFT JOIN operators o ON o.id = fr.operator_id
       ${where}
       ORDER BY fr.refill_date DESC`, values);
        return res.rows;
    },
    async createFuelRecord(data, receiptPhotoPath) {
        const eq = await (0, db_1.queryOne)('SELECT id FROM equipment WHERE id = $1', [data.equipmentId]);
        if (!eq)
            throw new errors_1.NotFoundError('Equipment not found');
        const ratePerLiter = data.ratePerLiter ?? (data.quantityLiters > 0 ? (0, response_1.roundMoney)(data.totalCost / data.quantityLiters) : null);
        return (0, db_1.withTransaction)(async (client) => {
            const fuelCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'FUL');
            return (0, db_1.queryOne)(`INSERT INTO fuel_records (
           fuel_code, equipment_id, job_id, operator_id, refill_date, quantity_liters,
           rate_per_liter, total_cost, meter_reading, supplier_name, receipt_photo_path, remarks
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`, [
                fuelCode, data.equipmentId, data.jobId ?? null, data.operatorId ?? null,
                data.refillDate ? new Date(data.refillDate) : new Date(),
                data.quantityLiters, ratePerLiter, data.totalCost, data.meterReading,
                data.supplierName ?? null, receiptPhotoPath ?? null, data.remarks ?? null,
            ], client);
        });
    },
    async getFuelCostByJob(jobId) {
        const res = await (0, db_1.query)('SELECT * FROM fuel_records WHERE job_id = $1 ORDER BY refill_date DESC', [jobId]);
        const totalLiters = (0, response_1.roundMoney)(res.rows.reduce((a, r) => a + (0, response_1.toNum)(r.quantity_liters), 0));
        const totalCost = (0, response_1.roundMoney)(res.rows.reduce((a, r) => a + (0, response_1.toNum)(r.total_cost), 0));
        return { jobId, refillCount: res.rows.length, totalLiters, totalCost, records: res.rows };
    },
    async getEquipmentFuelReport(params) {
        const values = [];
        const where = params.startDate && params.endDate
            ? (values.push(new Date(params.startDate), new Date(params.endDate)), 'WHERE fr.refill_date >= $1 AND fr.refill_date <= $2')
            : '';
        const res = await (0, db_1.query)(`SELECT e.id AS "equipmentId", e.equipment_code AS "equipmentCode", e.name AS "equipmentName",
              COUNT(fr.id)::int AS "refillCount",
              COALESCE(SUM(fr.quantity_liters), 0) AS "totalLiters",
              COALESCE(SUM(fr.total_cost), 0) AS "totalCost"
       FROM fuel_records fr
       JOIN equipment e ON e.id = fr.equipment_id
       ${where}
       GROUP BY e.id, e.equipment_code, e.name
       ORDER BY SUM(fr.total_cost) DESC`, values);
        const byEquipment = res.rows.map((r) => ({
            ...r,
            totalLiters: (0, response_1.roundMoney)((0, response_1.toNum)(r.totalLiters)),
            totalCost: (0, response_1.roundMoney)((0, response_1.toNum)(r.totalCost)),
        }));
        const grandTotalCost = (0, response_1.roundMoney)(byEquipment.reduce((a, s) => a + s.totalCost, 0));
        const grandTotalLiters = (0, response_1.roundMoney)(byEquipment.reduce((a, s) => a + s.totalLiters, 0));
        return { grandTotalCost, grandTotalLiters, byEquipment };
    },
};
//# sourceMappingURL=fuel.service.js.map