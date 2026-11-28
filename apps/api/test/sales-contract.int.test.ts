/** Response thật của API báo giá, hợp đồng, dự án, công việc, thông báo khớp `openapi.yaml`. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { napDanhMuc, taoHopDong } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
});
afterAll(() => w?.close());

describe('response khớp openapi.yaml', () => {
  it('danh mục', async () => {
    expectSchema('ServiceList', await w.call('NV1', 'GET', '/v1/services'), 200);
    expectSchema('ServiceList', await w.call('QL', 'GET', '/v1/services'), 200);
    expectSchema('StaffUserList', await w.call('NV1', 'GET', '/v1/users'), 200);
    expectSchema('ProjectTemplateList', await w.call('NV1', 'GET', '/v1/project-templates'), 200);
    expectSchema(
      'PriceResult',
      await w.call('NV1', 'POST', '/v1/quotes:price', { body: { ma_dv: ['KT01', 'PL01'] } }),
      200,
    );
  });

  it('báo giá và trang công khai', async () => {
    const tao = await w.call('NV1', 'POST', '/v1/quotes', {
      body: {
        khach_hang_id: w.kh.K1,
        dong: [
          { ma_dv: 'KT01', don_gia: 1000, tg_set: true, tg_tu: 3, tg_den: 1 },
          { ma_dv: 'CKS01', don_gia: 1000, cach_ban: 'gioi_thieu_ncc_thu' },
        ],
      },
    });
    expectSchema('Quote', tao, 201);
    const url = `/v1/quotes/${tao.body.id}`;
    expectSchema('QuotePage', await w.call('NV1', 'GET', '/v1/quotes'), 200);
    expectSchema('Quote', await w.call('QL', 'GET', url), 200);
    expectSchema(
      'Quote',
      await w.call('NV1', 'PATCH', url, { body: { ghi_chu: 'x' }, version: 1 }),
      200,
    );
    const gui = await w.call('NV1', 'POST', `${url}:send`, { version: 2 });
    expectSchema('QuoteSend', gui, 200);
    const token = (gui.body.link as string).split('/bao-gia/')[1]!;
    const pub = `/v1/public/quotes/${token}`;
    const congKhai = await w.call(null, 'GET', pub);
    expectSchema('PublicQuote', congKhai, 200);
    expectSchema(
      'PublicQuote',
      await w.call(null, 'POST', `${pub}:decide`, {
        key: null,
        body: { quyet_dinh: 'yeu_cau_sua', y_kien: 'giảm giá', version: congKhai.body.version },
      }),
      200,
    );
    const xem = await w.call('NV1', 'GET', url);
    expectSchema(
      'Quote',
      await w.call('NV1', 'POST', `${url}:reject`, { body: {}, version: xem.body.version }),
      200,
    );
  });

  it('hợp đồng', async () => {
    const id = await taoHopDong(w, 'HDG-T1', w.kh.K1!, {
      soHd: '001/2026/HĐDV-DNL',
      ngayKy: '2020-01-01',
      tuNgay: '2020-01-01',
      denNgay: '2099-01-01',
      giaTri: '10',
    });
    const url = `/v1/contracts/${id}`;
    expectSchema('ContractPage', await w.call('NV1', 'GET', '/v1/contracts'), 200);
    expectSchema('Contract', await w.call('NV1', 'GET', url), 200);
    expectSchema(
      'Contract',
      await w.call('NV1', 'PATCH', url, { body: { ghi_chu: 'x' }, version: 1 }),
      200,
    );
    expectSchema('Contract', await w.call('NV1', 'POST', `${url}:activate`, { version: 2 }), 200);
    expectSchema(
      'Contract',
      await w.call('NV1', 'POST', `${url}:liquidate`, { body: { ly_do: 'x' }, version: 3 }),
      200,
    );
  });

  it('dự án, công việc, cơ hội, thông báo', async () => {
    const tao = await w.call('TN1', 'POST', '/v1/projects', {
      body: {
        khach_hang_id: w.kh.K1,
        loai_da: 'Thành lập doanh nghiệp',
        thanh_vien: [w.id.NV2],
        sinh_viec: false,
      },
    });
    expectSchema('Project', tao, 201);
    const url = `/v1/projects/${tao.body.id}`;
    expectSchema(
      'Project',
      await w.call('TN1', 'PATCH', url, { body: { mo_ta: 'x' }, version: 1 }),
      200,
    );
    const sinh = await w.call('TN1', 'POST', `${url}:generate-tasks`, { version: 2 });
    expectSchema('Project', sinh, 200);
    expectSchema('ProjectPage', await w.call('TN1', 'GET', '/v1/projects'), 200);
    expectSchema('Project', await w.call('TN1', 'GET', url), 200);
    expectSchema(
      'Project',
      await w.call('TN1', 'POST', `${url}:move-status`, {
        body: { trang_thai: 'tam_dung' },
        version: sinh.body.version,
      }),
      200,
    );

    const ds = await w.call('TN1', 'GET', '/v1/tasks');
    expectSchema('TaskPage', ds, 200);
    const coChecklist = ds.body.rows.find((v: { tieu_de: string }) => v.tieu_de === 'Bước 1');
    const viec = `/v1/tasks/${coChecklist.id}`;
    const xem = await w.call('TN1', 'GET', viec);
    expectSchema('Task', xem, 200);
    expectSchema(
      'Task',
      await w.call('TN1', 'POST', `${viec}/checklist/${xem.body.checklist[0].id}:check`, {
        body: { xong: true },
      }),
      200,
    );
    const moi = await w.call('NV1', 'POST', '/v1/tasks', {
      body: { tieu_de: 'x', khach_hang_id: w.kh.K1 },
    });
    expectSchema('Task', moi, 201);
    const viecMoi = `/v1/tasks/${moi.body.id}`;
    expectSchema(
      'Task',
      await w.call('NV1', 'PATCH', viecMoi, { body: { ghi_chu: 'x' }, version: 1 }),
      200,
    );
    expectSchema(
      'Task',
      await w.call('NV1', 'POST', `${viecMoi}:move-status`, {
        body: { trang_thai: 'hoan_thanh' },
        version: 2,
      }),
      200,
    );

    const ch = await w.call('NV1', 'POST', '/v1/leads', { body: { khach_hang_id: w.kh.K1 } });
    expectSchema(
      'Lead',
      await w.call('NV1', 'POST', `/v1/leads/${ch.body.id}:link`, {
        body: { du_an_id: tao.body.id },
      }),
      200,
    );

    const tb = await w.call('NV2', 'GET', '/v1/notifications');
    expectSchema('NotificationPage', tb, 200);
    expect(tb.body.rows.length).toBeGreaterThan(0);
    expectSchema(
      'ReadResult',
      await w.call('NV2', 'POST', `/v1/notifications/${tb.body.rows[0].id}:read`),
      200,
    );
    expectSchema('ReadResult', await w.call('NV2', 'POST', '/v1/notifications:read-all'), 200);
  });

  it('chấp nhận báo giá, đơn hàng, thu và hoàn tiền', async () => {
    const bg = await w.call('NV1', 'POST', '/v1/quotes', {
      body: {
        khach_hang_id: w.kh.K1,
        dong: [
          { ma_dv: 'PL01', don_gia: 1000 },
          { ma_dv: 'CKS01', don_gia: 1000, cach_ban: 'gioi_thieu_ncc_thu' },
        ],
      },
    });
    const kq = await w.call('NV1', 'POST', `/v1/quotes/${bg.body.id}:accept`, {
      body: {},
      version: bg.body.version,
    });
    expectSchema('QuoteAcceptResult', kq, 200);
    const url = `/v1/orders/${kq.body.don_hang_id}`;
    expectSchema('OrderPage', await w.call('NV1', 'GET', '/v1/orders'), 200);
    expectSchema('Order', await w.call('NV1', 'GET', url), 200);
    const ql = await w.call('QL', 'GET', url);
    expectSchema('Order', ql, 200);
    expectSchema(
      'Order',
      await w.call('QL', 'PATCH', url, {
        body: {
          ghi_chu: 'x',
          dong: ql.body.dong.map((l: { id: string; ma_dv: string }) => ({
            id: l.id,
            ma_dv: l.ma_dv,
          })),
        },
        version: ql.body.version,
      }),
      200,
    );
    expectSchema(
      'PaymentResult',
      await w.call('NV1', 'POST', `${url}/payments`, { body: { so_tien: 500 } }),
      201,
    );
    expectSchema(
      'PaymentResult',
      await w.call('QL', 'POST', `${url}:refund`, { body: { so_tien: 500 } }),
      201,
    );
    const xem = await w.call('NV1', 'GET', url);
    expectSchema(
      'Order',
      await w.call('NV1', 'POST', `${url}:move-status`, {
        body: { trang_thai: 'dang_xu_ly' },
        version: xem.body.version,
      }),
      200,
    );
    expectSchema(
      'ContractCreated',
      await w.call('NV1', 'POST', `${url}:create-contract`, { body: {} }),
      200,
    );
    const moi = await w.call('NV1', 'POST', '/v1/orders', {
      body: { khach_hang_id: w.kh.K1, dong: [{ ma_dv: 'KT01' }] },
    });
    expectSchema('Order', moi, 201);
    expectSchema(
      'ContractCreated',
      await w.call('NV1', 'POST', `/v1/orders/${moi.body.id}:create-contract`, { body: {} }),
      200,
    );
  });
});
