"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationService = exports.notificationTemplates = void 0;
exports.registerSmsProvider = registerSmsProvider;
exports.registerWhatsAppProvider = registerWhatsAppProvider;
const db_1 = require("../config/db");
const logger_1 = require("../config/logger");
const enums_1 = require("../types/enums");
class NoopSmsProvider {
    name = 'noop-sms';
    async send(payload) {
        logger_1.logger.info('SMS provider noop invoked (local deployment mode)', { to: payload.to, title: payload.title });
        return { success: true, providerRef: `NOOP-SMS-${Date.now()}` };
    }
}
class NoopWhatsAppProvider {
    name = 'noop-whatsapp';
    async send(payload) {
        logger_1.logger.info('WhatsApp provider noop invoked (local deployment mode)', { to: payload.to, title: payload.title });
        return { success: true, providerRef: `NOOP-WA-${Date.now()}` };
    }
}
let smsProvider = new NoopSmsProvider();
let whatsAppProvider = new NoopWhatsAppProvider();
function registerSmsProvider(provider) {
    smsProvider = provider;
}
function registerWhatsAppProvider(provider) {
    whatsAppProvider = provider;
}
exports.notificationTemplates = {
    bookingConfirmed(params) {
        if (params.language === enums_1.Language.EN) {
            return {
                title: `Booking Confirmed (${params.bookingCode})`,
                message: `Your booking ${params.bookingCode} for ${params.service} on ${params.date} is confirmed.`,
            };
        }
        return {
            title: `बुकिंग पक्की हुई (${params.bookingCode})`,
            message: `नमस्ते किसान भाई, आपकी ${params.service} की बुकिंग (${params.bookingCode}) दिनांक ${params.date} के लिए पक्की हो गई है।`,
        };
    },
    bookingRescheduled(params) {
        if (params.language === enums_1.Language.EN) {
            return {
                title: `Booking Rescheduled (${params.bookingCode})`,
                message: `Your booking ${params.bookingCode} has been rescheduled to ${params.newDate}.`,
            };
        }
        return {
            title: `बुकिंग का समय बदला गया (${params.bookingCode})`,
            message: `आपकी बुकिंग (${params.bookingCode}) अब दिनांक ${params.newDate} के लिए निर्धारित की गई है।`,
        };
    },
    jobCompleted(params) {
        if (params.language === enums_1.Language.EN) {
            return {
                title: `Job Completed (${params.jobCode})`,
                message: `Job ${params.jobCode} has been completed.${params.amount ? ` Bill amount: ₹${params.amount}.` : ''}`,
            };
        }
        return {
            title: `कार्य पूरा हुआ (${params.jobCode})`,
            message: `आपका खेत का कार्य (${params.jobCode}) पूरा हो गया है।${params.amount ? ` कुल बिल राशि: ₹${params.amount}।` : ''} कृपया पुष्टि करें।`,
        };
    },
    paymentReminder(params) {
        if (params.language === enums_1.Language.EN) {
            return {
                title: params.isOverdue ? `Overdue Payment (${params.invoiceNumber})` : `Payment Due (${params.invoiceNumber})`,
                message: `Outstanding balance of ₹${params.dueAmount} is pending against invoice ${params.invoiceNumber}.`,
            };
        }
        return {
            title: params.isOverdue ? `बकाया भुगतान अतिदेय (${params.invoiceNumber})` : `भुगतान अनुस्मारक (${params.invoiceNumber})`,
            message: `नमस्ते किसान भाई, बिल नंबर ${params.invoiceNumber} के लिए ₹${params.dueAmount} राशि बकाया है। कृपया शीघ्र भुगतान करें।`,
        };
    },
    toolReturnReminder(params) {
        return {
            title: params.isOverdue ? `उपकरण वापसी में देरी (${params.rentalCode})` : `उपकरण वापसी अनुस्मारक (${params.rentalCode})`,
            message: `कृपया लिया गया उपकरण (${params.toolName}) दिनांक ${params.dueDate} तक केंद्र पर वापस जमा करें।`,
        };
    },
    maintenanceDue(params) {
        return {
            title: `Maintenance Due: ${params.equipmentCode}`,
            message: `${params.equipmentName} (${params.equipmentCode}) is at ${params.currentHours} hrs (service due at ${params.dueHours} hrs).`,
        };
    },
    lowStock(params) {
        return {
            title: `Low Spare Part Stock: ${params.partName}`,
            message: `Stock for ${params.partName} (${params.partCode}) is ${params.currentStock}, at/below minimum level ${params.minStock}.`,
        };
    },
};
exports.notificationService = {
    async send(input) {
        const channel = input.channel ?? enums_1.NotificationChannel.IN_APP;
        const language = input.language ?? enums_1.Language.HI;
        let status = enums_1.NotificationStatus.SENT;
        let providerRef = null;
        let errorMessage = null;
        if (channel === enums_1.NotificationChannel.SMS && input.recipientPhone) {
            const res = await smsProvider.send({
                to: input.recipientPhone,
                title: input.title,
                message: input.message,
                language,
            });
            status = res.success ? enums_1.NotificationStatus.SENT : enums_1.NotificationStatus.FAILED;
            providerRef = res.providerRef ?? null;
            errorMessage = res.errorMessage ?? null;
        }
        else if (channel === enums_1.NotificationChannel.WHATSAPP && input.recipientPhone) {
            const res = await whatsAppProvider.send({
                to: input.recipientPhone,
                title: input.title,
                message: input.message,
                language,
            });
            status = res.success ? enums_1.NotificationStatus.SENT : enums_1.NotificationStatus.FAILED;
            providerRef = res.providerRef ?? null;
            errorMessage = res.errorMessage ?? null;
        }
        return (0, db_1.queryOne)(`INSERT INTO notifications
         (type, channel, status, recipient_user_id, recipient_farmer_id, recipient_phone,
          title, message, language, entity_type, entity_id, provider_ref, error_message, sent_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`, [
            input.type, channel, status,
            input.recipientUserId ?? null, input.recipientFarmerId ?? null, input.recipientPhone ?? null,
            input.title, input.message, language,
            input.entityType ?? null, input.entityId ?? null, providerRef, errorMessage,
            status === enums_1.NotificationStatus.SENT ? new Date() : null,
        ]);
    },
    async notifyRoles(roles, input) {
        const res = await (0, db_1.query)(`SELECT u.id, u.mobile_number
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.is_active = true AND r.name = ANY($1::"RoleName"[])`, [roles]);
        return Promise.all(res.rows.map((u) => this.send({
            ...input,
            recipientUserId: u.id,
            recipientPhone: input.recipientPhone ?? u.mobile_number,
        })));
    },
    async markAsRead(id) {
        return (0, db_1.queryOne)(`UPDATE notifications SET status = 'READ', read_at = NOW() WHERE id = $1 RETURNING *`, [id]);
    },
};
//# sourceMappingURL=notification.service.js.map