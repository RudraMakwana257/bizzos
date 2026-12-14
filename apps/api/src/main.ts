import { loadConfig } from '@bizzos/config';
import { createLogger } from '@bizzos/observability';
import { createApiApp } from './app.factory.js';

async function bootstrap(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger({
    service: 'api',
    level: config.APP_ENV === 'development' ? 'debug' : 'info',
  });

  const app = await createApiApp();
  const port = Number(process.env['PORT'] ?? 3001);
  await app.listen(port, '0.0.0.0');
  logger.info('API server listening', { port, appName: config.APP_NAME });
}

void bootstrap();
