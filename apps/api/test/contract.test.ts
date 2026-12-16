import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { MA_QUYEN, MA_TRAN_MAC_DINH, MA_VAI_TRO } from '@dnl/domain';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { toMe } from '../src/auth/me.js';
import type { UserActor } from '../src/auth/actor.js';

interface Schema {
  required?: string[];
  properties?: Record<string, unknown>;
  enum?: string[];
}

const require = createRequire(import.meta.url);
const spec = parse(readFileSync(require.resolve('@dnl/contracts/openapi.yaml'), 'utf8')) as {
  paths: Record<string, unknown>;
  components: { schemas: Record<string, Schema> };
};
const schemas = spec.components.schemas;

const actor: UserActor = {
  kind: 'user',
  id: '00000000-0000-0000-0000-000000000001',
  code: 'ND001',
  username: 'an',
  hoTen: 'An',
  email: null,
  roleId: 1,
  roleCode: 'QL',
  roleName: 'Quản lý',
  actorType: 'staff',
  phamVi: 'cay_quan_ly',
  mang: 'tat_ca',
  khachHangId: null,
  doiTacId: null,
  mustChangePassword: false,
  sessionVersion: 1,
  permissions: MA_TRAN_MAC_DINH.QL,
};

/** Hợp đồng trong packages/contracts phải khớp hành vi thật của API và danh mục trong domain. */
describe('OpenAPI khớp API', () => {
  it('có đủ endpoint', () => {
    expect(Object.keys(spec.paths).sort()).toEqual(
      [
        '/v1/services',
        '/v1/users',
        '/v1/user-accounts',
        '/v1/outbox',
        '/v1/outbox/{id}:retry',
        '/v1/files',
        '/v1/holidays',
        '/v1/holidays/{id}',
        '/v1/work-board/config',
        '/v1/work-board/config/{tu_ky}',
        '/v1/approval-workflows',
        '/v1/approval-workflows/{id}',
        '/v1/permission-matrix',
        '/v1/files/{id}:complete',
        '/v1/tasks:transfer',
        '/v1/tasks/{id}/comments',
        '/v1/projects/{id}/comments',
        '/v1/files/{id}/download-url',
        '/v1/user-accounts/{id}',
        '/v1/user-accounts/{id}/permissions',
        '/v1/user-accounts/{id}/permissions/{ma}',
        '/v1/customers/{id}/services',
        '/v1/customers/{id}/services/{sid}',
        '/v1/customers/{id}/contacts',
        '/v1/customers/{id}/contacts/{lienHeId}',
        '/v1/user-accounts/{id}:lock',
        '/v1/user-accounts/{id}:unlock',
        '/v1/user-accounts/{id}:reset-password',
        '/v1/digital-signatures',
        '/v1/digital-signatures:review',
        '/v1/digital-signatures:bulk-stop',
        '/v1/digital-signatures/{id}',
        '/v1/digital-signatures/{id}:renew',
        '/v1/digital-signatures/{id}:stop',
        '/v1/digital-signatures/{id}:resume',
        '/v1/digital-signatures/{id}:contact',
        '/v1/term-services',
        '/v1/term-services/{id}',
        '/v1/term-services/{id}:contact',
        '/v1/renewals',
        '/v1/settings/renewals',
        '/v1/project-templates',
        '/v1/quotes',
        '/v1/quotes:price',
        '/v1/quotes/{id}',
        '/v1/quotes/{id}/pdf',
        '/v1/quotes/{id}:send',
        '/v1/quotes/{id}:reject',
        '/v1/quotes/{id}:accept',
        '/v1/orders',
        '/v1/orders/{id}',
        '/v1/orders/{id}:move-status',
        '/v1/orders/{id}/payments',
        '/v1/orders/{id}:refund',
        '/v1/orders/{id}:create-contract',
        '/v1/public/quotes/{token}',
        '/v1/public/quotes/{token}/pdf',
        '/v1/public/quotes/{token}:decide',
        '/v1/leads/{id}:link',
        '/v1/contracts',
        '/v1/contracts/{id}',
        '/v1/contracts/{id}:activate',
        '/v1/contracts/{id}:liquidate',
        '/v1/projects',
        '/v1/projects/{id}',
        '/v1/projects/{id}:move-status',
        '/v1/projects/{id}:generate-tasks',
        '/v1/tasks',
        '/v1/tasks/{id}',
        '/v1/tasks/{id}:move-status',
        '/v1/tasks/{id}/checklist/{itemId}:check',
        '/v1/notifications',
        '/v1/notifications:read-all',
        '/v1/notifications/{id}:read',
        '/v1/contacts',
        '/v1/contacts/{id}',
        '/v1/leads',
        '/v1/leads/{id}',
        '/v1/leads/{id}:convert',
        '/v1/leads/{id}:move-stage',
        '/v1/leads/{id}/activities',
        '/v1/customers',
        '/v1/customers/{id}',
        '/v1/auth/change-password',
        '/v1/auth/login',
        '/v1/auth/logout',
        '/v1/auth/refresh',
        '/v1/health',
        '/v1/health/ready',
        '/v1/me',
        '/v1/me/push-tokens',
        '/v1/accounting-entry/monthly',
        '/v1/accounting-entry/yearly',
        '/v1/accounting-entry/staff',
        '/v1/accounting-entry/history',
        '/v1/accounting-software',
        '/v1/accounting-software/accounts',
        '/v1/accounting-software/{id}',
        '/v1/document-receipts',
        '/v1/document-receipts/{id}',
        '/v1/document-receipts/{id}:notify',
        '/v1/receivables',
        '/v1/receivables/{id}',
        '/v1/receivables/{id}:adjust',
        '/v1/receivables:generate',
        '/v1/receivables:recalculate',
        '/v1/receivable-payments',
        '/v1/monthly-invoices',
        '/v1/monthly-invoices/{id}',
        '/v1/fee-tiers',
        '/v1/fee-tiers/{maDv}',
        '/v1/customers/{id}/ledger',
        '/v1/reconciliations:preview',
        '/v1/reconciliations',
        '/v1/reconciliations/{id}',
        '/v1/reconciliations/{id}/pdf',
        '/v1/reconciliations/{id}:send',
        '/v1/reconciliations/{id}:resolve',
        '/v1/public/reconciliations/{token}',
        '/v1/public/reconciliations/{token}/pdf',
        '/v1/public/reconciliations/{token}:respond',
        '/v1/reports',
        '/v1/reports/{id}',
        '/v1/reports/{id}:submit',
        '/v1/reports/{id}:approve',
        '/v1/reports/{id}:return',
        '/v1/reports/{id}/requests/{requestId}:resolve',
        '/v1/reports/{id}:send-customer',
        '/v1/reports/{id}:customer-decision',
        '/v1/reports/{id}:file',
        '/v1/reports/{id}:authority-result',
        '/v1/reports/{id}:confirm',
        '/v1/reports/{id}:send-result',
        '/v1/public/reports/{token}',
        '/v1/public/reports/{token}:decide',
        '/v1/dunning/queue',
        '/v1/customers/{id}/dunning-log',
        '/v1/customers/{id}/dunning:send',
        '/v1/settings/dunning',
        '/v1/payment-extensions',
        '/v1/payment-extensions/{id}',
        '/v1/payment-extensions/{id}:approve',
        '/v1/payment-extensions/{id}:reject',
        '/v1/payment-extensions/{id}:cancel',
        '/v1/debt-risk',
        '/v1/debt-risk/{id}',
        '/v1/debt-risk/{id}:notice',
        '/v1/debt-risk/{id}:result',
        '/v1/debt-risk/{id}:propose-suspension',
        '/v1/debt-risk/{id}:decide-suspension',
        '/v1/debt-risk/{id}:restore',
        '/v1/settings/debt-risk',
        '/v1/task-templates',
        '/v1/task-templates/{id}',
        '/v1/compliance-calendar',
        '/v1/compliance-calendar/{id}',
        '/v1/compliance-calendar/{id}:review',
        '/v1/recurring-tasks:preview',
        '/v1/recurring-tasks:generate',
        '/v1/document-checklists',
        '/v1/document-checklists/{id}',
        '/v1/tasks/{id}/review',
        '/v1/tasks/{id}:submit',
        '/v1/tasks/{id}:confirm',
        '/v1/tasks/{id}:return',
        '/v1/tasks/{id}:reconcile',
        '/v1/work-board',
        '/v1/work-board/team',
        '/v1/work-board/company',
        '/v1/work-board/review-queue',
        '/v1/work-board:close-month',
        '/v1/period-locks',
        '/v1/period-locks:lock',
        '/v1/period-locks:unlock',
      ].sort(),
    );
  });

  it('enum MaQuyen trùng 50 mã của domain, VaiTro trùng 6 vai trò', () => {
    expect(schemas.MaQuyen!.enum).toEqual([...MA_QUYEN]);
    expect((schemas.VaiTro!.properties!.code as Schema).enum).toEqual(MA_VAI_TRO);
  });

  it('Me: đúng tập trường bắt buộc', () => {
    const me = toMe(actor);
    expect(Object.keys(me).sort()).toEqual([...schemas.Me!.required!].sort());
    expect(Object.keys(schemas.Me!.properties!).sort()).toEqual(Object.keys(me).sort());
  });

  it('Session: trường bắt buộc và refresh_token tùy chọn', () => {
    expect([...schemas.Session!.required!].sort()).toEqual(
      ['access_token', 'expires_in', 'refresh_expires_at', 'token_type', 'user'].sort(),
    );
    expect(schemas.Session!.properties).toHaveProperty('refresh_token');
  });
});
