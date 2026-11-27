import type { components } from '@dnl/contracts';
import { Controller, Get } from '@nestjs/common';

@Controller('health')
export class HealthController {
  @Get()
  get(): components['schemas']['Health'] {
    return { status: 'ok', service: 'api' };
  }
}
