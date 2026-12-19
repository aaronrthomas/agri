import { query, queryOne, withTransaction } from '../config/db';
import {
  BillingUnit,
  EquipmentStatus,
  InvoiceStatus,
  LedgerEntryType,
  NotificationType,
  ToolRentalStatus,
} from '../types/enums';
import { generateDocumentCode } from '../utils/codeGenerator';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors';
import { generateInvoicePdf, generateReceiptPdf } from '../utils/pdf';
import { roundMoney, toNum } from '../utils/response';
import { auditService } from './audit.service';
import { calculateJobBilling, calculateToolReturnCharges } from './billing-calculator';
import { notificationService, notificationTemplates } from './notification.service';
import { settingsService } from './settings.service';

export const toolRentalService = {
  async listRentals(params: Record<string, unknown>) {
    const conds: string[] = [];
    const values: unknown[] = [];
    if (typeof params.status === 'string') { values.push(params.status); conds.push(`tr.status = $${values.length}`); }
    if (typeof params.farmerId === 'string') { values.push(params.farmerId); conds.push(`tr.farmer_id = $${values.length}`); }
    if (typeof params.equipmentId === 'string') { values.push(params.equipmentId); conds.push(`tr.equipment_id = $${values.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query(
      `SELECT tr.*,
              json_build_object('id', e.id, 'equipmentCode', e.equipment_code, 'name', e.name, 'status', e.status) AS equipment,
              json_build_object('id', f.id, 'farmerCode', f.farmer_code, 'fullName', f.full_name, 'mobileNumber', f.mobile_number, 'villageName', v.name) AS farmer
       FROM tool_rentals tr
       JOIN equipment e ON e.id = tr.equipment_id
       JOIN farmers f ON f.id = tr.farmer_id
       JOIN villages v ON v.id = f.village_id
       ${where}
       ORDER BY tr.issue_date DESC`,
      values,
    );
    return res.rows;
  },

  async listOverdue() {
    const res = await query(
      `SELECT tr.*, e.equipment_code AS "equipmentCode", e.name AS "equipmentName",
              f.farmer_code AS "farmerCode", f.full_name AS "farmerName", f.mobile_number AS "farmerMobile"
       FROM tool_rentals tr
       JOIN equipment e ON e.id = tr.equipment_id
       JOIN farmers f ON f.id = tr.farmer_id
       WHERE tr.status IN ('CHECKED_OUT', 'OVERDUE') AND tr.expected_return_date < NOW()
       ORDER BY tr.expected_return_date ASC`,
    );
    return res.rows;
  },

  async checkoutTool(data: any, actorId: string) {
    const issueDate = data.issueDate ? new Date(data.issueDate) : new Date();
    const expectedReturnDate = new Date(data.expectedReturnDate);
    if (expectedReturnDate < issueDate) {
      throw new BadRequestError('Expected return date cannot be before issue date');
    }

    const [defaultDeposit, defaultLateFee, farmer] = await Promise.all([
      settingsService.getNumber('small_tool.default_deposit_amount', 1000),
      settingsService.getNumber('small_tool.default_late_fee_per_day', 100),
      queryOne<any>('SELECT * FROM farmers WHERE id = $1', [data.farmerId]),
    ]);
    if (!farmer) throw new NotFoundError('Farmer not found');

    const rateRow = await queryOne<{ rate_amount: string }>(
      `SELECT rc.rate_amount FROM rate_cards rc
       JOIN rental_services rs ON rs.id = rc.rental_service_id
       WHERE rs.code = 'SMALL_TOOLS' AND rc.is_active = true
         AND (rc.farmer_group_id = $1 OR rc.farmer_group_id IS NULL)
       ORDER BY rc.farmer_group_id NULLS LAST LIMIT 1`,
      [farmer.farmer_group_id ?? null],
    );
    const dailyRate = data.dailyRateOverride ?? (rateRow ? toNum(rateRow.rate_amount) : 300);
    const lateFeePerDay = data.lateFeePerDayOverride ?? defaultLateFee;

    return withTransaction(async (client) => {
      const eq = await queryOne<{ id: string; status: EquipmentStatus; default_deposit_amt: string | null }>(
        'SELECT id, status, default_deposit_amt FROM equipment WHERE id = $1 FOR UPDATE',
        [data.equipmentId],
        client,
      );
      if (!eq) throw new NotFoundError('Equipment not found');
      if (eq.status !== EquipmentStatus.AVAILABLE) {
        throw new ConflictError(`Tool is currently ${eq.status} and cannot be checked out`);
      }

      const depositAmount =
        data.depositAmountOverride ?? (eq.default_deposit_amt ? toNum(eq.default_deposit_amt) : defaultDeposit);
      const rentalCode = await generateDocumentCode(client, 'TRL');

      const rental = await queryOne<any>(
        `INSERT INTO tool_rentals (
           rental_code, equipment_id, farmer_id, issue_date, expected_return_date,
           daily_rate, late_fee_per_day, deposit_amount, checkout_condition, checkout_remarks,
           status, issued_by_id
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'CHECKED_OUT',$11) RETURNING *`,
        [
          rentalCode, data.equipmentId, data.farmerId, issueDate, expectedReturnDate,
          dailyRate, lateFeePerDay, depositAmount, data.checkoutCondition,
          data.checkoutRemarks ?? null, actorId,
        ],
        client,
      );

      await query(`UPDATE equipment SET status = 'IN_USE', updated_at = NOW() WHERE id = $1`, [data.equipmentId], client);

      await query(
        `INSERT INTO farmer_ledger (farmer_id, entry_type, debit_amount, credit_amount, balance_after, description, created_by_id)
         VALUES ($1, $2, 0, 0, $3, $4, $5)`,
        [
          farmer.id, LedgerEntryType.DEPOSIT_COLLECTED, toNum(farmer.outstanding_balance),
          `Security deposit collected (₹${depositAmount}) for tool rental ${rentalCode}`, actorId,
        ],
        client,
      );

      await auditService.log(
        { userId: actorId, action: 'CHECKOUT_TOOL', entityType: 'TOOL_RENTAL', entityId: rental.id, newValues: { rentalCode, depositAmount, dailyRate } },
        client,
      );
      return rental;
    });
  },

  async returnTool(id: string, data: any, actorId: string) {
    const rental = await queryOne<any>(
      `SELECT tr.*, f.outstanding_balance AS farmer_balance
       FROM tool_rentals tr JOIN farmers f ON f.id = tr.farmer_id WHERE tr.id = $1`,
      [id],
    );
    if (!rental) throw new NotFoundError('Tool rental record not found');
    if (rental.status === ToolRentalStatus.RETURNED || rental.status === ToolRentalStatus.CANCELLED) {
      throw new BadRequestError(`Tool rental is already ${rental.status}`);
    }

    const actualReturnDate = data.actualReturnDate ? new Date(data.actualReturnDate) : new Date();
    const calc = calculateToolReturnCharges({
      dailyRate: toNum(rental.daily_rate),
      lateFeePerDay: toNum(rental.late_fee_per_day),
      depositAmount: toNum(rental.deposit_amount),
      issueDate: new Date(rental.issue_date),
      expectedReturnDate: new Date(rental.expected_return_date),
      actualReturnDate,
      damageCharge: data.damageCharge ?? 0,
    });

    const updated = await withTransaction(async (client) => {
      const res = await queryOne<any>(
        `UPDATE tool_rentals
         SET actual_return_date = $1, return_condition = $2, rental_days = $3, late_days = $4,
             base_rental_charge = $5, late_fee_amount = $6, damage_charge = $7, total_charges = $8,
             deposit_deducted = $9, refundable_balance = $10, additional_due = $11,
             return_remarks = $12, status = 'RETURNED', returned_by_id = $13, updated_at = NOW()
         WHERE id = $14 RETURNING *`,
        [
          actualReturnDate, data.returnCondition, calc.rentalDays, calc.lateDays,
          calc.baseRentalCharge, calc.lateFeeAmount, calc.damageCharge, calc.totalCharges,
          calc.depositDeducted, calc.refundableBalance, calc.additionalDue,
          data.returnRemarks ?? null, actorId, id,
        ],
        client,
      );

      const nextEqStatus = data.returnCondition === 'DAMAGED' ? 'UNDER_MAINTENANCE' : 'AVAILABLE';
      await query(
        `UPDATE equipment SET status = $1, condition = $2, updated_at = NOW() WHERE id = $3`,
        [nextEqStatus, data.returnCondition, rental.equipment_id],
        client,
      );

      if (calc.refundableBalance > 0) {
        await query(
          `INSERT INTO farmer_ledger (farmer_id, entry_type, debit_amount, credit_amount, balance_after, description, created_by_id)
           VALUES ($1, $2, 0, 0, $3, $4, $5)`,
          [
            rental.farmer_id, LedgerEntryType.DEPOSIT_REFUNDED, toNum(rental.farmer_balance),
            `Refundable deposit balance (₹${calc.refundableBalance}) for tool return ${rental.rental_code}`, actorId,
          ],
          client,
        );
      }

      await auditService.log(
        { userId: actorId, action: 'RETURN_TOOL', entityType: 'TOOL_RENTAL', entityId: id, newValues: calc },
        client,
      );
      return res;
    });

    let invoice = null;
    if (data.autoGenerateInvoice !== false) {
      invoice = await billingService.generateInvoiceFromToolRental(id, actorId);
    }
    return { rental: updated, charges: calc, invoice };
  },
};

// Work details shown with an invoice, for both field jobs and tool rentals
const INVOICE_DETAIL_COLUMNS = `
  v.name AS village_name, v.district, b.booking_code, j.job_code, tr.rental_code,
  COALESCE(je.name, tre.name) AS equipment_name, o.full_name AS operator_name, fld.name AS field_name,
  jm.start_hour_meter, jm.end_hour_meter, jm.completed_area_acres, j.downtime_minutes,
  (SELECT SUM(ii.quantity) FROM invoice_items ii WHERE ii.invoice_id = i.id AND ii.item_type = 'RENTAL') AS quantity`;
const INVOICE_DETAIL_JOINS = `
  JOIN villages v ON v.id = f.village_id
  LEFT JOIN bookings b ON b.id = i.booking_id
  LEFT JOIN fields fld ON fld.id = b.field_id
  LEFT JOIN jobs j ON j.id = i.job_id
  LEFT JOIN job_measurements jm ON jm.job_id = j.id
  LEFT JOIN operators o ON o.id = j.operator_id
  LEFT JOIN equipment je ON je.id = j.equipment_id
  LEFT JOIN tool_rentals tr ON tr.id = i.tool_rental_id
  LEFT JOIN equipment tre ON tre.id = tr.equipment_id`;

export const billingService = {
  async generateInvoiceFromJob(
    data: {
      jobId: string;
      additionalCharges?: number;
      discountAmount?: number;
      taxApplicableOverride?: boolean;
      taxRatePercentOverride?: number;
      notes?: string | null;
    },
    actorId: string,
  ) {
    const job = await queryOne<any>(
      `SELECT j.id, j.job_code, j.booking_id, j.downtime_minutes,
              b.farmer_id, b.billing_unit, b.agreed_rate, b.field_area_acres,
              rs.name AS service_name, rs.tax_applicable, rs.tax_rate_percent,
              e.equipment_code,
              jm.start_hour_meter, jm.end_hour_meter, jm.completed_area_acres, jm.billable_acres
       FROM jobs j
       JOIN bookings b ON b.id = j.booking_id
       JOIN rental_services rs ON rs.id = b.rental_service_id
       JOIN equipment e ON e.id = j.equipment_id
       LEFT JOIN job_measurements jm ON jm.job_id = j.id
       WHERE j.id = $1`,
      [data.jobId],
    );
    if (!job) throw new NotFoundError('Job not found');
    if (job.start_hour_meter === null || job.start_hour_meter === undefined) {
      throw new BadRequestError('Job measurements are missing. Submit the job before generating an invoice.');
    }

    const existing = await queryOne<{ invoice_number: string }>(
      `SELECT invoice_number FROM invoices WHERE job_id = $1 AND status <> 'CANCELLED' LIMIT 1`,
      [job.id],
    );
    if (existing) throw new ConflictError(`Invoice ${existing.invoice_number} already exists for this job`);

    const [defaultTaxFlag, defaultTaxRate, dueDays] = await Promise.all([
      settingsService.getBoolean('billing.default_tax_applicable', false),
      settingsService.getNumber('billing.default_tax_rate_percent', 0),
      settingsService.getNumber('billing.invoice_due_days', 15),
    ]);

    const taxApplicable = data.taxApplicableOverride ?? (Boolean(job.tax_applicable) || defaultTaxFlag);
    const taxRatePercent = data.taxRatePercentOverride ?? (toNum(job.tax_rate_percent) || defaultTaxRate);

    const calc = calculateJobBilling({
      billingUnit: job.billing_unit as BillingUnit,
      agreedRate: toNum(job.agreed_rate),
      startHourMeter: toNum(job.start_hour_meter),
      endHourMeter: toNum(job.end_hour_meter ?? job.start_hour_meter),
      downtimeHours: toNum(job.downtime_minutes) / 60,
      completedAreaAcres: toNum(job.billable_acres || job.field_area_acres),
      additionalCharges: data.additionalCharges ?? 0,
      discountAmount: data.discountAmount ?? 0,
      taxApplicable,
      taxRatePercent,
      depositAdjustment: 0,
    });

    const invoiceDate = new Date();
    const dueDate = new Date(invoiceDate.getTime() + dueDays * 86400000);

    return withTransaction(async (client) => {
      const invoiceNumber = await generateDocumentCode(client, 'INV');
      const status = calc.totalAmount === 0 ? InvoiceStatus.PAID : InvoiceStatus.ISSUED;

      const invoice = await queryOne<any>(
        `INSERT INTO invoices (
           invoice_number, source_type, farmer_id, booking_id, job_id, invoice_date, due_date,
           field_area_acres, total_operating_hours, applied_rate, billing_unit,
           rental_amount, additional_charges, discount_amount, tax_applicable, tax_rate_percent,
           tax_amount, deposit_adjustment, total_amount, amount_paid, outstanding_balance,
           status, notes, created_by_id
         ) VALUES ($1,'JOB',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,0,$17,0,$17,$18,$19,$20)
         RETURNING *`,
        [
          invoiceNumber, job.farmer_id, job.booking_id, job.id, invoiceDate, dueDate,
          job.completed_area_acres, calc.totalOperatingHours, job.agreed_rate, job.billing_unit,
          calc.rentalAmount, calc.additionalCharges, calc.discountAmount, taxApplicable, taxRatePercent,
          calc.taxAmount, calc.totalAmount, status, data.notes ?? null, actorId,
        ],
        client,
      );

      await query(
        `INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
         VALUES ($1,$2,'RENTAL',$3,$4,$5,$6)`,
        [invoice.id, `${job.service_name} (${job.equipment_code})`, calc.billableQuantity, calc.unitLabel, toNum(job.agreed_rate), calc.rentalAmount],
        client,
      );
      if (calc.additionalCharges > 0) {
        await query(
          `INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
           VALUES ($1,'Additional Charges','ADDITIONAL',1,'FLAT',$2,$2)`,
          [invoice.id, calc.additionalCharges],
          client,
        );
      }

      const fRow = await queryOne<{ outstanding_balance: string }>(
        'SELECT outstanding_balance FROM farmers WHERE id = $1 FOR UPDATE',
        [job.farmer_id],
        client,
      );
      const newBalance = roundMoney(toNum(fRow?.outstanding_balance) + calc.totalAmount);
      await query('UPDATE farmers SET outstanding_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, job.farmer_id], client);

      await query(
        `INSERT INTO farmer_ledger (farmer_id, entry_type, invoice_id, debit_amount, credit_amount, balance_after, description, created_by_id)
         VALUES ($1,$2,$3,$4,0,$5,$6,$7)`,
        [job.farmer_id, LedgerEntryType.INVOICE_DEBIT, invoice.id, calc.totalAmount, newBalance, `Invoice ${invoiceNumber} for job ${job.job_code}`, actorId],
        client,
      );

      await auditService.log(
        { userId: actorId, action: 'GENERATE_INVOICE', entityType: 'INVOICE', entityId: invoice.id, newValues: { invoiceNumber, totalAmount: calc.totalAmount, sourceType: 'JOB' } },
        client,
      );
      return invoice;
    });
  },

  async generateInvoiceFromToolRental(toolRentalId: string, actorId: string) {
    const rental = await queryOne<any>(
      `SELECT tr.*, e.name AS equipment_name, e.equipment_code
       FROM tool_rentals tr JOIN equipment e ON e.id = tr.equipment_id
       WHERE tr.id = $1`,
      [toolRentalId],
    );
    if (!rental) throw new NotFoundError('Tool rental not found');
    if (rental.status !== ToolRentalStatus.RETURNED) {
      throw new BadRequestError('Tool must be returned before generating its final invoice');
    }

    const existing = await queryOne(
      `SELECT * FROM invoices WHERE tool_rental_id = $1 AND status <> 'CANCELLED' LIMIT 1`,
      [toolRentalId],
    );
    if (existing) return existing;

    const dueDays = await settingsService.getNumber('billing.invoice_due_days', 15);
    const invoiceDate = new Date();
    const dueDate = new Date(invoiceDate.getTime() + dueDays * 86400000);
    const additionalCharges = roundMoney(toNum(rental.late_fee_amount) + toNum(rental.damage_charge));
    const depositDeducted = toNum(rental.deposit_deducted);
    const netPayable = toNum(rental.additional_due);

    return withTransaction(async (client) => {
      const invoiceNumber = await generateDocumentCode(client, 'INV');
      const status = netPayable === 0 ? InvoiceStatus.PAID : InvoiceStatus.ISSUED;

      const invoice = await queryOne<any>(
        `INSERT INTO invoices (
           invoice_number, source_type, farmer_id, tool_rental_id, invoice_date, due_date,
           applied_rate, billing_unit, rental_amount, additional_charges, discount_amount,
           tax_applicable, tax_rate_percent, tax_amount, deposit_adjustment,
           total_amount, amount_paid, outstanding_balance, status, notes, created_by_id
         ) VALUES ($1,'TOOL_RENTAL',$2,$3,$4,$5,$6,'DAY',$7,$8,0,false,0,0,$9,$10,0,$10,$11,$12,$13)
         RETURNING *`,
        [
          invoiceNumber, rental.farmer_id, rental.id, invoiceDate, dueDate,
          rental.daily_rate, rental.base_rental_charge, additionalCharges, depositDeducted,
          netPayable, status,
          `Deposit ₹${toNum(rental.deposit_amount)} applied; Refundable balance: ₹${toNum(rental.refundable_balance)}`,
          actorId,
        ],
        client,
      );

      await query(
        `INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
         VALUES ($1,$2,'RENTAL',$3,'DAY',$4,$5)`,
        [invoice.id, `${rental.equipment_name} (${rental.equipment_code}) rental`, rental.rental_days, toNum(rental.daily_rate), toNum(rental.base_rental_charge)],
        client,
      );
      if (toNum(rental.late_fee_amount) > 0) {
        await query(
          `INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
           VALUES ($1,$2,'LATE_FEE',$3,'DAY',$4,$5)`,
          [invoice.id, `Late return fee (${rental.late_days} day(s))`, rental.late_days, toNum(rental.late_fee_per_day), toNum(rental.late_fee_amount)],
          client,
        );
      }
      if (toNum(rental.damage_charge) > 0) {
        await query(
          `INSERT INTO invoice_items (invoice_id, description, item_type, quantity, unit, unit_rate, amount)
           VALUES ($1,'Damage / Repair Charge','DAMAGE',1,'FLAT',$2,$2)`,
          [invoice.id, toNum(rental.damage_charge)],
          client,
        );
      }

      if (netPayable > 0) {
        const fRow = await queryOne<{ outstanding_balance: string }>(
          'SELECT outstanding_balance FROM farmers WHERE id = $1 FOR UPDATE',
          [rental.farmer_id],
          client,
        );
        const newBalance = roundMoney(toNum(fRow?.outstanding_balance) + netPayable);
        await query('UPDATE farmers SET outstanding_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, rental.farmer_id], client);
        await query(
          `INSERT INTO farmer_ledger (farmer_id, entry_type, invoice_id, debit_amount, credit_amount, balance_after, description, created_by_id)
           VALUES ($1,$2,$3,$4,0,$5,$6,$7)`,
          [rental.farmer_id, LedgerEntryType.INVOICE_DEBIT, invoice.id, netPayable, newBalance, `Tool rental invoice ${invoiceNumber} (after ₹${depositDeducted} deposit deduction)`, actorId],
          client,
        );
      }
      return invoice;
    });
  },

  async listInvoices(params: Record<string, unknown>) {
    const conds: string[] = [];
    const values: unknown[] = [];
    if (typeof params.farmerId === 'string') { values.push(params.farmerId); conds.push(`i.farmer_id = $${values.length}`); }
    if (typeof params.status === 'string') { values.push(params.status); conds.push(`i.status = $${values.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query(
      `SELECT i.*, ${INVOICE_DETAIL_COLUMNS},
              json_build_object('id', f.id, 'farmerCode', f.farmer_code, 'fullName', f.full_name, 'mobileNumber', f.mobile_number) AS farmer
       FROM invoices i JOIN farmers f ON f.id = i.farmer_id ${INVOICE_DETAIL_JOINS}
       ${where} ORDER BY i.invoice_date DESC`,
      values,
    );
    return res.rows;
  },

  async getInvoiceById(id: string) {
    const inv = await queryOne<any>(
      `SELECT i.*, f.full_name AS farmer_name, f.farmer_code, f.mobile_number AS farmer_mobile, ${INVOICE_DETAIL_COLUMNS}
       FROM invoices i JOIN farmers f ON f.id = i.farmer_id ${INVOICE_DETAIL_JOINS}
       WHERE i.id = $1`,
      [id],
    );
    if (!inv) throw new NotFoundError('Invoice not found');
    const [items, payments] = await Promise.all([
      query('SELECT * FROM invoice_items WHERE invoice_id = $1', [id]),
      query('SELECT * FROM payments WHERE invoice_id = $1 ORDER BY payment_date DESC', [id]),
    ]);
    return { ...inv, items: items.rows, payments: payments.rows };
  },

  async generateInvoicePdfFile(id: string) {
    const inv = await this.getInvoiceById(id);
    const [orgName, orgAddress, orgPhone] = await Promise.all([
      settingsService.getString('organization.name', 'Kisan Seva Agri Equipment Rental Center'),
      settingsService.getString('organization.address', 'Local Office'),
      settingsService.getString('organization.phone', ''),
    ]);

    const pdfPath = await generateInvoicePdf({
      invoiceNumber: inv.invoice_number,
      invoiceDate: new Date(inv.invoice_date),
      dueDate: inv.due_date ? new Date(inv.due_date) : null,
      orgName, orgAddress, orgPhone,
      farmerName: inv.farmer_name, farmerCode: inv.farmer_code,
      farmerMobile: inv.farmer_mobile, villageName: inv.village_name,
      sourceType: inv.source_type, bookingCode: inv.booking_code, jobCode: inv.job_code,
      equipmentName: inv.equipment_name,
      fieldAreaAcres: inv.field_area_acres !== null ? toNum(inv.field_area_acres) : null,
      totalOperatingHours: inv.total_operating_hours !== null ? toNum(inv.total_operating_hours) : null,
      items: inv.items.map((it: any) => ({
        description: it.description, quantity: toNum(it.quantity), unit: it.unit,
        unitRate: toNum(it.unit_rate), amount: toNum(it.amount),
      })),
      rentalAmount: toNum(inv.rental_amount), additionalCharges: toNum(inv.additional_charges),
      discountAmount: toNum(inv.discount_amount), taxApplicable: Boolean(inv.tax_applicable),
      taxRatePercent: toNum(inv.tax_rate_percent), taxAmount: toNum(inv.tax_amount),
      depositAdjustment: toNum(inv.deposit_adjustment), totalAmount: toNum(inv.total_amount),
      amountPaid: toNum(inv.amount_paid), outstandingBalance: toNum(inv.outstanding_balance),
      status: inv.status, notes: inv.notes,
    });

    await query('UPDATE invoices SET pdf_path = $1, updated_at = NOW() WHERE id = $2', [pdfPath, id]);
    return pdfPath;
  },
};

export const paymentService = {
  async recordPayment(data: any, actorId: string) {
    const farmer = await queryOne<any>('SELECT * FROM farmers WHERE id = $1', [data.farmerId]);
    if (!farmer) throw new NotFoundError('Farmer not found');

    const result = await withTransaction(async (client) => {
      let inv: any = null;
      if (data.invoiceId) {
        inv = await queryOne<any>(
          'SELECT id, invoice_number, farmer_id, total_amount, amount_paid, outstanding_balance, status FROM invoices WHERE id = $1 FOR UPDATE',
          [data.invoiceId],
          client,
        );
        if (!inv) throw new NotFoundError('Invoice not found');
        if (inv.farmer_id !== data.farmerId) throw new BadRequestError('Invoice does not belong to the specified farmer');
        if (inv.status === InvoiceStatus.CANCELLED) throw new BadRequestError('Cannot record payment against a cancelled invoice');
        if (data.amountPaid > toNum(inv.outstanding_balance) + 0.01) {
          throw new BadRequestError(`Payment (₹${data.amountPaid}) exceeds invoice outstanding balance (₹${toNum(inv.outstanding_balance)})`);
        }
      }

      const paymentCode = await generateDocumentCode(client, 'PAY');
      const payment = await queryOne<any>(
        `INSERT INTO payments (
           payment_code, farmer_id, invoice_id, amount_paid, payment_method, transaction_ref,
           payment_date, status, recorded_by_id, remarks
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,'COMPLETED',$8,$9) RETURNING *`,
        [
          paymentCode, data.farmerId, data.invoiceId ?? null, data.amountPaid,
          data.paymentMethod, data.transactionRef ?? null,
          data.paymentDate ? new Date(data.paymentDate) : new Date(), actorId, data.remarks ?? null,
        ],
        client,
      );

      if (inv) {
        const newPaid = roundMoney(toNum(inv.amount_paid) + data.amountPaid);
        const newOutstanding = roundMoney(Math.max(0, toNum(inv.total_amount) - newPaid));
        const newStatus = newOutstanding === 0 ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;
        await query(
          'UPDATE invoices SET amount_paid = $1, outstanding_balance = $2, status = $3, updated_at = NOW() WHERE id = $4',
          [newPaid, newOutstanding, newStatus, inv.id],
          client,
        );
      }

      const fRow = await queryOne<{ outstanding_balance: string }>(
        'SELECT outstanding_balance FROM farmers WHERE id = $1 FOR UPDATE',
        [data.farmerId],
        client,
      );
      const newBalance = roundMoney(toNum(fRow?.outstanding_balance) - data.amountPaid);
      await query('UPDATE farmers SET outstanding_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, data.farmerId], client);

      await query(
        `INSERT INTO farmer_ledger (farmer_id, entry_type, invoice_id, payment_id, debit_amount, credit_amount, balance_after, description, created_by_id)
         VALUES ($1,$2,$3,$4,0,$5,$6,$7,$8)`,
        [
          data.farmerId, LedgerEntryType.PAYMENT_CREDIT, data.invoiceId ?? null, payment.id,
          data.amountPaid, newBalance,
          `Payment ${paymentCode} received via ${data.paymentMethod}${inv ? ` for ${inv.invoice_number}` : ''}`,
          actorId,
        ],
        client,
      );

      await auditService.log(
        { userId: actorId, action: 'RECORD_PAYMENT', entityType: 'PAYMENT', entityId: payment.id, newValues: { paymentCode, amountPaid: data.amountPaid, method: data.paymentMethod } },
        client,
      );

      return { payment, invoiceNumber: inv?.invoice_number ?? null };
    });

    try {
      const [orgName, orgAddress] = await Promise.all([
        settingsService.getString('organization.name', 'Kisan Seva Agri Equipment Rental Center'),
        settingsService.getString('organization.address', 'Local Office'),
      ]);
      const receiptPdfPath = await generateReceiptPdf({
        paymentCode: result.payment.payment_code,
        paymentDate: new Date(result.payment.payment_date),
        orgName, orgAddress,
        farmerName: farmer.full_name, farmerCode: farmer.farmer_code,
        invoiceNumber: result.invoiceNumber,
        amountPaid: toNum(result.payment.amount_paid),
        paymentMethod: result.payment.payment_method,
        transactionRef: result.payment.transaction_ref,
        remarks: result.payment.remarks,
      });
      await query('UPDATE payments SET receipt_pdf_path = $1, updated_at = NOW() WHERE id = $2', [receiptPdfPath, result.payment.id]);
      return { ...result.payment, receipt_pdf_path: receiptPdfPath };
    } catch {
      return result.payment;
    }
  },

  async reversePayment(paymentId: string, reason: string, actorId: string) {
    const original = await queryOne<any>(
      `SELECT p.*, i.total_amount AS inv_total, i.amount_paid AS inv_paid
       FROM payments p LEFT JOIN invoices i ON i.id = p.invoice_id WHERE p.id = $1`,
      [paymentId],
    );
    if (!original) throw new NotFoundError('Payment not found');
    if (original.is_reversal) throw new BadRequestError('Cannot reverse a reversal entry');
    if (original.status === 'REVERSED') throw new BadRequestError('Payment is already reversed');

    return withTransaction(async (client) => {
      const reversalCode = await generateDocumentCode(client, 'REV');
      const amt = toNum(original.amount_paid);

      await query(
        `UPDATE payments SET status = 'REVERSED', reversed_at = NOW(), reversed_by_id = $1, reversal_reason = $2, updated_at = NOW()
         WHERE id = $3`,
        [actorId, reason, original.id],
        client,
      );

      const reversal = await queryOne<any>(
        `INSERT INTO payments (
           payment_code, farmer_id, invoice_id, amount_paid, payment_method, transaction_ref,
           status, is_reversal, reverses_id, recorded_by_id, remarks
         ) VALUES ($1,$2,$3,$4,$5,$6,'COMPLETED',true,$7,$8,$9) RETURNING *`,
        [
          reversalCode, original.farmer_id, original.invoice_id, -amt,
          original.payment_method, original.transaction_ref, original.id,
          actorId, `Reversal of ${original.payment_code}: ${reason}`,
        ],
        client,
      );

      if (original.invoice_id) {
        const newPaid = roundMoney(Math.max(0, toNum(original.inv_paid) - amt));
        const newOutstanding = roundMoney(toNum(original.inv_total) - newPaid);
        const newStatus = newPaid === 0 ? InvoiceStatus.ISSUED : InvoiceStatus.PARTIALLY_PAID;
        await query(
          'UPDATE invoices SET amount_paid = $1, outstanding_balance = $2, status = $3, updated_at = NOW() WHERE id = $4',
          [newPaid, newOutstanding, newStatus, original.invoice_id],
          client,
        );
      }

      const fRow = await queryOne<{ outstanding_balance: string }>(
        'SELECT outstanding_balance FROM farmers WHERE id = $1 FOR UPDATE',
        [original.farmer_id],
        client,
      );
      const newBalance = roundMoney(toNum(fRow?.outstanding_balance) + amt);
      await query('UPDATE farmers SET outstanding_balance = $1, updated_at = NOW() WHERE id = $2', [newBalance, original.farmer_id], client);

      await query(
        `INSERT INTO farmer_ledger (farmer_id, entry_type, invoice_id, payment_id, debit_amount, credit_amount, balance_after, description, created_by_id)
         VALUES ($1,$2,$3,$4,$5,0,$6,$7,$8)`,
        [
          original.farmer_id, LedgerEntryType.REVERSAL_DEBIT, original.invoice_id, reversal.id,
          amt, newBalance, `Reversal ${reversalCode} of payment ${original.payment_code}: ${reason}`, actorId,
        ],
        client,
      );

      await auditService.log(
        {
          userId: actorId, action: 'REVERSE_PAYMENT', entityType: 'PAYMENT', entityId: original.id,
          oldValues: { status: 'COMPLETED', amountPaid: amt }, newValues: { status: 'REVERSED', reversalCode }, reason,
        },
        client,
      );
      return { originalId: original.id, reversal };
    });
  },

  async listPayments(params: Record<string, unknown>) {
    const conds: string[] = [];
    const values: unknown[] = [];
    if (typeof params.farmerId === 'string') { values.push(params.farmerId); conds.push(`p.farmer_id = $${values.length}`); }
    if (typeof params.invoiceId === 'string') { values.push(params.invoiceId); conds.push(`p.invoice_id = $${values.length}`); }
    const where = conds.length ? `WHERE ${conds.join(' AND ')}` : '';
    const res = await query(
      `SELECT p.*, f.farmer_code AS "farmerCode", f.full_name AS "farmerName",
              i.invoice_number AS "invoiceNumber", u.full_name AS "recordedByName", v.name AS "villageName"
       FROM payments p
       JOIN farmers f ON f.id = p.farmer_id
       JOIN villages v ON v.id = f.village_id
       LEFT JOIN invoices i ON i.id = p.invoice_id
       LEFT JOIN users u ON u.id = p.recorded_by_id
       ${where}
       ORDER BY p.payment_date DESC`,
      values,
    );
    return res.rows;
  },

  async getOverdueReport() {
    const res = await query<any>(
      `SELECT i.*, f.id AS farmer_id, f.farmer_code, f.full_name, f.mobile_number, f.preferred_language,
              v.name AS village_name
       FROM invoices i
       JOIN farmers f ON f.id = i.farmer_id
       JOIN villages v ON v.id = f.village_id
       WHERE i.outstanding_balance > 0
         AND i.status IN ('ISSUED', 'PARTIALLY_PAID', 'OVERDUE')
         AND i.due_date < NOW()
       ORDER BY i.due_date ASC`,
    );
    const totalOverdue = roundMoney(res.rows.reduce((acc, inv) => acc + toNum(inv.outstanding_balance), 0));
    return { count: res.rows.length, totalOverdue, overdueInvoices: res.rows };
  },

  async sendPaymentReminders() {
    const overdue = await this.getOverdueReport();
    let count = 0;
    for (const inv of overdue.overdueInvoices) {
      const tpl = notificationTemplates.paymentReminder({
        invoiceNumber: inv.invoice_number,
        dueAmount: toNum(inv.outstanding_balance).toFixed(2),
        isOverdue: true,
        language: inv.preferred_language,
      });
      await notificationService.send({
        type: NotificationType.PAYMENT_OVERDUE,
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
