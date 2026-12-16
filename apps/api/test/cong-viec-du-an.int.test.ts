/** K03: chuyển giao, việc sự vụ từ mẫu kèm phiếu báo cáo, tệp, hạn cam kết, bình luận. */
import { cong_ngay, ngay_lam_viec_ke_tiep, ngay_viet_nam } from '@dnl/domain';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  baoCao,
  baoCaoLichSu,
  congViec,
  danhMuc,
  duAn,
  khachHang,
  mauCongViec,
  thongBao,
} from '../src/db/schema/index.js';
import { napDanhMuc } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';
import { expectSchema } from './support/openapi.js';
import { TEST_S3_ENV } from './support/test-env.js';

let w: CrmWorld;
const mau: Record<string, string> = {};
const homNay = ngay_viet_nam();

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
};

beforeAll(async () => {
  w = await createCrmWorld(TEST_S3_ENV);
  await napDanhMuc(w);
  const db = w.tdb.db;
  const them = async (ten: string, v: Partial<typeof mauCongViec.$inferInsert>) => {
    const [row] = await db
      .insert(mauCongViec)
      .values({ code: ten, tenViec: `Mẫu ${ten}`, chuKy: 'su_vu', ...v })
      .returning({ id: mauCongViec.id });
    mau[ten] = row!.id;
  };
  await them('S01', {
    tenViec: 'Đăng ký chữ ký số',
    hanNgay: 5,
    uuTien: 'cao',
    checklist: ['1. Báo giá', '2. Thu hồ sơ'],
  });
  await them('M05', {
    tenViec: 'Báo cáo tăng giảm lao động',
    loaiBc: 'BC lao động',
    danhMuc: 'Bảo hiểm',
  });
  await them('S99', { tenViec: 'Mẫu đã tắt', kichHoat: false });
});
afterAll(async () => {
  await w.close();
});

const taoViec = (who: string, body: Record<string, unknown>, opts: { key?: string } = {}) =>
  w.call(who, 'POST', '/v1/tasks', { body: { khach_hang_id: w.kh.K1, ...body }, ...opts });

const demPhieu = async () => (await w.tdb.db.select({ id: baoCao.id }).from(baoCao)).length;
const demViec = async () => (await w.tdb.db.select({ id: congViec.id }).from(congViec)).length;

