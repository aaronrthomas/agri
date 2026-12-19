import app from './app';
import { closePool } from './config/db';
import { env } from './config/env';
import { logger } from './config/logger';
import { startCronJobs } from './jobs/alertScanner';

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info(`${env.APP_NAME} running`, {
    url: `http://${env.HOST}:${env.PORT}`,
    docs: `http://localhost:${env.PORT}/api/docs`,
    environment: env.NODE_ENV,
  });
  startCronJobs();
});

async function shutdown(signal: string) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
