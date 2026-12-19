"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendSuccess = sendSuccess;
exports.sendCreated = sendCreated;
exports.sendPaginated = sendPaginated;
exports.parsePagination = parsePagination;
exports.roundMoney = roundMoney;
exports.toNum = toNum;
function sendSuccess(res, data, message = 'Success', statusCode = 200, meta) {
    const payload = { success: true, message, data };
    if (meta)
        payload.meta = meta;
    return res.status(statusCode).json(payload);
}
function sendCreated(res, data, message = 'Created successfully') {
    return sendSuccess(res, data, message, 201);
}
function sendPaginated(res, items, total, page, limit, message = 'Fetched successfully') {
    return sendSuccess(res, items, message, 200, {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
    });
}
function parsePagination(query) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    return { page, limit, skip: (page - 1) * limit };
}
function roundMoney(value) {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
function toNum(value, fallback = 0) {
    if (value === null || value === undefined)
        return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}
//# sourceMappingURL=response.js.map