describe('việc sự vụ từ mẫu', () => {
  it('mẫu điền tiêu đề, hạn, ưu tiên, checklist, danh mục', async () => {
    const v = ok(await taoViec('NV1', { mau_id: mau.S01 }), 201);
    expect(v).toMatchObject({
      tieu_de: 'Đăng ký chữ ký số',
      danh_muc: 'Chữ ký số',
      uu_tien: 'cao',
      mau_cong_viec_code: 'S01',
      han_xu_ly: ngay_lam_viec_ke_tiep(cong_ngay(homNay, 5), new Set()),
      phieu_bao_cao: null,
      checklist_xong: 0,
      checklist_tong: 2,
    });
    expect(v.checklist[0].noi_dung).toBe('Báo giá');
    expectSchema('Task', await w.call('NV1', 'GET', `/v1/tasks/${v.id}`), 200);
    expectSchema('TaskPage', await w.call('NV1', 'GET', '/v1/tasks'), 200);
  });

  it('mẫu tắt, thiếu tiêu đề, thiếu kỳ: lỗi và không tạo gì', async () => {
    const truoc = [await demViec(), await demPhieu()];
    loi(await taoViec('NV1', { mau_id: mau.S99 }), 400, 'validation');
    loi(await taoViec('NV1', {}), 400, 'validation');
    loi(await taoViec('NV1', { mau_id: mau.M05 }), 400, 'validation');
    loi(await taoViec('NV1', { mau_id: mau.M05, ky: '2026-02-30' }), 400, 'validation');
    expect([await demViec(), await demPhieu()]).toEqual(truoc);
  });

  it('có kỳ: đúng một phiếu nháp liên kết hai chiều; gửi lại không nhân đôi', async () => {
    const truoc = await demPhieu();
    const key = 'k03-viec-co-phieu-0001';
    const v = ok(await taoViec('NV1', { mau_id: mau.M05, ky: '2026-12-10' }, { key }), 201);
    const lai = ok(await taoViec('NV1', { mau_id: mau.M05, ky: '2026-12-10' }, { key }), 201);
    expect(lai.id).toBe(v.id);
    expect(await demPhieu()).toBe(truoc + 1);
    const [bc] = await w.tdb.db.select().from(baoCao).where(eq(baoCao.id, v.phieu_bao_cao.id));
    expect(bc).toMatchObject({
      congViecId: v.id,
      loaiBc: 'BC lao động',
      ky: '2026-12-10',
      ngayDauKy: '2026-12-10',
      trangThai: 'nhap',
      nguoiLap: w.id.NV1,
    });
    const ls = await w.tdb.db.select().from(baoCaoLichSu).where(eq(baoCaoLichSu.baoCaoId, bc!.id));
    expect(ls.map((x) => x.hanhDong)).toEqual(['tao']);
    // Phiếu chưa hoàn tất thì chưa đóng được việc.
    loi(
      await w.call('NV1', 'POST', `/v1/tasks/${v.id}:move-status`, {
        body: { trang_thai: 'hoan_thanh' },
        version: v.version,
      }),
      400,
      'bao_cao_chua_hoan_tat',
    );
  });

  it('loai_bc null thì không lập phiếu; tự nhập loại phiếu thì lập', async () => {
    const a = ok(await taoViec('NV1', { mau_id: mau.M05, loai_bc: null }), 201);
    expect(a.phieu_bao_cao).toBeNull();
    const b = ok(
      await taoViec('NV1', { tieu_de: 'Tay', loai_bc: 'Tờ khai lẻ', ky: '2026-Q4' }),
      201,
    );
    expect(b.phieu_bao_cao).toMatchObject({ loai_bc: 'Tờ khai lẻ', ky: '2026-Q4' });
  });

  it('việc pháp lý không chọn người thì giao NV pháp lý của khách', async () => {
    await w.tdb.db.update(khachHang).set({ nvPhapLy: w.id.PL }).where(eq(khachHang.id, w.kh.K3!));
    const v = ok(
      await w.call('TN2', 'POST', '/v1/tasks', {
        body: { tieu_de: 'Xin giấy phép', khach_hang_id: w.kh.K3 },
      }),
      201,
    );
    expect(v).toMatchObject({ danh_muc: 'Pháp lý – ĐKKD', nguoi_thuc_hien: w.id.PL });
  });
});

describe('tệp công việc', () => {
  const NOI_DUNG = Buffer.from('%PDF-1.4 gia\n');
  const khaiBao = (who: string, loai: string, id: string) =>
    w.call(who, 'POST', '/v1/files', {
      body: { loai, doi_tuong_id: id, ten_file: 'Hồ sơ.pdf', kich_thuoc: NOI_DUNG.length },
    });

  it('tải lên, gắn vào việc; ngoài phạm vi 404; file việc khác bị từ chối', async () => {
    const v = ok(await taoViec('NV1', { tieu_de: 'Có tệp' }), 201);
    const khac = ok(await taoViec('NV1', { tieu_de: 'Việc khác' }), 201);
    loi(await khaiBao('NV3', 'cong_viec', v.id), 404);
    const r = ok(await khaiBao('NV1', 'cong_viec', v.id), 201);
    const put = await fetch(r.tai_len.url, {
      method: 'PUT',
      headers: r.tai_len.headers,
      body: new Uint8Array(NOI_DUNG),
    });
    expect(put.status).toBe(200);
    const f = ok(await w.call('NV1', 'POST', `/v1/files/${r.file.id}:complete`));
    const sua = ok(
      await w.call('NV1', 'PATCH', `/v1/tasks/${v.id}`, {
        body: { file_dinh_kem: f.tham_chieu },
        version: v.version,
      }),
    );
    expect(sua.file_dinh_kem).toBe(f.tham_chieu);
    loi(
      await w.call('NV1', 'PATCH', `/v1/tasks/${khac.id}`, {
        body: { file_dinh_kem: f.tham_chieu },
        version: khac.version,
      }),
      400,
      'tep_khong_hop_le',
    );
    loi(await w.call('NV3', 'GET', `/v1/files/${r.file.id}/download-url`), 404);
    const bl = ok(
      await w.call('NV1', 'POST', `/v1/tasks/${v.id}/comments`, {
        body: { file_dinh_kem: f.tham_chieu },
      }),
      201,
    );
    expect(bl.file_dinh_kem).toBe(f.tham_chieu);
  });
});

