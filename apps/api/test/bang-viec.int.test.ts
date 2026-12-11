import { ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  baoCao,
  baoCaoLichSu,
  cauHinhBangViec,
  congViec,
  congViecChecklist,
  khachHang,
  mauCongViec,
  pmktThongTin,
} from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';

/** Tháng trước (đã qua: chốt điểm được), các việc có hạn ngày 20 của tháng đó. */
const KY = (() => {
  const d = ngay_viet_nam();
  const y = Number(d.slice(0, 4));
  const m = Number(d.slice(5, 7)) - 1;
  return m ? `${y}-${String(m).padStart(2, '0')}` : `${y - 1}-12`;
})();
const HAN = `${KY}-20`;
/** Hai tháng trước: việc nhập liệu thứ hai của cùng khách (một việc định kỳ mỗi khách, mẫu, kỳ). */
const KY2 = KY.endsWith('-01')
  ? `${Number(KY.slice(0, 4)) - 1}-12`
  : `${KY.slice(0, 5)}${String(Number(KY.slice(5)) - 1).padStart(2, '0')}`;

let w: CrmWorld;
const mau: Record<string, string> = {};
let soViec = 0;
let nhapLieu: string;
/** Việc để lại ở Chờ duyệt: chặn chốt điểm tháng đến khi có người xác nhận. */
let conChoDuyet: string;

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
};

const taoViec = async (p: {
  mau?: string;
  nv: string;
  kh: string;
  checklist?: string[];
  baoCaoId?: string;
  ky?: string;
}) => {
  // Chỉ việc nhập liệu là việc định kỳ (có kỳ); việc khác theo mẫu để sự vụ, tránh trùng (khách, mẫu, kỳ).
  const dinhKy = p.mau === mau.nl;
  const [v] = await w.tdb.db
    .insert(congViec)
    .values({
      code: `CV9${String(++soViec).padStart(5, '0')}`,
      khachHangId: p.kh,
      tieuDe: `Việc thử ${soViec}`,
      loai: dinhKy ? 'dinh_ky' : 'su_vu',
      mauCongViecId: p.mau ?? null,
      ky: dinhKy ? (p.ky ?? KY) : null,
      hanXuLy: HAN,
      nguoiThucHien: p.nv,
      trangThai: 'dang_lam',
      tienDo: '0',
      baoCaoId: p.baoCaoId ?? null,
    })
    .returning();
  const ck = p.checklist ?? ['Bước 1', 'Bước 2'];
  if (ck.length) {
    await w.tdb.db
      .insert(congViecChecklist)
      .values(ck.map((noiDung, i) => ({ congViecId: v!.id, stt: i + 1, noiDung })));
  }
  return v!.id;
};
const taoPhieu = async (p: { kh: string; trangThai: string; nguoiLap: string }) => {
  const [b] = await w.tdb.db
    .insert(baoCao)
    .values({
      code: `BC9${String(++soViec).padStart(5, '0')}`,
      khachHangId: p.kh,
      loaiBc: 'Tờ khai GTGT',
      ky: KY,
      nguoiLap: p.nguoiLap,
      trangThai: p.trangThai,
      canDuyetGd: false,
      canDuyetKh: false,
      canXacNhan: false,
      canNopCq: false,
      canChapNhan: false,
    })
    .returning();
  return b!.id;
};
const viec = async (who: string, id: string) => ok(await w.call(who, 'GET', `/v1/tasks/${id}`));
const tickHet = async (who: string, id: string) => {
  const t = await viec(who, id);
  for (const c of t.checklist) {
    if (!c.xong) {
      ok(
        await w.call(who, 'POST', `/v1/tasks/${id}/checklist/${c.id}:check`, {
          body: { xong: true },
        }),
      );
    }
  }
};
const doiTT = async (who: string, id: string, trang_thai: string) => {
  const t = await viec(who, id);
  return w.call(who, 'POST', `/v1/tasks/${id}:move-status`, {
    body: { trang_thai },
    version: t.version,
  });
};
const hanhDong = async (who: string, id: string, ten: string, body?: object) => {
  const t = await viec('AD', id);
  return w.call(who, 'POST', `/v1/tasks/${id}:${ten}`, { body, version: t.version });
};
const doiChieu = (who: string, id: string, tai_khoan: string, xong = true) =>
  w.call(who, 'POST', `/v1/tasks/${id}:reconcile`, { body: { tai_khoan, xong } });

