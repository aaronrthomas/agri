"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.pool = void 0;
exports.query = query;
exports.queryOne = queryOne;
exports.withTransaction = withTransaction;
exports.checkDatabaseConnection = checkDatabaseConnection;
exports.closePool = closePool;
const pg_1 = require("pg");
const env_1 = require("./env");
const logger_1 = require("./logger");
exports.pool = new pg_1.Pool({
    connectionString: env_1.env.DATABASE_URL,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
});
exports.pool.on('error', (err) => {
    logger_1.logger.error('Unexpected PostgreSQL pool error', { error: err.message });
});
async function query(text, params, client) {
    const executor = client ?? exports.pool;
    return executor.query(text, params);
}
async function queryOne(text, params, client) {
    const res = await query(text, params, client);
    return res.rows[0] ?? null;
}
async function withTransaction(fn) {
    const client = await exports.pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    }
    catch (err) {
        await client.query('ROLLBACK');
        throw err;
    }
    finally {
        client.release();
    }
}
async function checkDatabaseConnection() {
    try {
        await exports.pool.query('SELECT 1');
        return true;
    }
    catch {
        return false;
    }
}
async function closePool() {
    await exports.pool.end();
}
//# sourceMappingURL=db.js.map