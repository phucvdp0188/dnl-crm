/**
 * S65 lát c: cầu nối website WordPress (`Web.js`): chữ ký, chống lặp, `ping`, `lead`, `track`, cài đặt.
 * Dữ liệu giả.
 */
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  auditLog,
  baoCao,
  caiDat,
  chiTietDon,
  coHoi,
  congViec,
  dichVu,
  donHang,
  duAn,
  khachHang,
  khLienHe,
  lienHe,
  thongBao,
  users,
  webLead,
} from '../src/db/schema/index.js';
import { REDIS } from '../src/infra/infra.module.js';
import { goiYeuCauWeb } from '../src/tich-hop/web/ky.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import type { Redis } from 'ioredis';

const KHOA = 'k'.repeat(64);
const CU = 'c'.repeat(64);
const URL = '/v1/integrations/wordpress';
const SAI_HO_SO = 'Không tìm thấy hồ sơ, hoặc số điện thoại không khớp với số đã đăng ký.';

let w: CrmWorld;
let nIp = 0;
let nRef = 0;
const ipMoi = () => `10.20.${Math.floor(++nIp / 250)}.${nIp % 250}`;
const ts = () => Math.floor(Date.now() / 1000);

interface Gui {
  than?: string;
  contentType?: string | null;
  ip?: string;
}

async function gui(opt: Gui) {
  const headers: Record<string, string> = {};
  if (opt.contentType !== null) headers['content-type'] = opt.contentType ?? 'application/json';
  const res = await w.app.inject({
    method: 'POST',
    url: URL,
    headers,
    remoteAddress: opt.ip ?? ipMoi(),
    ...(opt.than === undefined ? {} : { payload: opt.than }),
  });
  return { status: res.statusCode, body: res.json() };
}

/** Gửi như plugin; mỗi lần thêm `_n` để chữ ký không trùng nhau trong cùng một giây. */
async function goi(noiDung: Record<string, unknown>, khoa = KHOA, luc = ts()) {
  const r = await gui({
    than: JSON.stringify(goiYeuCauWeb({ ...noiDung, _n: ++nRef }, khoa, luc)),
  });
  expect(r.status).toBe(200);
  return r.body;
}

const lead = (them: Record<string, unknown> = {}) => ({
  action: 'lead',
  ref: `r${++nRef}`,
  nguon: 'Contact Form 7',
  ten: 'Trần Thử',
  sdt: `09${String(10_000_000 + nRef).padStart(8, '0')}`,
  dichVu: 'Thành lập công ty',
  trang: 'https://example.com/lien-he',
  ip: '203.0.113.5',
  ...them,
});

const redis = () => w.app.get<Redis>(REDIS);

beforeAll(async () => {
  w = await createCrmWorld({ WEB_KET_NOI_KHOA: KHOA, WEB_KET_NOI_KHOA_CU: CU });
  const db = w.tdb.db;
  await db.insert(caiDat).values([
    { code: 'TenCongTy', ten: 'TenCongTy', giaTri: 'Công ty Giả' },
    { code: 'SDTCongTy', ten: 'SDTCongTy', giaTri: '02800000000' },
  ]);
  await db.insert(dichVu).values([
    { code: 'G9001', maDv: 'TLDN', tenDv: 'Thành lập doanh nghiệp', donGia: '1500000' },
    { code: 'G9002', maDv: 'KT', tenDv: 'Kế toán trọn gói', donGia: '2000000' },
  ]);
});

afterAll(async () => {
  await w.close();
});

