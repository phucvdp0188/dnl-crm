import { cong_ngay, ngay_viet_nam } from '@dnl/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chayHangNgay } from '../src/jobs/daily.js';
import {
  baoCao,
  caiDat,
  cauHinhBangViec,
  congViec,
  congViecChecklist,
  khachHang,
  khoaSo,
  mauCongViec,
  pmktThongTin,
  publicLink,
  quyTrinhDuyet,
  thongBao,
} from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

/** Tháng trước: việc nhập liệu của tháng đó chịu khóa sổ. */
const KY = (() => {
  const d = ngay_viet_nam();
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1;
  return m ? `${y}-${String(m).padStart(2, '0')}` : `${y - 1}-12`;
})();
const FILE = 'https://drive.example.test/file/to-khai.pdf';

let w: CrmWorld;
const mau: Record<string, string> = {};
let so = 0;

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
};

/** Quy trình theo loại: không có dòng thì mặc định chỉ trưởng nhóm duyệt (Q7). */
const QT = {
  tn: 'BC thử chỉ TN',
  du: 'BC thử đủ bước',
  kh: 'BC thử khách duyệt',
  cn: 'BC thử chờ chấp nhận',
};

const tao = async (who: string, loai: string, kh = w.kh.K1!, body: object = {}) =>
  ok(
    await w.call(who, 'POST', '/v1/reports', {
      body: { khach_hang_id: kh, loai_bc: loai, ky: KY, ...body },
    }),
    201,
  );
const xem = async (who: string, id: string) => ok(await w.call(who, 'GET', `/v1/reports/${id}`));
const lam = async (who: string, id: string, ten: string, body?: object) => {
  const v = (await xem('AD', id)).version as number;
  return w.call(who, 'POST', `/v1/reports/${id}:${ten}`, { body, version: v });
};
const hanhDong = async (id: string) =>
  ((await xem('AD', id)).lich_su as { hanh_dong: string }[]).map((l) => l.hanh_dong);
const tokenCua = (link: string) => link.split('/').at(-1)!;
const cong = (method: 'GET' | 'POST', url: string, body?: object) =>
  w.call(null, method, url, { body, key: null });

const viec = async (id: string) =>
  (await w.tdb.db.select().from(congViec).where(eq(congViec.id, id)))[0]!;

/** Việc gắn phiếu (như sinh việc định kỳ tạo). `mau.gt` là mẫu cần quản lý xác nhận trên Bảng việc. */
const taoViecVaPhieu = async (p: { mau?: string; loai: string; trangThai?: string }) => {
  const [v] = await w.tdb.db
    .insert(congViec)
    .values({
      code: `CV8${String(++so).padStart(5, '0')}`,
      khachHangId: w.kh.K1!,
      tieuDe: `Việc báo cáo ${so}`,
      loai: 'su_vu',
      mauCongViecId: p.mau ?? null,
      hanXuLy: `${KY}-20`,
      nguoiThucHien: w.id.NV1!,
      trangThai: 'dang_lam',
      tienDo: '0',
    })
    .returning();
  const [b] = await w.tdb.db
    .insert(baoCao)
    .values({
      code: `BC8${String(so).padStart(5, '0')}`,
      khachHangId: w.kh.K1!,
      loaiBc: p.loai,
      ky: KY,
      congViecId: v!.id,
      nguoiLap: w.id.NV1!,
      trangThai: p.trangThai ?? 'nhap',
      fileDinhKem: [FILE],
      canDuyetGd: false,
      canDuyetKh: false,
      canXacNhan: false,
      canNopCq: false,
      canChapNhan: false,
    })
    .returning();
  await w.tdb.db.update(congViec).set({ baoCaoId: b!.id }).where(eq(congViec.id, v!.id));
  return { viecId: v!.id, bcId: b!.id };
};

