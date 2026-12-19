"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.notFoundHandler = notFoundHandler;
exports.errorHandler = errorHandler;
const multer_1 = __importDefault(require("multer"));
const errors_1 = require("../utils/errors");
const logger_1 = require("../config/logger");
const env_1 = require("../config/env");
function notFoundHandler(req, res) {
    return res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
}
function errorHandler(err, req, res, _next) {
    if (err instanceof errors_1.AppError) {
        return res.status(err.statusCode).json({
            success: false,
            message: err.message,
            ...(err.details ? { errors: err.details } : {}),
        });
    }
    if (err instanceof multer_1.default.MulterError) {
        return res.status(400).json({
            success: false,
            message: `File upload error: ${err.message}`,
        });
    }
    const pgErr = err;
    if (pgErr && typeof pgErr.code === 'string') {
        // PostgreSQL unique violation
        if (pgErr.code === '23505') {
            return res.status(409).json({
                success: false,
                message: 'A record with this unique value already exists',
                ...(env_1.env.NODE_ENV === 'development' && pgErr.detail ? { errors: { detail: pgErr.detail } } : {}),
            });
        }
        // PostgreSQL exclusion constraint violation (double-booking!)
        if (pgErr.code === '23P01') {
            return res.status(409).json({
                success: false,
                message: 'Double-booking conflict: equipment or operator already has an active allocation in that time window (including travel time)',
            });
        }
        // PostgreSQL foreign key violation
        if (pgErr.code === '23503') {
            return res.status(409).json({
                success: false,
                message: 'Operation violates a relational integrity constraint',
            });
        }
        // PostgreSQL check constraint violation
        if (pgErr.code === '23514') {
            return res.status(400).json({
                success: false,
                message: 'Value violates a database integrity check constraint',
            });
        }
        // Invalid UUID / input syntax
        if (pgErr.code === '22P02') {
            return res.status(400).json({
                success: false,
                message: 'Invalid identifier or input syntax',
            });
        }
    }
    const message = err instanceof Error ? err.message : 'Internal server error';
    logger_1.logger.error('Unhandled server error', {
        method: req.method,
        url: req.originalUrl,
        error: message,
        stack: env_1.env.NODE_ENV === 'development' && err instanceof Error ? err.stack : undefined,
    });
    return res.status(500).json({
        success: false,
        message: env_1.env.NODE_ENV === 'production' ? 'Internal server error' : message,
    });
}
//# sourceMappingURL=error.middleware.js.map