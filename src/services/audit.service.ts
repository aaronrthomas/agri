import { DbClient, query } from '../config/db';
import { logger } from '../config/logger';

export interface AuditInput {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  oldValues?: unknown;
  newValues?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
  reason?: string | null;
}

export const auditService = {
  async log(input: AuditInput, client?: DbClient) {
    try {
      await query(
        `INSERT INTO audit_logs
           (user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent, reason)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9)`,
        [
          input.userId ?? null,
          input.action,
          input.entityType,
          input.entityId ?? null,
          input.oldValues !== undefined ? JSON.stringify(input.oldValues) : null,
          input.newValues !== undefined ? JSON.stringify(input.newValues) : null,
          input.ipAddress ?? null,
          input.userAgent ?? null,
          input.reason ?? null,
        ],
        client,
      );
    } catch (err) {
      logger.error('Failed to write audit log', {
        action: input.action,
        entityType: input.entityType,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  },
};
