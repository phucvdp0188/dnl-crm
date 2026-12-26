import { cong_ngay, ngay_viet_nam } from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { coHoi, congViec, hopDong, thongBao } from '../src/db/schema/index.js';
import { chayHangNgay } from '../src/jobs/daily.js';
import { napDanhMuc, taoHopDong } from './support/ban-hang.js';
import { createCrmWorld, type CrmWorld } from './support/crm.js';

let w: CrmWorld;

beforeAll(async () => {
  w = await createCrmWorld();
  await napDanhMuc(w);
});
afterAll(async () => {
  await w.close();
});

const homNay = ngay_viet_nam();

async function taoDuAn(who: string, body: Record<string, unknown> = {}) {
  const r = await w.call(who, 'POST', '/v1/projects', {
    body: {
      khach_hang_id: w.kh.K1,
      loai_da: 'Thành lập doanh nghiệp',
      thanh_vien: [w.id.NV2],
      ...body,
    },
  });
  expect(r.status, JSON.stringify(r.body)).toBe(201);
  return r.body;
}

const viecCua = async (duAnId: string) => {
  const r = await w.call('TN1', 'GET', `/v1/tasks?du_an_id=${duAnId}&mo=false`);
  const ds = r.body.rows as { id: string; tieu_de: string }[];
  return ds.sort((a, b) => a.tieu_de.localeCompare(b.tieu_de));
};

const xemViec = async (who: string, id: string) =>
  (await w.call(who, 'GET', `/v1/tasks/${id}`)).body;

