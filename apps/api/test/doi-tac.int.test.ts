import { ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hoaHong, hoaHongKhoan, thanhToan } from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

/** Đối tác, người giới thiệu, hoa hồng (K18). */
let w: CrmWorld;
const homNay = ngay_viet_nam();

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
});
afterAll(async () => {
  await w.close();
});

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const hopLe = (ten: string, r: Res, status = 200) => {
  expectSchema(ten, r, status);
  return r.body;
};

let ngtCode: string;
let ngtId: string;
let doiTacId: string;
let don: { id: string; code: string; dong: Array<{ id: string }> };

describe('quyền', () => {
  it('nhân viên chỉ dùng được ô chọn; khách hàng không xem được gì', async () => {
    for (const url of ['/v1/partners', '/v1/referrers', '/v1/commissions']) {
      expect((await w.call('NV1', 'GET', url)).status, url).toBe(403);
      expect((await w.call('KHA', 'GET', url)).status, url).toBe(403);
      expect((await w.call('QL', 'GET', url)).status, url).toBe(200);
    }
    for (const url of ['/v1/partners/options', '/v1/referrers/options']) {
      expect((await w.call('NV1', 'GET', url)).status, url).toBe(200);
      expect((await w.call('KHA', 'GET', url)).status, url).toBe(403);
    }
  });
});

describe('danh mục', () => {
  it('tạo đối tác, người giới thiệu; sửa cần If-Match', async () => {
    const dt = hopLe(
      'Partner',
      await w.call('QL', 'POST', '/v1/partners', {
        body: { ten_dt: 'Đối tác Thử', cong_no_dau_ky: 2_000_000 },
      }),
      201,
    );
    expect(dt.code).toBe('DT001');
    doiTacId = dt.id as string;

    const ngt = hopLe(
      'Referrer',
      await w.call('QL', 'POST', '/v1/referrers', {
        body: { ho_ten: 'Người Giới Thiệu Thử', sdt: '0900000001', ty_le_hh: 10 },
      }),
      201,
    );
    ngtCode = ngt.code as string;
    ngtId = ngt.id as string;
    expect((await w.call('QL', 'PATCH', `/v1/referrers/${ngtId}`, { body: {} })).status).toBe(428);
    hopLe(
      'Referrer',
      await w.call('QL', 'PATCH', `/v1/referrers/${ngtId}`, {
        body: { quan_he: 'Kế toán' },
        version: ngt.version as number,
      }),
    );
    hopLe('PartnerOptions', await w.call('NV1', 'GET', '/v1/partners/options'));
    hopLe('ReferrerOptions', await w.call('NV1', 'GET', '/v1/referrers/options'));
  });

  it('thêm nhanh theo số điện thoại không tạo trùng', async () => {
    const body = { ho_ten: 'Tên khác', sdt: '0900000001' };
    const r = hopLe(
      'ReferrerQuickResult',
      await w.call('NV1', 'POST', '/v1/referrers:quick', { body }),
    );
    expect(JSON.stringify(r)).toContain(ngtCode);
  });
});

