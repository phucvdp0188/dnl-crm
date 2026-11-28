import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { baoGia, publicLink, thongBao } from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
});
afterAll(async () => {
  await w.close();
});

const dong = [
  { ma_dv: 'KT01', don_gia: 2_000_000, so_luong: 1 },
  { ma_dv: 'CKS01', don_gia: 1_000_000 },
  { ma_dv: 'PL01', don_gia: 3_000_000, tuy_chon: true },
];

async function taoCoHoi(who = 'NV1') {
  const r = await w.call(who, 'POST', '/v1/leads', {
    body: { khach_hang_id: w.kh.K1, dich_vu: ['KT01'] },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body as { id: string; version: number };
}

async function taoBaoGia(body: Record<string, unknown> = {}, who = 'NV1') {
  const r = await w.call(who, 'POST', '/v1/quotes', {
    body: { khach_hang_id: w.kh.K1, dong, ...body },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body;
}

const gui = async (bg: { id: string; version: number }) => {
  const r = await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:send`, { version: bg.version });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const token = (r.body.link as string).split('/bao-gia/')[1]!;
  return { ...r.body, token };
};

const cong = (method: 'GET' | 'POST', url: string, body?: object) =>
  w.call(null, method, url, { key: null, ...(body ? { body } : {}) });

describe('soạn báo giá', () => {
  it('tính tiền theo dòng, lấy thông tin từ khách, gắn cơ hội', async () => {
    const ch = await taoCoHoi();
    const bg = await taoBaoGia({ co_hoi_id: ch.id });
    expect(bg).toMatchObject({
      code: 'BG00001',
      trang_thai: 'nhap',
      ten_khach: 'Khách thử',
      thue_vat: 'vat_8',
      tong_truoc_thue: 3_000_000,
      tien_vat: 260_000,
      tong_tien: 3_260_000,
      nguoi_lap: w.id.NV1,
    });
    expect(bg.dong.map((d: { thue_vat: string | null }) => d.thue_vat)).toEqual([
      null,
      'vat_10',
      null,
    ]);
    const lead = await w.call('NV1', 'GET', `/v1/leads/${ch.id}`);
    expect(lead.body.co_hoi).toMatchObject({ giai_doan: 'bao_gia', gia_tri_du_kien: 3_260_000 });
    expect(lead.body.hoat_dong[0].noi_dung).toContain('BG00001');
  });

  it('quyền và phạm vi', async () => {
    const bg = await taoBaoGia();
    for (const who of ['NCC', 'KHA']) {
      const r = await w.call(who, 'POST', '/v1/quotes', { body: { ten_khach: 'x' } });
      expect(r.status, who).toBe(403);
    }
    expect((await w.call('KHA', 'GET', '/v1/quotes')).status).toBe(403);
    expect((await w.call(null, 'GET', '/v1/quotes')).status).toBe(401);
    expect((await w.call('NV2', 'GET', `/v1/quotes/${bg.id}`)).status).toBe(404);
    expect((await w.call('TN1', 'GET', `/v1/quotes/${bg.id}`)).status).toBe(200);
    const ngoai = await w.call('NV1', 'POST', '/v1/quotes', {
      body: { khach_hang_id: w.kh.K2 },
    });
    expect(ngoai.body.code).toBe('out_of_scope');
    const ds = await w.call('NV2', 'GET', '/v1/quotes');
    expect(ds.body.rows).toEqual([]);
  });

  it('idempotency, If-Match, sửa chỉ ghi trường gửi lên', async () => {
    const body = { ten_khach: 'Khách lẻ', ghi_chu: 'giữ nguyên', dong };
    const a = await w.call('NV1', 'POST', '/v1/quotes', { body, key: 'tao-bg-lan-1' });
    const b = await w.call('NV1', 'POST', '/v1/quotes', { body, key: 'tao-bg-lan-1' });
    expect(b.body.id).toBe(a.body.id);
    expect(b.headers['idempotency-replayed']).toBe('true');

    const url = `/v1/quotes/${a.body.id}`;
    expect((await w.call('NV1', 'PATCH', url, { body: {} })).status).toBe(428);
    const sua = await w.call('NV1', 'PATCH', url, { body: { thue_vat: 'vat_10' }, version: 1 });
    expect(sua.body).toMatchObject({
      ghi_chu: 'giữ nguyên',
      tong_truoc_thue: 3_000_000,
      tien_vat: 300_000,
      version: 2,
    });
    expect(sua.body.dong).toHaveLength(3);
    const cu = await w.call('NV1', 'PATCH', url, { body: { ghi_chu: 'x' }, version: 1 });
    expect(cu.body.code).toBe('version_conflict');
    const la = await w.call('NV1', 'PATCH', url, {
      body: { trang_thai: 'chap_nhan' },
      version: 2,
    });
    expect(la.status).toBe(400);
  });

  it('dòng NCC thu trực tiếp: hoa hồng chỉ người có GIA_NHAP sửa và thấy', async () => {
    const dongNcc = [
      {
        ma_dv: 'CKS01',
        don_gia: 1_000_000,
        cach_ban: 'gioi_thieu_ncc_thu',
        hhncc_muc: '10%',
      },
    ];
    const bg = await taoBaoGia({ dong: dongNcc }, 'QL');
    expect(bg).toMatchObject({ tong_tien: 0, gia_tri_gt: 1_100_000 });
    expect(bg.dong[0]).toMatchObject({ hhncc_muc: '10%', doi_tac_code: 'DT001' });

    const nv = await w.call('NV1', 'GET', `/v1/quotes/${bg.id}`);
    expect(nv.body.dong[0]).not.toHaveProperty('hhncc_muc');
    const sua = await w.call('NV1', 'PATCH', `/v1/quotes/${bg.id}`, {
      body: { dong: [{ ...dongNcc[0], hhncc_muc: '99%' }] },
      version: bg.version,
    });
    expect(sua.status, JSON.stringify(sua.body)).toBe(200);
    const ql = await w.call('QL', 'GET', `/v1/quotes/${bg.id}`);
    expect(ql.body.dong[0].hhncc_muc).toBe('10%');
  });

  it('giá gợi ý ưu tiên giá riêng của khách; danh mục ẩn giá nhập', async () => {
    const gia = await w.call('NV1', 'POST', '/v1/quotes:price', {
      body: { ma_dv: ['KT01'], khach_hang_id: w.kh.K1 },
    });
    expect(gia.body.rows[0].don_gia).toBe(1_500_000);
    const chung = await w.call('NV1', 'POST', '/v1/quotes:price', { body: { ma_dv: ['KT01'] } });
    expect(chung.body.rows[0].don_gia).toBe(2_000_000);

    const nv = await w.call('NV1', 'GET', '/v1/services');
    const kt = nv.body.rows.find((r: { ma_dv: string }) => r.ma_dv === 'KT01');
    expect(kt.don_gia).toBe(2_000_000);
    expect(kt).not.toHaveProperty('don_gia_nhap');
    expect(nv.body.rows[0]).not.toHaveProperty('doi_tac_code');
    const ql = await w.call('QL', 'GET', '/v1/services');
    expect(ql.body.rows.find((r: { ma_dv: string }) => r.ma_dv === 'KT01').don_gia_nhap).toBe(
      500_000,
    );
  });

  it('PDF', async () => {
    const bg = await taoBaoGia();
    const res = await w.app.inject({
      method: 'GET',
      url: `/v1/quotes/${bg.id}/pdf`,
      headers: { authorization: `Bearer ${w.token.NV1}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect((await w.call('NV2', 'GET', `/v1/quotes/${bg.id}/pdf`)).status).toBe(404);
  });
});

describe('gửi và link công khai', () => {
  it('gửi, khách xem và đồng ý; không tự chấp nhận', async () => {
    const ch = await taoCoHoi();
    const bg = await taoBaoGia({ co_hoi_id: ch.id, ghi_chu: 'nội bộ' });
    const g = await gui(bg);
    expect(g.bao_gia.trang_thai).toBe('da_gui');
    expect(g.link).toMatch(/^http:\/\/localhost:3000\/bao-gia\/[A-Za-z0-9_-]{43}$/);
    expect(g.noi_dung_mau).toContain(g.link);
    const [luu] = await w.tdb.db.select().from(publicLink).where(eq(publicLink.doiTuongId, bg.id));
    expect(luu!.tokenHash).not.toBe(g.token);

    const xem = await cong('GET', `/v1/public/quotes/${g.token}`);
    expect(xem.body).toMatchObject({
      code: bg.code,
      cong_ty: 'Công ty Dịch vụ Thử',
      trang_thai: 'da_gui',
      cho_phep_phan_hoi: true,
    });
    expect(JSON.stringify(xem.body)).not.toContain('nội bộ');

    const pdf = await w.app.inject({ method: 'GET', url: `/v1/public/quotes/${g.token}/pdf` });
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');

    const url = `/v1/public/quotes/${g.token}:decide`;
    const version = xem.body.version as number;
    const thieuTen = await cong('POST', url, { quyet_dinh: 'dong_y', version });
    expect(thieuTen.body.code).toBe('ten_bat_buoc');
    // Nhân viên sửa giá sau khi khách mở trang: khách phải xem lại.
    const sua = await w.call('NV1', 'PATCH', `/v1/quotes/${bg.id}`, {
      body: { dong: [{ ma_dv: 'KT01', don_gia: 9_000_000 }] },
      version,
    });
    expect(sua.status, JSON.stringify(sua.body)).toBe(200);
    const cu = await cong('POST', url, { quyet_dinh: 'dong_y', ten: 'Chị An', version });
    expect(cu.body.code).toBe('bao_gia_da_thay_doi');
    const dongY = { quyet_dinh: 'dong_y', ten: 'Chị An', version: sua.body.version as number };
    const dy = await cong('POST', url, dongY);
    expect(dy.body).toMatchObject({ trang_thai: 'khach_dong_y', kh_ten: 'Chị An (qua link)' });
    const lai = await cong('POST', url, dongY);
    expect(lai.status).toBe(200);
    const khac = await cong('POST', url, { ...dongY, quyet_dinh: 'tu_choi', y_kien: 'đổi ý' });
    expect(khac.body.code).toBe('bao_gia_da_phan_hoi');

    const sau = await w.call('NV1', 'GET', `/v1/quotes/${bg.id}`);
    expect(sau.body).toMatchObject({ trang_thai: 'khach_dong_y', don_hang_id: null });
    const lead = await w.call('NV1', 'GET', `/v1/leads/${ch.id}`);
    expect(lead.body.co_hoi.giai_doan).toBe('dam_phan');
    const tb = await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id.NV1!));
    expect(tb.filter((t) => t.link === `quotes/${bg.id}`)).toHaveLength(1);
  });

  it('gửi lại thu hồi link cũ; cùng Idempotency-Key trả đúng link', async () => {
    const bg = await taoBaoGia();
    const url = `/v1/quotes/${bg.id}:send`;
    const a = await w.call('NV1', 'POST', url, { version: 1, key: 'gui-bg-lan-1' });
    const b = await w.call('NV1', 'POST', url, { version: 1, key: 'gui-bg-lan-1' });
    expect(b.body.link).toBe(a.body.link);
    const moi = await w.call('NV1', 'POST', url, { version: a.body.bao_gia.version });
    expect(moi.body.link).not.toBe(a.body.link);
    const token = (l: string) => l.split('/bao-gia/')[1]!;
    expect((await cong('GET', `/v1/public/quotes/${token(a.body.link)}`)).status).toBe(404);
    expect((await cong('GET', `/v1/public/quotes/${token(moi.body.link)}`)).status).toBe(200);
  });

  it('token sai, link quá hạn, báo giá quá hiệu lực', async () => {
    expect((await cong('GET', `/v1/public/quotes/${'a'.repeat(43)}`)).status).toBe(404);
    expect((await cong('GET', '/v1/public/quotes/ngan')).status).toBe(404);

    const bg = await taoBaoGia();
    const g = await gui(bg);
    await w.tdb.db.update(baoGia).set({ hieuLucDen: '2020-01-01' }).where(eq(baoGia.id, bg.id));
    const xem = await cong('GET', `/v1/public/quotes/${g.token}`);
    expect(xem.body).toMatchObject({ trang_thai: 'het_hieu_luc', cho_phep_phan_hoi: false });
    const qd = await cong('POST', `/v1/public/quotes/${g.token}:decide`, {
      quyet_dinh: 'dong_y',
      ten: 'A',
      version: xem.body.version,
    });
    expect(qd.body.code).toBe('bao_gia_het_hieu_luc');

    await w.tdb.db
      .update(publicLink)
      .set({ hetHan: '2020-01-01' })
      .where(eq(publicLink.doiTuongId, bg.id));
    expect((await cong('GET', `/v1/public/quotes/${g.token}`)).status).toBe(410);
  });

  it('nhân viên đánh dấu từ chối thì không gửi, không sửa được nữa', async () => {
    const bg = await taoBaoGia();
    const tc = await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:reject`, {
      body: { ly_do: 'giá cao' },
      version: 1,
    });
    expect(tc.body.trang_thai).toBe('tu_choi');
    const g = await w.call('NV1', 'POST', `/v1/quotes/${bg.id}:send`, { version: 2 });
    expect(g.body.code).toBe('bao_gia_khong_gui');
    const s = await w.call('NV1', 'PATCH', `/v1/quotes/${bg.id}`, {
      body: { ghi_chu: 'x' },
      version: 2,
    });
    expect(s.body.code).toBe('bao_gia_khong_sua');
  });
});
