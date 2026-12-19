"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = void 0;
const SENSITIVE_KEYS = ['password', 'passwordHash', 'token', 'secret', 'authorization', 'DATABASE_URL'];
function redact(obj) {
    if (!obj)
        return undefined;
    const clean = {};
    for (const [k, v] of Object.entries(obj)) {
        if (SENSITIVE_KEYS.some((s) => k.toLowerCase().includes(s.toLowerCase()))) {
            clean[k] = '[REDACTED]';
        }
        else if (v && typeof v === 'object' && !Array.isArray(v)) {
            clean[k] = redact(v);
        }
        else {
            clean[k] = v;
        }
    }
    return clean;
}
exports.logger = {
    info(message, meta) {
        console.log(JSON.stringify({ level: 'info', ts: new Date().toISOString(), message, ...(redact(meta) ?? {}) }));
    },
    warn(message, meta) {
        console.warn(JSON.stringify({ level: 'warn', ts: new Date().toISOString(), message, ...(redact(meta) ?? {}) }));
    },
    error(message, meta) {
        console.error(JSON.stringify({ level: 'error', ts: new Date().toISOString(), message, ...(redact(meta) ?? {}) }));
    },
};
//# sourceMappingURL=logger.js.map