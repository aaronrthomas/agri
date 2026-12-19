"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const helmet_1 = __importDefault(require("helmet"));
const morgan_1 = __importDefault(require("morgan"));
const path_1 = __importDefault(require("path"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const env_1 = require("./config/env");
const db_1 = require("./config/db");
const swagger_1 = require("./config/swagger");
const error_middleware_1 = require("./middleware/error.middleware");
const rateLimit_middleware_1 = require("./middleware/rateLimit.middleware");
const auth_middleware_1 = require("./middleware/auth.middleware");
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const farmers_routes_1 = __importDefault(require("./routes/farmers.routes"));
const fields_routes_1 = __importDefault(require("./routes/fields.routes"));
const equipment_routes_1 = __importDefault(require("./routes/equipment.routes"));
const operators_routes_1 = __importDefault(require("./routes/operators.routes"));
const bookings_routes_1 = __importDefault(require("./routes/bookings.routes"));
const scheduling_routes_1 = __importDefault(require("./routes/scheduling.routes"));
const jobs_routes_1 = __importDefault(require("./routes/jobs.routes"));
const fuel_routes_1 = __importDefault(require("./routes/fuel.routes"));
const toolRentals_routes_1 = __importDefault(require("./routes/toolRentals.routes"));
const invoices_routes_1 = __importDefault(require("./routes/invoices.routes"));
const payments_routes_1 = __importDefault(require("./routes/payments.routes"));
const maintenance_routes_1 = __importDefault(require("./routes/maintenance.routes"));
const inventory_routes_1 = __importDefault(require("./routes/inventory.routes"));
const notifications_routes_1 = __importDefault(require("./routes/notifications.routes"));
const dashboard_routes_1 = __importDefault(require("./routes/dashboard.routes"));
const reports_routes_1 = __importDefault(require("./routes/reports.routes"));
const subsidies_routes_1 = __importDefault(require("./routes/subsidies.routes"));
const customer_routes_1 = __importDefault(require("./routes/customer.routes"));
const app = (0, express_1.default)();
app.use((0, helmet_1.default)());
app.use((0, cors_1.default)({
    origin: (origin, callback) => {
        if (!origin || env_1.env.corsOriginList.includes(origin) || env_1.env.NODE_ENV === 'development') {
            return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
}));
app.use(rateLimit_middleware_1.globalRateLimiter);
app.use(express_1.default.json({ limit: '2mb' }));
app.use(express_1.default.urlencoded({ extended: true, limit: '2mb' }));
if (env_1.env.NODE_ENV !== 'test') {
    app.use((0, morgan_1.default)('short'));
}
app.get('/health', async (_req, res) => {
    const connected = await (0, db_1.checkDatabaseConnection)();
    if (connected) {
        return res.json({
            success: true,
            service: env_1.env.APP_NAME,
            database: 'connected (local PostgreSQL via pg)',
            timestamp: new Date().toISOString(),
        });
    }
    return res.status(503).json({
        success: false,
        service: env_1.env.APP_NAME,
        database: 'disconnected',
        timestamp: new Date().toISOString(),
    });
});
app.get('/api/docs.json', (_req, res) => res.json(swagger_1.openApiSpec));
app.use('/api/docs', swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swagger_1.openApiSpec));
app.use('/uploads', auth_middleware_1.authenticate, express_1.default.static(path_1.default.resolve(env_1.env.UPLOAD_DIR), { dotfiles: 'deny', index: false }));
app.use('/api/auth', auth_routes_1.default);
app.use('/api/farmers', farmers_routes_1.default);
app.use('/api/fields', fields_routes_1.default);
app.use('/api/equipment', equipment_routes_1.default);
app.use('/api/operators', operators_routes_1.default);
app.use('/api/bookings', bookings_routes_1.default);
app.use('/api/scheduling', scheduling_routes_1.default);
app.use('/api/jobs', jobs_routes_1.default);
app.use('/api/fuel', fuel_routes_1.default);
app.use('/api/tool-rentals', toolRentals_routes_1.default);
app.use('/api/invoices', invoices_routes_1.default);
app.use('/api/payments', payments_routes_1.default);
app.use('/api/maintenance', maintenance_routes_1.default);
app.use('/api/inventory', inventory_routes_1.default);
app.use('/api/notifications', notifications_routes_1.default);
app.use('/api/dashboard', dashboard_routes_1.default);
app.use('/api/reports', reports_routes_1.default);
app.use('/api/subsidies', subsidies_routes_1.default);
app.use('/api/customer', customer_routes_1.default);
app.use(error_middleware_1.notFoundHandler);
app.use(error_middleware_1.errorHandler);
exports.default = app;
//# sourceMappingURL=app.js.map