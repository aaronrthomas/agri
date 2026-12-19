"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateDocumentCode = generateDocumentCode;
const db_1 = require("../config/db");
/**
 * Generates an atomic, year-scoped human-readable code inside a PostgreSQL transaction.
 * Uses INSERT ... ON CONFLICT DO UPDATE for concurrency safety.
 * Example: FRM-2026-0001, BKG-2026-0014, INV-2026-0008
 */
async function generateDocumentCode(client, prefix, padLength = 4) {
    const currentYear = new Date().getFullYear();
    const row = await (0, db_1.queryOne)(`INSERT INTO document_sequences (prefix, year, last_value, updated_at)
     VALUES ($1, $2, 1, NOW())
     ON CONFLICT (prefix) DO UPDATE
       SET last_value = CASE
             WHEN document_sequences.year = EXCLUDED.year THEN document_sequences.last_value + 1
             ELSE 1
           END,
           year = EXCLUDED.year,
           updated_at = NOW()
     RETURNING last_value`, [prefix, currentYear], client);
    const nextValue = row?.last_value ?? 1;
    return `${prefix}-${currentYear}-${String(nextValue).padStart(padLength, '0')}`;
}
//# sourceMappingURL=codeGenerator.js.map