import { query, queryOne } from '../config/db';
import { logger } from '../config/logger';
import {
  Language,
  NotificationChannel,
  NotificationStatus,
  NotificationType,
  RoleName,
} from '../types/enums';

export interface ExternalMessagePayload {
  to: string;
  title: string;
  message: string;
  language: Language;
  metadata?: Record<string, unknown>;
}

export interface ExternalMessageResult {
  success: boolean;
  providerRef?: string;
  errorMessage?: string;
}

export interface MessagingProvider {
  readonly name: string;
  send(payload: ExternalMessagePayload): Promise<ExternalMessageResult>;
}

class NoopSmsProvider implements MessagingProvider {
  readonly name = 'noop-sms';
  async send(payload: ExternalMessagePayload): Promise<ExternalMessageResult> {
    logger.info('SMS provider noop invoked (local deployment mode)', { to: payload.to, title: payload.title });
    return { success: true, providerRef: `NOOP-SMS-${Date.now()}` };
  }
}

class NoopWhatsAppProvider implements MessagingProvider {
  readonly name = 'noop-whatsapp';
  async send(payload: ExternalMessagePayload): Promise<ExternalMessageResult> {
    logger.info('WhatsApp provider noop invoked (local deployment mode)', { to: payload.to, title: payload.title });
    return { success: true, providerRef: `NOOP-WA-${Date.now()}` };
  }
}

let smsProvider: MessagingProvider = new NoopSmsProvider();
let whatsAppProvider: MessagingProvider = new NoopWhatsAppProvider();

export function registerSmsProvider(provider: MessagingProvider) {
  smsProvider = provider;
}

export function registerWhatsAppProvider(provider: MessagingProvider) {
  whatsAppProvider = provider;
}

export const notificationTemplates = {
  bookingConfirmed(params: { bookingCode: string; date: string; service: string; language?: Language }) {
    if (params.language === Language.EN) {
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
  bookingRescheduled(params: { bookingCode: string; newDate: string; language?: Language }) {
    if (params.language === Language.EN) {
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
  jobCompleted(params: { jobCode: string; amount?: string; language?: Language }) {
    if (params.language === Language.EN) {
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
  paymentReminder(params: { invoiceNumber: string; dueAmount: string; isOverdue?: boolean; language?: Language }) {
    if (params.language === Language.EN) {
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
  toolReturnReminder(params: { rentalCode: string; toolName: string; dueDate: string; isOverdue?: boolean }) {
    return {
      title: params.isOverdue ? `उपकरण वापसी में देरी (${params.rentalCode})` : `उपकरण वापसी अनुस्मारक (${params.rentalCode})`,
      message: `कृपया लिया गया उपकरण (${params.toolName}) दिनांक ${params.dueDate} तक केंद्र पर वापस जमा करें।`,
    };
  },
  maintenanceDue(params: { equipmentCode: string; equipmentName: string; currentHours: number; dueHours: number }) {
    return {
      title: `Maintenance Due: ${params.equipmentCode}`,
      message: `${params.equipmentName} (${params.equipmentCode}) is at ${params.currentHours} hrs (service due at ${params.dueHours} hrs).`,
    };
  },
  lowStock(params: { partCode: string; partName: string; currentStock: number; minStock: number }) {
    return {
      title: `Low Spare Part Stock: ${params.partName}`,
      message: `Stock for ${params.partName} (${params.partCode}) is ${params.currentStock}, at/below minimum level ${params.minStock}.`,
    };
  },
};

export interface CreateNotificationInput {
  type: NotificationType;
  title: string;
  message: string;
  language?: Language;
  channel?: NotificationChannel;
  recipientUserId?: string | null;
  recipientFarmerId?: string | null;
  recipientPhone?: string | null;
  entityType?: string;
  entityId?: string;
}

export const notificationService = {
  async send(input: CreateNotificationInput) {
    const channel = input.channel ?? NotificationChannel.IN_APP;
    const language = input.language ?? Language.HI;

    let status: NotificationStatus = NotificationStatus.SENT;
    let providerRef: string | null = null;
    let errorMessage: string | null = null;

    if (channel === NotificationChannel.SMS && input.recipientPhone) {
      const res = await smsProvider.send({
        to: input.recipientPhone,
        title: input.title,
        message: input.message,
        language,
      });
      status = res.success ? NotificationStatus.SENT : NotificationStatus.FAILED;
      providerRef = res.providerRef ?? null;
      errorMessage = res.errorMessage ?? null;
    } else if (channel === NotificationChannel.WHATSAPP && input.recipientPhone) {
      const res = await whatsAppProvider.send({
        to: input.recipientPhone,
        title: input.title,
        message: input.message,
        language,
      });
      status = res.success ? NotificationStatus.SENT : NotificationStatus.FAILED;
      providerRef = res.providerRef ?? null;
      errorMessage = res.errorMessage ?? null;
    }

    return queryOne(
      `INSERT INTO notifications
         (type, channel, status, recipient_user_id, recipient_farmer_id, recipient_phone,
          title, message, language, entity_type, entity_id, provider_ref, error_message, sent_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING *`,
      [
        input.type, channel, status,
        input.recipientUserId ?? null, input.recipientFarmerId ?? null, input.recipientPhone ?? null,
        input.title, input.message, language,
        input.entityType ?? null, input.entityId ?? null, providerRef, errorMessage,
        status === NotificationStatus.SENT ? new Date() : null,
      ],
    );
  },

  async notifyRoles(roles: RoleName[], input: Omit<CreateNotificationInput, 'recipientUserId'>) {
    const res = await query<{ id: string; mobile_number: string }>(
      `SELECT u.id, u.mobile_number
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.is_active = true AND r.name = ANY($1::"RoleName"[])`,
      [roles],
    );

    return Promise.all(
      res.rows.map((u) =>
        this.send({
          ...input,
          recipientUserId: u.id,
          recipientPhone: input.recipientPhone ?? u.mobile_number,
        }),
      ),
    );
  },

  async markAsRead(id: string) {
    return queryOne(
      `UPDATE notifications SET status = 'READ', read_at = NOW() WHERE id = $1 RETURNING *`,
      [id],
    );
  },
};
