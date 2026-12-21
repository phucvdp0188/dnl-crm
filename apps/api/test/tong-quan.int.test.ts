import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { cong_ngay, ngay_viet_nam } from '@dnl/domain';
import { congNo, duAn, khachHang } from '../src/db/schema/index.js';
import { createCrmWorld, type CrmWorld, type Res } from './support/crm.js';

let w: CrmWorld;
const HOM_NAY = ngay_viet_nam();
const THANG = HOM_NAY.slice(0, 7);

const ok = (r: Res, status = 200) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  return r.body;
};
const loi = (r: Res, status: number, code?: string) => {
  expect(r.status, JSON.stringify(r.body)).toBe(status);
  if (code) expect(r.body.code).toBe(code);
  return r.body;
};

beforeAll(async () => {
  w = await createCrmWorld();
  // Khách của fixture chưa có trạng thái: cho mọi khách đang hợp tác (dữ liệu thật luôn có).
  await w.tdb.db.update(khachHang).set({ trangThai: 'dang_hop_tac' });
}, 120_000);
afterAll(async () => {
  await w.close();
});

const viec = (who: string, kh: string, han: string | null, nguoi?: string) =>
  w.call(who, 'POST', '/v1/tasks', {
    body: {
      tieu_de: `Việc ${han ?? 'không hạn'}`,
      khach_hang_id: kh,
      ...(han ? { han_xu_ly: han } : {}),
      ...(nguoi ? { nguoi_thuc_hien: nguoi } : {}),
    },
  });
const tongQuan = (who: string, query = '') => w.call(who, 'GET', `/v1/overview${query}`);
const soDong = async (
  who: string,
  the: { duong_dan: string | null; query: Record<string, string> | null },
) => {
  const qs = new URLSearchParams({ ...(the.query ?? {}), limit: '200' }).toString();
  const r = ok(await w.call(who, 'GET', `${the.duong_dan}?${qs}`));
  return (r.rows as unknown[]).length;
};