describe('dự án và công việc', () => {
  it('quyền: nhân viên không mở dự án; khách ngoài phạm vi bị từ chối', async () => {
    const body = { khach_hang_id: w.kh.K1, loai_da: 'x' };
    expect((await w.call('NV1', 'POST', '/v1/projects', { body })).status).toBe(403);
    const ngoai = await w.call('TN1', 'POST', '/v1/projects', {
      body: { ...body, khach_hang_id: w.kh.K3 },
    });
    expect(ngoai.body.code).toBe('out_of_scope');
    const thieuLyDo = await w.call('TN1', 'POST', '/v1/projects', {
      body: { ...body, gia_tri: 100 },
    });
    expect(thieuLyDo.body.code).toBe('validation');
    expect((await w.call('KHA', 'GET', '/v1/tasks')).status).toBe(403);
  });

  it('lọc hạn hôm nay và 7 ngày tới: chỉ việc chưa đóng, tính cả hai đầu', async () => {
    const tao = async (ten: string, lech: number) => {
      const r = await w.call('TN1', 'POST', '/v1/tasks', {
        body: {
          tieu_de: `Lọc hạn ${ten}`,
          khach_hang_id: w.kh.K1,
          han_xu_ly: cong_ngay(homNay, lech),
        },
      });
      expect(r.status, JSON.stringify(r.body)).toBe(201);
      return r.body;
    };
    await tao('hôm qua', -1);
    await tao('hôm nay', 0);
    await tao('ngày thứ 7', 7);
    await tao('ngày thứ 8', 8);
    const xong = await tao('đã xong', 0);
    const dong = await w.call('TN1', 'POST', `/v1/tasks/${xong.id}:move-status`, {
      body: { trang_thai: 'hoan_thanh' },
      version: xong.version,
    });
    expect(dong.status, JSON.stringify(dong.body)).toBe(200);

    const loc = async (qs: string) => {
      const r = await w.call('TN1', 'GET', `/v1/tasks?q=${encodeURIComponent('Lọc hạn')}&${qs}`);
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      return (r.body.rows as { tieu_de: string }[])
        .map((v) => v.tieu_de.replace('Lọc hạn ', ''))
        .sort((a, b) => a.localeCompare(b, 'vi'));
    };
    expect(await loc('han=hom_nay')).toEqual(['hôm nay']);
    expect(await loc('han=7_ngay')).toEqual(['hôm nay', 'ngày thứ 7']);
    // Việc đã đóng không lọt vào kể cả khi xin cả việc đóng.
    expect(await loc('han=hom_nay&mo=false')).toEqual(['hôm nay']);
    expect((await w.call('TN1', 'GET', '/v1/tasks?han=tuan_nay')).status).toBe(400);
  });

  it('sinh việc theo mẫu, bước chờ bị khóa, hoàn thành bước trước thì mở bước sau', async () => {
    const da = await taoDuAn('TN1', { ck_so: 5 });
    expect(da).toMatchObject({ trang_thai: 'dang_thuc_hien', so_viec: 2, tien_do: 0 });
    expect(da.han_hoan_thanh).toBe(da.han_cam_ket);
    const [b1, b2] = await viecCua(da.id);
    let v1 = await xemViec('TN1', b1!.id);
    const v2 = await xemViec('TN1', b2!.id);
    expect(v1).toMatchObject({ nguoi_thuc_hien: w.id.TN1, bi_khoa: false });
    expect(v1.checklist.map((c: { noi_dung: string }) => c.noi_dung)).toEqual([
      'Thu thông tin',
      'Soạn hồ sơ',
    ]);
    expect(v2).toMatchObject({ nguoi_thuc_hien: w.id.NV2, bi_khoa: true });
    expect(v2.buoc_truoc[0].id).toBe(b1!.id);

    const chan = await w.call('NV2', 'POST', `/v1/tasks/${b2!.id}:move-status`, {
      body: { trang_thai: 'dang_lam' },
      version: v2.version,
    });
    expect(chan.body.code).toBe('cho_buoc_truoc');

    const chuaXong = await w.call('TN1', 'POST', `/v1/tasks/${b1!.id}:move-status`, {
      body: { trang_thai: 'hoan_thanh' },
      version: v1.version,
    });
    expect(chuaXong.body.code).toBe('checklist_chua_xong');

    for (const muc of v1.checklist) {
      const r = await w.call('TN1', 'POST', `/v1/tasks/${b1!.id}/checklist/${muc.id}:check`, {
        body: { xong: true },
      });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      v1 = r.body;
    }
    expect(v1).toMatchObject({ trang_thai: 'dang_lam', tien_do: 100 });

    const daXong = await w.call('TN1', 'POST', `/v1/projects/${da.id}:move-status`, {
      body: { trang_thai: 'hoan_thanh' },
      version: da.version,
    });
    expect(daXong.body.code).toBe('con_viec_mo');

    const xong = await w.call('TN1', 'POST', `/v1/tasks/${b1!.id}:move-status`, {
      body: { trang_thai: 'hoan_thanh' },
      version: v1.version,
    });
    expect(xong.body).toMatchObject({ trang_thai: 'hoan_thanh', ngay_hoan_thanh: homNay });
    const sau = await xemViec('NV2', b2!.id);
    expect(sau).toMatchObject({ bi_khoa: false, bat_dau: homNay });
    const tb = await w.call('NV2', 'GET', '/v1/notifications?chua_doc=true');
    expect(tb.body.rows.map((t: { loai: string }) => t.loai)).toContain('buoc');

    const nua = await w.call('TN1', 'POST', `/v1/projects/${da.id}:generate-tasks`, {
      version: da.version,
    });
    expect(nua.body.code).toBe('da_sinh_viec');

    const ep = await w.call('TN1', 'POST', `/v1/projects/${da.id}:move-status`, {
      body: { trang_thai: 'hoan_thanh', bo_qua_viec_mo: true },
      version: da.version,
    });
    expect(ep.body).toMatchObject({ trang_thai: 'hoan_thanh', ngay_ket_thuc: homNay });
  });

  it('thành viên không phải quản lý chỉ sửa được kết luận', async () => {
    const da = await taoDuAn('TN1', { sinh_viec: false });
    expect(da.trang_thai).toBe('moi');
    expect((await w.call('NV2', 'GET', `/v1/projects/${da.id}`)).body.duoc_sua).toBe(false);
    expect((await w.call('NV3', 'GET', `/v1/projects/${da.id}`)).status).toBe(404);
    const ten = await w.call('NV2', 'PATCH', `/v1/projects/${da.id}`, {
      body: { ten_da: 'Đổi tên' },
      version: 1,
    });
    expect(ten.status).toBe(403);
    const kl = await w.call('NV2', 'PATCH', `/v1/projects/${da.id}`, {
      body: { ket_luan: 'Đã nộp hồ sơ' },
      version: 1,
    });
    expect(kl.body).toMatchObject({ ket_luan: 'Đã nộp hồ sơ', version: 2 });
    const sinh = await w.call('TN1', 'POST', `/v1/projects/${da.id}:generate-tasks`, {
      version: 2,
    });
    expect(sinh.body).toMatchObject({ so_viec: 2, trang_thai: 'dang_thuc_hien' });
  });

  it('giao việc và đổi hạn cần CV_GIAO, trong nhóm', async () => {
    const tu = await w.call('NV1', 'POST', '/v1/tasks', {
      body: { tieu_de: 'Gọi khách', khach_hang_id: w.kh.K1, checklist: ['a'] },
    });
    expect(tu.status, JSON.stringify(tu.body)).toBe(201);
    const url = `/v1/tasks/${tu.body.id}`;
    const han = await w.call('NV1', 'PATCH', url, {
      body: { han_xu_ly: '2027-01-15' },
      version: 1,
    });
    expect(han.status).toBe(403);
    const ghiChu = await w.call('NV1', 'PATCH', url, {
      body: { ghi_chu: 'đã gọi', checklist: ['a', 'b'] },
      version: 1,
    });
    expect(ghiChu.body.checklist).toHaveLength(2);
    const ngoaiNhom = await w.call('TN1', 'PATCH', url, {
      body: { nguoi_thuc_hien: w.id.NV3 },
      version: 2,
    });
    expect(ngoaiNhom.body.code).toBe('out_of_scope');
    const giao = await w.call('TN1', 'PATCH', url, {
      body: { nguoi_thuc_hien: w.id.NV2, han_xu_ly: '2027-01-15' },
      version: 2,
    });
    expect(giao.body).toMatchObject({ nguoi_thuc_hien: w.id.NV2, han_xu_ly: '2027-01-15' });
    const nv1 = await w.call('NV1', 'POST', '/v1/tasks', {
      body: { tieu_de: 'x', khach_hang_id: w.kh.K1, nguoi_thuc_hien: w.id.NV2 },
    });
    expect(nv1.status).toBe(403);
    expect((await w.call('NV3', 'GET', url)).status).toBe(404);
  });

  it('mảng: Pháp lý không thấy việc Thuế của người khác', async () => {
    await w.tdb.db.insert(congViec).values([
      { code: 'CV900001', khachHangId: w.kh.K3, tieuDe: 'Nộp tờ khai thuế', luuTru: false },
      { code: 'CV900002', khachHangId: w.kh.K3, tieuDe: 'Xin giấy phép', luuTru: false },
    ]);
    // PL quản lý bởi TN2; K3 do NV3 phụ trách nên PL chỉ thấy khi được giao.
    await w.tdb.db
      .update(congViec)
      .set({ nguoiPhoiHop: [w.id.PL!] })
      .where(eq(congViec.code, 'CV900002'));
    const r = await w.call('PL', 'GET', '/v1/tasks');
    const ma = r.body.rows.map((v: { code: string }) => v.code);
    expect(ma).toContain('CV900002');
    expect(ma).not.toContain('CV900001');
  });

  it('gắn dự án vào cơ hội: cơ hội Thắng', async () => {
    const ch = await w.call('NV1', 'POST', '/v1/leads', { body: { khach_hang_id: w.kh.K1 } });
    const da = await taoDuAn('TN1', { sinh_viec: false });
    const khac = await w.call('NV3', 'POST', '/v1/leads', { body: { khach_hang_id: w.kh.K3 } });
    const ngoai = await w.call('NV3', 'POST', `/v1/leads/${khac.body.id}:link`, {
      body: { du_an_id: da.id },
    });
    expect(ngoai.body.code).toBe('out_of_scope');
    const gan = await w.call('NV1', 'POST', `/v1/leads/${ch.body.id}:link`, {
      body: { du_an_id: da.id },
    });
    expect(gan.body).toMatchObject({ giai_doan: 'thang', du_an_id: da.id });
  });
});

