import { Controller, Get } from '@nestjs/common';
import { healthStatusSchema, type HealthStatus } from '@bizzos/contracts';

const SERVICE_NAME = 'api';
const SERVICE_VERSION = '0.0.0';

@Controller('api/v1/health')
export class HealthController {
  @Get('live')
  getLiveness(): HealthStatus {
    return healthStatusSchema.parse({
      status: 'ok',
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      timestamp: new Date().toISOString(),
      checks: {
        process: 'pass',
      },
    });
  }

  @Get('ready')
  getReadiness(): HealthStatus {
    return healthStatusSchema.parse({
      status: 'ok',
      service: SERVICE_NAME,
      version: SERVICE_VERSION,
      timestamp: new Date().toISOString(),
      checks: {
        api: 'pass',
      },
    });
  }
}