describe('bình luận', () => {
  it('công việc: nhắc tên, thông báo, gửi lại không nhân đôi, ngoài phạm vi 404', async () => {
    const v = ok(await taoViec('NV1', { tieu_de: 'Trao đổi' }), 201);
    const url = `/v1/tasks/${v.id}/comments`;
    loi(await w.call('NV1', 'POST', url, { body: {} }), 400, 'validation');
    loi(await w.call('NV3', 'GET', url), 404);
    loi(await w.call('NV3', 'POST', url, { body: { noi_dung: 'x' } }), 404);
    const key = 'k03-binh-luan-0000001';
    const body = { noi_dung: 'Nhờ xem', nhac_ten: [w.id.TN1, w.id.NV3] };
    const a = ok(await w.call('NV1', 'POST', url, { body, key }), 201);
    ok(await w.call('NV1', 'POST', url, { body, key }), 201);
    // NV3 không liên quan việc, không trong nhóm: bị bỏ khỏi danh sách nhắc.
    expect(a.nhac_ten).toEqual([w.id.TN1]);
    const ds = await w.call('NV1', 'GET', url);
    expectSchema('CommentList', ds, 200);
    expect(ds.body.rows).toHaveLength(1);
    const tb = await w.tdb.db
      .select()
      .from(thongBao)
      .where(and(eq(thongBao.userId, w.id.TN1!), eq(thongBao.loai, 'nhac')));
    expect(tb.filter((t) => t.link === `tasks/${v.id}`)).toHaveLength(1);
  });

  it('dự án: đổi trạng thái tự ghi một dòng', async () => {
    const da = ok(
      await w.call('TN1', 'POST', '/v1/projects', {
        body: { khach_hang_id: w.kh.K1, loai_da: 'Khác', thanh_vien: [w.id.NV2] },
      }),
      201,
    );
    ok(
      await w.call('TN1', 'POST', `/v1/projects/${da.id}:move-status`, {
        body: { trang_thai: 'tam_dung' },
        version: da.version,
      }),
    );
    ok(
      await w.call('NV2', 'POST', `/v1/projects/${da.id}/comments`, { body: { noi_dung: 'ok' } }),
      201,
    );
    loi(await w.call('NV3', 'GET', `/v1/projects/${da.id}/comments`), 404);
    const ds = ok(await w.call('NV2', 'GET', `/v1/projects/${da.id}/comments`));
    expect(ds.rows.map((r: { noi_dung: string }) => r.noi_dung)).toEqual([
      expect.stringContaining('Đổi trạng thái'),
      'ok',
    ]);
  });
});

describe('hạn cam kết', () => {
  it('đếm từ ngày đủ hồ sơ, qua ngày nghỉ; bỏ cam kết thì xóa hạn', async () => {
    await w.tdb.db.insert(danhMuc).values({ code: 'DM9100', nhom: 'NgayLe', giaTri: '2030-09-02' });
    const da = ok(
      await w.call('TN1', 'POST', '/v1/projects', {
        body: {
          khach_hang_id: w.kh.K1,
          loai_da: 'Khác',
          ngay_bat_dau: '2030-08-01',
          ck_so: 5,
        },
      }),
      201,
    );
    expect(da.han_cam_ket).toBe('2030-08-07');
    // Thứ Sáu 30/08/2030: 30/08, (cuối tuần), (lễ 02/09), 03, 04, 05, 06/09.
    const sua = ok(
      await w.call('TN1', 'PATCH', `/v1/projects/${da.id}`, {
        body: { ngay_nhan_hs: '2030-08-30', phu_trach_hs: w.id.NV2 },
        version: da.version,
      }),
    );
    expect(sua).toMatchObject({
      han_cam_ket: '2030-09-06',
      phu_trach_hs: w.id.NV2,
      tre_cam_ket: false,
      sap_cam_ket: false,
    });
    expectSchema('Project', await w.call('TN1', 'GET', `/v1/projects/${da.id}`), 200);
    expectSchema('ProjectPage', await w.call('TN1', 'GET', '/v1/projects'), 200);
    const bo = ok(
      await w.call('TN1', 'PATCH', `/v1/projects/${da.id}`, {
        body: { ck_so: null },
        version: sua.version,
      }),
    );
    expect(bo).toMatchObject({ han_cam_ket: null, ck_don_vi: null, ck_con_lai: null });
    // Hạn chuyển từ hệ cũ không kèm số cam kết thì sửa ngày không xóa mất.
    await w.tdb.db.update(duAn).set({ hanCamKet: '2030-12-01' }).where(eq(duAn.id, da.id));
    const giu = ok(
      await w.call('TN1', 'PATCH', `/v1/projects/${da.id}`, {
        body: { ngay_bat_dau: '2030-08-02' },
        version: bo.version,
      }),
    );
    expect(giu.han_cam_ket).toBe('2030-12-01');
    loi(
      await w.call('NV1', 'PATCH', `/v1/projects/${da.id}`, {
        body: { ck_so: 3 },
        version: giu.version,
      }),
      403,
    );
  });
});