beforeAll(async () => {
  w = await createCrmWorld();
  const db = w.tdb.db;
  await db
    .update(khachHang)
    .set({ trangThai: 'dang_hop_tac', truongNhom: null, ngayBatDau: '2020-01-01' });
  const [nl, gt] = await db
    .insert(mauCongViec)
    .values([
      { code: 'M90', tenViec: 'Nhập liệu phần mềm kế toán tháng', chuKy: 'thang', hanNgay: 20 },
      { code: 'M91', tenViec: 'Tờ khai thuế GTGT tháng', chuKy: 'thang', hanNgay: 20 },
    ])
    .returning();
  mau.nl = nl!.id;
  mau.gt = gt!.id;
  const cot = (
    id: string,
    ten: string,
    nhom: string,
    loai: string,
    m: string[],
    duyet = false,
  ) => ({
    id,
    ten,
    nhom,
    loai,
    bat: true,
    kpi: true,
    duyet,
    mau: m,
  });
  await db.insert(cauHinhBangViec).values({
    tuKy: '2020-01',
    nhom: [
      { id: 'thue', ten: 'Thuế & báo cáo', w: 25, bat: true },
      { id: 'pmkt', ten: 'Nhập liệu PMKT', w: 20, bat: true },
      { id: 'ps', ten: 'Việc phát sinh', w: 5, bat: true },
    ],
    cot: [
      cot('M91', 'Tờ khai GTGT', 'thue', 'mau', ['M91'], true),
      cot('M90', 'Nhập liệu', 'pmkt', 'mau', ['M90'], true),
      cot('ps', 'Việc phát sinh', 'ps', 'ps', []),
    ],
    buoc: [],
    duyetMuc: ['Doanh thu khớp tờ khai', 'Số dư tiền khớp sổ phụ'],
    so: { w_cl: 15, han_duyet: 3, pmkt_mau: 'M90', pmkt_tu: '2020-01' },
  });
  await db.insert(pmktThongTin).values([
    { code: 'PM9001', khachHangId: w.kh.K1!, taiKhoan: ['111', '112', '511'] },
    { code: 'PM9002', khachHangId: w.kh.K2!, taiKhoan: ['111'] },
  ]);
}, 600_000);

afterAll(async () => {
  await w?.close();
});

describe('Bảng việc: xem và phạm vi', () => {
  it('nhân viên xem bảng của mình; người khác cần BV_XEMNHOM và trong phạm vi', async () => {
    await taoViec({ mau: mau.gt, nv: w.id.NV1!, kh: w.kh.K1! });
    const r = await w.call('NV1', 'GET', `/v1/work-board?ky=${KY}`);
    expectSchema('WorkBoard', r, 200);
    expect(r.body.hang.map((h: { khach_hang_id: string }) => h.khach_hang_id)).toEqual([w.kh.K1]);
    expect(r.body.diem.tam_tinh).toBe(true);
    expect(r.body.cau_hinh_tu_ky).toBe('2020-01');
    loi(await w.call('NV1', 'GET', `/v1/work-board?nhan_vien_id=${w.id.NV2}`), 403);
    ok(await w.call('TN1', 'GET', `/v1/work-board?ky=${KY}&nhan_vien_id=${w.id.NV1}`));
    loi(await w.call('TN2', 'GET', `/v1/work-board?nhan_vien_id=${w.id.NV1}`), 403);
    loi(await w.call('KHA', 'GET', '/v1/work-board'), 403);
  });

  it('tab Nhóm cần BV_XEMNHOM; tab Toàn công ty cần BV_XEMCTY riêng', async () => {
    loi(await w.call('NV1', 'GET', '/v1/work-board/team'), 403);
    const t = await w.call('TN1', 'GET', `/v1/work-board/team?ky=${KY}`);
    expectSchema('WorkBoardTeam', t, 200);
    expect(t.body.hang.map((h: { nhan_vien_id: string }) => h.nhan_vien_id).sort()).toEqual(
      [w.id.NV1, w.id.NV2].sort(),
    );
    // Trưởng nhóm có BV_XEMNHOM nhưng không có BV_XEMCTY.
    loi(await w.call('TN1', 'GET', '/v1/work-board/company'), 403);
    const c = await w.call('QL', 'GET', `/v1/work-board/company?ky=${KY}`);
    expectSchema('WorkBoardCompany', c, 200);
    expect(c.body.doi.flatMap((d: { thanh_vien: unknown[] }) => d.thanh_vien)).toHaveLength(3);
  });
});

