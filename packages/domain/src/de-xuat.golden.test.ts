/**
 * Golden K22: so hệ mới với kết quả do **mã cũ** sinh ra (`tools/legacy/golden-de-xuat/sinh.mjs`, chạy
 * `Workflow.js` nguyên văn trong `node:vm`). Test chỉ đọc file JSONL nên chạy được ở CI.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- dữ liệu vector giữ hình dạng của hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  LOAI_DE_XUAT_MAC_DINH,
  chuan_bieu_mau,
  co_thu_lai,
  dien_giai_chi_ho,
  duoc_rut,
  dung_cap_duyet,
  han_thu_chi_ho,
  kiem_chi_ho,
  nguoi_dang_cho,
  tieu_de_de_xuat,
  xu_ly_duyet,
  type BuocDuyet,
  type CapDuyet,
  type CheDoDuyet,
  type NguoiDanhBa,
  type ThaoTacDuyet,
  type TrangThaiDeXuat,
} from './de-xuat.js';
import { ma_enum } from './enum-nghiep-vu.js';
import type { MaVaiTro } from './phan-quyen.js';

const vectors: any[] = readFileSync(
  new URL('../../../docs/input/golden/de-xuat/vector.jsonl', import.meta.url),
  'utf8',
)
  .trim()
  .split('\n')
  .slice(1)
  .map((l) => JSON.parse(l));
const theo = (ham: string) => vectors.filter((v) => v.ham === ham);

const VAI: Record<string, MaVaiTro> = {
  Admin: 'AD',
  'Quản lý': 'QL',
  'Trưởng nhóm': 'TN',
  'Nhân viên': 'NV',
};
const danhBa = (d: any): NguoiDanhBa[] =>
  d.NguoiDung.filter((u: any) => VAI[u.VaiTro]).map((u: any) => ({
    id: u.MaND,
    vai_tro: VAI[u.VaiTro]!,
    quyen: new Set<string>(u.Quyen),
    quan_ly_truc_tiep: u.QuanLyTrucTiep || null,
    hoat_dong: u.TrangThai !== 'Khóa',
  }));
const luongMoi = (luong: { ten?: string; ai: string }[]): CapDuyet[] =>
  luong.map((c) => ({
    ten: c.ten ?? '',
    ai: c.ai.replace('ROLE:Quản lý', 'ROLE:QL').replace('ROLE:Admin', 'ROLE:AD'),
  }));
const KQ: Record<string, string> = {
  '': '',
  Duyệt: 'duyet',
  'Từ chối': 'tu_choi',
  'Trả về': 'tra_ve',
  'Bỏ qua': 'bo_qua',
};
const loaiMoi = (ma: string) => LOAI_DE_XUAT_MAC_DINH.find((l) => l.code === ma)!;

/**
 * Khác hệ cũ (chủ dự án chốt 2026-12-25, "Chuyển cho Admin"): `QL1` là Quản lý duy nhất tự gửi thì
 * thêm cấp cho Admin `AD1`, hệ cũ tự duyệt. Liệt kê đúng từng ca; ca khác vẫn phải khớp mã cũ.
 */
const CAP_CHUYEN_ADMIN = [
  'cap-hai_cap-QL1',
  'cap-qltt-QL1',
  'cap-cap_tren-QL1',
  'cap-khong_ai-QL1',
];
const LUONG_CHUYEN_ADMIN = 'khong-nguoi-duyet';

describe('golden đề xuất: định nghĩa loại', () => {
  it.each(theo('dx_mauMacDinh_'))('$id', (v) => {
    for (const cu of v.ket_qua) {
      const moi = loaiMoi(cu.MaLoai);
      expect(moi.ten_loai).toBe(cu.TenLoai);
      expect(moi.truong).toEqual(JSON.parse(cu.Truong));
      expect(moi.luong_duyet).toEqual(luongMoi(JSON.parse(cu.LuongDuyet)));
      expect(moi.che_do).toBe(ma_enum('CHE_DO_DX', cu.CheDo));
      expect(moi.nhom).toBe(ma_enum('NHOM_DX', cu.Nhom));
      expect([moi.chi_ho, moi.can_chi, moi.thu_tu]).toEqual([
        cu.ChiHo === 'Có',
        cu.CanChi === 'Có',
        cu.ThuTu,
      ]);
    }
    expect(LOAI_DE_XUAT_MAC_DINH).toHaveLength(v.ket_qua.length + 1);
  });
});

describe('golden đề xuất: cấp duyệt', () => {
  it.each(theo('dx_buildSteps_'))('$id', (v) => {
    const ra = dung_cap_duyet(luongMoi(v.args.luong), v.args.req, danhBa(v.du_lieu));
    expect(ra.map((s) => ({ ten: s.ten, nguoi: s.nguoi, kq: s.kq, gc: s.gc }))).toEqual([
      ...v.ket_qua.map((s: any) => ({
        ten: s.ten,
        nguoi: s.nguoi,
        kq: KQ[s.kq],
        gc: s.gc ?? '',
      })),
      ...(CAP_CHUYEN_ADMIN.includes(v.id)
        ? [{ ten: 'Ban giám đốc / Quản lý', nguoi: ['AD1'], kq: '', gc: '' }]
        : []),
    ]);
  });
});

