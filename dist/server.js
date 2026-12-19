"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = __importDefault(require("./app"));
const db_1 = require("./config/db");
const env_1 = require("./config/env");
const logger_1 = require("./config/logger");
const alertScanner_1 = require("./jobs/alertScanner");
const server = app_1.default.listen(env_1.env.PORT, env_1.env.HOST, () => {
    logger_1.logger.info(`${env_1.env.APP_NAME} running`, {
        url: `http://${env_1.env.HOST}:${env_1.env.PORT}`,
        docs: `http://localhost:${env_1.env.PORT}/api/docs`,
        environment: env_1.env.NODE_ENV,
    });
    (0, alertScanner_1.startCronJobs)();
});
async function shutdown(signal) {
    logger_1.logger.info(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
        await (0, db_1.closePool)();
        process.exit(0);
    });
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
//# sourceMappingURL=server.js.map