describe('gửi duyệt và xác nhận', () => {
  it('thiếu checklist, thiếu đối chiếu tài khoản thì không gửi duyệt được', async () => {
    nhapLieu = await taoViec({ mau: mau.nl, nv: w.id.NV1!, kh: w.kh.K1! });
    loi(await hanhDong('NV1', nhapLieu, 'submit'), 400, 'checklist_chua_xong');
    await tickHet('NV1', nhapLieu);
    loi(await hanhDong('NV1', nhapLieu, 'submit'), 400, 'chua_doi_chieu');
    // Bấm Hoàn thành cũng đi chung logic, không còn đường vòng.
    loi(await doiTT('NV1', nhapLieu, 'hoan_thanh'), 400, 'chua_doi_chieu');
    loi(await doiChieu('NV1', nhapLieu, '511'), 400, 'tai_khoan_ngoai_danh_sach');
    ok(await doiChieu('NV1', nhapLieu, '111'));
    ok(await doiChieu('NV1', nhapLieu, '112'));
    const rv = await w.call('NV1', 'GET', `/v1/tasks/${nhapLieu}/review`);
    expectSchema('TaskReview', rv, 200);
    expect(rv.body.doi_chieu.map((d: { xong: boolean }) => d.xong)).toEqual([true, true]);
    expect(rv.body.muc_kiem_tra).toHaveLength(2);
  });

  it('nhân viên bấm Hoàn thành thì thành Chờ duyệt; quản lý tick đủ mục mới xác nhận', async () => {
    const t = ok(await doiTT('NV1', nhapLieu, 'hoan_thanh'));
    expect(t.trang_thai).toBe('cho_duyet');
    loi(await doiChieu('NV1', nhapLieu, '111', false), 400, 'viec_da_gui_duyet');
    // Đang chờ duyệt: không bỏ tick, không thay checklist (quản lý sẽ xác nhận đúng cái đã gửi).
    loi(
      await w.call('NV1', 'POST', `/v1/tasks/${nhapLieu}/checklist/${t.checklist[0].id}:check`, {
        body: { xong: false },
      }),
      400,
      'viec_da_gui_duyet',
    );
    loi(
      await w.call('NV1', 'PATCH', `/v1/tasks/${nhapLieu}`, {
        body: { checklist: ['Bước 1', 'Bước 2', 'Bước mới'] },
        version: t.version,
      }),
      400,
      'viec_da_gui_duyet',
    );
    // Người duyệt không đi tắt bằng Hoàn thành khi việc đã chờ duyệt: phải tick mục kiểm tra.
    loi(await doiTT('TN1', nhapLieu, 'hoan_thanh'), 400, 'dung_xac_nhan');
    // Không rút về Đang làm (rồi Hoàn thành thẳng), không Hủy: chỉ Xác nhận hoặc Trả lại.
    loi(await doiTT('TN1', nhapLieu, 'dang_lam'), 400, 'viec_dang_cho_duyet');
    loi(await doiTT('NV1', nhapLieu, 'dang_lam'), 400, 'viec_dang_cho_duyet');
    loi(await doiTT('NV1', nhapLieu, 'huy'), 400, 'viec_dang_cho_duyet');
    loi(await hanhDong('NV1', nhapLieu, 'confirm', { muc: [0, 1] }), 403);
    loi(await hanhDong('TN1', nhapLieu, 'confirm', { muc: [0] }), 400, 'thieu_muc_kiem_tra');
    const q = await w.call('TN1', 'GET', '/v1/work-board/review-queue');
    expectSchema('ReviewQueue', q, 200);
    expect(q.body.rows.map((x: { id: string }) => x.id)).toContain(nhapLieu);
    const x = ok(await hanhDong('TN1', nhapLieu, 'confirm', { muc: [0, 1] }));
    expect(x.trang_thai).toBe('hoan_thanh');
    expect(x.ngay_hoan_thanh).toBe(ngay_viet_nam());
  });

  it('trả lại: bắt lý do, bỏ tick đúng bước và tài khoản sai', async () => {
    const id = await taoViec({ mau: mau.nl, nv: w.id.NV1!, kh: w.kh.K1!, ky: KY2 });
    await tickHet('NV1', id);
    ok(await doiChieu('NV1', id, '111'));
    ok(await doiChieu('NV1', id, '112'));
    ok(await hanhDong('NV1', id, 'submit'));
    loi(await hanhDong('TN1', id, 'return', { ly_do: '' }), 400);
    const r = ok(
      await hanhDong('TN1', id, 'return', { ly_do: 'Sai số dư', buoc: [1], tai_khoan: ['112'] }),
    );
    expect(r.trang_thai).toBe('dang_lam');
    expect(r.checklist.map((c: { xong: boolean }) => c.xong)).toEqual([true, false]);
    expect(r.checklist[1].nguoi_tick).toBeNull();
    const rv = ok(await w.call('NV1', 'GET', `/v1/tasks/${id}/review`));
    expect(rv.so_lan_tra_lai).toBe(1);
    expect(rv.doi_chieu.map((d: { xong: boolean }) => d.xong)).toEqual([true, false]);
    expect(rv.lich_su.at(-1)).toMatchObject({ hanh_dong: 'tl', ly_do: 'Sai số dư' });
  });
});