describe('chữ ký và phong bì (W3, W5)', () => {
  it('ping đúng khóa, khóa cũ; mọi Content-Type', async () => {
    const data = { ten: 'Công ty Giả', phienBan: '4.0', choNhung: false };
    expect(await goi({ action: 'ping' })).toMatchObject({ ok: true, data });
    expect(await goi({ action: 'ping' }, CU)).toMatchObject({ ok: true, data });
    for (const contentType of ['text/plain', 'application/x-www-form-urlencoded', 'la/lam', null]) {
      const than = JSON.stringify(goiYeuCauWeb({ action: 'ping', _n: ++nRef }, KHOA));
      const r = await gui({ than, contentType });
      expect(r.body.ok, String(contentType)).toBe(true);
    }
  });

  it('từ chối với đúng thông điệp cũ, luôn HTTP 200', async () => {
    const loi = async (than: string | undefined) => {
      const r = await gui(than === undefined ? {} : { than });
      expect(r.status).toBe(200);
      expect(r.body.ok).toBe(false);
      return r.body.error;
    };
    expect(await loi(undefined)).toBe('Thiếu dữ liệu.');
    expect(await loi('khong phai json')).toBe('Dữ liệu không hợp lệ.');
    expect(await loi('[1]')).toBe('Dữ liệu không hợp lệ.');
    expect(await loi('{"k":"api","action":"login"}')).toBe('Thao tác không hỗ trợ');
    expect((await goi({ action: 'ping' }, 'x'.repeat(64))).error).toBe(
      'Sai khoá kết nối – dán lại khoá trong plugin.',
    );
    for (const lech of [-601, 601]) {
      expect((await goi({ action: 'ping' }, KHOA, ts() + lech)).error).toBe(
        'Yêu cầu hết hạn – kiểm tra đồng hồ máy chủ website.',
      );
    }
    expect((await goi({ action: 'xoa' })).error).toBe('Thao tác không hỗ trợ: xoa');
    // Sửa payload sau khi ký.
    const y = goiYeuCauWeb({ action: 'ping' }, KHOA);
    expect(await loi(JSON.stringify({ ...y, payload: '{"action":"track"}' }))).toContain(
      'Sai khoá',
    );
  });

  it('gửi lặp bị từ chối, kể cả đổi chữ hoa trong chữ ký; giữ dấu đủ lâu', async () => {
    const y = goiYeuCauWeb({ action: 'ping', _n: ++nRef }, KHOA);
    expect((await gui({ than: JSON.stringify(y) })).body.ok).toBe(true);
    for (const sig of [y.sig, y.sig.toUpperCase()]) {
      const r = await gui({ than: JSON.stringify({ ...y, sig }) });
      expect(r.body).toEqual({ ok: false, error: 'Yêu cầu bị gửi lặp.' });
    }
    expect(await redis().ttl(`wn:${y.sig.slice(0, 48)}`)).toBeGreaterThan(1200);
  });

  it('Redis lỗi khi chống lặp thì từ chối', async () => {
    const r = redis();
    const that = r.set.bind(r);
    r.set = (() => Promise.reject(new Error('redis chet'))) as typeof r.set;
    try {
      expect((await goi({ action: 'ping' })).error).toContain('Không kiểm được yêu cầu');
    } finally {
      r.set = that as typeof r.set;
    }
  });

  it('thân quá 64 KB → 413; route khác vẫn đọc JSON như cũ', async () => {
    const r = await gui({ than: JSON.stringify({ x: 'a'.repeat(70_000) }) });
    expect(r.status).toBe(413);
    const login = await w.app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: '{sai',
    });
    expect(login.statusCode).toBe(400);
  });

  it('sai chữ ký nhiều lần từ một IP thì chặn IP đó', async () => {
    const ip = ipMoi();
    const than = () => JSON.stringify(goiYeuCauWeb({ action: 'ping', _n: ++nRef }, 'z'.repeat(64)));
    for (let i = 0; i < 30; i++) await gui({ than: than(), ip });
    const dung = JSON.stringify(goiYeuCauWeb({ action: 'ping', _n: ++nRef }, KHOA));
    expect((await gui({ than: dung, ip })).body.error).toContain('Sai khoá quá nhiều lần');
    expect((await gui({ than: dung })).body.ok).toBe(true);
  });
});

