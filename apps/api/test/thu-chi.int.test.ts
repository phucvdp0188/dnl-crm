import { ngay_viet_nam } from '@dnl/domain';
import { eq, isNull } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { congNo, donHang, hoaHong, thanhToan, users } from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

/** Sổ thu chi và Lãi lỗ (K20). */
let w: CrmWorld;
const homNay = ngay_viet_nam();
const thang = homNay.slice(0, 7);

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const hopLe = (ten: string, r: Res, status = 200) => {
  expectSchema(ten, r, status);
  return r.body;
};

interface Phieu {
  id: string;
  version: number;
  code: string;
  so_tien: number;
  nguon: string | null;
  muc_sua: string | null;
}

let cnId: string;
let donId: string;
let phieuKhac: Phieu;
let phieuDon: Phieu;
let phieuCn: Phieu;

const soPhieu = async (who: string, qs = '') =>
  hopLe('CashEntryList', await w.call(who, 'GET', `/v1/cash-entries${qs}`)) as {
    rows: Phieu[];
    next_cursor: string | null;
    tong: { so_phieu: number; thu: number | null; chi: number | null; ton: number | null };
  };
const daThuCn = async () =>
  (await w.tdb.db.select().from(congNo).where(eq(congNo.id, cnId)))[0]!.daThu;
const daThuDon = async () =>
  (await w.tdb.db.select().from(donHang).where(eq(donHang.id, donId)))[0]!.daThu;

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
  const [cn] = await w.tdb.db
    .insert(congNo)
    .values({
      code: 'CN900001',
      khachHangId: w.kh.K1!,
      nguon: 'nhap_tay',
      maDv: 'KT01',
      ky: thang,
      loaiKy: 'thang',
      ngayDauKy: `${thang}-01`,
      soTien: '1000000',
      tongTien: '1000000',
      trangThai: 'chua_thu',
    })
    .returning({ id: congNo.id });
  cnId = cn!.id;
  const don = ok(
    await w.call('NV1', 'POST', '/v1/orders', {
      body: { khach_hang_id: w.kh.K1, dong: [{ ma_dv: 'PL01', don_gia: 1_000_000 }] },
    }),
    201,
  );
  donId = don.id as string;
  ok(await w.call('NV1', 'POST', `/v1/orders/${donId}/payments`, { body: {} }), 201);
  ok(
    await w.call('NV1', 'POST', '/v1/receivable-payments', {
      body: { khach_hang_id: w.kh.K1, cong_no_ids: [cnId], so_tien: 600_000 },
    }),
    201,
  );
});
afterAll(async () => {
  await w.close();
});

describe('quyền', () => {
  it('khách, NCC không xem; nhân viên không lập phiếu', async () => {
    for (const who of ['KHA', 'NCC']) {
      expect((await w.call(who, 'GET', '/v1/cash-entries')).status, who).toBe(403);
      expect((await w.call(who, 'GET', '/v1/profit-loss')).status, who).toBe(403);
    }
    const body = { loai: 'chi', so_tien: 1000 };
    for (const who of ['NV1', 'TN1']) {
      expect((await w.call(who, 'POST', '/v1/cash-entries', { body })).status, who).toBe(403);
      expect((await w.call(who, 'GET', '/v1/profit-loss')).status, who).toBe(403);
    }
  });
});

describe('phiếu khác', () => {
  it('lập một lần theo Idempotency-Key; không nhận ngày tương lai', async () => {
    const body = {
      loai: 'chi',
      so_tien: 200_000,
      khoan_muc: 'Văn phòng phẩm',
      doi_tuong: 'khac',
      ten_doi_tuong: 'Cửa hàng thử',
    };
    const lan1 = await w.call('QL', 'POST', '/v1/cash-entries', { body, key: 'phieu-khac-0001' });
    phieuKhac = hopLe('CashEntry', lan1, 201) as Phieu;
    const lan2 = ok(
      await w.call('QL', 'POST', '/v1/cash-entries', { body, key: 'phieu-khac-0001' }),
      201,
    );
    expect(lan2.id).toBe(phieuKhac.id);
    expect(phieuKhac).toMatchObject({ nguon: null, muc_sua: 'du' });
    const mai = await w.call('QL', 'POST', '/v1/cash-entries', {
      body: { ...body, ngay: '2999-01-01' },
    });
    expect(mai.status).toBe(400);
  });

  it('sửa cần If-Match đúng phiên bản', async () => {
    const url = `/v1/cash-entries/${phieuKhac.id}`;
    const body = { ghi_chu: 'Mua giấy' };
    expect((await w.call('QL', 'PATCH', url, { body })).status).toBe(428);
    expect((await w.call('QL', 'PATCH', url, { body, version: 99 })).status).toBe(409);
    phieuKhac = hopLe(
      'CashEntry',
      await w.call('QL', 'PATCH', url, { body, version: phieuKhac.version }),
    ) as Phieu;
  });
});