describe('golden đề xuất: biểu mẫu và tiêu đề', () => {
  it.each(theo('dx_clean_'))('$id', (v) => {
    const chay = () => chuan_bieu_mau(loaiMoi(v.args.ma).truong, v.args.du_lieu);
    if (v.ket_qua.loi) {
      expect(chay).toThrow(v.ket_qua.loi);
      return;
    }
    const ra = chay();
    expect(ra.du_lieu).toEqual(v.ket_qua.data);
    const cot = v.ket_qua.cols;
    expect([ra.so_tien, ra.ma_kh, ra.tu_ngay, ra.den_ngay]).toEqual([
      cot.SoTien === undefined || cot.SoTien === '' ? null : cot.SoTien,
      cot.MaKH || null,
      cot.TuNgay || null,
      cot.DenNgay || null,
    ]);
  });

  it.each(theo('dx_title_'))('$id', (v) => {
    const l = loaiMoi(v.args.ma);
    const b = chuan_bieu_mau(l.truong, v.args.du_lieu);
    expect(
      tieu_de_de_xuat({
        ten_loai: l.ten_loai,
        so_tien: b.so_tien,
        ten_khach: b.ma_kh ? 'Công ty Mẫu' : null,
        tu_ngay: b.tu_ngay,
        den_ngay: b.den_ngay,
        ho_ten: 'Người NV1',
      }),
    ).toBe(v.ket_qua);
  });
});

/** Chạy lại chuỗi thao tác của một vector bằng các hàm mới, chụp cùng hình dạng. */
function chayLuong(v: any) {
  const { ma, du_lieu, req, thao_tac, o } = v.args;
  const loai = loaiMoi(ma);
  const cheDo: CheDoDuyet = o.CheDo ? (ma_enum('CHE_DO_DX', o.CheDo)! as CheDoDuyet) : loai.che_do;
  const ds = danhBa(v.du_lieu);
  const b = chuan_bieu_mau(loai.truong, du_lieu);
  kiem_chi_ho(loai.chi_ho, b);
  let buoc: BuocDuyet[] = [];
  let tt: TrangThaiDeXuat = 'cho_duyet';
  let cho: string[] = [];
  const no: unknown[] = [];
  const ketThuc = () => {
    if (!co_thu_lai({ chi_ho: loai.chi_ho, ma_kh: b.ma_kh, so_tien: b.so_tien, du_lieu })) return;
    no.push({
      Ky: '2026-12',
      SoTien: b.so_tien,
      HanTT: han_thu_chi_ho('2026-12-25', undefined, new Set()),
      DienGiai: dien_giai_chi_ho('DXMA', b.du_lieu),
    });
  };
  const gui = () => {
    buoc = dung_cap_duyet(loai.luong_duyet, req, ds);
    tt = 'cho_duyet';
    cho = nguoi_dang_cho(tt, cheDo, buoc);
    if (!cho.length) {
      tt = 'da_duyet';
      ketThuc();
    }
  };
  const anh: any[] = [];
  const chup = (loi?: boolean) =>
    anh.push({
      loi: !!loi,
      TrangThai: tt,
      NguoiDuyet: cho,
      Buoc: buoc.map((s) => ({ kq: s.kq, nguoi: s.nguoi, by: s.by ?? '' })),
    });
  gui();
  chup();
  for (const t of thao_tac) {
    const d = { trang_thai: tt, che_do: cheDo, nguoi_tao: req, buoc };
    let loi = false;
    if (t.act === 'gui_lai') {
      if (t.ai === req && tt === 'can_bo_sung') gui();
      else loi = true;
    } else if (t.act === 'huy') {
      if (duoc_rut(d, t.ai)) {
        tt = 'da_huy';
        cho = [];
      } else loi = true;
    } else {
      try {
        const thaoTac = { act: t.act, ghi_chu: t.ghiChu, den: t.to } as ThaoTacDuyet;
        const kq = xu_ly_duyet(d, t.ai, thaoTac, '2026-12-25 06:00:00', ds);
        buoc = kq.buoc;
        tt = kq.trang_thai;
        cho = kq.nguoi_duyet;
        if (tt === 'da_duyet') ketThuc();
      } catch {
        loi = true;
      }
    }
    chup(loi);
  }
  return { anh, no };
}

describe('golden đề xuất: cả luồng', () => {
  it.each(theo('luong').filter((v) => v.id !== LUONG_CHUYEN_ADMIN))('$id', (v) => {
    if (v.ket_qua.loi) {
      expect(() => chayLuong(v)).toThrow(v.ket_qua.loi);
      return;
    }
    const { anh, no } = chayLuong(v);
    expect(anh).toEqual(
      v.ket_qua.buoc.map((s: any) => ({
        loi: !!s.loi,
        TrangThai: ma_enum('TT_DX', s.TrangThai),
        NguoiDuyet: s.NguoiDuyet ? s.NguoiDuyet.split(',') : [],
        Buoc: s.Buoc.map((x: any) => ({ kq: KQ[x.kq], nguoi: x.nguoi, by: x.by })),
      })),
    );
    // Khác hệ cũ ở thời điểm ghi (khi chi, không phải khi duyệt); nội dung khoản nợ giống nhau.
    expect(no).toEqual(v.ket_qua.CongNo);
  });
  it(`${LUONG_CHUYEN_ADMIN}: khác hệ cũ, chờ Admin thay vì tự duyệt`, () => {
    const v = theo('luong').find((x) => x.id === LUONG_CHUYEN_ADMIN)!;
    expect(v.ket_qua.buoc[0].TrangThai).toBe('Đã duyệt');
    expect(chayLuong(v).anh[0]).toMatchObject({ TrangThai: 'cho_duyet', NguoiDuyet: ['AD1'] });
  });
});