describe('điểm kiểm soát 2: không tự duyệt', () => {
  it('người đã tick bước không xác nhận được, kể cả khi không còn là người thực hiện', async () => {
    const id = await taoViec({ mau: mau.gt, nv: w.id.NV2!, kh: w.kh.K2! });
    const t = await viec('TN1', id);
    const tick = (who: string, xong: boolean) =>
      w.call(who, 'POST', `/v1/tasks/${id}/checklist/${t.checklist[0].id}:check`, {
        body: { xong },
      });
    ok(await tick('TN1', true));
    // Người làm bỏ tick rồi tick lại: dấu tick của trưởng nhóm mất, nhật ký kiểm toán vẫn còn.
    ok(await tick('NV2', false));
    await tickHet('NV2', id);
    expect((await viec('NV2', id)).checklist[0].nguoi_tick).toBe(w.id.NV2);
    ok(await hanhDong('NV2', id, 'submit'));
    loi(await hanhDong('TN1', id, 'confirm', { muc: [0, 1] }), 400, 'tu_duyet');
    const q = ok(await w.call('TN1', 'GET', '/v1/work-board/review-queue'));
    expect(q.rows.map((x: { id: string }) => x.id)).not.toContain(id);
    // Trả lại không phải duyệt: người đã làm vẫn trả lại được.
    ok(await hanhDong('TN1', id, 'return', { ly_do: 'Bổ sung', buoc: [] }));
    ok(await hanhDong('NV2', id, 'submit'));
    ok(await hanhDong('QL', id, 'confirm', { muc: [0, 1] }));
  });

  it('người đã gửi duyệt rồi được đổi việc vẫn không xác nhận', async () => {
    const id = await taoViec({ mau: mau.gt, nv: w.id.TN1!, kh: w.kh.K1!, checklist: [] });
    ok(await hanhDong('TN1', id, 'submit'));
    await w.tdb.db.update(congViec).set({ nguoiThucHien: w.id.NV1 }).where(eq(congViec.id, id));
    loi(await hanhDong('TN1', id, 'confirm', { muc: [0, 1] }), 400, 'tu_duyet');
    ok(await hanhDong('QL', id, 'confirm', { muc: [0, 1] }));
  });

  it('người duyệt đã làm bấm Hoàn thành thì chỉ là gửi duyệt; chưa làm thì xác nhận luôn', async () => {
    conChoDuyet = await taoViec({ mau: mau.gt, nv: w.id.NV1!, kh: w.kh.K1!, checklist: ['B'] });
    await tickHet('TN1', conChoDuyet);
    expect(ok(await doiTT('TN1', conChoDuyet, 'hoan_thanh')).trang_thai).toBe('cho_duyet');
    const chuaLam = await taoViec({ mau: mau.gt, nv: w.id.NV1!, kh: w.kh.K1!, checklist: ['B'] });
    await tickHet('NV1', chuaLam);
    expect(ok(await doiTT('TN1', chuaLam, 'hoan_thanh')).trang_thai).toBe('hoan_thanh');
  });

  it('người chỉ từng được giao (chưa làm gì) rồi giao lại vẫn duyệt được (chốt 2026-12-10)', async () => {
    const id = await taoViec({ mau: mau.gt, nv: w.id.TN1!, kh: w.kh.K1!, checklist: ['B'] });
    const t = await viec('TN1', id);
    ok(
      await w.call('TN1', 'PATCH', `/v1/tasks/${id}`, {
        body: { nguoi_thuc_hien: w.id.NV1 },
        version: t.version,
      }),
    );
    await tickHet('NV1', id);
    ok(await hanhDong('NV1', id, 'submit'));
    const q = ok(await w.call('TN1', 'GET', '/v1/work-board/review-queue'));
    expect(q.rows.map((x: { id: string }) => x.id)).toContain(id);
    expect(ok(await hanhDong('TN1', id, 'confirm', { muc: [0, 1] })).trang_thai).toBe('hoan_thanh');
  });

  it('người đã tick rồi giao việc cho cấp dưới thì bấm Hoàn thành chỉ là gửi duyệt', async () => {
    const id = await taoViec({ mau: mau.gt, nv: w.id.TN1!, kh: w.kh.K1!, checklist: ['B'] });
    await tickHet('TN1', id);
    const t = await viec('TN1', id);
    ok(
      await w.call('TN1', 'PATCH', `/v1/tasks/${id}`, {
        body: { nguoi_thuc_hien: w.id.NV1 },
        version: t.version,
      }),
    );
    expect(ok(await doiTT('TN1', id, 'hoan_thanh')).trang_thai).toBe('cho_duyet');
    loi(await hanhDong('TN1', id, 'confirm', { muc: [0, 1] }), 400, 'tu_duyet');
    ok(await hanhDong('QL', id, 'confirm', { muc: [0, 1] }));
  });

  it('việc cần xác nhận: chỉ người duyệt bớt hoặc đổi tên bước checklist (chốt 2026-12-10)', async () => {
    const id = await taoViec({ mau: mau.gt, nv: w.id.NV1!, kh: w.kh.K1!, checklist: ['A', 'B'] });
    const patch = async (who: string, checklist: string[]) =>
      w.call(who, 'PATCH', `/v1/tasks/${id}`, {
        body: { checklist },
        version: (await viec('AD', id)).version,
      });
    loi(await patch('NV1', ['A']), 400, 'chi_nguoi_duyet_bot_buoc');
    loi(await patch('NV1', ['A', 'B sửa']), 400, 'chi_nguoi_duyet_bot_buoc');
    // Thêm bước, đổi thứ tự: người làm tự làm được.
    ok(await patch('NV1', ['B', 'A', 'C']));
    // Trưởng nhóm ngoài phạm vi không thấy việc này.
    loi(await patch('TN2', ['A']), 404);
    ok(await patch('TN1', ['A']));
    expect((await viec('NV1', id)).checklist.map((c: { noi_dung: string }) => c.noi_dung)).toEqual([
      'A',
    ]);
    // Việc không cần xác nhận: bớt tự do như cũ.
    const ps = await taoViec({ nv: w.id.NV1!, kh: w.kh.K1!, checklist: ['A', 'B'] });
    ok(
      await w.call('NV1', 'PATCH', `/v1/tasks/${ps}`, {
        body: { checklist: ['A'] },
        version: (await viec('NV1', ps)).version,
      }),
    );
  });

  it('người duyệt bấm Hoàn thành việc nhập liệu vẫn phải đối chiếu đủ tài khoản', async () => {
    const id = await taoViec({ mau: mau.nl, nv: w.id.NV2!, kh: w.kh.K2!, ky: KY2 });
    await tickHet('NV2', id);
    loi(await doiTT('TN1', id, 'hoan_thanh'), 400, 'chua_doi_chieu');
    ok(await doiChieu('NV2', id, '111'));
    expect(ok(await doiTT('TN1', id, 'hoan_thanh')).trang_thai).toBe('hoan_thanh');
  });
});

