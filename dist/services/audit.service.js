"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.auditService = void 0;
const db_1 = require("../config/db");
const logger_1 = require("../config/logger");
exports.auditService = {
    async log(input, client) {
        try {
            await (0, db_1.query)(`INSERT INTO audit_logs
           (user_id, action, entity_type, entity_id, old_values, new_values, ip_address, user_agent, reason)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9)`, [
                input.userId ?? null,
                input.action,
                input.entityType,
                input.entityId ?? null,
                input.oldValues !== undefined ? JSON.stringify(input.oldValues) : null,
                input.newValues !== undefined ? JSON.stringify(input.newValues) : null,
                input.ipAddress ?? null,
                input.userAgent ?? null,
                input.reason ?? null,
            ], client);
        }
        catch (err) {
            logger_1.logger.error('Failed to write audit log', {
                action: input.action,
                entityType: input.entityType,
                error: err instanceof Error ? err.message : String(err),
            });
        }
    },
};
//# sourceMappingURL=audit.service.js.map