type LogMeta = Record<string, unknown>;

const SENSITIVE_KEYS = ['password', 'passwordHash', 'token', 'secret', 'authorization', 'DATABASE_URL'];

function redact(obj?: LogMeta): LogMeta | undefined {
  if (!obj) return undefined;
  const clean: LogMeta = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEYS.some((s) => k.toLowerCase().includes(s.toLowerCase()))) {
      clean[k] = '[REDACTED]';
    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = redact(v as LogMeta);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export const logger = {
  info(message: string, meta?: LogMeta) {
    console.log(JSON.stringify({ level: 'info', ts: new Date().toISOString(), message, ...(redact(meta) ?? {}) }));
  },
  warn(message: string, meta?: LogMeta) {
    console.warn(JSON.stringify({ level: 'warn', ts: new Date().toISOString(), message, ...(redact(meta) ?? {}) }));
  },
  error(message: string, meta?: LogMeta) {
    console.error(JSON.stringify({ level: 'error', ts: new Date().toISOString(), message, ...(redact(meta) ?? {}) }));
  },
};