describe('lead (W20–W30)', () => {
  it('tạo người liên hệ, cơ hội, hoạt động, nhật ký, thông báo cho Admin', async () => {
    const p = lead({ email: 'THU@Example.com', congTy: 'Công ty Mới', noiDung: 'Gọi buổi sáng' });
    const r = await goi(p);
    expect(r.ok, r.error).toBe(true);
    expect(r.data).toMatchObject({ trung: false, nguoiNhan: expect.any(String) });
    const db = w.tdb.db;
    const [ch] = await db.select().from(coHoi).where(eq(coHoi.code, r.data.maCH));
    expect(ch).toMatchObject({
      giaiDoan: 'moi',
      nguonKhach: 'website',
      nguoiPhuTrach: w.id.AD,
      dichVu: ['TLDN'],
      giaTriDuKien: '1500000',
      tenDnMoi: 'Công ty Mới',
      tenCh: 'Thành lập doanh nghiệp – Công ty Mới',
      createdBy: null,
    });
    expect(ch!.ghiChu).toContain('Lời nhắn: Gọi buổi sáng');
    expect(ch!.ghiChu).not.toContain('[WEB:');
    const [lh] = await db.select().from(lienHe).where(eq(lienHe.id, ch!.lienHeId!));
    expect(lh).toMatchObject({ code: r.data.maLH, email: 'thu@example.com', sdt: p.sdt });
    const tb = await db
      .select()
      .from(thongBao)
      .where(eq(thongBao.link, `leads/${ch!.id}`));
    expect(tb).toMatchObject([{ userId: w.id.AD, loai: 'ch' }]);
    const nk = await db.select().from(auditLog).where(eq(auditLog.entityId, ch!.id));
    expect(nk[0]!.actorName).toBe('system:web-connector');
  });

  it('cùng ref gửi lại, kể cả song song, chỉ một cơ hội', async () => {
    const p = lead({ ref: 'trung-1' });
    const ds = await Promise.all([goi(p), goi(p), goi(p)]);
    expect(ds.map((r) => r.ok)).toEqual([true, true, true]);
    expect(new Set(ds.map((r) => r.data.maCH)).size).toBe(1);
    expect(ds.filter((r) => !r.data.trung)).toHaveLength(1);
    const dong = await w.tdb.db.select().from(webLead).where(eq(webLead.ref, 'trung-1'));
    expect(dong).toHaveLength(1);
  });

  it('SĐT đã có thì dùng lại người liên hệ, gắn doanh nghiệp đang hợp tác', async () => {
    const db = w.tdb.db;
    const [lh] = await db
      .insert(lienHe)
      .values({ code: 'LH90001', hoTen: 'Người Cũ', sdt: '+84 901 111 222' })
      .returning();
    await db
      .update(khachHang)
      .set({ lienHeId: lh!.id, tenDn: 'Công ty Cũ' })
      .where(eq(khachHang.id, w.kh.K1!));
    const r = await goi(lead({ sdt: '0901111222', email: 'moi@example.com', dichVu: '' }));
    expect(r.data.maLH).toBe('LH90001');
    const [ch] = await db.select().from(coHoi).where(eq(coHoi.code, r.data.maCH));
    expect(ch).toMatchObject({ khachHangId: w.kh.K1, tenCh: 'Khách hỏi từ website – Công ty Cũ' });
    const [sau] = await db.select().from(lienHe).where(eq(lienHe.id, lh!.id));
    // Người đã gắn với khách hàng: form công khai không điền vào hồ sơ, chỉ ghi vào cơ hội.
    expect(sau).toMatchObject({ email: null, sdt: '+84 901 111 222', version: 1 });
    expect(ch!.ghiChu).toContain('Email khách gõ (chưa ghi vào hồ sơ): moi@example.com');
  });

  it('người liên hệ chưa gắn khách hàng thì bổ sung ô còn trống (W23)', async () => {
    const [lh] = await w.tdb.db
      .insert(lienHe)
      .values({ code: 'LH90002', hoTen: 'Chưa Gắn', sdt: '0901333444' })
      .returning();
    const r = await goi(lead({ sdt: '0901333444', email: 'bo-sung@example.com' }));
    expect(r.data.maLH).toBe('LH90002');
    const [sau] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh!.id));
    expect(sau).toMatchObject({ email: 'bo-sung@example.com', sdt: '0901333444', version: 2 });
  });

  it('email của người liên hệ khách + SĐT lạ: không gắn được SĐT để tra cứu hồ sơ', async () => {
    const [lh] = await w.tdb.db
      .insert(lienHe)
      .values({ code: 'LH90003', hoTen: 'Chỉ Email', email: 'chi-email@example.com' })
      .returning();
    await w.tdb.db.insert(khLienHe).values({
      code: 'KHLH90003',
      khachHangId: w.kh.K1!,
      lienHeId: lh!.id,
    });
    const r = await goi(lead({ sdt: '0901555666', email: 'chi-email@example.com' }));
    const [sau] = await w.tdb.db.select().from(lienHe).where(eq(lienHe.id, lh!.id));
    expect(sau).toMatchObject({ sdt: null, version: 1 });
    const [ch] = await w.tdb.db.select().from(coHoi).where(eq(coHoi.code, r.data.maCH));
    expect(ch!.ghiChu).toContain('SĐT khách gõ (chưa ghi vào hồ sơ): 0901555666');
  });

  it('đơn WooCommerce: sản phẩm đoán dịch vụ, số dạng chuỗi và phần tử rỗng không làm lỗi', async () => {
    const r = await goi(
      lead({
        nguon: 'WooCommerce',
        dichVu: undefined,
        sanPham: [{ ten: 'Gói kế toán trọn gói', sl: '2', gia: '900000', sku: 'x' }, null, 'rac'],
      }),
    );
    expect(r.ok, r.error).toBe(true);
    const [ch] = await w.tdb.db.select().from(coHoi).where(eq(coHoi.code, r.data.maCH));
    expect(ch).toMatchObject({ dichVu: ['KT'], giaTriDuKien: '2000000' });
    expect(ch!.ghiChu).toContain('Sản phẩm: Gói kế toán trọn gói ×2 (900.000 đ)');
  });

  it('thiếu cả SĐT và email → thông điệp cũ, không ghi gì', async () => {
    const truoc = await w.tdb.db.select().from(coHoi);
    const r = await goi(lead({ sdt: '123', email: 'sai' }));
    expect(r).toEqual({
      ok: false,
      error: 'Khách chưa để lại số điện thoại hoặc email hợp lệ.',
    });
    expect(await w.tdb.db.select().from(coHoi)).toHaveLength(truoc.length);
  });

  it('tắt kết nối thì từ chối; người nhận theo cài đặt', async () => {
    const tat = await w.call('AD', 'PATCH', URL, {
      body: { bat: false, nguoi_nhan_id: w.id.NV1 },
    });
    expect(tat.status, JSON.stringify(tat.body)).toBe(200);
    expect((await goi(lead())).error).toBe('Kết nối website đang tắt trong app.');
    await w.call('AD', 'PATCH', URL, { body: { bat: true } });
    const r = await goi(lead());
    const [ch] = await w.tdb.db.select().from(coHoi).where(eq(coHoi.code, r.data.maCH));
    expect(ch!.nguoiPhuTrach).toBe(w.id.NV1);
  });
});