describe('hoa hồng người giới thiệu', () => {
  it('đơn mới lấy người giới thiệu và tỷ lệ mặc định của khách', async () => {
    ok(
      await w.call('QL', 'PATCH', `/v1/customers/${w.kh.K1}`, {
        body: { ngt_code: ngtCode },
        headers: { 'if-match': (await w.call('QL', 'GET', `/v1/customers/${w.kh.K1}`)).headers.etag as string }, // prettier-ignore
      }),
    );
    don = ok(
      await w.call('NV1', 'POST', '/v1/orders', {
        body: { khach_hang_id: w.kh.K1, dong: [{ ma_dv: 'PL01', don_gia: 1_000_000 }] },
      }),
      201,
    );
    const ql = ok(await w.call('QL', 'GET', `/v1/orders/${don.id}`));
    expect(ql).toMatchObject({ ngt_code: ngtCode, ty_le_hh: 10 });
    ok(await w.call('NV1', 'POST', `/v1/orders/${don.id}/payments`, { body: {} }), 201);
  });

  it('chốt hai lần cùng lúc chỉ tạo một bảng; chốt lại không còn gì', async () => {
    const chot = () =>
      w.call('QL', 'POST', '/v1/commissions:close', { body: { den_ngay: homNay } });
    const [a, b] = await Promise.all([chot(), chot()]);
    const bang = await w.tdb.db.select().from(hoaHong);
    expect(bang, JSON.stringify([a.body, b.body])).toHaveLength(1);
    expect(bang[0]).toMatchObject({ ngtCode, soTien: '100000', trangThai: 'chua_chi' });
    const thang = [a, b].find((r) => r.status === 201 && (r.body.rows as unknown[]).length === 1);
    hopLe('CommissionCloseResult', thang!, 201);
    const lai = await chot();
    expect(lai.status === 201 ? (lai.body.rows as unknown[]).length : 0).toBe(0);
    expect(await w.tdb.db.select().from(hoaHongKhoan)).toHaveLength(1);
  });

  it('điều chỉnh, chi một lần, sau đó không sửa hay hủy được', async () => {
    const ds = hopLe('CommissionList', await w.call('QL', 'GET', '/v1/commissions'));
    const hh = (ds.rows as Array<{ id: string; version: number }>)[0]!;
    hopLe('CommissionDetail', await w.call('QL', 'GET', `/v1/commissions/${hh.id}`));
    const sua = hopLe(
      'Commission',
      await w.call('QL', 'PATCH', `/v1/commissions/${hh.id}`, {
        body: { dieu_chinh: -20_000 },
        version: hh.version,
      }),
    );
    expect(sua.so_tien).toBe(80_000);
    const chi = hopLe(
      'Commission',
      await w.call('QL', 'POST', `/v1/commissions/${hh.id}:pay`, {
        body: {},
        version: sua.version as number,
      }),
    );
    expect(chi.trang_thai).toBe('da_chi');
    const phieu = await w.tdb.db
      .select()
      .from(thanhToan)
      .where(eq(thanhToan.doiTuong, 'nguoi_gioi_thieu'));
    expect(phieu).toHaveLength(1);
    expect(phieu[0]).toMatchObject({ loai: 'chi', soTien: '80000', maDoiTuong: ngtCode });
    for (const r of [
      await w.call('QL', 'DELETE', `/v1/commissions/${hh.id}`, { version: chi.version as number }),
      await w.call('QL', 'PATCH', `/v1/commissions/${hh.id}`, {
        body: { dieu_chinh: 0 },
        version: chi.version as number,
      }),
    ]) {
      expect(r.status, JSON.stringify(r.body)).toBeGreaterThanOrEqual(400);
    }
    hopLe('ReferrerList', await w.call('QL', 'GET', '/v1/referrers'));
    hopLe('ReferrerDetail', await w.call('QL', 'GET', `/v1/referrers/${ngtId}`));
    const xoa = await w.call('QL', 'DELETE', `/v1/referrers/${ngtId}`, { version: 2 });
    expect(xoa.status, JSON.stringify(xoa.body)).toBe(409);
  });
});