describe('chuyển giao', () => {
  const chuyen = (who: string, body: object, opts: { key?: string } = {}) =>
    w.call(who, 'POST', '/v1/tasks:transfer', { body, ...opts });

  const nguoi = async (id: string) => {
    const [v] = await w.tdb.db.select().from(congViec).where(eq(congViec.id, id));
    return v!.nguoiThucHien;
  };

  it('quyền và phạm vi', async () => {
    const body = { tu_nguoi_id: w.id.NV1, den_nguoi_id: w.id.NV2 };
    loi(await chuyen('NV1', body), 403);
    loi(await chuyen('TN2', body), 403, 'out_of_scope');
    loi(await chuyen('TN1', { ...body, den_nguoi_id: w.id.NV1 }), 400, 'validation');
    loi(await chuyen('TN1', { ...body, den_nguoi_id: w.id.NV3 }), 403, 'out_of_scope');
  });

  it('chỉ việc chưa đóng; khách và phiếu chỉ đổi khi chọn kèm khách', async () => {
    const mo = ok(await taoViec('NV1', { tieu_de: 'Còn mở', loai_bc: 'X', ky: '2026' }), 201);
    const xong = ok(await taoViec('NV1', { tieu_de: 'Đã xong' }), 201);
    ok(
      await w.call('NV1', 'POST', `/v1/tasks/${xong.id}:move-status`, {
        body: { trang_thai: 'hoan_thanh' },
        version: xong.version,
      }),
    );
    const phieu = async () => {
      const [b] = await w.tdb.db.select().from(baoCao).where(eq(baoCao.id, mo.phieu_bao_cao.id));
      return b!.nguoiLap;
    };
    const khach = async () => {
      const [k] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, w.kh.K1!));
      return k!;
    };

    const r1 = ok(await chuyen('TN1', { tu_nguoi_id: w.id.NV1, den_nguoi_id: w.id.NV2 }));
    expect(r1).toMatchObject({ khach_hang: 0, bao_cao: 0 });
    expect(r1.cong_viec).toBeGreaterThan(0);
    expect(await nguoi(mo.id)).toBe(w.id.NV2);
    expect(await nguoi(xong.id)).toBe(w.id.NV1);
    expect((await khach()).nvPhuTrach).toBe(w.id.NV1);
    expect(await phieu()).toBe(w.id.NV1);

    const key = 'k03-chuyen-giao-000001';
    const body = { tu_nguoi_id: w.id.NV1, den_nguoi_id: w.id.NV2, kem_khach: true };
    const r2 = await chuyen('TN1', body, { key });
    expectSchema('TaskTransferResult', r2, 200);
    expect(r2.body.khach_hang).toBe(1);
    expect(r2.body.bao_cao).toBeGreaterThan(0);
    expect(ok(await chuyen('TN1', body, { key }))).toEqual(r2.body);
    expect(await khach()).toMatchObject({ nvPhuTrach: w.id.NV2, truongNhom: w.id.TN1 });
    expect(await phieu()).toBe(w.id.NV2);
  });
});