describe('cài đặt → website (CAIDAT)', () => {
  it('trả trạng thái, không bao giờ trả khóa', async () => {
    const r = await w.call('AD', 'GET', URL);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({
      co_khoa: true,
      co_khoa_cu: true,
      bat: true,
      url: 'http://localhost:3000/v1/integrations/wordpress',
      nguoi_nhan_id: w.id.NV1,
      nguoi_nhan_thuc_te: { id: w.id.NV1 },
      lan_cuoi: expect.any(String),
    });
    expect(r.body.so_lead).toBeGreaterThan(0);
    expect(r.body.so_lead_30_ngay).toBe(r.body.so_lead);
    expect(JSON.stringify(r.body)).not.toContain(KHOA);
  });

  it('người nhận phải là nhân viên còn làm; khóa thì về Admin', async () => {
    const sai = await w.call('AD', 'PATCH', URL, { body: { nguoi_nhan_id: w.id.KHA } });
    expect(sai.status).toBe(400);
    await w.tdb.db.update(users).set({ status: 'khoa' }).where(eq(users.id, w.id.NV1!));
    const r = await w.call('AD', 'GET', URL);
    expect(r.body).toMatchObject({ nguoi_nhan_id: w.id.NV1, nguoi_nhan_thuc_te: { id: w.id.AD } });
    await w.call('AD', 'PATCH', URL, { body: { nguoi_nhan_id: null } });
  });

  it('không có quyền → 403, không đăng nhập → 401', async () => {
    expect((await w.call('QL', 'GET', URL)).status).toBe(403);
    expect((await w.call('NV2', 'PATCH', URL, { body: { bat: false } })).status).toBe(403);
    expect((await w.call(null, 'GET', URL)).status).toBe(401);
  });
});

