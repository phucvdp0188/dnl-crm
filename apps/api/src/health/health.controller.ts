import type { components } from '@dnl/contracts';
import { Controller, Get } from '@nestjs/common';
import { Public } from '../auth/decorators.js';

@Controller('health')
export class HealthController {
  @Get()
  @Public()
  get(): components['schemas']['Health'] {
    return { status: 'ok', service: 'api' };
  }
}
