import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuditService } from '../audit/audit.service.js';
import { ScopeService } from '../scope/scope.service.js';
import { ActorLoader } from './actor-loader.service.js';
import { AuthController, MeController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthGuard, PermissionGuard } from './guards.js';
import { LoginThrottleService } from './login-throttle.service.js';
import { PasswordService } from './password/password.service.js';
import { TokenService } from './token.service.js';

@Module({
  controllers: [AuthController, MeController],
  providers: [
    ActorLoader,
    AuditService,
    AuthService,
    LoginThrottleService,
    PasswordService,
    ScopeService,
    TokenService,
    // Thứ tự đăng ký là thứ tự chạy: xác thực trước, kiểm quyền sau.
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
  exports: [
    ActorLoader,
    AuditService,
    LoginThrottleService,
    PasswordService,
    ScopeService,
    TokenService,
  ],
})
export class AuthModule {}