describe('đối tác và hoa hồng NCC', () => {
  let donNcc: { id: string; code: string; dong: Array<{ id: string }> };

  it('khách trả NCC, công ty nhận hoa hồng; không thu quá nếu chưa cho phép', async () => {
    donNcc = ok(
      await w.call('QL', 'POST', '/v1/orders', {
        body: {
          khach_hang_id: w.kh.K1,
          dong: [
            {
              ma_dv: 'CKS01',
              don_gia: 1_000_000,
              cach_ban: 'gioi_thieu_ncc_thu',
              hhncc_muc: '10%',
              doi_tac_code: 'DT001',
            },
          ],
        },
      }),
      201,
    );
    const xn = ok(
      await w.call(
        'QL',
        'POST',
        `/v1/orders/${donNcc.id}/lines/${donNcc.dong[0]!.id}:confirm-supplier-collected`,
        { body: { ngay: homNay } },
      ),
    );
    expect(xn.id).toBe(donNcc.id);
    const nhan = (body: object) =>
      w.call('QL', 'POST', `/v1/partners/${doiTacId}:receive-commission`, { body });
    const qua = await nhan({ so_tien: 500_000 });
    expect(qua.status, JSON.stringify(qua.body)).toBeGreaterThanOrEqual(400);
    const du = hopLe(
      'ReceiveCommissionResult',
      await nhan({ so_tien: 500_000, cho_phep_du: true }),
      201,
    );
    expect((du.phieu as Array<{ so_tien: number }>).map((p) => p.so_tien).sort()).toEqual([
      100_000, 400_000,
    ]);
    expect(du.ma_don).toEqual([donNcc.code]);
  });

  it('chi trả đối tác; công nợ và chi tiết đúng hợp đồng', async () => {
    hopLe(
      'PartnerPayResult',
      await w.call('QL', 'POST', `/v1/partners/${doiTacId}:pay`, { body: { so_tien: 500_000 } }),
      201,
    );
    const ds = hopLe('PartnerList', await w.call('QL', 'GET', '/v1/partners'));
    expect((ds.rows as Array<object>)[0]).toMatchObject({
      dau_ky: 2_000_000,
      da_tra: 500_000,
      hh_da_nhan: 500_000,
    });
    hopLe('PartnerDetail', await w.call('QL', 'GET', `/v1/partners/${doiTacId}`));
    const xoa = await w.call('QL', 'DELETE', `/v1/partners/${doiTacId}`, { version: 1 });
    expect(xoa.status, JSON.stringify(xoa.body)).toBe(409);
  });

  it('phiếu của đối tác không lọt vào sổ công nợ khách, tổng quan và đơn của người thiếu quyền', async () => {
    const so = hopLe('Ledger', await w.call('QL', 'GET', `/v1/customers/${w.kh.K1}/ledger`));
    const chu = JSON.stringify(so);
    expect(chu).not.toContain('Hoa hồng giới thiệu');
    expect(chu).not.toContain('nhận trước');
    const tq = hopLe('SalesOverview', await w.call('QL', 'GET', '/v1/sales/overview'));
    // Đã thu trong kỳ chỉ gồm tiền khách: 1.080.000 của đơn PL01.
    expect(JSON.stringify(tq)).not.toContain('1580000');
    const nv = ok(await w.call('NV1', 'GET', `/v1/orders/${donNcc.id}`));
    expect(JSON.stringify(nv)).not.toContain('Hoa hồng giới thiệu');
    const ql = ok(await w.call('QL', 'GET', `/v1/orders/${donNcc.id}`));
    expect(JSON.stringify(ql)).toContain('Hoa hồng giới thiệu');
  });
});

describe('giới thiệu khách cho đối tác', () => {
  it('danh sách theo phạm vi khách', async () => {
    hopLe('PartnerReferralList', await w.call('NV1', 'GET', '/v1/partner-referrals'));
  });

  it('nhận cả sáu trạng thái mới của hệ cũ 3.16.30', async () => {
    const tao = hopLe(
      'PartnerReferralList',
      await w.call('QL', 'POST', '/v1/partner-referrals', {
        body: { khach_hang_id: w.kh.K1, doi_tac_codes: ['DT001'], dong_y_chia_se: true },
      }),
      201,
    ) as { rows: Array<{ id: string; version: number }> };
    const { id } = tao.rows[0]!;
    let { version } = tao.rows[0]!;
    for (const trang_thai of [
      'doi_tac_da_nhan',
      'can_bo_sung_ho_so',
      'da_gui_bao_gia',
      'da_ban_giao',
      'vuong_mac',
      'khong_nhan_duoc',
    ]) {
      const r = hopLe(
        'PartnerReferral',
        await w.call('QL', 'PATCH', `/v1/partner-referrals/${id}`, {
          version,
          body: { trang_thai },
        }),
      ) as { trang_thai: string; version: number };
      expect(r.trang_thai).toBe(trang_thai);
      version = r.version;
      hopLe(
        'PartnerReferralList',
        await w.call('QL', 'GET', `/v1/partner-referrals?trang_thai=${trang_thai}`),
      );
    }
  });
});