describe('quyền và phạm vi', () => {
  it('khách và nhà cung cấp không dùng được Tổng quan, tìm kiếm; chưa đăng nhập 401', async () => {
    loi(await tongQuan('KHA'), 403);
    loi(await tongQuan('NCC'), 403);
    loi(await w.call('KHA', 'GET', '/v1/search?q=khach'), 403);
    loi(await w.call(null, 'GET', '/v1/overview'), 401);
  });

  it('thẻ việc: hôm nay, 7 ngày, quá hạn, hạn trống; theo giờ Việt Nam; số thẻ = số dòng danh sách', async () => {
    ok(await viec('NV1', w.kh.K1!, cong_ngay(HOM_NAY, -3)), 201);
    ok(await viec('NV1', w.kh.K1!, cong_ngay(HOM_NAY, -1)), 201);
    ok(await viec('NV1', w.kh.K1!, HOM_NAY), 201);
    ok(await viec('NV1', w.kh.K1!, cong_ngay(HOM_NAY, 1)), 201);
    ok(await viec('NV1', w.kh.K1!, cong_ngay(HOM_NAY, 7)), 201);
    ok(await viec('NV1', w.kh.K1!, cong_ngay(HOM_NAY, 8)), 201);
    ok(await viec('NV1', w.kh.K1!, null), 201); // hạn trống: không thẻ nào đếm
    // việc của NV2 ở khách K2: NV1 không thấy
    ok(await viec('TN1', w.kh.K2!, cong_ngay(HOM_NAY, -5), w.id.NV2), 201);

    const t = ok(await tongQuan('NV1')).the;
    expect(t.viec_qua_han.so).toBe(2);
    expect(t.viec_hom_nay.so).toBe(1);
    expect(t.viec_7_ngay.so).toBe(2); // +1 và +7; +8 ngoài
    for (const k of ['viec_qua_han', 'viec_hom_nay', 'viec_7_ngay']) {
      expect(t[k].khop_danh_sach, k).toBe(true);
      expect(await soDong('NV1', t[k]), k).toBe(t[k].so);
    }
    const ct = ok(await tongQuan('NV1')).viec_gap as Array<{ qua_han: boolean }>;
    expect(ct).toHaveLength(5); // −3, −1, 0, +1, +7
    expect(ct[0]!.qua_han).toBe(true);
  });

  it('quản lý chọn nhân viên trong cây; ngoài cây 403; nhân viên bỏ qua nv', async () => {
    const nv2 = ok(await tongQuan('TN1', `?nv=${w.id.NV2}`));
    expect(nv2.loc.nv).toBe(w.id.NV2);
    expect(nv2.the.viec_qua_han.so).toBe(1);
    expect(await soDong('TN1', nv2.the.viec_qua_han)).toBe(1);
    expect(nv2.the.viec_qua_han.query.nguoi_thuc_hien).toBe(w.id.NV2);

    loi(await tongQuan('TN1', `?nv=${w.id.NV3}`), 403, 'out_of_scope');
    ok(await tongQuan('QL', `?nv=${w.id.NV3}`));
    const tuNv1 = ok(await tongQuan('NV1', `?nv=${w.id.NV2}`));
    expect(tuNv1.loc.nv).toBe(w.id.NV1);
    expect(tuNv1.the.viec_qua_han.so).toBe(2);
    // TN1 không chọn: cả cây (NV1 + NV2)
    expect(ok(await tongQuan('TN1')).the.viec_qua_han.so).toBe(3);
    expect(ok(await tongQuan('TN2')).the.viec_qua_han.so).toBe(0);
    const theoNv = ok(await tongQuan('TN1')).theo_nhan_vien as Array<{
      nguoi_dung_id: string;
      mo: number;
    }>;
    expect(theoNv.find((x) => x.nguoi_dung_id === w.id.NV2)?.mo).toBe(1);
    expect(ok(await tongQuan('NV1')).theo_nhan_vien).toEqual([]);
  });

  it('bộ lọc trạng thái khách: mặc định bỏ khách tạm dừng; khach_tt=tam_dung và tat_ca thêm vào', async () => {
    await w.tdb.db
      .update(khachHang)
      .set({ trangThai: 'tam_dung' })
      .where(eq(khachHang.id, w.kh.K1!));
    const mac = ok(await tongQuan('NV1')).the;
    expect(mac.viec_qua_han.so).toBe(0);
    expect(await soDong('NV1', mac.viec_qua_han)).toBe(0);
    const tam = ok(await tongQuan('NV1', '?khach_tt=tam_dung')).the;
    expect(tam.viec_qua_han.so).toBe(2);
    expect(await soDong('NV1', tam.viec_qua_han)).toBe(2);
    expect(ok(await tongQuan('NV1', '?khach_tt=tat_ca')).the.viec_qua_han.so).toBe(2);
    await w.tdb.db
      .update(khachHang)
      .set({ trangThai: 'dang_hop_tac' })
      .where(eq(khachHang.id, w.kh.K1!));
  });

  it('mảng Pháp lý không có nợ thuế, nợ bảo hiểm, chứng từ', async () => {
    const pl = ok(await tongQuan('PL'));
    expect(pl.the.no_thue).toBeUndefined();
    expect(pl.the.no_bao_hiem).toBeUndefined();
    expect(pl.the.chung_tu_thieu).toBeUndefined();
    const ql = ok(await tongQuan('QL'));
    expect(ql.the.no_thue).toBeDefined();
    expect(ok(await tongQuan('QL', '?mang=phap_ly')).the.no_thue).toBeUndefined();
  });
});