describe('điểm kiểm soát 1: không đóng phiếu báo cáo dở dang', () => {
  it('xác nhận: phiếu Nháp bị chặn; phiếu do người xác nhận lập bị chặn; hợp lệ thì phiếu hoàn tất', async () => {
    const bc = await taoPhieu({ kh: w.kh.K1!, trangThai: 'nhap', nguoiLap: w.id.NV1! });
    const id = await taoViec({ mau: mau.gt, nv: w.id.NV1!, kh: w.kh.K1!, baoCaoId: bc });
    await tickHet('NV1', id);
    ok(await hanhDong('NV1', id, 'submit'));
    loi(await hanhDong('TN1', id, 'confirm', { muc: [0, 1] }), 400, 'phieu_do_dang');
    await w.tdb.db
      .update(baoCao)
      .set({ trangThai: 'cho_tn_duyet', nguoiLap: w.id.TN1 })
      .where(eq(baoCao.id, bc));
    loi(await hanhDong('TN1', id, 'confirm', { muc: [0, 1] }), 400, 'tu_duyet');
    ok(await hanhDong('QL', id, 'confirm', { muc: [0, 1] }));
    const [p] = await w.tdb.db.select().from(baoCao).where(eq(baoCao.id, bc));
    expect(p).toMatchObject({ trangThai: 'hoan_tat', nguoiXacNhan: w.id.QL });
    const ls = await w.tdb.db
      .select({ hd: baoCaoLichSu.hanhDong })
      .from(baoCaoLichSu)
      .where(eq(baoCaoLichSu.baoCaoId, bc));
    expect(ls.map((x) => x.hd)).toEqual(['ql_xac_nhan_bang_viec']);
  });

  it('người duyệt bấm Hoàn thành trực tiếp cũng bị chặn khi phiếu dở dang', async () => {
    const bc = await taoPhieu({ kh: w.kh.K2!, trangThai: 'nhap', nguoiLap: w.id.NV2! });
    const id = await taoViec({ mau: mau.gt, nv: w.id.NV2!, kh: w.kh.K2!, baoCaoId: bc });
    await tickHet('NV2', id);
    loi(await doiTT('TN1', id, 'hoan_thanh'), 400, 'phieu_do_dang');
    await w.tdb.db.update(baoCao).set({ trangThai: 'cho_gd_duyet' }).where(eq(baoCao.id, bc));
    loi(await doiTT('TN1', id, 'hoan_thanh'), 400, 'phieu_do_dang');
  });

  it('việc không cần xác nhận mà phiếu chưa hoàn tất thì chưa hoàn thành được', async () => {
    const bc = await taoPhieu({ kh: w.kh.K1!, trangThai: 'cho_tn_duyet', nguoiLap: w.id.NV1! });
    const id = await taoViec({ nv: w.id.NV1!, kh: w.kh.K1!, baoCaoId: bc, checklist: [] });
    loi(await doiTT('NV1', id, 'hoan_thanh'), 400, 'bao_cao_chua_hoan_tat');
    await w.tdb.db.update(baoCao).set({ trangThai: 'hoan_tat' }).where(eq(baoCao.id, bc));
    expect(ok(await doiTT('NV1', id, 'hoan_thanh')).trang_thai).toBe('hoan_thanh');
  });
});