describe('sổ và phạm vi', () => {
  it('mỗi khoản một dòng, tổng khớp', async () => {
    const so = await soPhieu('QL');
    expect(so.tong).toEqual({ so_phieu: 3, thu: 1_680_000, chi: 200_000, ton: 1_480_000 });
    phieuDon = so.rows.find((r) => r.nguon === 'don_hang')!;
    phieuCn = so.rows.find((r) => r.nguon === 'cong_no')!;
    expect([phieuDon.so_tien, phieuCn.so_tien]).toEqual([1_080_000, 600_000]);

    const dau = await soPhieu('QL', '?limit=2');
    const sau = await soPhieu('QL', `?limit=2&cursor=${dau.next_cursor}`);
    expect(new Set([...dau.rows, ...sau.rows].map((r) => r.id)).size).toBe(3);
    hopLe('CashEntryOptions', await w.call('NV1', 'GET', '/v1/cash-entries/options'));
  });

  it('người không có DT_QL chỉ thấy phiếu khách trong phạm vi', async () => {
    const nv1 = await soPhieu('NV1');
    expect(nv1.rows.map((r) => r.id).sort()).toEqual([phieuDon.id, phieuCn.id].sort());
    const ct = hopLe('CashEntry', await w.call('NV1', 'GET', `/v1/cash-entries/${phieuCn.id}`));
    expect(ct).toMatchObject({ muc_sua: null, duoc_huy: false });
    expect((await soPhieu('NV2')).rows).toEqual([]);
    for (const [who, id] of [
      ['NV2', phieuCn.id],
      ['NV1', phieuKhac.id],
    ] as const) {
      expect((await w.call(who, 'GET', `/v1/cash-entries/${id}`)).status, who).toBe(404);
    }
  });

  it('người giới hạn mảng chỉ thấy phần mảng mình, không có tổng', async () => {
    await w.tdb.db.update(users).set({ mang: 'phap_ly' }).where(eq(users.id, w.id.TN1!));
    const so = await soPhieu('TN1');
    // Đơn PL01 thuộc pháp lý; công nợ KT01 thuộc kế toán.
    expect(so.rows.map((r) => r.id)).toEqual([phieuDon.id]);
    expect(so.tong).toMatchObject({ thu: null, chi: null, ton: null });
    await w.tdb.db.update(users).set({ mang: 'tat_ca' }).where(eq(users.id, w.id.TN1!));
  });
});

describe('lãi lỗ', () => {
  it('tiền khách trả không tính doanh thu lần hai', async () => {
    const r = hopLe('ProfitLoss', await w.call('QL', 'GET', `/v1/profit-loss?tu=${thang}`)) as {
      tong: { dt: number; thu: number; cp: number; ln: number };
      chi_phi: { ten: string; tong: number }[];
    };
    expect(r.tong).toMatchObject({ dt: 2_000_000, cp: 200_000 });
    expect(r.chi_phi).toContainEqual(
      expect.objectContaining({ ten: 'Văn phòng phẩm', tong: 200_000 }),
    );
    expect((await w.call('AD', 'GET', '/v1/profit-loss?so_sanh=truoc')).status).toBe(200);
    expect((await w.call('QL', 'GET', '/v1/profit-loss?tu=2020-01')).status).toBe(400);
  });
});