beforeAll(async () => {
  w = await createCrmWorld();
  const db = w.tdb.db;
  await db
    .update(khachHang)
    .set({ trangThai: 'dang_hop_tac', truongNhom: null, ngayBatDau: '2020-01-01' });
  const dong = (loai: string, c: Partial<typeof quyTrinhDuyet.$inferInsert>) => ({
    code: `QT9${String(++so).padStart(3, '0')}`,
    loaiBc: loai,
    tinhTrangPs: 'tat_ca',
    duyetTn: true,
    duyetGd: false,
    duyetKh: false,
    xacNhanSauNop: false,
    nopCq: false,
    choChapNhan: false,
    batBuocFile: false,
    ...c,
  });
  await db.insert(quyTrinhDuyet).values([
    dong(QT.du, {
      duyetGd: true,
      duyetKh: true,
      xacNhanSauNop: true,
      nopCq: true,
      choChapNhan: true,
      batBuocFile: true,
    }),
    dong(QT.kh, { duyetKh: true }),
    dong(QT.cn, { nopCq: true, choChapNhan: true }),
  ]);
  const [gt, nl] = await db
    .insert(mauCongViec)
    .values([
      { code: 'M81', tenViec: 'Tờ khai cần quản lý xác nhận', chuKy: 'thang', hanNgay: 20 },
      { code: 'M80', tenViec: 'Nhập liệu tháng', chuKy: 'thang', hanNgay: 20 },
    ])
    .returning();
  mau.gt = gt!.id;
  mau.nl = nl!.id;
  await db.insert(cauHinhBangViec).values({
    tuKy: '2020-01',
    nhom: [
      { id: 'thue', ten: 'Thuế', w: 25, bat: true },
      { id: 'pmkt', ten: 'Nhập liệu', w: 20, bat: true },
    ],
    cot: [
      {
        id: 'M81',
        ten: 'Tờ khai',
        nhom: 'thue',
        loai: 'mau',
        bat: true,
        kpi: true,
        duyet: true,
        mau: ['M81'],
      },
      {
        id: 'M80',
        ten: 'Nhập liệu',
        nhom: 'pmkt',
        loai: 'mau',
        bat: true,
        kpi: true,
        duyet: true,
        mau: ['M80'],
      },
    ],
    buoc: [],
    duyetMuc: ['Số liệu khớp'],
    so: { w_cl: 15, han_duyet: 3, pmkt_mau: 'M80', pmkt_tu: '2020-01' },
  });
  await db.insert(pmktThongTin).values({ code: 'PM8001', khachHangId: w.kh.K1!, taiKhoan: [] });
}, 600_000);

afterAll(async () => {
  await w?.close();
});

const tinCua = async (who: string, bcId: string, dau: string) =>
  (await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id[who]!)))
    .filter((t) => t.link === `reports/${bcId}` && t.tieuDe.startsWith(dau))
    .map((t) => t.noiDung);

describe('lập, xem, phạm vi', () => {
  it('nhân viên lập phiếu cho khách trong phạm vi; người ngoài phạm vi không thấy', async () => {
    const r = await w.call('NV1', 'POST', '/v1/reports', {
      body: { khach_hang_id: w.kh.K1, loai_bc: QT.tn, ky: KY, file_dinh_kem: [FILE] },
    });
    expectSchema('ReportDetail', r, 201);
    expect(r.body).toMatchObject({
      trang_thai: 'nhap',
      nguoi_lap: w.id.NV1,
      ten_khach: expect.any(String),
    });
    expect(r.body.thao_tac).toEqual(['submit', 'edit']);
    expect(r.body.lich_su.map((l: { hanh_dong: string }) => l.hanh_dong)).toEqual(['tao']);
    loi(
      await w.call('NV1', 'POST', '/v1/reports', {
        body: { khach_hang_id: w.kh.K3, loai_bc: QT.tn, ky: KY },
      }),
      400,
    );
    loi(
      await w.call('NV1', 'POST', '/v1/reports', {
        body: { khach_hang_id: w.kh.K1, loai_bc: QT.tn, ky: '2026-13' },
      }),
      400,
    );
    loi(
      await w.call('NV1', 'POST', '/v1/reports', {
        body: {
          khach_hang_id: w.kh.K1,
          loai_bc: QT.tn,
          ky: KY,
          file_dinh_kem: ['javascript:alert(1)'],
        },
      }),
      400,
    );
    loi(await w.call('NV3', 'GET', `/v1/reports/${r.body.id}`), 404);
    loi(await w.call('KHA', 'GET', '/v1/reports'), 403);
    const ds = await w.call('NV1', 'GET', `/v1/reports?khach_hang_id=${w.kh.K1}`);
    expectSchema('ReportPage', ds, 200);
    expect(ds.body.rows.map((x: { id: string }) => x.id)).toContain(r.body.id);
    const ds3 = ok(await w.call('NV3', 'GET', '/v1/reports'));
    expect(ds3.rows.map((x: { id: string }) => x.id)).not.toContain(r.body.id);
  });

  it('chỉ sửa khi Nháp hoặc Trả về; If-Match bắt buộc', async () => {
    const b = await tao('NV1', QT.tn);
    loi(await w.call('NV1', 'PATCH', `/v1/reports/${b.id}`, { body: { ghi_chu: 'x' } }), 428);
    const s = ok(
      await w.call('NV1', 'PATCH', `/v1/reports/${b.id}`, {
        body: { ghi_chu: 'Đã đủ hồ sơ', han_nop: `${KY}-20` },
        version: b.version,
      }),
    );
    expect(s).toMatchObject({ ghi_chu: 'Đã đủ hồ sơ', han_nop: `${KY}-20` });
    loi(
      await w.call('NV1', 'PATCH', `/v1/reports/${b.id}`, {
        body: { ghi_chu: 'y' },
        version: b.version,
      }),
      409,
      'version_conflict',
    );
    ok(await lam('NV1', b.id, 'submit'));
    loi(
      await w.call('NV1', 'PATCH', `/v1/reports/${b.id}`, {
        body: { ghi_chu: 'z' },
        version: (await xem('NV1', b.id)).version,
      }),
      400,
      'sai_trang_thai',
    );
  });
});

