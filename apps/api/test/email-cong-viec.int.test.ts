/** S63: email khách theo công việc (`MailKH.js`). Dữ liệu giả, địa chỉ `example.*`, không gửi ra ngoài. */
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  auditLog,
  congViec,
  congViecEmailKh,
  khachHang,
  khLienHe,
  lienHe,
  noThue,
  tinDi,
} from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { HopThuGia } from '../src/tich-hop/email/email-sender.js';
import { guiTinCho } from '../src/tich-hop/hang-doi/tin-di.worker.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

let w: CrmWorld;
let mau: string;
const hop = new HopThuGia();

const emailKhach = async (world: CrmWorld) => {
  for (const [k, id] of Object.entries(world.kh)) {
    await world.tdb.db
      .update(khachHang)
      .set({ email: `${k.toLowerCase()}@example.com`, trangThai: 'dang_hop_tac' })
      .where(eq(khachHang.id, id));
  }
};

async function taoMau(world: CrmWorld, them: Record<string, unknown> = {}) {
  const r = await world.call('AD', 'POST', '/v1/task-templates', {
    body: {
      ten_viec: 'Thu thập chứng từ',
      chu_ky: 'su_vu',
      han_ngay: 3,
      checklist: ['Sổ phụ ngân hàng'],
      email_kh_che_do: 'nhan_vien',
      email_kh_tieu_de: 'Đề nghị cung cấp chứng từ – {{TenKH}}',
      email_kh_noi_dung: 'Kính gửi {{TenKH}},\n{{ChecklistConLai}}\nLần {{LanGui}}',
      ...them,
    },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  expectSchema('TaskTemplate', r, 201);
  return r.body.id as string;
}

async function taoViec(world: CrmWorld, khach: string, mauId: string, ai = 'TN1') {
  const r = await world.call(ai, 'POST', '/v1/tasks', {
    body: { khach_hang_id: world.kh[khach], mau_id: mauId },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body.id as string;
}

const trangThai = (id: string, ai = 'NV1', world = w) =>
  world.call(ai, 'GET', `/v1/tasks/${id}/customer-email`);
const gui = (id: string, ai = 'NV1', body: Record<string, unknown> = {}, key?: string) =>
  w.call(ai, 'POST', `/v1/tasks/${id}/customer-email:send`, {
    body: { tieu_de: 'Tiêu đề', noi_dung: 'Nội dung **đậm**', ...body },
    ...(key ? { key } : {}),
  });
const lichSu = () => w.tdb.db.select().from(congViecEmailKh).orderBy(congViecEmailKh.code);

async function donDep(world: CrmWorld) {
  await world.tdb.db.delete(tinDi);
  await world.tdb.db.delete(congViecEmailKh);
  hop.xoa();
}

beforeAll(async () => {
  w = await createCrmWorld({ EMAIL_CHE_DO: 'gia' });
  await emailKhach(w);
  mau = await taoMau(w);
});
afterAll(async () => {
  await w.close();
});

describe('mẫu việc và cài đặt', () => {
  it('bật gửi phải có tiêu đề và nội dung; ngày tự gửi 1–28', async () => {
    const thieu = await w.call('AD', 'POST', '/v1/task-templates', {
      body: { ten_viec: 'Thiếu', chu_ky: 'su_vu', email_kh_che_do: 'tu_dong' },
    });
    expect(thieu.status).toBe(400);
    const ngay = await w.call('AD', 'POST', '/v1/task-templates', {
      body: { ten_viec: 'Ngày sai', chu_ky: 'su_vu', email_kh_ngay_gui: 29 },
    });
    expect(ngay.status).toBe(400);
  });

  it('cài đặt chỉ CAIDAT, tự động mặc định tắt', async () => {
    expect((await w.call('NV1', 'GET', '/v1/settings/task-emails')).status).toBe(403);
    expect(
      (await w.call('QL', 'PATCH', '/v1/settings/task-emails', { body: { tu_dong: true } })).status,
    ).toBe(403);
    const r = await w.call('AD', 'GET', '/v1/settings/task-emails');
    expectSchema('TaskEmailSettings', r, 200);
    expect(r.body).toMatchObject({
      tu_dong: false,
      toi_da_thang: 3,
      cach_ngay: 3,
      tu_dong_moi_ngay: 40,
      giu_lai: 20,
    });
  });
});

describe('gửi tay', () => {
  let viec: string;
  beforeAll(async () => {
    viec = await taoViec(w, 'K1', mau);
  });
  beforeEach(() => donDep(w));

  it('bản nháp điền mẫu; người liên hệ nhận thông báo được ưu tiên hơn email hồ sơ', async () => {
    const r = await trangThai(viec);
    expectSchema('TaskEmailStatus', r, 200);
    expect(r.body).toMatchObject({
      che_do: 'nhan_vien',
      co_mau: true,
      den: 'k1@example.com',
      tieu_de: 'Đề nghị cung cấp chứng từ – Khách thử',
      noi_dung: 'Kính gửi Khách thử,\n- Sổ phụ ngân hàng\nLần 1',
      da_gui: 0,
      lan_tiep: 1,
    });
    const [lh] = await w.tdb.db
      .insert(lienHe)
      .values({ code: 'LH9001', hoTen: 'Kế toán khách', email: 'KeToan@example.com' })
      .returning({ id: lienHe.id });
    await w.tdb.db.insert(khLienHe).values({
      code: 'KLH9001',
      khachHangId: w.kh.K1!,
      lienHeId: lh!.id,
      nhanTb: true,
    });
    expect((await trangThai(viec)).body.den).toBe('ketoan@example.com');
    await w.tdb.db.delete(khLienHe);
    await w.tdb.db.delete(lienHe).where(eq(lienHe.id, lh!.id));
  });

  it('ngoài phạm vi 404; khách và nhà cung cấp 403', async () => {
    expect((await trangThai(viec, 'NV3')).status).toBe(404);
    expect((await gui(viec, 'NV3')).status).toBe(404);
    for (const ai of ['KHA', 'NCC']) {
      expect((await trangThai(viec, ai)).status).toBe(403);
      expect((await gui(viec, ai)).status).toBe(403);
    }
  });

  it('lần 2 cần xác nhận, quá 3 lần chặn nhân viên, Quản lý xác nhận vượt được', async () => {
    const key = randomUUID();
    const l1 = await gui(viec, 'NV1', {}, key);
    expectSchema('TaskEmailSendResult', l1, 200);
    expect(l1.body).toMatchObject({ lan: 1, ok: true, ket_qua: 'Đang gửi' });
    expect((await gui(viec, 'NV1', {}, key)).body).toEqual(l1.body);
    expect(await lichSu()).toHaveLength(1);

    const l2 = await gui(viec);
    expect([l2.status, l2.body.code]).toEqual([409, 'can_xac_nhan']);
    expect((await gui(viec, 'NV1', { xac_nhan: true })).status).toBe(200);
    expect((await gui(viec, 'NV1', { xac_nhan: true })).status).toBe(200);
    const chan = await gui(viec, 'NV1', { xac_nhan: true });
    expect([chan.status, chan.body.code]).toEqual([409, 'vuot_gioi_han']);
    expect((await gui(viec, 'QL')).body.code).toBe('can_xac_nhan');
    expect((await gui(viec, 'QL', { xac_nhan: true })).body).toMatchObject({ lan: 4, ok: true });

    await guiTinCho(w.tdb.db, hop);
    expect((await lichSu()).map((r) => r.ketQua)).toEqual(Array(4).fill('Đã gửi'));
    expect(hop.daGui[0]).toMatchObject({
      den: 'k1@example.com',
      tieuDe: '[CRM] Tiêu đề',
      noiDung: 'Nội dung đậm',
    });
    expect(hop.daGui[0]!.html).toContain('<b>đậm</b>');
    const nk = await w.tdb.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'cong_viec.email_khach'));
    expect(nk.length).toBeGreaterThanOrEqual(4);
    expect(JSON.stringify(nk)).not.toMatch(/example\.com|Nội dung/);
  });

  it('hai lệnh cùng lúc chỉ một lệnh được xếp', async () => {
    const kq = await Promise.all([gui(viec), gui(viec)]);
    expect(kq.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(await lichSu()).toHaveLength(1);
  });

  it('thư gửi lỗi được ghi và không tính vào số lần', async () => {
    await gui(viec);
    hop.gayLoi = true;
    await guiTinCho(w.tdb.db, hop);
    const [r] = await lichSu();
    expect(r!.ketQua).toBe('Lỗi: gửi không được (gia_loi)');
    const tt = await trangThai(viec);
    expect(tt.body).toMatchObject({ da_gui: 0, lan_tiep: 1 });
    expect(tt.body.lich_su).toHaveLength(1);
  });

  it('địa chỉ sai không ghi gì', async () => {
    const r = await gui(viec, 'NV1', { den: 'khong-phai-email' });
    expect(r.status).toBe(200);
    // Hộp thư giả không kiểm địa chỉ; hàng rào thật kiểm ở nhóm "hạn mức".
    await donDep(w);
    await w.tdb.db.update(khachHang).set({ email: null }).where(eq(khachHang.id, w.kh.K1!));
    expect((await gui(viec)).status).toBe(400);
    expect(await lichSu()).toHaveLength(0);
    await emailKhach(w);
  });
});

describe('gửi hàng loạt', () => {
  let mauLoat: string;
  let v1: string;
  let v2: string;
  beforeAll(async () => {
    mauLoat = await taoMau(w, { ten_viec: 'Đối chiếu công nợ' });
    v1 = await taoViec(w, 'K1', mauLoat);
    v2 = await taoViec(w, 'K2', mauLoat);
    await donDep(w);
  });

  it('liệt kê trong phạm vi, gửi một lượt, lần sau bỏ qua nếu chưa xác nhận', async () => {
    const ds = await w.call('TN1', 'GET', `/v1/task-emails?mau_id=${mauLoat}`);
    expectSchema('TaskEmailBulkList', ds, 200);
    expect(ds.body.rows.map((r: { cong_viec_id: string }) => r.cong_viec_id).sort()).toEqual(
      [v1, v2].sort(),
    );
    const cuaNv1 = await w.call('NV1', 'GET', `/v1/task-emails?mau_id=${mauLoat}`);
    expect(cuaNv1.body.rows).toHaveLength(1);

    const ngoai = randomUUID();
    const r = await w.call('TN1', 'POST', '/v1/task-emails:bulk-send', {
      body: { ids: [v1, v2, v2, ngoai] },
    });
    expectSchema('TaskEmailBulkResult', r, 200);
    expect(r.body).toMatchObject({ da_xep: 2, loi: [] });
    expect(r.body.bo_qua.map((x: { cong_viec_id: string }) => x.cong_viec_id)).toEqual([ngoai]);
    expect((await lichSu()).map((x) => x.kieu)).toEqual(['Hàng loạt', 'Hàng loạt']);

    const lai = await w.call('TN1', 'POST', '/v1/task-emails:bulk-send', {
      body: { ids: [v1, v2] },
    });
    expect(lai.body).toMatchObject({ da_xep: 0 });
    expect(lai.body.bo_qua).toHaveLength(2);
  });

  it('tối đa 50 việc, cần CV_SUA', async () => {
    const nhieu = Array.from({ length: 51 }, () => randomUUID());
    const r = await w.call('TN1', 'POST', '/v1/task-emails:bulk-send', { body: { ids: nhieu } });
    expect(r.status).toBe(400);
    expect(
      (await w.call('KHA', 'POST', '/v1/task-emails:bulk-send', { body: { ids: [v1] } })).status,
    ).toBe(403);
  });
});

describe('thư thông báo nộp', () => {
  let mauNo: string;
  let viec: string;
  beforeAll(async () => {
    mauNo = await taoMau(w, {
      ten_viec: 'Thông báo nộp thuế',
      email_kh_noi_dung: '{{NoCanNop}}\nTổng: {{TongNo}} đồng',
    });
    viec = await taoViec(w, 'K1', mauNo);
    await donDep(w);
  });

  it('không có khoản nợ thì không cho gửi nguyên bản nháp', async () => {
    const tt = await trangThai(viec);
    expect(tt.body.thieu_so_no).toBe(true);
    const r = await gui(viec, 'NV1', { tieu_de: tt.body.tieu_de, noi_dung: tt.body.noi_dung });
    expect([r.status, r.body.code]).toEqual([409, 'thieu_so_no']);
    const loat = await w.call('TN1', 'POST', '/v1/task-emails:bulk-send', {
      body: { ids: [viec] },
    });
    expect(loat.body).toMatchObject({ da_xep: 0 });
    expect(await lichSu()).toHaveLength(0);
  });

  it('điền đúng số nợ; người mảng Pháp lý không được điền', async () => {
    await w.tdb.db.insert(noThue).values({
      code: 'NT9001',
      khachHangId: w.kh.K1!,
      loaiThue: 'gtgt',
      ky: '2026-09',
      conNo: '2500000',
      hanNop: '2026-10-20',
    });
    const tt = await trangThai(viec);
    expect(tt.body.thieu_so_no).toBe(false);
    expect(tt.body.noi_dung).toBe(
      '- GTGT kỳ 09/2026: **2.500.000 đ** – hạn nộp 20/10/2026\nTổng: 2.500.000 đồng',
    );
    await w.tdb.db.update(congViec).set({ nguoiThucHien: w.id.PL }).where(eq(congViec.id, viec));
    const pl = await trangThai(viec, 'PL');
    expect(pl.status, JSON.stringify(pl.body)).toBe(200);
    expect(pl.body).toMatchObject({ thieu_so_no: true });
    expect(pl.body.noi_dung).not.toContain('2.500.000');
  });
});

describe('tự động trong jobs:daily', () => {
  let tuDong: string;
  const bat = (body: Record<string, unknown>) =>
    w.call('AD', 'PATCH', '/v1/settings/task-emails', { body });
  const chay = () => chayHangNgay(w.tdb.db, undefined, { email: hop });

  beforeAll(async () => {
    tuDong = await taoMau(w, { ten_viec: 'Nhắc chứng từ tự động', email_kh_che_do: 'tu_dong' });
    await taoViec(w, 'K1', tuDong);
    await taoViec(w, 'K2', tuDong);
    await taoViec(w, 'K3', tuDong, 'QL');
    await w.tdb.db
      .update(khachHang)
      .set({ trangThai: 'tam_dung' })
      .where(eq(khachHang.id, w.kh.K3!));
    await donDep(w);
  });
  beforeEach(() => donDep(w));

  it('mặc định tắt', async () => {
    const r = await chay();
    expect(r).toMatchObject({ email_cv_bat: false, email_cv_da_xep: 0 });
    expect(await lichSu()).toHaveLength(0);
  });

  it('chỉ khách đang hợp tác, lần 1 trong tháng, chạy lại không gửi thêm', async () => {
    expect((await bat({ tu_dong: true })).status).toBe(200);
    expect(await chay()).toMatchObject({
      email_cv_bat: true,
      email_cv_da_xep: 2,
      email_cv_loi: false,
    });
    expect((await lichSu()).map((x) => [x.kieu, x.nguoiGui])).toEqual([
      ['Tự động', null],
      ['Tự động', null],
    ]);
    expect((await chay()).email_cv_da_xep).toBe(0);
  });

  it('theo trần mỗi ngày và chừa hạn mức cho gửi tay', async () => {
    await bat({ tu_dong: true, tu_dong_moi_ngay: 1 });
    expect((await chay()).email_cv_da_xep).toBe(1);
    await donDep(w);
    await bat({ tu_dong_moi_ngay: 40, giu_lai: 2 });
    hop.gioiHanNgay = 3;
    expect((await chay()).email_cv_da_xep).toBe(1);
    await bat({ tu_dong: false, giu_lai: 20 });
  });

  it('chưa đến ngày gửi của mẫu thì chưa gửi', async () => {
    const mauNgay = await taoMau(w, {
      ten_viec: 'Gửi ngày 28',
      email_kh_che_do: 'tu_dong',
      email_kh_ngay_gui: 28,
    });
    const viec = await taoViec(w, 'K1', mauNgay);
    await w.tdb.db
      .update(congViec)
      .set({ createdAt: new Date('2026-12-01T01:00:00Z') })
      .where(eq(congViec.id, viec));
    await bat({ tu_dong: true });
    const cua = () =>
      w.tdb.db
        .select()
        .from(congViecEmailKh)
        .where(and(eq(congViecEmailKh.congViecId, viec)));
    await chayHangNgay(w.tdb.db, '2026-12-27', { email: hop });
    expect(await cua()).toHaveLength(0);
    await chayHangNgay(w.tdb.db, '2026-12-28', { email: hop });
    expect(await cua()).toHaveLength(1);
    await bat({ tu_dong: false });
  });
});

describe('hạn mức và hàng rào', () => {
  let h: CrmWorld;
  let ids: string[];
  beforeAll(async () => {
    h = await createCrmWorld({
      EMAIL_CHE_DO: 'danh_sach',
      SMTP_HOST: '127.0.0.1',
      SMTP_PORT: '2525',
      EMAIL_FROM: 'ketoan@example.com',
      EMAIL_CHO_PHEP: 'k1@example.com,k2@example.com',
      EMAIL_GIOI_HAN_NGAY: '1',
    });
    await emailKhach(h);
    const m = await taoMau(h);
    ids = [await taoViec(h, 'K1', m), await taoViec(h, 'K2', m)];
  });
  afterAll(async () => {
    await h.close();
  });
  beforeEach(() => donDep(h));

  it('hàng loạt dừng khi hết hạn mức; gửi tay báo hết hạn mức', async () => {
    const r = await h.call('TN1', 'POST', '/v1/task-emails:bulk-send', { body: { ids } });
    expect(r.body).toMatchObject({ da_xep: 1 });
    expect(r.body.bo_qua).toEqual([
      { cong_viec_id: ids[1], ly_do: 'Đã hết hạn mức email hôm nay.' },
    ]);
    const tay = await h.call('TN1', 'POST', `/v1/tasks/${ids[1]}/customer-email:send`, {
      body: { tieu_de: 'T', noi_dung: 'N' },
    });
    expect([tay.status, tay.body.code]).toEqual([409, 'het_han_muc']);
  });

  it('hàng rào chặn: ghi lần gửi lỗi, không xếp tin; địa chỉ sai bị từ chối', async () => {
    const goi = (den: string) =>
      h.call('TN1', 'POST', `/v1/tasks/${ids[0]}/customer-email:send`, {
        body: { den, tieu_de: 'T', noi_dung: 'N' },
      });
    expect((await goi('khong-phai-email')).status).toBe(400);
    const r = await goi('nguoi-la@example.net');
    expect(r.body).toMatchObject({ ok: false });
    expect(r.body.ket_qua).toMatch(/^Lỗi:/);
    expect(await h.tdb.db.select().from(tinDi)).toHaveLength(0);
    expect((await trangThai(ids[0]!, 'TN1', h)).body.da_gui).toBe(0);
  });
});
