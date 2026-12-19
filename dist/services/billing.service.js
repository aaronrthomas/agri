"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.paymentService = exports.billingService = exports.toolRentalService = void 0;
const db_1 = require("../config/db");
const enums_1 = require("../types/enums");
const codeGenerator_1 = require("../utils/codeGenerator");
const errors_1 = require("../utils/errors");
const pdf_1 = require("../utils/pdf");
const response_1 = require("../utils/response");
const audit_service_1 = require("./audit.service");
const billing_calculator_1 = require("./billing-calculator");
const notification_service_1 = require("./notification.service");
const settings_service_1 = require("./settings.service");
exports.toolRentalService = {
    async listRentals(params) {
        const conds = [];
        const values = [];
        if (typeof params.status === 'string') {
            values.push(params.status);
            conds.push(`tr.status = $${values.length}`);
        }
        if (typeof params.farmerId === 'string') {
            values.push(params.farmerId);
            conds.push(`tr.farmer_id = $${values.length}`);
        }
        if (typeof params.equipmentId === 'string') {
            values.push(params.equipmentId);
            conds.push(`tr.equipment_id = $${values.length}`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await (0, db_1.query)(`SELECT tr.*,
              json_build_object('id', e.id, 'equipmentCode', e.equipment_code, 'name', e.name, 'status', e.status) AS equipment,
              json_build_object('id', f.id, 'farmerCode', f.farmer_code, 'fullName', f.full_name, 'mobileNumber', f.mobile_number) AS farmer
       FROM tool_rentals tr
       JOIN equipment e ON e.id = tr.equipment_id
       JOIN farmers f ON f.id = tr.farmer_id
       ${where}
       ORDER BY tr.issue_date DESC`, values);
        return res.rows;
    },
    async listOverdue() {
        const res = await (0, db_1.query)(`SELECT tr.*, e.equipment_code AS "equipmentCode", e.name AS "equipmentName",
              f.farmer_code AS "farmerCode", f.full_name AS "farmerName", f.mobile_number AS "farmerMobile"
       FROM tool_rentals tr
       JOIN equipment e ON e.id = tr.equipment_id
       JOIN farmers f ON f.id = tr.farmer_id
       WHERE tr.status IN ('CHECKED_OUT', 'OVERDUE') AND tr.expected_return_date < NOW()
       ORDER BY tr.expected_return_date ASC`);
        return res.rows;
    },
    async checkoutTool(data, actorId) {
        const issueDate = data.issueDate ? new Date(data.issueDate) : new Date();
        const expectedReturnDate = new Date(data.expectedReturnDate);
        if (expectedReturnDate < issueDate) {
            throw new errors_1.BadRequestError('Expected return date cannot be before issue date');
        }
        const [defaultDeposit, defaultLateFee, farmer] = await Promise.all([
            settings_service_1.settingsService.getNumber('small_tool.default_deposit_amount', 1000),
            settings_service_1.settingsService.getNumber('small_tool.default_late_fee_per_day', 100),
            (0, db_1.queryOne)('SELECT * FROM farmers WHERE id = $1', [data.farmerId]),
        ]);
        if (!farmer)
            throw new errors_1.NotFoundError('Farmer not found');
        const rateRow = await (0, db_1.queryOne)(`SELECT rc.rate_amount FROM rate_cards rc
       JOIN rental_services rs ON rs.id = rc.rental_service_id
       WHERE rs.code = 'SMALL_TOOLS' AND rc.is_active = true
         AND (rc.farmer_group_id = $1 OR rc.farmer_group_id IS NULL)
       ORDER BY rc.farmer_group_id NULLS LAST LIMIT 1`, [farmer.farmer_group_id ?? null]);
        const dailyRate = data.dailyRateOverride ?? (rateRow ? (0, response_1.toNum)(rateRow.rate_amount) : 300);
        const lateFeePerDay = data.lateFeePerDayOverride ?? defaultLateFee;
        return (0, db_1.withTransaction)(async (client) => {
            const eq = await (0, db_1.queryOne)('SELECT id, status, default_deposit_amt FROM equipment WHERE id = $1 FOR UPDATE', [data.equipmentId], client);
            if (!eq)
                throw new errors_1.NotFoundError('Equipment not found');
            if (eq.status !== enums_1.EquipmentStatus.AVAILABLE) {
                throw new errors_1.ConflictError(`Tool is currently ${eq.status} and cannot be checked out`);
            }
            const depositAmount = data.depositAmountOverride ?? (eq.default_deposit_amt ? (0, response_1.toNum)(eq.default_deposit_amt) : defaultDeposit);
            const rentalCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'TRL');
            const rental = await (0, db_1.queryOne)(`INSERT INTO tool_rentals (
           rental_code, equipment_id, farmer_id, issue_date, expected_return_date,
           daily_rate, late_fee_per_day, deposit_amount, checkout_condition, checkout_remarks,
           status, issued_by_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'CHECKED_OUT',$11) RETURNING *`, [
                rentalCode, data.equipmentId, data.farmerId, issueDate, expectedReturnDate,
                dailyRate, lateFeePerDay, depositAmount, data.checkoutCondition,
                data.checkoutRemarks ?? null, actorId,
            ], client);
            await (0, db_1.query)(`UPDATE equipment SET status = 'IN_USE', updated_at = NOW() WHERE id = $1`, [data.equipmentId], client);
            await (0, db_1.query)(`INSERT INTO farmer_ledger (farmer_id, entry_type, debit_amount, credit_amount, balance_after, description, created_by_id)
         VALUES ($1, $2, 0, 0, $3, $4, $5)`, [
                farmer.id, enums_1.LedgerEntryType.DEPOSIT_COLLECTED, (0, response_1.toNum)(farmer.outstanding_balance),
                `Security deposit collected (₹${depositAmount}) for tool rental ${rentalCode}`, actorId,
            ], client);
            await audit_service_1.auditService.log({ userId: actorId, action: 'CHECKOUT_TOOL', entityType: 'TOOL_RENTAL', entityId: rental.id, newValues: { rentalCode, depositAmount, dailyRate } }, client);
            return rental;
        });
    },
    async returnTool(id, data, actorId) {
        const rental = await (0, db_1.queryOne)(`SELECT tr.*, f.outstanding_balance AS farmer_balance
       FROM tool_rentals tr JOIN farmers f ON f.id = tr.farmer_id WHERE tr.id = $1`, [id]);
        if (!rental)
            throw new errors_1.NotFoundError('Tool rental record not found');
        if (rental.status === enums_1.ToolRentalStatus.RETURNED || rental.status === enums_1.ToolRentalStatus.CANCELLED) {
            throw new errors_1.BadRequestError(`Tool rental is already ${rental.status}`);
        }
        const actualReturnDate = data.actualReturnDate ? new Date(data.actualReturnDate) : new Date();
        const calc = (0, billing_calculator_1.calculateToolReturnCharges)({
            dailyRate: (0, response_1.toNum)(rental.daily_rate),
            lateFeePerDay: (0, response_1.toNum)(rental.late_fee_per_day),
            depositAmount: (0, response_1.toNum)(rental.deposit_amount),
            issueDate: new Date(rental.issue_date),
            expectedReturnDate: new Date(rental.expected_return_date),
            actualReturnDate,
            damageCharge: data.damageCharge ?? 0,
        });
        const updated = await (0, db_1.withTransaction)(async (client) => {
            const res = await (0, db_1.queryOne)(`UPDATE tool_rentals
         SET actual_return_date = $1, return_condition = $2, rental_days = $3, late_days = $4,
             base_rental_charge = $5, late_fee_amount = $6, damage_charge = $7, total_charges = $8,
             deposit_deducted = $9, refundable_balance = $10, additional_due = $11,
             return_remarks = $12, status = 'RETURNED', returned_by_id = $13, updated_at = NOW()
         WHERE id = $14 RETURNING *`, [
                actualReturnDate, data.returnCondition, calc.rentalDays, calc.lateDays,
                calc.baseRentalCharge, calc.lateFeeAmount, calc.damageCharge, calc.totalCharges,
                calc.depositDeducted, calc.refundableBalance, calc.additionalDue,
                data.returnRemarks ?? null, actorId, id,
            ], client);
            const nextEqStatus = data.returnCondition === 'DAMAGED' ? 'UNDER_MAINTENANCE' : 'AVAILABLE';
            await (0, db_1.query)(`UPDATE equipment SET status = $1, condition = $2, updated_at = NOW() WHERE id = $3`, [nextEqStatus, data.returnCondition, rental.equipment_id], client);
            if (calc.refundableBalance > 0) {
                await (0, db_1.query)(`INSERT INTO farmer_ledger (farmer_id, entry_type, debit_amount, credit_amount, balance_after, description, created_by_id)
           VALUES ($1, $2, 0, 0, $3, $4, $5)`, [
                    rental.farmer_id, enums_1.LedgerEntryType.DEPOSIT_REFUNDED, (0, response_1.toNum)(rental.farmer_balance),
                    `Refundable deposit balance (₹${calc.refundableBalance}) for tool return ${rental.rental_code}`, actorId,
                ], client);
            }
            await audit_service_1.auditService.log({ userId: actorId, action: 'RETURN_TOOL', entityType: 'TOOL_RENTAL', entityId: id, newValues: calc }, client);
            return res;
        });
        let invoice = null;
        if (data.autoGenerateInvoice !== false) {
            invoice = await exports.billingService.generateInvoiceFromToolRental(id, actorId);
        }
        return { rental: updated, charges: calc, invoice };
    },
};
exports.billingService = {
    async generateInvoiceFromJob(data, actorId) {
        const job = await (0, db_1.queryOne)(`SELECT j.id, j.job_code, j.booking_id,
              b.farmer_id, b.billing_unit, b.agreed_rate, b.field_area_acres,
              rs.name AS service_name, rs.tax_applicable, rs.tax_rate_percent,
              e.equipment_code,
              jm.start_hour_meter, jm.end_hour_meter, jm.completed_area_acres, jm.billable_acres
       FROM jobs j
       JOIN bookings b ON b.id = j.booking_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       JOIN equipment e ON e.id = j.equipment_id
       LEFT JOIN job_measurements jm ON jm.job_id = j.id
       WHERE j.id = $1`, [data.jobId]);
        if (!job)
            throw new errors_1.NotFoundError('Job not found');
        if (job.start_hour_meter === null || job.start_hour_meter === undefined) {
            throw new errors_1.BadRequestError('Job measurements are missing. Submit the job before generating an invoice.');
        }
        const existing = await (0, db_1.queryOne)(`SELECT invoice_number FROM invoices WHERE job_id = $1 AND status <> 'CANCELLED' LIMIT 1`, [job.id]);
        if (existing)
            throw new errors_1.ConflictError(`Invoice ${existing.invoice_number} already exists for this job`);
        const [defaultTaxFlag, defaultTaxRate, dueDays] = await Promise.all([
            settings_service_1.settingsService.getBoolean('billing.default_tax_applicable', false),
            settings_service_1.settingsService.getNumber('billing.default_tax_rate_percent', 0),
            settings_service_1.settingsService.getNumber('billing.invoice_due_days', 15),
        ]);
        const taxApplicable = data.taxApplicableOverride ?? (Boolean(job.tax_applicable) || defaultTaxFlag);
        const taxRatePercent = data.taxRatePercentOverride ?? ((0, response_1.toNum)(job.tax_rate_percent) || defaultTaxRate);
        const calc = (0, billing_calculator_1.calculateJobBilling)({
            billingUnit: job.billing_unit,
            agreedRate: (0, response_1.toNum)(job.agreed_rate),
            startHourMeter: (0, response_1.toNum)(job.start_hour_meter),
            endHourMeter: (0, response_1.toNum)(job.end_hour_meter ?? job.start_hour_meter),
            completedAreaAcres: (0, response_1.toNum)(job.billable_acres || job.field_area_acres),
            additionalCharges: data.additionalCharges ?? 0,
            discountAmount: data.discountAmount ?? 0,
            taxApplicable,
            taxRatePercent,
            depositAdjustment: 0,
        });
        const invoiceDate = new Date();
        const dueDate = new Date(invoiceDate.getTime() + dueDays * 86400000);
        return (0, db_1.withTransaction)(async (client) => {
            const invoiceNumber = await (0, codeGenerator_1.generateDocumentCode)(client, 'INV');
            const status = calc.totalAmount === 0 ? enums_1.InvoiceStatus.PAID : enums_1.InvoiceStatus.ISSUED;
            const invoice = await (0, db_1.queryOne)(`INSERT INTO invoices (
           invoice_number, source_type, farmer_id, booking_id, job_id, invoice_date, due_date,
           field_area_acres, total_operating_hours, applied_rate, billing_unit,
           rental_amount, additional_charges, discount_amount, tax_applicable, tax_rate_percent,
           tax_amount, deposit_adjustment, total_amount, amount_paid, outstanding_balance,
           status, notes, created_by_id
         ) VALUES ($1,'JOB',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,0,$17,0,$17,$18,$19,$20)
         RETURNING *`, [
                invoiceNumber, job.farmer_id, job.booking_id, job.id, invoiceDate, dueDate,
                job.completed_area_acres, calc.totalOperatingHours, job.agreed_rate, job.billing_unit,
                calc.rentalAmount, calc.additionalCharges, calc.discountAmount, taxApplicable, taxRatePercent,
                calc.taxAmount, calc.totalAmount, status, data.notes ?? null, actorId,
            ], client);
            await (0, db_1.query)(`INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
         VALUES ($1,$2,'RENTAL',$3,$4,$5,$6)`, [invoice.id, `${job.service_name} (${job.equipment_code})`, calc.billableQuantity, calc.unitLabel, (0, response_1.toNum)(job.agreed_rate), calc.rentalAmount], client);
            if (calc.additionalCharges > 0) {
                await (0, db_1.query)(`INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
           VALUES ($1,'Additional Charges','ADDITIONAL',1,'FLAT',$2,$2)`, [invoice.id, calc.additionalCharges], client);
            }
            const fRow = await (0, db_1.queryOne)('SELECT outstanding_balance FROM farmers WHERE id = $1 FOR UPDATE', [job.farmer_id], client);
            const newBalance = (0, response_1.roundMoney)((0, response_1.toNum)(fRow?.outstanding_balance) + calc.totalAmount);
            await (0, db_1.query)('UPDATE farmers SET outstanding_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, job.farmer_id], client);
            await (0, db_1.query)(`INSERT INTO farmer_ledger (farmer_id, entry_type, invoice_id, debit_amount, credit_amount, balance_after, description, created_by_id)
         VALUES ($1,$2,$3,$4,0,$5,$6,$7)`, [job.farmer_id, enums_1.LedgerEntryType.INVOICE_DEBIT, invoice.id, calc.totalAmount, newBalance, `Invoice ${invoiceNumber} for job ${job.job_code}`, actorId], client);
            await audit_service_1.auditService.log({ userId: actorId, action: 'GENERATE_INVOICE', entityType: 'INVOICE', entityId: invoice.id, newValues: { invoiceNumber, totalAmount: calc.totalAmount, sourceType: 'JOB' } }, client);
            return invoice;
        });
    },
    async generateInvoiceFromToolRental(toolRentalId, actorId) {
        const rental = await (0, db_1.queryOne)(`SELECT tr.*, e.name AS equipment_name, e.equipment_code
       FROM tool_rentals tr JOIN equipment e ON e.id = tr.equipment_id
       WHERE tr.id = $1`, [toolRentalId]);
        if (!rental)
            throw new errors_1.NotFoundError('Tool rental not found');
        if (rental.status !== enums_1.ToolRentalStatus.RETURNED) {
            throw new errors_1.BadRequestError('Tool must be returned before generating its final invoice');
        }
        const existing = await (0, db_1.queryOne)(`SELECT * FROM invoices WHERE tool_rental_id = $1 AND status <> 'CANCELLED' LIMIT 1`, [toolRentalId]);
        if (existing)
            return existing;
        const dueDays = await settings_service_1.settingsService.getNumber('billing.invoice_due_days', 15);
        const invoiceDate = new Date();
        const dueDate = new Date(invoiceDate.getTime() + dueDays * 86400000);
        const additionalCharges = (0, response_1.roundMoney)((0, response_1.toNum)(rental.late_fee_amount) + (0, response_1.toNum)(rental.damage_charge));
        const depositDeducted = (0, response_1.toNum)(rental.deposit_deducted);
        const netPayable = (0, response_1.toNum)(rental.additional_due);
        return (0, db_1.withTransaction)(async (client) => {
            const invoiceNumber = await (0, codeGenerator_1.generateDocumentCode)(client, 'INV');
            const status = netPayable === 0 ? enums_1.InvoiceStatus.PAID : enums_1.InvoiceStatus.ISSUED;
            const invoice = await (0, db_1.queryOne)(`INSERT INTO invoices (
           invoice_number, source_type, farmer_id, tool_rental_id, invoice_date, due_date,
           applied_rate, billing_unit, rental_amount, additional_charges, discount_amount,
           tax_applicable, tax_rate_percent, tax_amount, deposit_adjustment,
           total_amount, amount_paid, outstanding_balance, status, notes, created_by_id
         ) VALUES ($1,'TOOL_RENTAL',$2,$3,$4,$5,$6,'DAY',$7,$8,0,false,0,0,$9,$10,0,$10,$11,$12,$13)
         RETURNING *`, [
                invoiceNumber, rental.farmer_id, rental.id, invoiceDate, dueDate,
                rental.daily_rate, rental.base_rental_charge, additionalCharges, depositDeducted,
                netPayable, status,
                `Deposit ₹${(0, response_1.toNum)(rental.deposit_amount)} applied; Refundable balance: ₹${(0, response_1.toNum)(rental.refundable_balance)}`,
                actorId,
            ], client);
            await (0, db_1.query)(`INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
         VALUES ($1,$2,'RENTAL',$3,'DAY',$4,$5)`, [invoice.id, `${rental.equipment_name} (${rental.equipment_code}) rental`, rental.rental_days, (0, response_1.toNum)(rental.daily_rate), (0, response_1.toNum)(rental.base_rental_charge)], client);
            if ((0, response_1.toNum)(rental.late_fee_amount) > 0) {
                await (0, db_1.query)(`INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
           VALUES ($1,$2,'LATE_FEE',$3,'DAY',$4,$5)`, [invoice.id, `Late return fee (${rental.late_days} day(s))`, rental.late_days, (0, response_1.toNum)(rental.late_fee_per_day), (0, response_1.toNum)(rental.late_fee_amount)], client);
            }
            if ((0, response_1.toNum)(rental.damage_charge) > 0) {
                await (0, db_1.query)(`INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
           VALUES ($1,'Damage / Repair Charge','DAMAGE',1,'FLAT',$2,$2)`, [invoice.id, (0, response_1.toNum)(rental.damage_charge)], client);
            }
            if (netPayable > 0) {
                const fRow = await (0, db_1.queryOne)('SELECT outstanding_balance FROM farmers WHERE id = $1 FOR UPDATE', [rental.farmer_id], client);
                const newBalance = (0, response_1.roundMoney)((0, response_1.toNum)(fRow?.outstanding_balance) + netPayable);
                await (0, db_1.query)('UPDATE farmers SET outstanding_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, rental.farmer_id], client);
                await (0, db_1.query)(`INSERT INTO farmer_ledger (farmer_id, entry_type, invoice_id, debit_amount, credit_amount, balance_after, description, created_by_id)
           VALUES ($1,$2,$3,$4,0,$5,$6,$7)`, [rental.farmer_id, enums_1.LedgerEntryType.INVOICE_DEBIT, invoice.id, netPayable, newBalance, `Tool rental invoice ${invoiceNumber} (after ₹${depositDeducted} deposit deduction)`, actorId], client);
            }
            return invoice;
        });
    },
    async listInvoices(params) {
        const conds = [];
        const values = [];
        if (typeof params.farmerId === 'string') {
            values.push(params.farmerId);
            conds.push(`i.farmer_id = $${values.length}`);
        }
        if (typeof params.status === 'string') {
            values.push(params.status);
            conds.push(`i.status = $${values.length}`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await (0, db_1.query)(`SELECT i.*,
              json_build_object('id', f.id, 'farmerCode', f.farmer_code, 'fullName', f.full_name, 'mobileNumber', f.mobile_number) AS farmer
       FROM invoices i JOIN farmers f ON f.id = i.farmer_id
       ${where} ORDER BY i.invoice_date DESC`, values);
        return res.rows;
    },
    async getInvoiceById(id) {
        const inv = await (0, db_1.queryOne)(`SELECT i.*, f.full_name AS farmer_name, f.farmer_code, f.mobile_number AS farmer_mobile,
              v.name AS village_name, b.booking_code, j.job_code,
              COALESCE(je.name, tre.name) AS equipment_name
       FROM invoices i
       JOIN farmers f ON f.id = i.farmer_id
       JOIN villages v ON v.id = f.village_id
       LEFT JOIN bookings b ON b.id = i.booking_id
       LEFT JOIN jobs j ON j.id = i.job_id
       LEFT JOIN equipment je ON je.id = j.equipment_id
       LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
       LEFT JOIN equipment tre ON tre.id = tr.equipment_id
       WHERE i.id = $1`, [id]);
        if (!inv)
            throw new errors_1.NotFoundError('Invoice not found');
        const [items, payments] = await Promise.all([
            (0, db_1.query)('SELECT * FROM invoice_items WHERE invoice_id = $1', [id]),
            (0, db_1.query)('SELECT * FROM payments WHERE invoice_id = $1 ORDER BY payment_date DESC', [id]),
        ]);
        return { ...inv, items: items.rows, payments: payments.rows };
    },
    async generateInvoicePdfFile(id) {
        const inv = await this.getInvoiceById(id);
        const [orgName, orgAddress, orgPhone] = await Promise.all([
            settings_service_1.settingsService.getString('organization.name', 'Kisan Seva Agri Equipment Rental Center'),
            settings_service_1.settingsService.getString('organization.address', 'Local Office'),
            settings_service_1.settingsService.getString('organization.phone', ''),
        ]);
        const pdfPath = await (0, pdf_1.generateInvoicePdf)({
            invoiceNumber: inv.invoice_number,
            invoiceDate: new Date(inv.invoice_date),
            dueDate: inv.due_date ? new Date(inv.due_date) : null,
            orgName, orgAddress, orgPhone,
            farmerName: inv.farmer_name, farmerCode: inv.farmer_code,
            farmerMobile: inv.farmer_mobile, villageName: inv.village_name,
            sourceType: inv.source_type, bookingCode: inv.booking_code, jobCode: inv.job_code,
            equipmentName: inv.equipment_name,
            fieldAreaAcres: inv.field_area_acres !== null ? (0, response_1.toNum)(inv.field_area_acres) : null,
            totalOperatingHours: inv.total_operating_hours !== null ? (0, response_1.toNum)(inv.total_operating_hours) : null,
            items: inv.items.map((it) => ({
                description: it.description, quantity: (0, response_1.toNum)(it.quantity), unit: it.unit,
                unitRate: (0, response_1.toNum)(it.unit_rate), amount: (0, response_1.toNum)(it.amount),
            })),
            rentalAmount: (0, response_1.toNum)(inv.rental_amount), additionalCharges: (0, response_1.toNum)(inv.additional_charges),
            discountAmount: (0, response_1.toNum)(inv.discount_amount), taxApplicable: Boolean(inv.tax_applicable),
            taxRatePercent: (0, response_1.toNum)(inv.tax_rate_percent), taxAmount: (0, response_1.toNum)(inv.tax_amount),
            depositAdjustment: (0, response_1.toNum)(inv.deposit_adjustment), totalAmount: (0, response_1.toNum)(inv.total_amount),
            amountPaid: (0, response_1.toNum)(inv.amount_paid), outstandingBalance: (0, response_1.toNum)(inv.outstanding_balance),
            status: inv.status, notes: inv.notes,
        });
        await (0, db_1.query)('UPDATE invoices SET pdf_path = $1, updated_at = NOW() WHERE id = $2', [pdfPath, id]);
        return pdfPath;
    },
};
exports.paymentService = {
    async recordPayment(data, actorId) {
        const farmer = await (0, db_1.queryOne)('SELECT * FROM farmers WHERE id = $1', [data.farmerId]);
        if (!farmer)
            throw new errors_1.NotFoundError('Farmer not found');
        const result = await (0, db_1.withTransaction)(async (client) => {
            let inv = null;
            if (data.invoiceId) {
                inv = await (0, db_1.queryOne)('SELECT id, invoice_number, farmer_id, total_amount, amount_paid, outstanding_balance, status FROM invoices WHERE id = $1 FOR UPDATE', [data.invoiceId], client);
                if (!inv)
                    throw new errors_1.NotFoundError('Invoice not found');
                if (inv.farmer_id !== data.farmerId)
                    throw new errors_1.BadRequestError('Invoice does not belong to the specified farmer');
                if (inv.status === enums_1.InvoiceStatus.CANCELLED)
                    throw new errors_1.BadRequestError('Cannot record payment against a cancelled invoice');
                if (data.amountPaid > (0, response_1.toNum)(inv.outstanding_balance) + 0.01) {
                    throw new errors_1.BadRequestError(`Payment (₹${data.amountPaid}) exceeds invoice outstanding balance (₹${(0, response_1.toNum)(inv.outstanding_balance)})`);
                }
            }
            const paymentCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'PAY');
            const payment = await (0, db_1.queryOne)(`INSERT INTO payments (
           payment_code, farmer_id, invoice_id, amount_paid, payment_method, transaction_ref,
           payment_date, status, recorded_by_id, remarks
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,'COMPLETED',$8,$9) RETURNING *`, [
                paymentCode, data.farmerId, data.invoiceId ?? null, data.amountPaid,
                data.paymentMethod, data.transactionRef ?? null,
                data.paymentDate ? new Date(data.paymentDate) : new Date(), actorId, data.remarks ?? null,
            ], client);
            if (inv) {
                const newPaid = (0, response_1.roundMoney)((0, response_1.toNum)(inv.amount_paid) + data.amountPaid);
                const newOutstanding = (0, response_1.roundMoney)(Math.max(0, (0, response_1.toNum)(inv.total_amount) - newPaid));
                const newStatus = newOutstanding === 0 ? enums_1.InvoiceStatus.PAID : enums_1.InvoiceStatus.PARTIALLY_PAID;
                await (0, db_1.query)('UPDATE invoices SET amount_paid = $1, outstanding_balance = $2, status = $3, updated_at = NOW() WHERE id = $4', [newPaid, newOutstanding, newStatus, inv.id], client);
            }
            const fRow = await (0, db_1.queryOne)('SELECT outstanding_balance FROM farmers WHERE id = $1 FOR UPDATE', [data.farmerId], client);
            const newBalance = (0, response_1.roundMoney)((0, response_1.toNum)(fRow?.outstanding_balance) - data.amountPaid);
            await (0, db_1.query)('UPDATE farmers SET outstanding_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, data.farmerId], client);
            await (0, db_1.query)(`INSERT INTO farmer_ledger (farmer_id, entry_type, invoice_id, payment_id, debit_amount, credit_amount, balance_after, description, created_by_id)
         VALUES ($1,$2,$3,$4,0,$5,$6,$7,$8)`, [
                data.farmerId, enums_1.LedgerEntryType.PAYMENT_CREDIT, data.invoiceId ?? null, payment.id,
                data.amountPaid, newBalance,
                `Payment ${paymentCode} received via ${data.paymentMethod}${inv ? ` for ${inv.invoice_number}` : ''}`,
                actorId,
            ], client);
            await audit_service_1.auditService.log({ userId: actorId, action: 'RECORD_PAYMENT', entityType: 'PAYMENT', entityId: payment.id, newValues: { paymentCode, amountPaid: data.amountPaid, method: data.paymentMethod } }, client);
            return { payment, invoiceNumber: inv?.invoice_number ?? null };
        });
        try {
            const [orgName, orgAddress] = await Promise.all([
                settings_service_1.settingsService.getString('organization.name', 'Kisan Seva Agri Equipment Rental Center'),
                settings_service_1.settingsService.getString('organization.address', 'Local Office'),
            ]);
            const receiptPdfPath = await (0, pdf_1.generateReceiptPdf)({
                paymentCode: result.payment.payment_code,
                paymentDate: new Date(result.payment.payment_date),
                orgName, orgAddress,
                farmerName: farmer.full_name, farmerCode: farmer.farmer_code,
                invoiceNumber: result.invoiceNumber,
                amountPaid: (0, response_1.toNum)(result.payment.amount_paid),
                paymentMethod: result.payment.payment_method,
                transactionRef: result.payment.transaction_ref,
                remarks: result.payment.remarks,
            });
            await (0, db_1.query)('UPDATE payments SET receipt_pdf_path = $1, updated_at = NOW() WHERE id = $2', [receiptPdfPath, result.payment.id]);
            return { ...result.payment, receipt_pdf_path: receiptPdfPath };
        }
        catch {
            return result.payment;
        }
    },
    async reversePayment(paymentId, reason, actorId) {
        const original = await (0, db_1.queryOne)(`SELECT p.*, i.total_amount AS inv_total, i.amount_paid AS inv_paid
       FROM payments p LEFT JOIN invoices i ON i.id = p.invoice_id WHERE p.id = $1`, [paymentId]);
        if (!original)
            throw new errors_1.NotFoundError('Payment not found');
        if (original.is_reversal)
            throw new errors_1.BadRequestError('Cannot reverse a reversal entry');
        if (original.status === 'REVERSED')
            throw new errors_1.BadRequestError('Payment is already reversed');
        return (0, db_1.withTransaction)(async (client) => {
            const reversalCode = await (0, codeGenerator_1.generateDocumentCode)(client, 'REV');
            const amt = (0, response_1.toNum)(original.amount_paid);
            await (0, db_1.query)(`UPDATE payments SET status = 'REVERSED', reversed_at = NOW(), reversed_by_id = $1, reversal_reason = $2, updated_at = NOW()
         WHERE id = $3`, [actorId, reason, original.id], client);
            const reversal = await (0, db_1.queryOne)(`INSERT INTO payments (
           payment_code, farmer_id, invoice_id, amount_paid, payment_method, transaction_ref,
           status, is_reversal, reverses_id, recorded_by_id, remarks
         ) VALUES ($1,$2,$3,$4,$5,$6,'COMPLETED',true,$7,$8,$9) RETURNING *`, [
                reversalCode, original.farmer_id, original.invoice_id, -amt,
                original.payment_method, original.transaction_ref, original.id,
                actorId, `Reversal of ${original.payment_code}: ${reason}`,
            ], client);
            if (original.invoice_id) {
                const newPaid = (0, response_1.roundMoney)(Math.max(0, (0, response_1.toNum)(original.inv_paid) - amt));
                const newOutstanding = (0, response_1.roundMoney)((0, response_1.toNum)(original.inv_total) - newPaid);
                const newStatus = newPaid === 0 ? enums_1.InvoiceStatus.ISSUED : enums_1.InvoiceStatus.PARTIALLY_PAID;
                await (0, db_1.query)('UPDATE invoices SET amount_paid = $1, outstanding_balance = $2, status = $3, updated_at = NOW() WHERE id = $4', [newPaid, newOutstanding, newStatus, original.invoice_id], client);
            }
            const fRow = await (0, db_1.queryOne)('SELECT outstanding_balance FROM farmers WHERE id = $1 FOR UPDATE', [original.farmer_id], client);
            const newBalance = (0, response_1.roundMoney)((0, response_1.toNum)(fRow?.outstanding_balance) + amt);
            await (0, db_1.query)('UPDATE farmers SET outstanding_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, original.farmer_id], client);
            await (0, db_1.query)(`INSERT INTO farmer_ledger (farmer_id, entry_type, invoice_id, payment_id, debit_amount, credit_amount, balance_after, description, created_by_id)
         VALUES ($1,$2,$3,$4,$5,0,$6,$7,$8)`, [
                original.farmer_id, enums_1.LedgerEntryType.REVERSAL_DEBIT, original.invoice_id, reversal.id,
                amt, newBalance, `Reversal ${reversalCode} of payment ${original.payment_code}: ${reason}`, actorId,
            ], client);
            await audit_service_1.auditService.log({
                userId: actorId, action: 'REVERSE_PAYMENT', entityType: 'PAYMENT', entityId: original.id,
                oldValues: { status: 'COMPLETED', amountPaid: amt }, newValues: { status: 'REVERSED', reversalCode }, reason,
            }, client);
            return { originalId: original.id, reversal };
        });
    },
    async listPayments(params) {
        const conds = [];
        const values = [];
        if (typeof params.farmerId === 'string') {
            values.push(params.farmerId);
            conds.push(`p.farmer_id = $${values.length}`);
        }
        if (typeof params.invoiceId === 'string') {
            values.push(params.invoiceId);
            conds.push(`p.invoice_id = $${values.length}`);
        }
        const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
        const res = await (0, db_1.query)(`SELECT p.*, f.farmer_code AS "farmerCode", f.full_name AS "farmerName",
              i.invoice_number AS "invoiceNumber", u.full_name AS "recordedByName"
       FROM payments p
       JOIN farmers f ON f.id = p.farmer_id
       LEFT JOIN invoices i ON i.id = p.invoice_id
       LEFT JOIN users u ON u.id = p.recorded_by_id
       ${where}
       ORDER BY p.payment_date DESC`, values);
        return res.rows;
    },
    async getOverdueReport() {
        const res = await (0, db_1.query)(`SELECT i.*, f.id AS farmer_id, f.farmer_code, f.full_name, f.mobile_number, f.preferred_language,
              v.name AS village_name
       FROM invoices i
       JOIN farmers f ON f.id = i.farmer_id
       JOIN villages v ON v.id = f.village_id
       WHERE i.outstanding_balance > 0
         AND i.status IN ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE')
         AND i.due_date < NOW()
       ORDER BY i.due_date ASC`);
        const totalOverdue = (0, response_1.roundMoney)(res.rows.reduce((acc, inv) => acc + (0, response_1.toNum)(inv.outstanding_balance), 0));
        return { count: res.rows.length, totalOverdue, overdueInvoices: res.rows };
    },
    async sendPaymentReminders() {
        const overdue = await this.getOverdueReport();
        let count = 0;
        for (const inv of overdue.overdueInvoices) {
            const tpl = notification_service_1.notificationTemplates.paymentReminder({
                invoiceNumber: inv.invoice_number,
                dueAmount: (0, response_1.toNum)(inv.outstanding_balance).toFixed(2),
                isOverdue: true,
                language: inv.preferred_language,
            });
            await notification_service_1.notificationService.send({
                type: enums_1.NotificationType.PAYMENT_OVERDUE,
                recipientFarmerId: inv.farmer_id,
                recipientPhone: inv.mobile_number,
                title: tpl.title,
                message: tpl.message,
                language: inv.preferred_language,
                entityType: 'INVOICE',
                entityId: inv.id,
            });
            count += 1;
        }
        return { remindersSent: count };
    },
};
//# sourceMappingURL=billing.service.js.map