describe('track (W40–W45, Q8)', () => {
  const SDT = '0912345678';
  let kh: string;

  beforeAll(async () => {
    const db = w.tdb.db;
    kh = w.kh.K2!;
    await db
      .update(khachHang)
      .set({
        sdt: '028 1111 2222 / 0912 345 678',
        mst: '0101234567',
        tenDn: 'Công ty TNHH Sao Mai',
        nvPhuTrach: w.id.NV2,
      })
      .where(eq(khachHang.id, kh));
    await db.update(users).set({ sdt: '0999999999' }).where(eq(users.id, w.id.NV2!));
    const [dh] = await db
      .insert(donHang)
      .values({
        code: 'DH900001',
        khachHangId: kh,
        ngayDangKy: '2026-01-05',
        trangThai: 'dang_xu_ly',
        trangThaiTt: 'thanh_toan_mot_phan',
        conLai: '7654321',
        nguoiPhuTrach: w.id.NV2,
      })
      .returning();
    await db
      .insert(chiTietDon)
      .values({ code: 'CTD9000001', donHangId: dh!.id, khachHangId: kh, tenDv: 'Kế toán' });
    const [da] = await db
      .insert(duAn)
      .values({
        code: 'DA9001',
        khachHangId: kh,
        tenDa: 'Hồ sơ thử',
        trangThai: 'dang_thuc_hien',
        donHangId: dh!.id,
        quanLyDa: w.id.NV2,
        ketLuan: 'nội bộ',
      })
      .returning();
    await db.insert(congViec).values([
      {
        code: 'CV900001',
        khachHangId: kh,
        duAnId: da!.id,
        tieuDe: 'Nộp hồ sơ',
        trangThai: 'hoan_thanh',
        ngayHoanThanh: '2026-01-10',
      },
      {
        code: 'CV900002',
        khachHangId: kh,
        duAnId: da!.id,
        tieuDe: 'Nhận kết quả',
        trangThai: 'dang_lam',
        hanXuLy: '2020-01-01',
      },
      { code: 'CV900003', khachHangId: kh, duAnId: da!.id, tieuDe: 'Bỏ', trangThai: 'huy' },
    ]);
    await db.insert(baoCao).values({
      code: 'BC900001',
      khachHangId: kh,
      loaiBc: 'Tờ khai GTGT',
      ky: '2026-Q3',
      trangThai: 'cho_tn_duyet',
      canDuyetGd: false,
      canDuyetKh: true,
      canXacNhan: true,
      canNopCq: true,
      canChapNhan: true,
    });
  });

  beforeEach(async () => {
    const r = redis();
    const tien_to = r.options.keyPrefix ?? '';
    const khoa = await r.keys(`${tien_to}web:tra:*`);
    if (khoa.length) await r.del(...khoa.map((k) => k.slice(tien_to.length)));
  });

  const tra = (ma: string, sdt = SDT, ip = '198.51.100.7') => goi({ action: 'track', ma, sdt, ip });

  it('mã hồ sơ: tiến độ, bước việc, không SĐT nhân viên', async () => {
    const r = await tra('da9001');
    expect(r.ok, r.error).toBe(true);
    expect(r.data).toMatchObject({
      khach: 'Công ty TNHH S*** M***',
      lienHe: { sdt: '02800000000' },
      congKhach: '',
      items: [
        {
          loai: 'Hồ sơ / dự án',
          ma: 'DA9001',
          trangThai: 'Đang thực hiện',
          tienDo: 50,
          ketLuan: '',
          sdtPhuTrach: '',
          buoc: [
            { ten: 'Nhận kết quả', xong: false, quaHan: true },
            { ten: 'Nộp hồ sơ', xong: true, ngay: '2026-01-10' },
          ],
        },
      ],
    });
    expect(JSON.stringify(r.data)).not.toContain('0999999999');
  });

  it('đơn hàng kèm dự án của đơn, không số tiền còn nợ', async () => {
    const r = await tra('DH900001');
    expect(r.data.items.map((i: { ma: string }) => i.ma)).toEqual(['DH900001', 'DA9001']);
    expect(r.data.items[0]).toMatchObject({
      ten: 'Kế toán',
      trangThai: 'Đang xử lý',
      thanhToan: 'Thanh toán một phần',
      conLai: 0,
    });
    expect(JSON.stringify(r.data)).not.toContain('7654321');
  });

  it('báo cáo: trạng thái nội bộ hiện "Đang xử lý"; MST trả dự án và đơn', async () => {
    const bc = await tra('BC900001');
    expect(bc.data.items[0]).toMatchObject({
      ten: 'Tờ khai GTGT – Q3/2026',
      trangThai: 'Đang xử lý',
      soFile: 0,
    });
    const mst = await tra('0101234567', '+84912345678');
    expect(mst.data.items.map((i: { ma: string }) => i.ma)).toEqual(['DA9001', 'DH900001']);
  });

  it('mọi lý do sai cùng một thông điệp', async () => {
    await w.tdb.db.insert(duAn).values({ code: 'DA9002', khachHangId: kh, trangThai: 'huy' });
    for (const [ma, sdt] of [
      ['DA9001', '0900000000'],
      ['DA9999', SDT],
      ['DA9002', SDT],
      ['9999999999', SDT],
      ['XXXXXX', SDT],
    ] as const) {
      expect(await tra(ma, sdt), ma).toEqual({ ok: false, error: SAI_HO_SO });
    }
    expect((await tra('DA1')).error).toContain('Nhập mã hồ sơ');
  });

  it('6 lần sai một mã thì khóa mã đó, thêm ký tự vào MST không né được', async () => {
    const ds = ['0101234567', 'A0101234567', '0101234567B', 'MST0101234567', 'x0101234567'];
    for (let i = 0; i < 6; i++) await tra(ds[i % ds.length]!, '0900000000', `198.51.100.${20 + i}`);
    const r = await tra('0101234567', SDT, '198.51.100.40');
    expect(r.error).toContain('quá nhiều lần');
  });

  it('20 lần sai một IP thì khóa IP; tra đúng không bị tính', async () => {
    const ip = '198.51.100.99';
    for (let i = 0; i < 25; i++) expect((await tra('DA9001', SDT, ip)).ok).toBe(true);
    for (let i = 0; i < 20; i++) await tra(`DA80${String(i).padStart(2, '0')}`, SDT, ip);
    expect((await tra('DA9001', SDT, ip)).error).toContain('quá nhiều lần');
    expect((await tra('DA9001', SDT, '198.51.100.100')).ok).toBe(true);
  });
});
