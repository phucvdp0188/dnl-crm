import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { IdempotencyService } from '../common/idempotency.service.js';
import { UserAccountsController } from './user-accounts.controller.js';
import { UserAccountsService } from './user-accounts.service.js';

/** Quản lý tài khoản đăng nhập (ND_QL, S5e). */
@Module({
  imports: [AuthModule],
  controllers: [UserAccountsController],
  providers: [UserAccountsService, IdempotencyService],
  exports: [UserAccountsService],
})
export class UsersModule {}