describe('khóa sổ', () => {
  it('khóa nhiều dòng, dòng lỗi trả riêng; tháng đã khóa thì không sửa việc nhập liệu', async () => {
    const ds = await w.call('TN1', 'GET', `/v1/period-locks?ky=${KY}`);
    expectSchema('PeriodLockList', ds, 200);
    expect(ds.body.rows.map((r: { khach_hang_id: string }) => r.khach_hang_id).sort()).toEqual(
      [w.kh.K1, w.kh.K2].sort(),
    );
    loi(
      await w.call('NV1', 'POST', '/v1/period-locks:lock', {
        body: { items: [{ khach_hang_id: w.kh.K1, ky: KY }] },
      }),
      403,
    );
    // Khóa sổ chạy cùng lúc với sửa chính việc nhập liệu đó: thứ tự khóa chung, không deadlock (không 500).
    const t0 = await viec('NV1', nhapLieu);
    const [song1, song2] = await Promise.all([
      w.call('TN1', 'POST', '/v1/period-locks:lock', {
        body: { items: [{ khach_hang_id: w.kh.K1, ky: KY }] },
      }),
      w.call('NV1', 'PATCH', `/v1/tasks/${nhapLieu}`, {
        body: { ghi_chu: 'sửa song song' },
        version: t0.version,
      }),
    ]);
    expect(song1.status, JSON.stringify(song1.body)).toBe(200);
    // Sửa chạy trước: 200. Khóa chạy trước: tháng đã khóa (400) hoặc version đã đổi vì khóa ghi lịch sử việc (409).
    expect([200, 400, 409], JSON.stringify(song2.body)).toContain(song2.status);
    if (song2.status === 400) expect(song2.body.code).toBe('thang_da_khoa');
    ok(
      await w.call('QL', 'POST', '/v1/period-locks:unlock', {
        body: { khach_hang_id: w.kh.K1, ky: KY, ly_do: 'Thử song song' },
      }),
    );
    // Mở khóa đưa việc về Đang làm: gửi duyệt và xác nhận lại để khóa tiếp.
    ok(await hanhDong('NV1', nhapLieu, 'submit'));
    ok(await hanhDong('TN1', nhapLieu, 'confirm', { muc: [0, 1] }));

    // K2 có việc nhập liệu chưa xác nhận; K3 ngoài phạm vi trưởng nhóm 1.
    await taoViec({ mau: mau.nl, nv: w.id.NV2!, kh: w.kh.K2! });
    const kq = await w.call('TN1', 'POST', '/v1/period-locks:lock', {
      body: {
        items: [
          { khach_hang_id: w.kh.K1, ky: KY },
          { khach_hang_id: w.kh.K2, ky: KY },
          { khach_hang_id: w.kh.K3, ky: KY },
        ],
      },
    });
    expectSchema('PeriodLockResult', kq, 200);
    expect(kq.body.da_khoa).toEqual([{ khach_hang_id: w.kh.K1, ky: KY }]);
    // Lô được sắp theo (khách, tháng) trước khi khóa: so không theo thứ tự.
    expect(
      Object.fromEntries(
        kq.body.loi.map((l: { khach_hang_id: string; code: string }) => [l.khach_hang_id, l.code]),
      ),
    ).toEqual({ [w.kh.K2!]: 'viec_chua_xac_nhan', [w.kh.K3!]: 'khong_co_quyen' });
    const khoa = ok(await w.call('TN1', 'GET', `/v1/period-locks?ky=${KY}`)).rows.find(
      (r: { khach_hang_id: string }) => r.khach_hang_id === w.kh.K1,
    );
    expect(khoa).toMatchObject({ viec_id: nhapLieu, o: { st: 'khoa' } });

    const t = await viec('NV1', nhapLieu);
    loi(
      await w.call('NV1', 'PATCH', `/v1/tasks/${nhapLieu}`, {
        body: { ghi_chu: 'sửa' },
        version: t.version,
      }),
      400,
      'thang_da_khoa',
    );
    loi(await doiTT('NV1', nhapLieu, 'dang_lam'), 400, 'thang_da_khoa');
    loi(await doiChieu('NV1', nhapLieu, '111', false), 400, 'thang_da_khoa');
  });

  it('mở khóa bắt lý do, chỉ BV_MOKHOA; việc nhập liệu về Đang làm', async () => {
    const body = { khach_hang_id: w.kh.K1, ky: KY, ly_do: 'Khách bổ sung hóa đơn' };
    loi(await w.call('TN1', 'POST', '/v1/period-locks:unlock', { body }), 403);
    loi(
      await w.call('QL', 'POST', '/v1/period-locks:unlock', { body: { ...body, ly_do: ' ' } }),
      400,
    );
    const r = await w.call('QL', 'POST', '/v1/period-locks:unlock', { body });
    expectSchema('PeriodUnlockResult', r, 200);
    expect(r.body).toMatchObject({
      trang_thai: 'da_mo_khoa',
      viec_id: nhapLieu,
      trang_thai_viec: 'dang_lam',
    });
    const t = await viec('NV1', r.body.viec_id);
    expect(t).toMatchObject({ trang_thai: 'dang_lam', ngay_hoan_thanh: null });
    const rv = ok(await w.call('NV1', 'GET', `/v1/tasks/${r.body.viec_id}/review`));
    expect(rv.lich_su.map((e: { hanh_dong: string }) => e.hanh_dong).slice(-2)).toEqual([
      'khoa',
      'mo',
    ]);
    loi(await w.call('QL', 'POST', '/v1/period-locks:unlock', { body }), 400, 'chua_khoa');
  });
});