describe('sửa, hủy tại sổ', () => {
  it('phiếu công nợ: cần lý do, phân bổ lại và tính lại đã thu', async () => {
    const url = `/v1/cash-entries/${phieuCn.id}`;
    const thieu = await w.call('QL', 'PATCH', url, {
      body: { so_tien: 400_000 },
      version: phieuCn.version,
    });
    expect(thieu.status, JSON.stringify(thieu.body)).toBe(400);
    const qua = await w.call('QL', 'PATCH', url, {
      body: { so_tien: 2_000_000, ly_do: 'Thử vượt' },
      version: phieuCn.version,
    });
    expect(qua.status, JSON.stringify(qua.body)).toBe(400);
    const doiLoai = await w.call('QL', 'PATCH', url, {
      body: { loai: 'chi' },
      version: phieuCn.version,
    });
    expect(doiLoai.status).toBe(409);
    const sua = hopLe(
      'CashEntry',
      await w.call('QL', 'PATCH', url, {
        body: { so_tien: 400_000, ly_do: 'Nhập nhầm' },
        version: phieuCn.version,
      }),
    ) as Phieu;
    expect(sua.so_tien).toBe(400_000);
    expect(await daThuCn()).toBe('400000');
    hopLe(
      'CashEntryCancelled',
      await w.call('QL', 'POST', `${url}:cancel`, {
        body: { ly_do: 'Hủy thử' },
        version: sua.version,
      }),
    );
    expect(await daThuCn()).toBe('0');
    expect((await w.call('QL', 'GET', url)).status).toBe(404);
  });

  it('phiếu đơn hàng: hủy xong đơn về chưa thu', async () => {
    const url = `/v1/cash-entries/${phieuDon.id}`;
    const thieu = await w.call('QL', 'POST', `${url}:cancel`, {
      body: {},
      version: phieuDon.version,
    });
    expect(thieu.status, JSON.stringify(thieu.body)).toBe(400);
    ok(
      await w.call('QL', 'POST', `${url}:cancel`, {
        body: { ly_do: 'Hủy thử' },
        version: phieuDon.version,
      }),
    );
    expect(await daThuDon()).toBe('0');
    const con = await w.tdb.db.select().from(thanhToan).where(isNull(thanhToan.deletedAt));
    expect(con.map((p) => p.id)).toEqual([phieuKhac.id]);
  });
});

describe('việc K19 để lại', () => {
  it('ghi nhận lượt giới thiệu: cần đồng ý, khách trong phạm vi; lọc người liên hệ', async () => {
    ok(await w.call('QL', 'POST', '/v1/partners', { body: { ten_dt: 'Đối tác Thử' } }), 201);
    const body = { khach_hang_id: w.kh.K1, doi_tac_codes: ['DT001'], dong_y_chia_se: true };
    const post = (who: string, b: object) =>
      w.call(who, 'POST', '/v1/partner-referrals', { body: b });
    expect((await post('NV1', { ...body, dong_y_chia_se: false })).status).toBe(400);
    expect((await post('NV2', body)).status).toBe(404);
    expect((await post('NV1', { ...body, doi_tac_codes: ['DT999'] })).status).toBe(400);
    const r = hopLe('PartnerReferralList', await post('NV1', body), 201) as { rows: unknown[] };
    expect(r.rows).toHaveLength(1);
    for (const qs of ['?la_ngt=true', '?la_ngt=false', '?ngt_code=NGT001']) {
      ok(await w.call('QL', 'GET', `/v1/contacts${qs}`));
    }
  });
});

describe('phiếu chi cho nhân viên (S90)', () => {
  it('người có DT_QL, không ND_QL, lấy mã từ /v1/users; lãi lỗ xếp vào "Chi cho nhân viên"', async () => {
    expect((await w.call('QL', 'GET', '/v1/user-accounts')).status).toBe(403);
    const ds = ok(await w.call('QL', 'GET', '/v1/users')).rows as { id: string; code: string }[];
    const ma = ds.find((u) => u.id === w.id.NV1)!.code;
    const phieu = hopLe(
      'CashEntry',
      await w.call('QL', 'POST', '/v1/cash-entries', {
        body: { loai: 'chi', so_tien: 300_000, doi_tuong: 'nhan_vien', ma_doi_tuong: ma },
      }),
      201,
    ) as Phieu;
    const r = ok(await w.call('QL', 'GET', `/v1/profit-loss?tu=${thang}`)) as {
      chi_phi: { ten: string; tong: number }[];
    };
    expect(r.chi_phi).toContainEqual(
      expect.objectContaining({ ten: 'Chi cho nhân viên', tong: 300_000 }),
    );

    // Cùng phiếu đó khi là phiếu chi của một lần chốt hoa hồng: `nguon` khớp hợp đồng.
    await w.tdb.db
      .insert(hoaHong)
      .values({ code: 'HH900001', ngtCode: 'NGT001', phieuChiId: phieu.id });
    const ct = hopLe('CashEntry', await w.call('QL', 'GET', `/v1/cash-entries/${phieu.id}`));
    expect(ct).toMatchObject({ nguon: 'hoa_hong_ngt' });
  });
});