describe('thông báo', () => {
  it('chỉ thấy và đánh dấu của mình', async () => {
    const ds = await w.call('NV2', 'GET', '/v1/notifications');
    expect(ds.body.rows.length).toBeGreaterThan(0);
    const id = ds.body.rows[0].id;
    expect((await w.call('NV1', 'POST', `/v1/notifications/${id}:read`)).status).toBe(404);
    expect((await w.call('NV2', 'POST', `/v1/notifications/${id}:read`)).body.so_luong).toBe(1);
    const het = await w.call('NV2', 'POST', '/v1/notifications:read-all');
    expect(het.status).toBe(200);
    expect((await w.call('NV2', 'GET', '/v1/notifications')).body.chua_doc).toBe(0);
  });
});

describe('hợp đồng', () => {
  it('xem theo phạm vi, kích hoạt có điều kiện, thanh lý', async () => {
    const id = await taoHopDong(w, 'HDG-T1', w.kh.K1!, {
      loaiHd: 'dich_vu_ke_toan',
      giaTri: '1000000',
    });
    const url = `/v1/contracts/${id}`;
    expect((await w.call('NV2', 'GET', url)).status).toBe(404);
    expect((await w.call('PL', 'GET', url)).status).toBe(404);
    expect((await w.call('KHA', 'GET', url)).status).toBe(403);

    const thieu = await w.call('NV1', 'POST', `${url}:activate`, { version: 1 });
    expect(thieu.body.code).toBe('hop_dong_chua_du');
    expect(thieu.body.detail).toContain('chưa có số hợp đồng');

    const sua = await w.call('NV1', 'PATCH', url, {
      body: {
        so_hd: '001/2026/HĐDV-DNL',
        ngay_ky: homNay,
        tu_ngay: homNay,
        den_ngay: '2099-01-01',
      },
      version: 1,
    });
    expect(sua.status, JSON.stringify(sua.body)).toBe(200);
    const trung = await taoHopDong(w, 'HDG-T2', w.kh.K1!, { soHd: '001/2026/HĐDV-DNL' });
    const bi = await w.call('NV1', 'POST', `${url}:activate`, { version: 2 });
    expect(bi.body.detail).toContain('trùng');
    await w.tdb.db.delete(hopDong).where(eq(hopDong.id, trung));

    const kich = await w.call('NV1', 'POST', `${url}:activate`, { version: 2 });
    expect(kich.body.trang_thai).toBe('hieu_luc');
    const khoa = await w.call('NV1', 'PATCH', url, { body: { gia_tri: 5 }, version: 3 });
    expect(khoa.body.code).toBe('hop_dong_khong_sua');
    const tl = await w.call('NV1', 'POST', `${url}:liquidate`, {
      body: { ly_do: 'Hết nhu cầu' },
      version: 3,
    });
    expect(tl.body).toMatchObject({ trang_thai: 'thanh_ly', ngay_thanh_ly: homNay });
    const ds = await w.call('NV1', 'GET', '/v1/contracts?trang_thai=thanh_ly');
    expect(ds.body.rows).toHaveLength(1);
  });
});