describe('luồng duyệt', () => {
  it('quy trình mặc định (Q7): chỉ trưởng nhóm duyệt rồi hoàn tất', async () => {
    const b = await tao('NV1', QT.tn);
    expect(ok(await lam('NV1', b.id, 'submit')).trang_thai).toBe('cho_tn_duyet');
    loi(await lam('NV1', b.id, 'approve'), 400, 'tu_duyet');
    // NV2 không phụ trách K1: ngoài phạm vi.
    loi(await lam('NV2', b.id, 'approve'), 404);
    const tb = (
      await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id.TN1!))
    ).filter((t) => t.loai === 'bc' && t.link === `reports/${b.id}`);
    expect(tb).toHaveLength(1);
    const r = await lam('TN1', b.id, 'approve');
    expectSchema('ReportDetail', r, 200);
    expect(r.headers.etag).toBe(`"${r.body.version}"`);
    expect(r.body).toMatchObject({ trang_thai: 'hoan_tat', nguoi_duyet_c1: w.id.TN1 });
    expect(await hanhDong(b.id)).toEqual(['tao', 'gui_duyet', 'duyet_tn', 'hoan_tat']);
  });

  it('người lập là quản trị cũng không tự duyệt (khác hệ cũ có chủ đích)', async () => {
    const b = await tao('AD', QT.tn);
    ok(await lam('AD', b.id, 'submit'));
    loi(await lam('AD', b.id, 'approve'), 400, 'tu_duyet');
    expect((await xem('AD', b.id)).thao_tac).not.toContain('approve');
  });

  it('đủ bước: GĐ, khách qua link, nộp cơ quan, chấp nhận, quản lý xác nhận, gửi kết quả', async () => {
    const b = await tao('NV1', QT.du);
    loi(await lam('NV1', b.id, 'submit'), 400, 'thieu_file');
    const s = ok(await lam('NV1', b.id, 'submit', { file: [FILE] }));
    expect(s).toMatchObject({
      trang_thai: 'cho_tn_duyet',
      can_duyet_gd: true,
      can_chap_nhan: true,
    });
    expect(s.file_dinh_kem).toEqual([FILE]);
    expect(ok(await lam('TN1', b.id, 'approve')).trang_thai).toBe('cho_gd_duyet');
    // Trưởng nhóm không có BC_DUYET2.
    loi(await lam('TN1', b.id, 'approve'), 400, 'khong_co_quyen');
    expect(ok(await lam('QL', b.id, 'approve')).trang_thai).toBe('cho_kh_duyet');

    loi(await lam('NV2', b.id, 'send-customer'), 404);
    const g = await lam('NV1', b.id, 'send-customer');
    expectSchema('ReportCustomerLink', g, 200);
    expect(g.body.link).toContain('/duyet-bao-cao/');
    expect(g.body.noi_dung_mau).toContain(g.body.link);
    const tk = tokenCua(g.body.link);
    const v = await cong('GET', `/v1/public/reports/${tk}`);
    expectSchema('PublicReport', v, 200);
    expect(v.headers['cache-control']).toBe('private, no-store');
    expect(v.body).toMatchObject({ cho_phep_quyet: true, so_file: 1, code: b.code });
    const url = `/v1/public/reports/${tk}:decide`;
    loi(
      await cong('POST', url, { version: v.body.version - 1, quyet_dinh: 'dong_y', ten: 'A' }),
      409,
    );
    loi(
      await cong('POST', url, { version: v.body.version, quyet_dinh: 'yeu_cau_sua', ten: 'A' }),
      400,
    );
    loi(await cong('POST', url, { version: v.body.version, quyet_dinh: 'dong_y' }), 400);
    const q = await cong('POST', url, {
      version: v.body.version,
      quyet_dinh: 'dong_y',
      ten: 'Nguyễn Văn A',
    });
    expectSchema('PublicReport', q, 200);
    expect(q.body.cho_phep_quyet).toBe(false);
    // Dùng một lần: link đã thu hồi.
    loi(await cong('GET', `/v1/public/reports/${tk}`), 404, 'link_khong_hop_le');
    loi(await cong('POST', url, { version: q.body.version, quyet_dinh: 'dong_y', ten: 'A' }), 404);
    const d = await xem('NV1', b.id);
    expect(d).toMatchObject({ trang_thai: 'da_duyet', kh_duyet_boi: 'Nguyễn Văn A (qua link)' });

    loi(await lam('NV1', b.id, 'file', { file_da_ky: [FILE] }), 400, 'thieu_ma_giao_dich');
    loi(await lam('NV1', b.id, 'file', { ma_giao_dich: 'GD1' }), 400, 'thieu_file');
    const n = ok(await lam('NV1', b.id, 'file', { ma_giao_dich: 'GD1', file_da_ky: [FILE] }));
    expect(n).toMatchObject({
      trang_thai: 'da_nop_cho_chap_nhan',
      lan_nop: 1,
      ma_giao_dich: 'GD1',
    });
    loi(await lam('NV1', b.id, 'authority-result', { ket_qua: 'chap_nhan' }), 400, 'thieu_file');
    expect(
      ok(
        await lam('NV1', b.id, 'authority-result', {
          ket_qua: 'chap_nhan',
          file_chap_nhan: [FILE],
        }),
      ).trang_thai,
    ).toBe('cho_ql_xac_nhan');
    // Trưởng nhóm, nhân viên không có BC_XACNHAN.
    loi(await lam('TN1', b.id, 'confirm', { muc: [] }), 403);
    loi(await lam('QL', b.id, 'confirm', { muc: ['mst', 'ky'] }), 400, 'thieu_muc_kiem_tra');
    loi(await lam('QL', b.id, 'confirm', { kiem_tra_lai: true }), 400, 'thieu_noi_dung');
    expect(
      ok(await lam('QL', b.id, 'confirm', { kiem_tra_lai: true, ghi_chu: 'Xem lại mã GD' }))
        .trang_thai,
    ).toBe('da_nop_cho_chap_nhan');
    expect(await xem('NV1', b.id)).toMatchObject({ ket_qua_cq: null, ngay_chap_nhan: null });
    expect(await tinCua('NV1', b.id, 'Kiểm tra lại')).toEqual(['Xem lại mã GD']);
    // Lịch sử giữ file của lần gửi, lần nộp, kết quả.
    const ls = (await xem('NV1', b.id)).lich_su as { hanh_dong: string; file: string | null }[];
    for (const hd of ['gui_duyet', 'nop_cq', 'cq_chap_nhan']) {
      expect(ls.find((l) => l.hanh_dong === hd)?.file, hd).toBe(FILE);
    }
    ok(
      await lam('NV1', b.id, 'authority-result', { ket_qua: 'chap_nhan', file_chap_nhan: [FILE] }),
    );
    const x = ok(
      await lam('QL', b.id, 'confirm', { muc: ['mst', 'ky', 'ma_gd', 'chap_nhan', 'han_nop'] }),
    );
    expect(x).toMatchObject({ trang_thai: 'hoan_tat', nguoi_xac_nhan: w.id.QL });
    expect(x.thao_tac).toEqual(['download', 'sendResult']);
    const kq = await lam('NV1', b.id, 'send-result', { gui_toi: 'ketoan@khach.example' });
    expectSchema('ReportResult', kq, 200);
    expect(kq.body.file).toHaveLength(2);
    expect(kq.body.bao_cao.gui_ket_qua_toi).toBe('ketoan@khach.example');
    expect(await hanhDong(b.id)).toEqual([
      'tao',
      'gui_duyet',
      'duyet_tn',
      'duyet_gd',
      'gui_kh',
      'kh_duyet',
      'nop_cq',
      'cq_chap_nhan',
      'kiem_tra_lai',
      'cq_chap_nhan',
      'ql_xac_nhan',
      'hoan_tat',
      'gui_ket_qua',
    ]);
  });

  it('điểm kiểm soát 3: người đã duyệt cấp 1 không duyệt cấp 2, kể cả quản trị', async () => {
    const b = await tao('NV1', QT.du);
    ok(await lam('NV1', b.id, 'submit', { file: [FILE] }));
    ok(await lam('AD', b.id, 'approve'));
    loi(await lam('AD', b.id, 'approve'), 400, 'hai_cap_mot_nguoi');
    expect((await xem('AD', b.id)).thao_tac).toEqual(['reject']);
    expect(ok(await lam('QL', b.id, 'approve')).trang_thai).toBe('cho_kh_duyet');
  });

  it('trả về bắt mục bổ sung; gửi lại chặn khi còn mục mở', async () => {
    const b = await tao('NV1', QT.tn);
    ok(await lam('NV1', b.id, 'submit'));
    loi(await lam('TN1', b.id, 'return', { muc: [] }), 400);
    loi(await lam('TN1', b.id, 'return', { muc: [{ noi_dung: '  ' }] }), 400, 'thieu_noi_dung');
    const r = ok(await lam('TN1', b.id, 'return', { muc: [{ noi_dung: 'Thiếu bảng kê' }] }));
    expect(r.trang_thai).toBe('tra_ve');
    expect(r.yeu_cau).toEqual([
      expect.objectContaining({ cap: 1, noi_dung: 'Thiếu bảng kê', trang_thai: 'chua_xu_ly' }),
    ]);
    expect(r.yeu_cau[0].han_xu_ly).toBe(cong_ngay(ngay_viet_nam(), 2));
    loi(await lam('NV1', b.id, 'submit'), 400, 'con_yeu_cau_mo');
    const yc = r.yeu_cau[0].id as string;
    const giai = async (ghi_chu: string) =>
      w.call('NV1', 'POST', `/v1/reports/${b.id}/requests/${yc}:resolve`, {
        body: { ghi_chu },
        version: (await xem('NV1', b.id)).version,
      });
    loi(await giai(''), 400);
    ok(await giai('Đã bổ sung bảng kê'));
    loi(await giai('Lần nữa'), 400, 'da_xu_ly');
    expect(ok(await lam('NV1', b.id, 'submit')).trang_thai).toBe('cho_tn_duyet');
    expect(await hanhDong(b.id)).toEqual(['tao', 'gui_duyet', 'tra_ve', 'khac', 'gui_lai']);
  });

  it('khách yêu cầu sửa qua link: Trả về cấp 3; nhân viên ghi thay thì link cũ bị thu hồi', async () => {
    const b = await tao('NV1', QT.kh);
    ok(await lam('NV1', b.id, 'submit'));
    expect(ok(await lam('TN1', b.id, 'approve')).trang_thai).toBe('cho_kh_duyet');
    const tk = tokenCua(ok(await lam('NV1', b.id, 'send-customer')).link);
    const v = ok(await cong('GET', `/v1/public/reports/${tk}`));
    ok(
      await cong('POST', `/v1/public/reports/${tk}:decide`, {
        version: v.version,
        quyet_dinh: 'yeu_cau_sua',
        ten: 'Kế toán khách',
        y_kien: 'Sửa doanh thu tháng',
      }),
    );
    const r = await xem('NV1', b.id);
    expect(r.trang_thai).toBe('tra_ve');
    expect(r.yeu_cau.at(-1)).toMatchObject({ cap: 3, noi_dung: 'Khách hàng: Sửa doanh thu tháng' });
    expect((await hanhDong(b.id)).at(-1)).toBe('kh_yeu_cau_sua');

    await w.call('NV1', 'POST', `/v1/reports/${b.id}/requests/${r.yeu_cau.at(-1).id}:resolve`, {
      body: { ghi_chu: 'Đã sửa' },
      version: r.version,
    });
    ok(await lam('NV1', b.id, 'submit'));
    ok(await lam('TN1', b.id, 'approve'));
    const tk2 = tokenCua(ok(await lam('NV1', b.id, 'send-customer')).link);
    const tk3 = tokenCua(ok(await lam('NV1', b.id, 'send-customer')).link);
    // Gửi lại thì link trước bị thay.
    loi(await cong('GET', `/v1/public/reports/${tk2}`), 404);
    const thieu = { dong_y: true, kenh: 'Zalo', nguoi_xac_nhan: 'Chị B' };
    loi(await lam('NV1', b.id, 'customer-decision', thieu), 400);
    const x = ok(await lam('NV1', b.id, 'customer-decision', { ...thieu, file_bang_chung: FILE }));
    expect(x).toMatchObject({
      trang_thai: 'hoan_tat',
      kh_duyet_boi: 'Chị B (qua Zalo, NV ghi nhận)',
    });
    loi(await cong('GET', `/v1/public/reports/${tk3}`), 404);
  });

  it('link hết hạn bị từ chối (410)', async () => {
    const b = await tao('NV1', QT.kh);
    ok(await lam('NV1', b.id, 'submit'));
    ok(await lam('TN1', b.id, 'approve'));
    const tk = tokenCua(ok(await lam('NV1', b.id, 'send-customer')).link);
    await w.tdb.db
      .update(publicLink)
      .set({ hetHan: cong_ngay(ngay_viet_nam(), -1) })
      .where(and(eq(publicLink.doiTuongId, b.id), eq(publicLink.mucDich, 'duyet_bao_cao')));
    loi(await cong('GET', `/v1/public/reports/${tk}`), 410, 'link_het_han');
    loi(
      await cong('POST', `/v1/public/reports/${tk}:decide`, {
        version: 1,
        quyet_dinh: 'dong_y',
        ten: 'A',
      }),
      410,
    );
  });

  it('cơ quan không chấp nhận: Trả về với yêu cầu cấp 4', async () => {
    const b = await tao('NV1', QT.cn);
    ok(await lam('NV1', b.id, 'submit'));
    expect(ok(await lam('TN1', b.id, 'approve')).trang_thai).toBe('da_duyet');
    ok(await lam('NV1', b.id, 'file', { so_tiep_nhan: 'TN-01' }));
    loi(
      await lam('NV1', b.id, 'authority-result', { ket_qua: 'khong_chap_nhan' }),
      400,
      'thieu_noi_dung',
    );
    const r = ok(
      await lam('NV1', b.id, 'authority-result', {
        ket_qua: 'khong_chap_nhan',
        ghi_chu: 'Sai mẫu',
        file_chap_nhan: [FILE],
      }),
    );
    expect(r.trang_thai).toBe('tra_ve');
    expect(r.file_chap_nhan).toEqual([FILE]);
    expect(r.lich_su.at(-1).file).toBe(FILE);
    expect(await tinCua('TN1', b.id, 'Cơ quan không chấp nhận')).toEqual(['Sai mẫu']);
    expect(r.yeu_cau.at(-1)).toMatchObject({
      cap: 4,
      noi_dung: 'Cơ quan không chấp nhận: Sai mẫu',
    });
    expect((await hanhDong(b.id)).at(-1)).toBe('cq_tu_choi');
  });

  it('trang công khai giới hạn theo IP (429)', async () => {
    const ip = `10.99.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
    let cuoi = 0;
    for (let i = 0; i < 61; i++) {
      cuoi = (
        await w.app.inject({ method: 'GET', url: '/v1/public/reports/khong-co', remoteAddress: ip })
      ).statusCode;
    }
    expect(cuoi).toBe(429);
  });
});

describe('người đã góp tay không duyệt, không xác nhận (chốt 2026-12-11)', () => {
  const sua = async (who: string, id: string, body: object) =>
    ok(
      await w.call(who, 'PATCH', `/v1/reports/${id}`, {
        body,
        version: (await xem(who, id)).version,
      }),
    );

  it('sửa file hoặc gửi duyệt rồi thì không duyệt được, vẫn trả về được', async () => {
    const b = await tao('NV1', QT.tn);
    await sua('TN1', b.id, { file_dinh_kem: [FILE] });
    ok(await lam('NV1', b.id, 'submit'));
    loi(await lam('TN1', b.id, 'approve'), 400, 'tu_duyet');
    expect((await xem('TN1', b.id)).thao_tac).toEqual(['reject']);
    expect(ok(await lam('QL', b.id, 'approve')).trang_thai).toBe('hoan_tat');

    const c = await tao('NV1', QT.tn);
    ok(await lam('TN1', c.id, 'submit'));
    loi(await lam('TN1', c.id, 'approve'), 400, 'tu_duyet');
    ok(await lam('TN1', c.id, 'return', { muc: [{ noi_dung: 'Sửa' }] }));
  });

  it('chỉ sửa ghi chú, hoặc chỉ trả về, thì vẫn duyệt bản gửi lại', async () => {
    const b = await tao('NV1', QT.tn);
    await sua('TN1', b.id, { ghi_chu: 'Nhắc' });
    ok(await lam('NV1', b.id, 'submit'));
    const r = ok(await lam('TN1', b.id, 'return', { muc: [{ noi_dung: 'Sửa' }] }));
    ok(
      await w.call('NV1', 'POST', `/v1/reports/${b.id}/requests/${r.yeu_cau[0].id}:resolve`, {
        body: { ghi_chu: 'Đã sửa' },
        version: r.version,
      }),
    );
    ok(await lam('NV1', b.id, 'submit'));
    expect(ok(await lam('TN1', b.id, 'approve')).trang_thai).toBe('hoan_tat');
  });

  it('người đã nộp cơ quan không tự xác nhận', async () => {
    const b = await tao('NV1', QT.du);
    ok(await lam('NV1', b.id, 'submit', { file: [FILE] }));
    ok(await lam('TN1', b.id, 'approve'));
    ok(await lam('AD', b.id, 'approve'));
    const kh = { dong_y: true, kenh: 'Zalo', nguoi_xac_nhan: 'A', file_bang_chung: FILE };
    ok(await lam('NV1', b.id, 'customer-decision', kh));
    ok(await lam('QL', b.id, 'file', { ma_giao_dich: 'GD2', file_da_ky: [FILE] }));
    ok(
      await lam('NV1', b.id, 'authority-result', { ket_qua: 'chap_nhan', file_chap_nhan: [FILE] }),
    );
    const muc = ['mst', 'ky', 'ma_gd', 'chap_nhan', 'han_nop'];
    loi(await lam('QL', b.id, 'confirm', { muc }), 400, 'tu_duyet');
    expect((await xem('QL', b.id)).thao_tac).not.toContain('confirm');
    expect(ok(await lam('AD', b.id, 'confirm', { muc })).trang_thai).toBe('hoan_tat');
  });

  it('Xác nhận trên Bảng việc cũng không đi vòng: người đã gửi phiếu không đóng được', async () => {
    const { viecId, bcId } = await taoViecVaPhieu({ mau: mau.gt, loai: QT.tn });
    ok(await lam('TN1', bcId, 'submit'));
    const t = ok(await w.call('NV1', 'GET', `/v1/tasks/${viecId}`));
    ok(await w.call('NV1', 'POST', `/v1/tasks/${viecId}:submit`, { version: t.version }));
    const xacNhan = async (who: string) =>
      w.call(who, 'POST', `/v1/tasks/${viecId}:confirm`, {
        body: { muc: [0] },
        version: ok(await w.call(who, 'GET', `/v1/tasks/${viecId}`)).version,
      });
    loi(await xacNhan('TN1'), 400, 'tu_duyet');
    expect(ok(await xacNhan('QL')).trang_thai).toBe('hoan_thanh');
  });
});

describe('đồng bộ công việc gắn phiếu (chốt 2026-12-11)', () => {
  it('việc không cần xác nhận: gửi duyệt → Chờ duyệt, hoàn tất → Hoàn thành', async () => {
    const { viecId, bcId } = await taoViecVaPhieu({ loai: QT.tn });
    ok(await lam('NV1', bcId, 'submit'));
    expect((await viec(viecId)).trangThai).toBe('cho_duyet');
    ok(await lam('TN1', bcId, 'return', { muc: [{ noi_dung: 'Sửa' }] }));
    expect((await viec(viecId)).trangThai).toBe('dang_lam');
    const r = await xem('NV1', bcId);
    await w.call('NV1', 'POST', `/v1/reports/${bcId}/requests/${r.yeu_cau[0].id}:resolve`, {
      body: { ghi_chu: 'Đã sửa' },
      version: r.version,
    });
    ok(await lam('NV1', bcId, 'submit'));
    ok(await lam('TN1', bcId, 'approve'));
    const v = await viec(viecId);
    expect(v).toMatchObject({
      trangThai: 'hoan_thanh',
      tienDo: '100.00',
      ngayHoanThanh: ngay_viet_nam(),
    });
  });

  it('việc cần xác nhận: luồng báo cáo không đóng việc; Xác nhận trên Bảng việc đóng (hết kẹt)', async () => {
    const { viecId, bcId } = await taoViecVaPhieu({ mau: mau.gt, loai: QT.tn });
    ok(await lam('NV1', bcId, 'submit'));
    expect((await viec(viecId)).trangThai).toBe('dang_lam');
    const t = ok(await w.call('NV1', 'GET', `/v1/tasks/${viecId}`));
    ok(await w.call('NV1', 'POST', `/v1/tasks/${viecId}:submit`, { version: t.version }));
    expect((await viec(viecId)).trangThai).toBe('cho_duyet');
    // Phiếu bị trả về kéo việc về Đang làm.
    ok(await lam('TN1', bcId, 'return', { muc: [{ noi_dung: 'Sửa' }] }));
    expect((await viec(viecId)).trangThai).toBe('dang_lam');
    const r = await xem('NV1', bcId);
    await w.call('NV1', 'POST', `/v1/reports/${bcId}/requests/${r.yeu_cau[0].id}:resolve`, {
      body: { ghi_chu: 'Đã sửa' },
      version: r.version,
    });
    ok(await lam('NV1', bcId, 'submit'));
    const t2 = ok(await w.call('NV1', 'GET', `/v1/tasks/${viecId}`));
    ok(await w.call('NV1', 'POST', `/v1/tasks/${viecId}:submit`, { version: t2.version }));
    ok(await lam('TN1', bcId, 'approve'));
    expect((await xem('NV1', bcId)).trang_thai).toBe('hoan_tat');
    // Phiếu hoàn tất không đóng việc cần xác nhận.
    expect((await viec(viecId)).trangThai).toBe('cho_duyet');
    const t3 = ok(await w.call('TN1', 'GET', `/v1/tasks/${viecId}`));
    const x = ok(
      await w.call('TN1', 'POST', `/v1/tasks/${viecId}:confirm`, {
        body: { muc: [0] },
        version: t3.version,
      }),
    );
    expect(x.trang_thai).toBe('hoan_thanh');
  });

  it('thứ tự khóa: duyệt phiếu và xác nhận việc chạy song song không deadlock', async () => {
    for (let lan = 0; lan < 3; lan++) {
      const { viecId, bcId } = await taoViecVaPhieu({
        mau: mau.gt,
        loai: QT.tn,
        trangThai: 'cho_tn_duyet',
      });
      await w.tdb.db
        .update(congViec)
        .set({ trangThai: 'cho_duyet' })
        .where(eq(congViec.id, viecId));
      const t = ok(await w.call('TN1', 'GET', `/v1/tasks/${viecId}`));
      const b = await xem('QL', bcId);
      const [a, c] = await Promise.all([
        w.call('TN1', 'POST', `/v1/tasks/${viecId}:confirm`, {
          body: { muc: [0] },
          version: t.version,
        }),
        w.call('QL', 'POST', `/v1/reports/${bcId}:approve`, { version: b.version }),
      ]);
      for (const r of [a, c]) expect([200, 400, 409], JSON.stringify(r.body)).toContain(r.status);
      expect([a.status, c.status]).toContain(200);
      expect((await xem('QL', bcId)).trang_thai).toBe('hoan_tat');
    }
  });

  it('việc nhập liệu của tháng đã khóa sổ: phiếu không kéo việc về được', async () => {
    const [v] = await w.tdb.db
      .insert(congViec)
      .values({
        code: `CV8${String(++so).padStart(5, '0')}`,
        khachHangId: w.kh.K1!,
        tieuDe: 'Nhập liệu đã khóa',
        loai: 'dinh_ky',
        mauCongViecId: mau.nl,
        ky: KY,
        nguoiThucHien: w.id.NV1!,
        trangThai: 'cho_duyet',
        tienDo: '100',
      })
      .returning();
    await w.tdb.db.insert(congViecChecklist).values({ congViecId: v!.id, stt: 1, noiDung: 'B' });
    const [b] = await w.tdb.db
      .insert(baoCao)
      .values({
        code: `BC8${String(so).padStart(5, '0')}`,
        khachHangId: w.kh.K1!,
        loaiBc: QT.tn,
        ky: KY,
        congViecId: v!.id,
        nguoiLap: w.id.NV1!,
        trangThai: 'cho_tn_duyet',
        canDuyetGd: false,
        canDuyetKh: false,
        canXacNhan: false,
        canNopCq: false,
        canChapNhan: false,
      })
      .returning();
    await w.tdb.db.update(congViec).set({ baoCaoId: b!.id }).where(eq(congViec.id, v!.id));
    await w.tdb.db.insert(khoaSo).values({
      code: `KS8${so}`,
      khachHangId: w.kh.K1!,
      ky: KY,
      trangThai: 'da_khoa',
      ngayKhoa: new Date(),
    });
    loi(await lam('TN1', b!.id, 'return', { muc: [{ noi_dung: 'Sửa' }] }), 400, 'thang_da_khoa');
    expect((await xem('TN1', b!.id)).trang_thai).toBe('cho_tn_duyet');
  });
});

describe('job nhắc báo cáo', () => {
  it('tắt mặc định; bật thì nhắc một lần mỗi ngày', async () => {
    const b = await tao('NV2', QT.tn, w.kh.K2!, { han_nop: cong_ngay(ngay_viet_nam(), 1) });
    const tat = await chayHangNgay(w.tdb.db);
    expect(tat).toMatchObject({
      nhac_bao_cao_bat: false,
      nhac_bao_cao_da_tao: 0,
      nhac_bao_cao_loi: false,
    });
    await w.tdb.db.insert(caiDat).values({ code: 'CD81', ten: 'NhacBaoCaoTuDong', giaTri: 'true' });
    const bat = await chayHangNgay(w.tdb.db);
    expect(bat.nhac_bao_cao_bat).toBe(true);
    expect(bat.nhac_bao_cao_loi).toBe(false);
    const cua = async () =>
      (await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id.NV2!))).filter(
        (t) => t.link === `reports/${b.id}` && t.tieuDe.startsWith('Sắp đến hạn nộp'),
      );
    expect(await cua()).toHaveLength(1);
    expect((await chayHangNgay(w.tdb.db)).nhac_bao_cao_da_tao).toBe(0);
    expect(await cua()).toHaveLength(1);
  });
});
