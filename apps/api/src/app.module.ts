import { Module, type DynamicModule, type Type } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from './auth/auth.module.js';
import { ProblemFilter } from './common/problem.js';
import type { Env } from './config/env.js';
import { CongNoModule } from './cong-no/cong-no.module.js';
import { CrmModule } from './crm/crm.module.js';
import { BanGiaoModule } from './ban-giao/ban-giao.module.js';
import { DeXuatModule } from './de-xuat/de-xuat.module.js';
import { KhaoSatModule } from './khao-sat/khao-sat.module.js';
import { DoiTacModule } from './doi-tac/doi-tac.module.js';
import { ThuChiModule } from './thu-chi/thu-chi.module.js';
import { GiaHanDichVuModule } from './gia-han-dich-vu/gia-han-dich-vu.module.js';
import { HuongDanModule } from './huong-dan/huong-dan.module.js';
import { SucKhoeModule } from './suc-khoe/suc-khoe.module.js';
import { HealthController } from './health/health.controller.js';
import { InfraModule } from './infra/infra.module.js';
import { OpsModule } from './ops/ops.module.js';
import { SalesModule } from './sales/sales.module.js';
import { StripSecretsInterceptor } from './serialize/strip-secrets.interceptor.js';
import { UsersModule } from './users/users.module.js';
import { ViecDinhKyModule } from './viec-dinh-ky/viec-dinh-ky.module.js';
import { PmktModule } from './pmkt/pmkt.module.js';
import { BangViecModule } from './bang-viec/bang-viec.module.js';
import { BaoCaoModule } from './bao-cao/bao-cao.module.js';
import { TepModule } from './tep/tep.module.js';
import { CaiDatModule } from './cai-dat/cai-dat.module.js';
import { TichHopModule } from './tich-hop/tich-hop.module.js';
import { HoSoModule } from './ho-so/ho-so.module.js';
import { TongQuanModule } from './tong-quan/tong-quan.module.js';
import { KpiModule } from './kpi/kpi.module.js';
import { ZnsModule } from './zns/zns.module.js';

@Module({})
export class AppModule {
  /** `extra`: module bổ sung, chỉ dùng trong test (ví dụ controller thử quyền). */
  static register(env: Env, extra: Type[] = []): DynamicModule {
    return {
      module: AppModule,
      imports: [
        InfraModule.register(env),
        AuthModule,
        CrmModule,
        GiaHanDichVuModule,
        SalesModule,
        OpsModule,
        CongNoModule,
        UsersModule,
        ViecDinhKyModule,
        PmktModule,
        BangViecModule,
        BaoCaoModule,
        TepModule,
        CaiDatModule,
        TichHopModule,
        HoSoModule,
        DoiTacModule,
        ThuChiModule,
        DeXuatModule,
        BanGiaoModule,
        KhaoSatModule,
        TongQuanModule,
        HuongDanModule,
        SucKhoeModule,
        KpiModule,
        ZnsModule,
        ...extra,
      ],
      controllers: [HealthController],
      providers: [
        { provide: APP_FILTER, useClass: ProblemFilter },
        { provide: APP_INTERCEPTOR, useClass: StripSecretsInterceptor },
      ],
    };
  }
}
