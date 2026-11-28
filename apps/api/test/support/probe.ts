import { Controller, Get, Module } from '@nestjs/common';
import { RequirePermission } from '../../src/auth/decorators.js';

/** Controller chỉ có trong test, để thử PermissionGuard qua HTTP. */
@Controller('test-probe')
class ProbeController {
  @Get('kh-xem')
  @RequirePermission('KH_XEM')
  khXem() {
    return { ok: true };
  }

  @Get('gia-nhap')
  @RequirePermission('GIA_NHAP')
  giaNhap() {
    return { ok: true };
  }

  @Get('nd-ql')
  @RequirePermission('ND_QL')
  ndQl() {
    return { ok: true };
  }

  @Get('kh-sua-va-cn-lap')
  @RequirePermission('KH_SUA', 'CN_LAP')
  hai() {
    return { ok: true };
  }

  /** Cố ý không khai báo: phải bị từ chối (đóng mặc định). */
  @Get('khong-khai-bao')
  khongKhaiBao() {
    return { ok: true };
  }

  /** Trả object có trường bí mật: interceptor phải xóa. */
  @Get('ro-ri')
  @RequirePermission('KH_XEM')
  roRi() {
    return { id: 1, password_hash: 'h', nested: { tokenHash: 't' } };
  }
}

@Module({ controllers: [ProbeController] })
export class ProbeModule {}