describe('kết quả theo kỳ', () => {
  it('kỳ trước bằng 0 thì không có phần trăm; số liệu chuẩn, không NaN', async () => {
    const r = ok(await tongQuan('QL', '?ky=m0'));
    const kq = r.ket_qua;
    expect(kq.tu).toBe(`${THANG}-01`);
    expect(kq.truoc.tien_thu).toBe(0);
    for (const v of Object.values(kq.so_voi_ky_truoc))
      expect(v === null || Number.isFinite(v)).toBe(true);
    expect(kq.so_voi_ky_truoc.tien_thu).toBeNull();
  });

  it('doanh thu phí định kỳ chia đều theo tháng của kỳ công nợ, chưa VAT, bỏ nợ cũ', async () => {
    const [nam, thang] = [Number(THANG.slice(0, 4)), Number(THANG.slice(5, 7))];
    const quy = `${nam}-Q${Math.ceil(thang / 3)}`;
    const dauQuy = `${nam}-${String((Math.ceil(thang / 3) - 1) * 3 + 1).padStart(2, '0')}-01`;
    const them = (code: string, ky: string, ngayDau: string, so: number, nguon = 'nhap_tay') =>
      w.tdb.db.insert(congNo).values({
        code,
        khachHangId: w.kh.K1!,
        nguon,
        ky,
        loaiKy: ky.includes('Q') ? 'quy' : 'thang',
        ngayDauKy: ngayDau,
        soTien: String(so),
        tienVat: String(so / 10),
        tongTien: String(so + so / 10),
        trangThai: 'chua_thu',
        hanTt: cong_ngay(HOM_NAY, -2),
      });
    await them('CNT0001', quy, dauQuy, 3_000_000);
    await them('CNT0002', THANG, `${THANG}-01`, 500_000, 'no_cu');
    const r = ok(await tongQuan('QL', '?ky=m0'));
    expect(r.ket_qua.doanh_thu).toBe(1_000_000); // 1/3 quý; VAT và nợ cũ không tính
    const q = ok(await tongQuan('QL', '?ky=q0'));
    expect(q.ket_qua.doanh_thu).toBe(3_000_000);
    const cn = r.the;
    expect(cn.cong_no_con_lai.so_dong).toBe(2);
    expect(cn.cong_no_con_lai.so).toBe(3_300_000 + 550_000);
    expect(cn.cong_no_qua_han.so_dong).toBe(2);
    for (const k of ['cong_no_con_lai', 'cong_no_qua_han']) {
      expect(cn[k].khop_danh_sach).toBe(true);
      expect(await soDong('QL', cn[k]), k).toBe(cn[k].so_dong);
    }
    // nhân viên NV3 không thấy nợ của K1
    expect(ok(await tongQuan('NV3')).the.cong_no_con_lai.so).toBe(0);
  });
});

describe('đề xuất hoàn thành dịch vụ', () => {
  it('chỉ KH_SUA; danh sách, duyệt hàng loạt, duyệt lại, ngoài phạm vi', async () => {
    await w.tdb.db.insert(duAn).values({
      code: 'DA9001',
      khachHangId: w.kh.K2!,
      tenDa: 'Thành lập DN',
      loaiDa: 'Thành lập doanh nghiệp',
      trangThai: 'hoan_thanh',
      ngayKetThuc: cong_ngay(HOM_NAY, -45),
    });
    await w.tdb.db.insert(duAn).values({
      code: 'DA9002',
      khachHangId: w.kh.K3!,
      tenDa: 'Mới xong',
      loaiDa: 'Thành lập doanh nghiệp',
      trangThai: 'hoan_thanh',
      ngayKetThuc: cong_ngay(HOM_NAY, -5),
    });
    loi(await w.call('NV1', 'GET', '/v1/overview/service-completion-proposals'), 403);
    const ds = ok(await w.call('QL', 'GET', '/v1/overview/service-completion-proposals'));
    expect(ds.so_ngay).toBe(30);
    expect(ds.rows.map((r: { ma_khach_hang: string }) => r.ma_khach_hang)).toEqual(['KH9002']);
    expect(ds.rows[0].loai).toBe('giay_phep');
    expect(ok(await tongQuan('QL')).khach_quan_ly.de_xuat_hoan_thanh).toBe(1);
    expect(ok(await tongQuan('NV1')).khach_quan_ly.de_xuat_hoan_thanh).toBeNull();

    const apply = (who: string, ids: string[]) =>
      w.call(who, 'POST', '/v1/overview/service-completion-proposals:apply', {
        body: { khach_hang_ids: ids },
      });
    // TN2 không thấy K2 (khách của NV2): không đổi
    const ngoai = ok(await apply('TN2', [w.kh.K2!]));
    expect(ngoai.da_duyet).toEqual([]);
    expect(ngoai.bo_qua).toHaveLength(1);
    // K3 chưa đủ ngày
    expect(ok(await apply('QL', [w.kh.K3!])).bo_qua).toHaveLength(1);

    const r = ok(await apply('TN1', [w.kh.K2!, w.kh.K1!]));
    expect(r.da_duyet).toEqual([w.kh.K2]);
    expect(r.bo_qua.map((x: { khach_hang_id: string }) => x.khach_hang_id)).toEqual([w.kh.K1]);
    const [k2] = await w.tdb.db.select().from(khachHang).where(eq(khachHang.id, w.kh.K2!));
    expect(k2!.trangThai).toBe('hoan_thanh_dich_vu');
    expect(k2!.ngayDoiTt).toBe(HOM_NAY);
    // duyệt lại: không còn trong danh sách
    expect(ok(await apply('QL', [w.kh.K2!])).da_duyet).toEqual([]);
    expect(ok(await w.call('QL', 'GET', '/v1/overview/service-completion-proposals')).rows).toEqual(
      [],
    );
    loi(await apply('NV1', [w.kh.K1!]), 403);
    loi(
      await w.call('QL', 'POST', '/v1/overview/service-completion-proposals:apply', {
        body: { khach_hang_ids: [] },
      }),
      400,
    );
  });

  it('khối khách quản lý: đếm theo nhóm, theo nhân viên, chưa phân công', async () => {
    const r = ok(await tongQuan('QL')).khach_quan_ly;
    expect(r.tong).toBe(3);
    expect(r.hoan_thanh).toBe(1); // K2 vừa chuyển
    expect(r.dang_hop_tac).toBe(2);
    const nv2 = r.theo_nv.find((x: { nguoi_dung_id: string }) => x.nguoi_dung_id === w.id.NV2);
    expect(nv2.hoan_thanh).toBe(1);
    const chon = ok(await tongQuan('QL', `?nv=${w.id.NV1}`)).khach_quan_ly;
    expect(chon.tong).toBe(1);
    expect(chon.theo_nv.find((x: { chon: boolean }) => x.chon).nguoi_dung_id).toBe(w.id.NV1);
    expect(ok(await tongQuan('NV1')).khach_quan_ly.theo_nv).toEqual([]);
  });
});