describe('job hằng ngày', () => {
  it('đổi trạng thái theo hạn, nhắc hẹn một lần mỗi ngày', async () => {
    const hd = await taoHopDong(w, 'HDG-T10', w.kh.K1!, {
      trangThai: 'hieu_luc',
      denNgay: homNay,
    });
    await w.tdb.db.insert(coHoi).values({
      code: 'CH90001',
      tenCh: 'Hẹn hôm nay',
      giaiDoan: 'tu_van',
      ngayHenTiep: homNay,
      nguoiPhuTrach: w.id.NV3,
    });
    const lan1 = await chayHangNgay(w.tdb.db);
    expect(lan1).toMatchObject({ hop_dong_doi_trang_thai: 1, thong_bao_hen: 1 });
    const lan2 = await chayHangNgay(w.tdb.db);
    expect(lan2).toEqual({
      bao_gia_het_hieu_luc: 0,
      canh_bao_sao_luu: 0,
      canh_bao_sao_luu_loi: false,
      hop_dong_doi_trang_thai: 0,
      thong_bao_hen: 0,
      push_token_het_han: 0,
      push_dong_qua_han: 0,
      lap_cong_no_bat: false,
      cong_no_da_lap: 0,
      nhac_no_bat: false,
      nhac_no_da_xep: 0,
      nhac_no_loi: false,
      email_cv_bat: false,
      email_cv_da_xep: 0,
      email_cv_loi: false,
      khao_sat_bat: false,
      khao_sat_da_gui: 0,
      khao_sat_loi: false,
      tin_di_da_dong: 0,
      tin_di_da_xoa_noi_dung: 0,
      tin_di_loi: false,
      zalo_token_bat: false,
      zalo_token_da_lam_moi: false,
      zalo_token_loi: null,
      zalo_giu_ket_noi: 0,
      zalo_giu_ket_noi_loi: false,
      zalo_noi_dung_da_xoa: 0,
      rui_ro_bat: false,
      rui_ro_da_xu_ly: 0,
      rui_ro_loi: false,
      lap_cong_no_loi: false,
      sinh_viec_bat: false,
      viec_da_sinh: 0,
      chung_tu_da_sinh: 0,
      sinh_viec_loi: false,
      nhac_bao_cao_bat: false,
      nhac_bao_cao_da_tao: 0,
      nhac_bao_cao_loi: false,
      nhac_gia_han_bat: false,
      nhac_gia_han_viec: 0,
      nhac_gia_han_thong_bao: 0,
      nhac_gia_han_loi: false,
      nhac_hddt_bat: false,
      nhac_hddt_viec: 0,
      nhac_hddt_thong_bao: 0,
      nhac_hddt_loi: false,
      nhac_bao_cao_nv_bat: false,
      nhac_bao_cao_nv_thong_bao: 0,
      nhac_bao_cao_nv_loi: false,
    });
    const [row] = await w.tdb.db.select().from(hopDong).where(eq(hopDong.id, hd));
    expect(row!.trangThai).toBe('sap_het_han');
    const tb = await w.tdb.db.select().from(thongBao).where(eq(thongBao.userId, w.id.NV3!));
    expect(tb.filter((t) => t.loai === 'ch')).toHaveLength(1);
  });
});
