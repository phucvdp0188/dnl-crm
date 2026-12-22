import { Body, Controller, Get, HttpCode, Patch, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { UserActor } from '../../auth/actor.js';
import { requestContext } from '../../auth/auth.controller.js';
import { CurrentActor, Public, RequirePermission } from '../../auth/decorators.js';
import { parseBody } from '../../common/problem.js';
import { WebsiteCaiDatService, WebsiteConfigBody } from './cai-dat.service.js';
import { WebsiteService } from './web.service.js';

/** Bề mặt không đăng nhập của plugin WordPress: xác thực bằng HMAC, luôn trả 200 như `doPost`. */
@Controller('integrations')
export class WebsitePublicController {
  constructor(private readonly svc: WebsiteService) {}

  @Post('wordpress')
  @Public()
  @HttpCode(200)
  nhan(@Req() req: FastifyRequest, @Body() body: unknown) {
    return this.svc.xuLy(body, req.ip, requestContext(req));
  }
}

/** Cài đặt → Website. */
@Controller('integrations')
export class WebsiteCaiDatController {
  constructor(private readonly svc: WebsiteCaiDatService) {}

  @Get('wordpress')
  @RequirePermission('CAIDAT')
  trangThai() {
    return this.svc.trangThai();
  }

  @Patch('wordpress')
  @RequirePermission('CAIDAT')
  sua(@CurrentActor() actor: UserActor, @Body() body: unknown, @Req() req: FastifyRequest) {
    return this.svc.sua(actor, parseBody(WebsiteConfigBody, body), requestContext(req));
  }
}