describe('tìm toàn hệ thống', () => {
  it('bỏ dấu, mọi từ phải khớp, dưới 2 ký tự rỗng', async () => {
    const nhomKhach = (b: { nhom: Array<{ ma: string; muc: Array<{ code: string }> }> }) =>
      b.nhom
        .find((x) => x.ma === 'khach_hang')
        ?.muc.map((m) => m.code)
        .sort() ?? [];
    expect(nhomKhach(ok(await w.call('QL', 'GET', '/v1/search?q=khach%20thu')))).toEqual([
      'KH9001',
      'KH9002',
      'KH9003',
    ]);
    expect(
      nhomKhach(ok(await w.call('QL', 'GET', `/v1/search?q=${encodeURIComponent('Khách THỬ')}`))),
    ).toHaveLength(3);
    expect(nhomKhach(ok(await w.call('QL', 'GET', '/v1/search?q=khach%20xyz')))).toEqual([]);
    expect(ok(await w.call('QL', 'GET', '/v1/search?q=k')).nhom).toEqual([]);
  });

  it('chỉ thấy bản ghi trong phạm vi: NV1 không thấy khách, việc của NV2', async () => {
    const nv1 = ok(await w.call('NV1', 'GET', '/v1/search?q=kh900'));
    const khach = nv1.nhom.find((x: { ma: string }) => x.ma === 'khach_hang');
    expect(khach.muc.map((m: { code: string }) => m.code)).toEqual(['KH9001']);
    const nv3 = ok(await w.call('NV3', 'GET', '/v1/search?q=kh9001'));
    expect(nv3.nhom.find((x: { ma: string }) => x.ma === 'khach_hang')).toBeUndefined();
    // việc: NV3 không thấy việc của K1
    const viecNv3 = ok(await w.call('NV3', 'GET', `/v1/search?q=${encodeURIComponent('Việc')}`));
    expect(viecNv3.nhom.find((x: { ma: string }) => x.ma === 'cong_viec')).toBeUndefined();
    const viecQl = ok(
      await w.call('QL', 'GET', `/v1/search?q=${encodeURIComponent('Viec')}&toi_da=3`),
    );
    const cv = viecQl.nhom.find((x: { ma: string }) => x.ma === 'cong_viec');
    expect(cv.muc).toHaveLength(3);
    expect(cv.con_nua).toBe(true);
  });
});