describe('sinh việc định kỳ và khóa sổ', () => {
  it('tháng đã khóa sổ không sinh việc nhập liệu', async () => {
    const xem = async () =>
      ok(
        await w.call('AD', 'POST', '/v1/recurring-tasks:preview', {
          body: {
            ngay: `${ngay_viet_nam().slice(0, 7)}-05`,
            mau_ids: [mau.nl],
            khach_hang_ids: [w.kh.K3],
          },
          key: null,
        }),
      ).viec.filter((v: { ky: string }) => v.ky === KY);
    expect(await xem()).toHaveLength(1);
    // K3 chưa có việc nhập liệu tháng KY: khóa được ("không có việc").
    const k = ok(
      await w.call('QL', 'POST', '/v1/period-locks:lock', {
        body: { items: [{ khach_hang_id: w.kh.K3, ky: KY }] },
      }),
    );
    expect(k.da_khoa).toHaveLength(1);
    expect(await xem()).toHaveLength(0);
  });
});

describe('chốt điểm tháng', () => {
  it('chỉ tháng đã qua, chỉ BV_CHOT; chốt rồi sửa dữ liệu điểm không đổi', async () => {
    loi(await w.call('TN1', 'POST', '/v1/work-board:close-month', { body: { ky: KY } }), 403);
    loi(
      await w.call('QL', 'POST', '/v1/work-board:close-month', {
        body: { ky: ngay_viet_nam().slice(0, 7) },
      }),
      400,
    );
    // Còn việc của tháng đang chờ duyệt thì chưa chốt; xác nhận xong mới chốt.
    loi(
      await w.call('QL', 'POST', '/v1/work-board:close-month', { body: { ky: KY } }),
      400,
      'con_viec_cho_duyet',
    );
    ok(await hanhDong('QL', conChoDuyet, 'confirm', { muc: [0, 1] }));
    // Việc tồn: hạn tháng trước, gửi duyệt trong tháng chốt, còn chờ duyệt → vẫn chặn.
    const [ton] = await w.tdb.db
      .insert(congViec)
      .values({
        code: `CV9${String(++soViec).padStart(5, '0')}`,
        khachHangId: w.kh.K2!,
        tieuDe: 'Việc tồn chờ duyệt',
        loai: 'su_vu',
        mauCongViecId: mau.gt!,
        hanXuLy: `${KY2}-25`,
        nguoiThucHien: w.id.NV2!,
        trangThai: 'cho_duyet',
        tienDo: '100',
        ngayGuiDuyet: new Date(`${KY}-15T03:00:00Z`),
        lichSuDuyet: [{ at: `${KY}-15 10:00`, u: w.id.NV2!, hd: 'gui' }],
      })
      .returning();
    // Việc có kỳ tháng chốt nhưng hạn tháng sau: không tính điểm tháng này → không chặn.
    await w.tdb.db.insert(congViec).values({
      code: `CV9${String(++soViec).padStart(5, '0')}`,
      khachHangId: w.kh.K2!,
      tieuDe: 'Việc hạn tháng sau',
      loai: 'su_vu',
      mauCongViecId: mau.gt!,
      ky: KY,
      hanXuLy: `${ngay_viet_nam().slice(0, 7)}-28`,
      nguoiThucHien: w.id.NV2!,
      trangThai: 'cho_duyet',
      tienDo: '100',
      ngayGuiDuyet: new Date(),
      lichSuDuyet: [{ at: `${ngay_viet_nam()} 08:00`, u: w.id.NV2!, hd: 'gui' }],
    });
    const chan = await w.call('QL', 'POST', '/v1/work-board:close-month', { body: { ky: KY } });
    loi(chan, 400, 'con_viec_cho_duyet');
    expect(chan.body.detail).toContain(ton!.code);
    expect(chan.body.detail).toContain('Còn 1 việc');
    ok(await hanhDong('QL', ton!.id, 'confirm', { muc: [0, 1] }));
    const r = await w.call('QL', 'POST', '/v1/work-board:close-month', { body: { ky: KY } });
    expectSchema('CloseMonthResult', r, 200);
    expect(r.body.da_chot).toBe(3);
    const truoc = ok(await w.call('NV1', 'GET', `/v1/work-board?ky=${KY}`)).diem;
    expect(truoc.tam_tinh).toBe(false);
    const nhom = async () =>
      ok(await w.call('TN1', 'GET', `/v1/work-board/team?ky=${KY}`)).hang.find(
        (h: { nhan_vien_id: string }) => h.nhan_vien_id === w.id.NV1,
      );
    const nhomTruoc = await nhom();
    expect(nhomTruoc.tam_tinh).toBe(false);
    await w.tdb.db
      .update(congViec)
      .set({ trangThai: 'dang_lam', ngayHoanThanh: null })
      .where(eq(congViec.nguoiThucHien, w.id.NV1!));
    const sau = ok(await w.call('NV1', 'GET', `/v1/work-board?ky=${KY}`)).diem;
    expect(sau).toEqual(truoc);
    const nhomSau = await nhom();
    expect([nhomSau.nhom, nhomSau.diem]).toEqual([nhomTruoc.nhom, nhomTruoc.diem]);
    expect(
      ok(await w.call('QL', 'POST', '/v1/work-board:close-month', { body: { ky: KY } })),
    ).toMatchObject({ da_chot: 0, da_co: 3 });
    // Chuyển hết khách của NV1 sau khi chốt: tháng đã chốt vẫn giữ NV1 ở tab Nhóm và Toàn công ty.
    await w.tdb.db
      .update(khachHang)
      .set({ nvPhuTrach: w.id.NV2! })
      .where(eq(khachHang.nvPhuTrach, w.id.NV1!));
    const nhomChuyen = await nhom();
    expect(nhomChuyen?.diem).toBe(nhomTruoc.diem);
    const cty = ok(await w.call('QL', 'GET', `/v1/work-board/company?ky=${KY}`));
    const tv = cty.doi.flatMap(
      (d: { thanh_vien: { nhan_vien_id: string; diem: number }[] }) => d.thanh_vien,
    );
    expect(tv.find((m: { nhan_vien_id: string }) => m.nhan_vien_id === w.id.NV1)?.diem).toBe(
      nhomTruoc.diem,
    );
  });
});
