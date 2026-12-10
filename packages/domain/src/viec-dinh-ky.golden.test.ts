/**
 * Golden test bộ A của S7-M2: so hệ mới với kết quả do **mã cũ** sinh ra.
 *
 * Vector ở `docs/input/golden/viec-dinh-ky/a-*.jsonl`, sinh bằng `tools/legacy/golden-viec-dinh-ky/sinh.mjs`
 * (chạy `Tasks.js`, `BangViec.js`, `Reports.js`, `TaxData.js` nguyên văn trong `node:vm`, chỉ đọc).
 * Test **chỉ đọc file JSONL** nên chạy được ở CI.
 *
 * So tuyệt đối ngày, trạng thái, số đếm, điểm. Không so nhãn hiển thị và câu thông báo (trừ số nằm trong đó).
 * Vector cố ý khác hệ cũ phải có trong `khac-co-chu-dich.md`; test `danh sách khác có chủ đích` kiểm khớp.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  bang_cua_nhan_vien,
  can_quan_ly_xac_nhan,
  chuan_hoa_cau_hinh,
  dem_bi_tra_ve,
  diem_bang_viec,
  diem_chat_luong,
  diem_duyet,
  don_vi_cua_viec,
  duoc_duyet_viec,
  cot_cua_viec,
  gui_duyet_viec,
  han_duyet,
  kiem_cau_hinh,
  kpi_thang,
  loai_khach_bang_viec,
  nguoi_da_lam_viec,
  nguoi_duyet_mac_dinh,
  o_chung_tu,
  o_cong_viec,
  o_hoa_don,
  o_phi,
  o_quy,
  o_thong_bao,
  tai_khoan_chua_doi_chieu,
  tai_khoan_doi_chieu,
  thanh_vien_nhom,
  tick_doi_chieu,
  tra_lai_viec,
  viec_trong_thang,
  xac_nhan_viec,
  type CauHinhBangViec,
  type CauHinhBangViecCu,
  type DoiChieuTk,
  type DuLieuThang,
  type MauChoBang,
  type MucLichSuDuyet,
  type OBang,
  type ViecBang,
  type ViecThongBao,
} from './bang-viec.js';
import {
  chon_moc_nhac_bao_cao,
  chon_quy_trinh,
  doc_quy_trinh_cu,
  duyet_bao_cao,
  gui_duyet_bao_cao,
  ket_qua_co_quan,
  khach_quyet_bao_cao,
  khach_thay_bao_cao,
  kiem_xu_ly_yeu_cau,
  muc_xac_nhan,
  nguoi_duyet_cap_1,
  nop_co_quan,
  QUY_TRINH_MAC_DINH,
  thao_tac_cho_phep,
  tra_ve_bao_cao,
  xac_nhan_bao_cao,
  type ChuyenBaoCao,
  type CoQuyTrinh,
  type QuyTrinhDuyet,
  type TrangThaiBaoCao,
} from './bao-cao-thue.js';
import { tach_checklist, tien_do_checklist } from './cong-viec.js';
import { ENUM_NGHIEP_VU } from './enum-nghiep-vu.js';
import { phan_loai_hanh_dong } from './enum-viec-dinh-ky.js';
import {
  chon_viec_nhap_lieu,
  kiem_chua_khoa_so,
  kiem_khoa_so,
  ky_nhap_lieu_mac_dinh,
  mo_khoa_so,
  o_thang_nhap_lieu,
  type BanGhiKhoa,
} from './khoa-so.js';
import {
  han_nghia_vu,
  han_nop_to_khai,
  lich_nghia_vu_nam,
  type DongLich,
} from './lich-nghia-vu.js';
import { doc_ngay_le } from './lich-lam-viec.js';
import { LoiNghiepVu } from './loi.js';
import { MA_QUYEN_BANG_VIEC_MOI, type MaQuyenBangViecMoi } from './phan-quyen.js';
import {
  buoc_cua_viec,
  dich_vu_dang_hieu_luc,
  ky_va_han_cua_mau,
  lap_ke_hoach_viec_dinh_ky,
  mau_ap_dung_cho,
  quy_tac_ap_dung,
  tach_tai_khoan,
  type DichVuCuaKhach,
  type KhachSinhViec,
  type MauViec,
} from './viec-dinh-ky.js';

/* ===================== đọc vector ===================== */

type Hang = Record<string, unknown>;

interface Vector {
  id: string;
  ham: string;
  hom_nay: string;
  dau_vao: { args: Hang; du_lieu: Record<string, Hang[]> };
  // Hình dạng khác nhau theo hàm cũ.
  ket_qua: any; // eslint-disable-line @typescript-eslint/no-explicit-any
}

const THU_MUC = new URL('../../../docs/input/golden/viec-dinh-ky/', import.meta.url);

const VECTOR: Vector[] = readdirSync(THU_MUC)
  .filter((f) => f.endsWith('.jsonl'))
  .flatMap((f) =>
    readFileSync(new URL(f, THU_MUC), 'utf8')
      .trim()
      .split('\n')
      .slice(1)
      .map((l) => JSON.parse(l) as Vector),
  );

/** Vector hệ mới cố ý khác hệ cũ (khớp bảng trong `khac-co-chu-dich.md`). */
const KHAC_CO_CHU_DICH = ['G1-13', 'G15-G6', 'G15-X9', 'G15-X10', 'G18-01', 'G18-05', 'G19-S5'];

const da_so = new Set<string>();

/** Mỗi vector của `ham` thành một test. */
function moi(ham: string, kiem: (v: Vector) => void) {
  const ds = VECTOR.filter((v) => v.ham === ham);
  for (const v of ds) da_so.add(v.id);
  it.each(ds.map((v) => [v.id, v] as const))(`${ham} %s`, (_id, v) => kiem(v));
}

/* ===================== nhãn cũ → mã mới ===================== */

const s = (x: unknown) => String(x ?? '');
const n = (x: unknown) => Number(x) || 0;
const hoac_null = (x: unknown) => s(x) || null;
const so_hoac_null = (x: unknown) => (x === '' || x === undefined ? null : Number(x));

type TenEnum = keyof typeof ENUM_NGHIEP_VU;
const ma = (e: TenEnum, nhan: unknown): string | null =>
  s(nhan) ? (ENUM_NGHIEP_VU[e].ma_cua_nhan[s(nhan)] ?? s(nhan)) : null;
const co_khong = (x: unknown) => (x === 'Có' ? true : x === 'Không' ? false : null);
const tach = (x: unknown) =>
  s(x)
    .split(/[,;]/)
    .map((v) => v.trim())
    .filter(Boolean);
const json = <T>(x: unknown, md: T): T => {
  try {
    return x ? (JSON.parse(s(x)) as T) : md;
  } catch {
    return md;
  }
};

const rows = (v: Vector, bang: string): Hang[] => v.dau_vao.du_lieu[bang] ?? [];
const danh_muc = (v: Vector, nhom: string) =>
  rows(v, 'CH_DanhMuc')
    .filter((r) => r.Nhom === nhom)
    .map((r) => s(r.GiaTri));
const cai_dat = (v: Vector, ten: string): string => {
  const d = danh_muc(v, 'CaiDat').find((g) => g.split('=')[0] === ten);
  return d ? d.slice(ten.length + 1) : '';
};
const ngay_le = (v: Vector) => doc_ngay_le(danh_muc(v, 'NgayLe'));

const mau_viec = (r: Hang): MauViec => ({
  ma: s(r.MaMau),
  ten_viec: s(r.TenViec),
  loai_bc: hoac_null(r.LoaiBC),
  ap_dung_dich_vu: tach(r.ApDung_DichVu),
  ap_dung_ky_ke_khai: ma('KY_KE_KHAI', r.ApDung_KyKeKhai),
  ap_dung_linh_vuc: tach(r.ApDung_LinhVuc).map((x) => ma('LINH_VUC', x)!),
  chi_khi_co_lao_dong: r.ApDung_LaoDong === 'Có',
  chu_ky: ma('CHU_KY_CV', r.ChuKy) as MauViec['chu_ky'],
  thang_sinh: so_hoac_null(r.ThangSinh),
  ngay_sinh: so_hoac_null(r.NgaySinh),
  han_ngay: so_hoac_null(r.HanNgay),
  han_cong_thang: so_hoac_null(r.HanCongThang),
  uu_tien: ma('UU_TIEN', r.UuTien),
  kich_hoat: r.KichHoat !== 'Không',
  danh_muc: hoac_null(r.DanhMuc),
  checklist: s(r.Checklist) ? [s(r.Checklist)] : [],
});

const mau_bang = (r: Hang): MauChoBang => ({
  ...mau_viec(r),
  danh_muc: hoac_null(r.DanhMuc),
});

const khach = (r: Hang): KhachSinhViec & { ten: string } => ({
  ma: s(r.MaKH),
  ten: s(r.TenDN),
  trang_thai: ma('TT_KH', r.TrangThai),
  ngay_bat_dau: hoac_null(r.NgayBatDau),
  ky_ke_khai_thue: ma('KY_KE_KHAI', r.KyKeKhaiThue),
  co_lao_dong: co_khong(r.CoLaoDong),
  co_xnk: co_khong(r.CoXNK),
  linh_vuc: ma('LINH_VUC', r.LinhVuc),
  nv_phu_trach: hoac_null(r.NV_PhuTrach),
  nv_phap_ly: hoac_null(r.NV_PhapLy),
  bo_chung_tu: json(r.BoChungTu, null),
  nhap_lieu_rieng: json(r.NhapLieuRieng, null),
  ky_ket_xuat: s(r.KyKetXuat) === 'Theo yêu cầu' ? 'theo_yeu_cau' : ma('CHU_KY_CV', r.KyKetXuat),
  ky_kiem_ke: ma('CHU_KY_CV', r.KyKiemKe),
});

const dich_vu = (r: Hang): DichVuCuaKhach & { ma_kh: string; id: string } => ({
  id: s(r.ID),
  ma_kh: s(r.MaKH),
  ma_dv: s(r.MaDV),
  trang_thai: ma('TT_DV', r.TrangThai),
  tu_ngay: hoac_null(r.TuNgay),
  den_ngay: hoac_null(r.DenNgay),
});

const cau_hinh = (v: Vector): CauHinhBangViec =>
  chuan_hoa_cau_hinh(
    json<CauHinhBangViecCu>(cai_dat(v, 'BangViec_CauHinh'), {}),
    rows(v, 'CH_MauCongViec').map(mau_bang),
    cai_dat(v, 'MauSinhChecklist') || 'M01',
  );

const viec_bang = (r: Hang, bao_cao: Hang[] = []): ViecBang => {
  const bc = r.MaBC ? bao_cao.find((b) => b.MaBC === r.MaBC && b.MaCV) : undefined;
  return {
    code: s(r.MaCV),
    ma_kh: hoac_null(r.MaKH),
    tieu_de: s(r.TieuDe),
    ma_mau: hoac_null(r.MaMau),
    han: hoac_null(r.HanXuLy),
    trang_thai: ma('TT_CV', r.TrangThai)!,
    tien_do: so_hoac_null(r.TienDo),
    checklist: json<{ x: boolean }[]>(r.Checklist, []).map((i) => ({ xong: i.x })),
    nguoi_thuc_hien: hoac_null(r.NguoiThucHien),
    ngay_gui_duyet: hoac_null(r.NgayGuiDuyet),
    ngay_hoan_thanh: hoac_null(r.NgayHoanThanh),
    lich_su_duyet: json(r.LichSuDuyet, []),
    khoan_no: s(r.MaNo)
      .split(/[,;\s]+/)
      .filter(Boolean),
    du_an: !!r.MaDA,
    bao_cao: bc
      ? {
          ngay_nop_cq: hoac_null(bc.NgayNopCQ),
          tinh_trang_ps: bc.TinhTrangPS === 'Không phát sinh' ? 'khong_phat_sinh' : 'co_phat_sinh',
        }
      : null,
  };
};

const tat_ca_viec = (v: Vector) => rows(v, 'CongViec').map((r) => viec_bang(r, rows(v, 'BaoCao')));

const chung_tu = (r: Hang) => ({
  ma_kh: s(r.MaKH),
  ky: s(r.Ky),
  trang_thai:
    s(r.TrangThai) === 'Đã nhận'
      ? 'da_nhan'
      : s(r.TrangThai) === 'Không phát sinh'
        ? 'khong_phat_sinh'
        : 'chua_nhan',
  ngay_nhan: hoac_null(r.NgayNhan),
});

const cong_no = (r: Hang) => ({
  ma_kh: s(r.MaKH),
  ky: s(r.Ky),
  han_tt: hoac_null(r.HanTT),
  han_gia_han: hoac_null(r.HanGiaHan),
  trang_thai:
    r.TrangThai === 'Chờ số liệu'
      ? 'cho_so_lieu'
      : r.TrangThai === 'Đã thu'
        ? 'da_thu'
        : 'chua_thu',
  tong_tien: n(r.TongTien),
  con_lai: n(r.ConLai),
});

const khoan_no = (v: Vector) =>
  [...rows(v, 'NoThue'), ...rows(v, 'NoBaoHiem')].map((r) => ({
    id: s(r.ID),
    ma_kh: s(r.MaKH),
    han_nop: hoac_null(r.HanNop),
    trang_thai:
      r.TrangThai === 'Đã chuyển kỳ sau'
        ? 'da_chuyen_ky_sau'
        : r.TrangThai === 'Đã nộp đủ'
          ? 'da_nop_du'
          : 'con_no',
    so_phai_nop: n(r.SoPhaiNop),
    con_no: n(r.ConNo),
  }));

const thong_bao = (v: Vector): ViecThongBao[] =>
  rows(v, 'CongViec')
    .filter((r) => r.MaNo)
    .map((r) => ({
      khoan_no: s(r.MaNo)
        .split(/[,;\s]+/)
        .filter(Boolean),
      trang_thai: ma('TT_CV', r.TrangThai)!,
      ngay_hoan_thanh: hoac_null(r.NgayHoanThanh),
      // `bv_ctx_` giữ email đầu tiên theo thứ tự dòng.
      ngay_email: hoac_null(rows(v, 'CV_EmailKH').find((e) => e.MaCV === r.MaCV)?.ThoiGian),
    }));

/* ===================== người dùng và quyền ===================== */

const nguoi_dung = (v: Vector) => rows(v, 'NguoiDung');
const VAI: Record<string, 'NV' | 'TN' | 'QL' | 'AD' | 'KH'> = {
  'Nhân viên': 'NV',
  'Trưởng nhóm': 'TN',
  'Quản lý': 'QL',
  Admin: 'AD',
  'Khách hàng': 'KH',
};
/** Ma trận mặc định của 5 mã mới phải cho đúng kết quả như hệ cũ viết cứng vai trò. */
const co_quyen_bv = (u: Hang, quyen: MaQuyenBangViecMoi) =>
  MA_QUYEN_BANG_VIEC_MOI.find((q) => q.ma === quyen)!.mac_dinh[VAI[s(u.VaiTro)]!] === 'Có';

/** `scopeUsers_`: chính mình + cấp dưới; Admin thấy hết. */
function pham_vi(tat_ca: Hang[], u: Hang): Set<string> {
  const set = new Set([s(u.MaND)]);
  if (u.VaiTro === 'Admin') for (const x of tat_ca) set.add(s(x.MaND));
  else if (u.VaiTro !== 'Nhân viên') {
    for (let doi = true; doi;) {
      doi = false;
      for (const x of tat_ca) {
        if (!set.has(s(x.MaND)) && set.has(s(x.QuanLyTrucTiep))) {
          set.add(s(x.MaND));
          doi = true;
        }
      }
    }
  }
  return set;
}

/* ===================== sinh việc ===================== */

const so_o = (cu: { st: string; han?: string; tag?: string; lab?: string }, moi_o: OBang) => {
  expect(moi_o.st).toBe(cu.st);
  if (cu.han !== undefined) expect(moi_o.han ?? '').toBe(cu.han);
  const tre = /trễ (\d+)n/.exec(cu.tag ?? '');
  if (tre) expect(moi_o.tre).toBe(Number(tre[1]));
};

describe('golden bộ A: sinh việc định kỳ', () => {
  moi('tpl_period_', (v) => {
    const { mau, ngay, force } = v.dau_vao.args as { mau: Hang; ngay: string; force: boolean };
    const r = ky_va_han_cua_mau(mau_viec(mau), ngay, ngay_le(v), force);
    if (v.id === 'G1-13') {
      // Ngày lễ lưu kèm giờ: hệ mới nhận (doc_ngay_le, có từ S4), hệ cũ bỏ sót khi sinh việc.
      expect(v.ket_qua.han).toBe('2026-12-21');
      expect(r?.han).toBe('2026-12-22');
      return;
    }
    expect(r && { ky: r.ky, periodEnd: r.cuoi_ky, han: r.han }).toEqual(v.ket_qua);
  });

  moi('kh_activeServices_', (v) => {
    const r = dich_vu_dang_hieu_luc(rows(v, 'KH_DichVu').map(dich_vu), s(v.dau_vao.args.ngay));
    expect(r.map((x) => x.id)).toEqual(v.ket_qua);
  });

  moi('tpl_match_', (v) => {
    const a = v.dau_vao.args as { mau: Hang; khach: Hang; periodEnd: string };
    const dv = rows(v, 'KH_DichVu').map(dich_vu);
    expect(mau_ap_dung_cho(mau_viec(a.mau), khach(a.khach), dv, a.periodEnd)).toBe(v.ket_qua);
  });

  const ke_hoach = (v: Vector, ngay: string, opt: Hang, da_sinh: Hang[] = []) => {
    const cfg = cau_hinh(v);
    return lap_ke_hoach_viec_dinh_ky({
      ngay_chay: ngay,
      ngay_le: ngay_le(v),
      ep: !!opt.force,
      mau: rows(v, 'CH_MauCongViec').map(mau_viec),
      khach: rows(v, 'KhachHang').map(khach),
      dich_vu: rows(v, 'KH_DichVu').map(dich_vu),
      viec_da_co: [...rows(v, 'CongViec'), ...da_sinh].map((r) => ({
        ma_kh: s(r.MaKH ?? r.ma_kh),
        ma_mau: hoac_null(r.MaMau ?? r.ma_mau),
        ky: s(r.Ky ?? r.ky),
      })),
      chung_tu_da_co: rows(v, 'HoSoChungTu').map((r) => ({
        ma_kh: s(r.MaKH),
        ky: s(r.Ky),
        loai: s(r.LoaiChungTu),
      })),
      loai_chung_tu: danh_muc(v, 'LoaiChungTu'),
      mau_sinh_chung_tu: cai_dat(v, 'MauSinhChecklist') || 'M01',
      cau_hinh: cfg,
      loc: {
        mau: (opt.mau as string[]) ?? [],
        khach: (opt.khs as string[]) ?? [],
        nhan_vien: s(opt.nv),
      },
    });
  };

  moi('task_plan_', (v) => {
    const a = v.dau_vao.args as { ngay: string; opt: Hang };
    const r = ke_hoach(v, a.ngay, a.opt);
    const cu = v.ket_qua as { viec: Hang[]; chung_tu: Hang[]; bo_qua: Hang };
    expect(
      r.viec.map((t) => ({
        ma_kh: t.ma_kh,
        ma_mau: t.ma_mau,
        ky: t.ky,
        tieu_de: t.tieu_de,
        han: t.han,
        ngay_tao: t.ngay_tao,
        nguoi: t.nguoi_thuc_hien,
        uu_tien: t.uu_tien,
        danh_muc: t.danh_muc,
        checklist: t.checklist,
      })),
    ).toEqual(
      cu.viec.map((t) => ({
        ma_kh: t.MaKH,
        ma_mau: t.MaMau,
        ky: t.Ky,
        tieu_de: t.TieuDe,
        han: t.HanXuLy,
        ngay_tao: t.NgayTao,
        nguoi: t.NguoiThucHien,
        uu_tien: ma('UU_TIEN', t.UuTien),
        danh_muc: t.DanhMuc,
        checklist: json<{ t: string }[]>(t.Checklist, []).map((i) => i.t),
      })),
    );
    expect(r.chung_tu).toEqual(
      cu.chung_tu.map((c) => ({ ma_kh: c.MaKH, ky: c.Ky, loai: c.LoaiChungTu })),
    );
    expect(r.bo_qua).toEqual({
      da_co: cu.bo_qua.daCo,
      khong_khop: cu.bo_qua.khongKhop,
      chua_toi_ngay: cu.bo_qua.chuaToiNgay,
    });
  });

  moi('task_generate_', (v) => {
    const ngay = s(v.dau_vao.args.ngay);
    const lan1 = ke_hoach(v, ngay, {});
    const phieu = lan1.viec.filter((t) => t.bao_cao);
    expect({
      congViec: lan1.viec.length,
      baoCao: phieu.length,
      chungTu: lan1.chung_tu.length,
    }).toEqual(v.ket_qua.lan1);
    expect(
      phieu.map((t) => [
        t.ma_kh,
        t.ky,
        t.bao_cao!.loai_bc,
        t.bao_cao!.han_nop,
        t.bao_cao!.nguoi_lap,
        t.bao_cao!.ngay_lap,
      ]),
    ).toEqual(
      (v.ket_qua.bao_cao as Hang[]).map((b) => [
        b.MaKH,
        b.Ky,
        b.LoaiBC,
        b.HanNop,
        b.NguoiLap,
        b.NgayLap,
      ]),
    );
    const lan2 = ke_hoach(v, ngay, {}, lan1.viec as unknown as Hang[]);
    expect(lan2.viec).toEqual([]);
    expect(v.ket_qua.lan2.congViec).toBe(0);
  });

  moi('ct_ruleOk_', (v) => {
    const a = v.dau_vao.args as { rule: { lv: string[]; dk: string } | null; khach: Hang };
    const rule = a.rule && {
      lv: a.rule.lv.map((x) => ma('LINH_VUC', x)!),
      dk: a.rule.dk.toLowerCase(),
    };
    expect(quy_tac_ap_dung(rule, khach(a.khach))).toBe(v.ket_qua);
  });

  const tai_khoan = (v: Vector) => tach_tai_khoan(s(rows(v, 'PMKT_ThongTin')[0]?.TaiKhoan));

  moi('bv_stepsFor_', (v) => {
    const a = v.dau_vao.args as { khach: Hang; ky: string };
    const r = buoc_cua_viec({
      buoc: cau_hinh(v).buoc,
      khach: khach(a.khach),
      ky: a.ky,
      tai_khoan: tai_khoan(v),
    });
    expect(r).toEqual(v.ket_qua);
  });

  moi('bv_checklistFor_', (v) => {
    const a = v.dau_vao.args as { khach: Hang; ky: string };
    const r = buoc_cua_viec({ buoc: cau_hinh(v).buoc, khach: khach(a.khach), ky: a.ky });
    expect(r).toEqual(json<{ t: string }[]>(v.ket_qua.pmkt, []).map((i) => i.t));
    expect(v.ket_qua.khac).toBeNull();
    expect(tach_checklist(['xxx\n  y  \n\n'])).toEqual(
      json<{ t: string }[]>(v.ket_qua.mau_tu_dong, []).map((i) => i.t),
    );
    expect(tien_do_checklist([{ xong: true }, { xong: false }, { xong: false }])).toBe(
      v.ket_qua.tien_do,
    );
  });
});

/* ===================== lịch ===================== */

const dong_lich = (r: Hang): DongLich => ({
  chu_ky:
    r.ChuKy === '6 tháng'
      ? 'sau_thang'
      : r.ChuKy === 'Một lần'
        ? 'mot_lan'
        : (ma('CHU_KY_CV', r.ChuKy) as DongLich['chu_ky']),
  thang: hoac_null(r.Thang),
  ngay: hoac_null(r.Ngay),
  khong_lui: r.KhongLui === 'Có',
  nam_tu: so_hoac_null(r.NamTu),
  nam_den: so_hoac_null(r.NamDen),
});

describe('golden bộ A: lịch nghĩa vụ và hạn tờ khai', () => {
  moi('lich_due_', (v) => {
    const a = v.dau_vao.args as { dong: Hang; nam: number };
    expect(han_nghia_vu(dong_lich(a.dong), a.nam, ngay_le(v))).toEqual(v.ket_qua);
  });

  moi('lich_year_', (v) => {
    const ds = rows(v, 'CH_LichNam').map((r) => ({
      ...dong_lich(r),
      id: s(r.ID),
      loai: r.Loai === 'Pháp luật' ? 'phap_luat' : 'quan_ly_dnl',
      thu_tu: so_hoac_null(r.ThuTu),
      ten_viec: s(r.TenViec),
      kich_hoat: r.KichHoat !== 'Không',
    }));
    const r = lich_nghia_vu_nam(ds, n(v.dau_vao.args.nam), ngay_le(v));
    expect(r.map((x) => ({ ID: x.dong.id, ev: x.ev }))).toEqual(v.ket_qua);
  });

  moi('tk_han_', (v) => {
    const a = v.dau_vao.args as { kieu: string; ky: string; den?: string; tu?: string };
    expect(han_nop_to_khai(a, ngay_le(v))).toBe(v.ket_qua);
  });
});

/* ===================== cấu hình ===================== */

const SO_CU = {
  w_cl: 'wCL',
  ql_rieng: 'qlRieng',
  ql_nhom: 'qlNhom',
  ql_duyet: 'qlDuyet',
  han_duyet: 'hanDuyet',
  han_duyet_ngay: 'hanDuyetNgay',
  han_pmkt: 'hanPMKT',
  tra_ve_toi_da: 'traVeToiDa',
  ngay_ct: 'ngayCT',
} as const;

describe('golden bộ A: cấu hình Bảng việc', () => {
  moi('bv_cfg_', (v) => {
    const cu = v.ket_qua;
    const r = cau_hinh(v);
    expect(r.so).toEqual(
      Object.fromEntries(Object.entries(SO_CU).map(([moi_k, k]) => [moi_k, cu[k]])),
    );
    expect(r.nhom).toEqual((cu.nhom as Hang[]).map(({ id, ten, w, bat }) => ({ id, ten, w, bat })));
    expect(r.cot).toEqual(
      (cu.cot as Hang[]).map((c) => ({
        id: c.id,
        ten: c.ten,
        nhom: c.nhom,
        loai: c.loai,
        bat: c.bat,
        kpi: c.kpi,
        duyet: c.duyet,
        mau: c.mau,
      })),
    );
    expect(r.buoc.map((b) => [b.t, b.lv, b.dk, b.ky, b.bat])).toEqual(
      (cu.buoc as { t: string; lv: string[]; dk: string; ky?: string; bat?: boolean }[]).map(
        (b) => [
          b.t,
          b.lv.map((x) => ma('LINH_VUC', x)),
          b.dk.toLowerCase(),
          b.ky ?? '',
          b.bat !== false,
        ],
      ),
    );
    expect([r.duyet_muc, r.pmkt_mau, r.pmkt_tu]).toEqual([cu.duyetMuc, cu.pmktMau, cu.pmktTu]);
  });

  moi('bv_cfgSave_', (v) => {
    const p = v.dau_vao.args.p as CauHinhBangViecCu & { wCL?: number; so?: Hang };
    const goc = cau_hinh(v);
    const kiem = () =>
      kiem_cau_hinh({
        nhom: p.nhom
          ? p.nhom.map((g) => ({ id: s(g.id), ten: s(g.ten), w: n(g.w), bat: g.bat !== false }))
          : goc.nhom,
        so: {
          w_cl: p.wCL ?? goc.so.w_cl,
          ql_rieng: p.so ? n(p.so.qlRieng) : goc.so.ql_rieng,
          ql_nhom: p.so ? n(p.so.qlNhom) : goc.so.ql_nhom,
          ql_duyet: p.so ? n(p.so.qlDuyet) : goc.so.ql_duyet,
        },
      });
    if (v.ket_qua.loi) expect(kiem).toThrow(v.ket_qua.loi);
    else expect(kiem).not.toThrow();
  });
});

/* ===================== ô và đơn vị ===================== */

describe('golden bộ A: ô và đơn vị chấm', () => {
  moi('bv_hanDuyet_', (v) => {
    const a = v.dau_vao.args as { gui: string; han: string };
    expect(han_duyet(a.gui, a.han, cau_hinh(v).so, ngay_le(v))).toBe(v.ket_qua);
  });

  moi('bv_taskCell_', (v) => {
    const cfg = cau_hinh(v);
    const ds = viec_trong_thang(tat_ca_viec(v), s(v.dau_vao.args.ky), v.hom_nay).sort((a, b) =>
      a.viec.code.localeCompare(b.viec.code),
    );
    const cu = v.ket_qua as {
      ma: string;
      ton: boolean;
      cot: string;
      o: { st: string; han: string; tag?: string; lab: string; ck: string };
      unit: unknown;
    }[];
    expect(ds.map((o) => [o.viec.code, o.ton])).toEqual(cu.map((x) => [x.ma, x.ton]));
    ds.forEach((o, i) => {
      const x = cu[i]!;
      const moi_o = o_cong_viec(o, v.hom_nay);
      expect(cot_cua_viec(o.viec, cfg)).toBe(x.cot);
      so_o(x.o, moi_o);
      expect(moi_o.xong === undefined ? '' : `${moi_o.xong}/${moi_o.tong}`).toBe(x.o.ck);
      const qua = /quá (\d+)n/.exec(x.o.lab);
      const con = /còn (\d+)n/.exec(x.o.lab);
      if (qua) expect(moi_o.con_lai_ngay).toBe(-Number(qua[1]));
      if (con) expect(moi_o.con_lai_ngay).toBe(Number(con[1]));
      if (x.o.st === 'done' || x.o.st === 'late') {
        expect(moi_o.xac_nhan).toBe(x.o.lab.startsWith('✔✔'));
      }
      expect(don_vi_cua_viec(o, v.hom_nay)).toEqual(x.unit);
    });
  });

  const so_du_lieu = (v: Vector, moi_o: OBang & { don_vi: unknown[] }) => {
    const cu = v.ket_qua;
    so_o(cu, moi_o);
    const don_vi = cu.units ?? (cu.unit ? [cu.unit] : []);
    expect(moi_o.don_vi).toEqual(don_vi);
    // Ô phí ghi ngày dạng 15/01 trong nhãn, không phải số đếm.
    const dem = cu.loai === 'phi' ? null : /(\d+)\/(\d+)/.exec(cu.lab ?? '');
    if (dem) expect([moi_o.xong, moi_o.tong]).toEqual([Number(dem[1]), Number(dem[2])]);
  };
  const ky_truoc = (ky: string) =>
    ky.endsWith('-01')
      ? `${Number(ky.slice(0, 4)) - 1}-12`
      : `${ky.slice(0, 5)}${String(Number(ky.slice(5)) - 1).padStart(2, '0')}`;

  moi('bv_ctCell_', (v) => {
    const ky = s(v.dau_vao.args.ky);
    const dong = rows(v, 'HoSoChungTu')
      .map(chung_tu)
      .filter((r) => r.ky === ky_truoc(ky));
    so_du_lieu(v, o_chung_tu(dong, ky, v.hom_nay, cau_hinh(v).so.ngay_ct));
  });

  moi('bv_hdCell_', (v) => {
    const ky = s(v.dau_vao.args.ky);
    const h = rows(v, 'HoaDonThang').find((r) => r.Ky === ky_truoc(ky));
    const so = h ? n(h.SoHD_DauVao) + n(h.SoHD_DauRa) : null;
    const o = o_hoa_don(so, ky, v.hom_nay, cau_hinh(v).so.ngay_ct);
    so_du_lieu(v, o);
    if (so !== null) expect(v.ket_qua.lab).toBe(`✓ ${o.so_hoa_don} HĐ`);
  });

  moi('bv_phiCell_', (v) => {
    const o = o_phi(rows(v, 'CongNo').map(cong_no), s(v.dau_vao.args.ky), v.hom_nay);
    so_du_lieu(v, o);
    const tien = /còn ([\d.]+)/.exec(v.ket_qua.lab);
    if (tien) expect(o.con_lai).toBe(Number(tien[1]!.replace(/\./g, '')));
    expect(o.no_cu ?? false).toBe(v.ket_qua.tag === 'nợ cũ');
  });

  moi('bv_tbCell_', (v) => {
    so_du_lieu(v, o_thong_bao(khoan_no(v), thong_bao(v), s(v.dau_vao.args.ky), v.hom_nay));
  });

  moi('bv_qCell_', (v) => {
    const a = v.dau_vao.args as { ky: string; cot: string };
    const cfg = cau_hinh(v);
    const cot = cfg.cot.find((c) => c.mau.includes(a.cot))!;
    const mau = new Map(rows(v, 'CH_MauCongViec').map((r) => [s(r.MaMau), mau_bang(r)]));
    const r = o_quy(cot, ma('KY_KE_KHAI', rows(v, 'KhachHang')[0]!.KyKeKhaiThue), mau, a.ky);
    expect(r).toEqual(v.ket_qua && { st: 'q', han: v.ket_qua.han });
  });
});

/* ===================== bảng và điểm ===================== */

function du_lieu_thang(v: Vector, ky: string): DuLieuThang {
  const nhom_dv = new Map(rows(v, 'CH_DichVu').map((d) => [s(d.MaDV), ma('NHOM_DV', d.NhomDV)]));
  const dv = rows(v, 'KH_DichVu').map(dich_vu);
  const cuoi = new Date(Date.UTC(Number(ky.slice(0, 4)), Number(ky.slice(5, 7)), 0))
    .toISOString()
    .slice(0, 10);
  return {
    ky,
    hom_nay: v.hom_nay,
    cau_hinh: cau_hinh(v),
    mau: rows(v, 'CH_MauCongViec').map(mau_bang),
    khach: rows(v, 'KhachHang').map((r) => {
      const k = khach(r);
      return {
        ...k,
        loai: loai_khach_bang_viec(
          k.trang_thai,
          dv
            .filter((d) => d.ma_kh === k.ma)
            .map((d) => ({ ...d, nhom_dv: nhom_dv.get(d.ma_dv) ?? null })),
          cuoi,
        ),
      };
    }),
    viec: tat_ca_viec(v),
    chung_tu: rows(v, 'HoSoChungTu').map(chung_tu),
    hoa_don: rows(v, 'HoaDonThang').map((r) => ({
      ma_kh: s(r.MaKH),
      ky: s(r.Ky),
      so_hoa_don: n(r.SoHD_DauVao) + n(r.SoHD_DauRa),
    })),
    cong_no: rows(v, 'CongNo').map(cong_no),
    khoan_no: khoan_no(v),
    thong_bao: thong_bao(v),
  };
}

function chat_luong(v: Vector, nv: string, ky: string) {
  const lap = new Map(rows(v, 'BaoCao').map((b) => [s(b.MaBC), hoac_null(b.NguoiLap)]));
  const tra = dem_bi_tra_ve({
    nv,
    ky,
    lich_su_bao_cao: rows(v, 'BaoCao_LichSu').map((h) => ({
      nguoi_lap: lap.get(s(h.MaBC)) ?? null,
      luc: s(h.ThoiGian),
      hanh_dong: phan_loai_hanh_dong(s(h.HanhDong)),
    })),
    viec: tat_ca_viec(v),
  });
  const ks = rows(v, 'KhaoSat')
    .filter((k) => k.NV === nv && s(k.LucTraLoi).slice(0, 7) === ky)
    .map((k) => n(k.Diem));
  const r = diem_chat_luong(tra.bao_cao + tra.viec, ks, cau_hinh(v).so.tra_ve_toi_da);
  return { ...r, tra };
}

const diem_co_ban = (v: Vector, nv: string, ky: string) => {
  const dl = du_lieu_thang(v, ky);
  return diem_bang_viec(bang_cua_nhan_vien(nv, dl).don_vi, dl.cau_hinh, chat_luong(v, nv, ky).diem);
};

const so_diem = (v: Vector, nv: string, ky: string, cu: Hang) => {
  const r = diem_co_ban(v, nv, ky);
  expect(r.diem).toBe(cu.diem);
  expect([r.w_cl, r.w_cl_thuc]).toEqual([cu.wCL, cu.wCLThuc]);
  expect(r.chat_luong).toBe((cu.chatLuong as Hang).diem);
  expect(
    r.nhom.map((g) => [g.id, g.w, g.ok, g.fail, g.pend, g.xong, g.tong, g.diem, g.tinh, g.w_thuc]),
  ).toEqual(
    (cu.nhom as Hang[]).map((g) => [
      g.id,
      g.w,
      g.ok,
      g.fail,
      g.pend,
      g.xong,
      g.tong,
      g.diem,
      g.tinh,
      g.wThuc,
    ]),
  );
};

const diem_nguoi_duyet = (v: Vector, nguoi: string, ky: string) => {
  const kh = new Map(rows(v, 'KhachHang').map((k) => [s(k.MaKH), k]));
  const nd = new Map(nguoi_dung(v).map((u) => [s(u.MaND), u]));
  return diem_duyet({
    nguoi_duyet: nguoi,
    ky,
    hom_nay: v.hom_nay,
    so: cau_hinh(v).so,
    ngay_le: ngay_le(v),
    viec: tat_ca_viec(v).map((t) => ({
      han: t.han,
      lich_su_duyet: t.lich_su_duyet,
      nguoi_duyet_mac_dinh: nguoi_duyet_mac_dinh(
        t.nguoi_thuc_hien,
        hoac_null(kh.get(t.ma_kh ?? '')?.TruongNhom),
        hoac_null(nd.get(t.nguoi_thuc_hien ?? '')?.QuanLyTrucTiep),
      ),
    })),
  });
};

describe('golden bộ A: bảng và điểm', () => {
  moi('bv_compute_', (v) => {
    const a = v.dau_vao.args as { nv: string; ky: string };
    const dl = du_lieu_thang(v, a.ky);
    const r = bang_cua_nhan_vien(a.nv, dl);
    const cu = v.ket_qua;
    expect(r.hang.map((h) => [h.ma_kh, h.loai, h.xong, h.tong, h.nang_nhat])).toEqual(
      (cu.rows as Hang[]).map((h) => [h.MaKH, h.loaiKH, h.xong, h.tong, h.worst]),
    );
    r.hang.forEach((h, i) => {
      const cells = cu.rows[i].cells as Record<
        string,
        { st: string; han?: string; tag?: string; n?: number }
      >;
      expect(Object.keys(h.o).sort()).toEqual(Object.keys(cells).sort());
      for (const [id, c] of Object.entries(cells)) {
        so_o(c, h.o[id]!);
        if (c.n !== undefined) expect(h.o[id]!.so_viec).toBe(c.n);
      }
    });
    const ten_cot = new Map(dl.cau_hinh.cot.map((c) => [c.id, c.ten]));
    expect(r.khac.map((o) => [o.ma_viec, o.st, ten_cot.get(o.cot) ?? 'Việc phát sinh'])).toEqual(
      (cu.khac as Hang[]).map((o) => [o.maCV, o.st, o.cot]),
    );
    const don_vi = Object.fromEntries(
      Object.entries(r.don_vi).map(([g, ds]) => [
        g,
        ds.map((u) => [u.ma_kh, u.cot, u.ma_viec ?? null, u.done, u.ok]),
      ]),
    );
    expect(don_vi).toEqual(
      Object.fromEntries(
        Object.entries(cu.units as Record<string, Hang[]>).map(([g, ds]) => [
          g,
          ds.map((u) => [u.kh || null, u.col, u.ma ?? null, u.done, u.ok]),
        ]),
      ),
    );
  });

  moi('bv_score_', (v) => {
    const a = v.dau_vao.args as { nv: string; ky: string };
    so_diem(v, a.nv, a.ky, v.ket_qua);
  });

  moi('bv_quality_', (v) => {
    const a = v.dau_vao.args as { nv: string; ky: string };
    const r = chat_luong(v, a.nv, a.ky);
    expect([r.diem, r.khao_sat_tb, r.tra.bao_cao, r.tra.viec]).toEqual([
      v.ket_qua.diem,
      v.ket_qua.khaoSat,
      v.ket_qua.bcTraVe,
      v.ket_qua.qlTraLai,
    ]);
  });

  moi('bv_reviewScore_', (v) => {
    const a = v.dau_vao.args as { rv: string; ky: string };
    const r = diem_nguoi_duyet(v, a.rv, a.ky);
    expect(r).toEqual({
      ok: v.ket_qua.ok,
      fail: v.ket_qua.fail,
      pend: v.ket_qua.pend,
      diem: v.ket_qua.diem,
    });
  });

  moi('bv_kpi_', (v) => {
    const a = v.dau_vao.args as { nv: string; ky: string };
    const tat_ca = nguoi_dung(v);
    const u = tat_ca.find((x) => x.MaND === a.nv)!;
    const thanh_vien = thanh_vien_nhom({
      nv: a.nv,
      pham_vi: [...pham_vi(tat_ca, u)].map((id) => ({ id, dang_lam: true })),
      khach: rows(v, 'KhachHang').map(khach),
    });
    const r = kpi_thang({
      co_ban: diem_co_ban(v, a.nv, a.ky),
      co_kpi_quan_ly: u.VaiTro === 'Trưởng nhóm' || u.VaiTro === 'Quản lý',
      diem_thanh_vien: thanh_vien.map((id) => diem_co_ban(v, id, a.ky).diem),
      diem_duyet: diem_nguoi_duyet(v, a.nv, a.ky).diem,
      so: cau_hinh(v).so,
    });
    expect([r.diem, r.xep_loai]).toEqual([v.ket_qua.diem, v.ket_qua.xepLoai]);
    expect(r.quan_ly?.map((p) => [p.w, p.diem, p.w_thuc]) ?? null).toEqual(
      v.ket_qua.ql ? (v.ket_qua.ql.phan as Hang[]).map((p) => [p.w, p.diem, p.wThuc]) : null,
    );
    so_diem(v, a.nv, a.ky, v.ket_qua.coBan);
  });
});

/* ===================== duyệt ===================== */

const quyen_duyet = (v: Vector, id: string, nguoi_lam: string | null) => {
  const tat_ca = nguoi_dung(v);
  const u = tat_ca.find((x) => x.MaND === id)!;
  const kh = rows(v, 'KhachHang')[0]!;
  return {
    nguoi_xem: id,
    nguoi_thuc_hien: nguoi_lam,
    co_quyen: co_quyen_bv(u, 'BV_DUYET'),
    trong_pham_vi:
      u.VaiTro === 'Admin' || kh.TruongNhom === id || pham_vi(tat_ca, u).has(nguoi_lam ?? ''),
  };
};

/** Điểm kiểm soát 2: người đã gửi duyệt / tick bước / tick đối chiếu của việc trong vector. */
const da_lam = (t: Hang) =>
  nguoi_da_lam_viec({
    nguoi_thuc_hien: hoac_null(t.NguoiThucHien),
    lich_su_duyet: json<MucLichSuDuyet[]>(t.LichSuDuyet, []),
    checklist: json<{ u?: string }[]>(t.Checklist, []).map((i) => ({ nguoi_tick: i.u ?? null })),
    doi_chieu: json<DoiChieuTk>(t.DoiChieuTK, {}),
  });

describe('golden bộ A: duyệt trên Bảng việc', () => {
  moi('bv_canReview_', (v) => {
    const lam = s(v.dau_vao.args.nguoi_lam);
    const tat_ca = nguoi_dung(v);
    const duoc = tat_ca
      .map((u) => s(u.MaND))
      .filter((id) => duoc_duyet_viec(quyen_duyet(v, id, lam)));
    expect(duoc).toEqual(v.ket_qua.duoc);
    expect(
      nguoi_duyet_mac_dinh(
        lam,
        hoac_null(rows(v, 'KhachHang')[0]!.TruongNhom),
        hoac_null(tat_ca.find((u) => u.MaND === lam)!.QuanLyTrucTiep),
      ) ?? '',
    ).toBe(v.ket_qua.nguoi_duyet);
  });

  moi('bv_needReview_', (v) => {
    const cfg = cau_hinh(v);
    expect(['M09', 'M01', 'M02', '', 'M04'].map((m) => can_quan_ly_xac_nhan(m, cfg))).toEqual(
      v.ket_qua,
    );
  });

  const thieu_dc = (v: Vector, t: Hang) => {
    const info = rows(v, 'PMKT_ThongTin')[0];
    return tai_khoan_chua_doi_chieu(
      tai_khoan_doi_chieu(s(info?.TaiKhoan), s(info?.TKDoiChieu)),
      json<DoiChieuTk>(t.DoiChieuTK, {}),
    );
  };

  moi('bv_onStatus_', (v) => {
    const a = v.dau_vao.args as { u: string; patch: { TrangThai: string } };
    const t = rows(v, 'CongViec')[0]!;
    const goi = () =>
      gui_duyet_viec({
        trang_thai: ma('TT_CV', t.TrangThai)!,
        trang_thai_muon: a.patch.TrangThai === 'Hoàn thành' ? 'hoan_thanh' : 'cho_duyet',
        checklist: viec_bang(t).checklist,
        tk_chua_doi_chieu: thieu_dc(v, t),
        ...quyen_duyet(v, a.u, s(t.NguoiThucHien)),
        nguoi_da_lam: da_lam(t),
        bao_cao: null,
      });
    if (v.ket_qua.loi) return expect(goi).toThrow(v.ket_qua.loi);
    // Điểm D (2026-12-10): hệ cũ cho người duyệt bấm Hoàn thành bỏ qua đối chiếu; hệ mới đòi đối chiếu đủ.
    if (v.id === 'G15-G6') return expect(goi).toThrow('Chưa đối chiếu');
    const cu =
      v.ket_qua.TrangThai === 'Chờ duyệt'
        ? 'gui_duyet'
        : v.ket_qua.TrangThai === 'Hoàn thành'
          ? 'xac_nhan_truc_tiep'
          : 'giu_nguyen';
    expect(goi()).toBe(cu);
  });

  moi('bv_review_', (v) => {
    const a = v.dau_vao.args as {
      u: string;
      p: { quyetDinh: string; muc?: number[]; lyDo?: string; buoc?: number[]; tk?: string[] };
    };
    if (v.id === 'G15-X8') return; // quyết định lạ: hệ mới có hai hàm riêng, không nhận chuỗi
    const t = rows(v, 'CongViec')[0]!;
    const chung = {
      ...quyen_duyet(v, a.u, s(t.NguoiThucHien)),
      trang_thai: ma('TT_CV', t.TrangThai)!,
    };
    if (a.p.quyetDinh === 'traLai') {
      const goi = () =>
        tra_lai_viec({
          ...chung,
          ly_do: a.p.lyDo ?? null,
          checklist: viec_bang(t).checklist,
          buoc_sai: a.p.buoc ?? [],
          doi_chieu: json<DoiChieuTk>(t.DoiChieuTK, {}),
          tk_sai: a.p.tk ?? [],
          so_lan_tra_lai: n(t.SoLanTraLai),
        });
      if (v.ket_qua.loi) return expect(goi).toThrow(v.ket_qua.loi);
      const r = goi();
      const cu = v.ket_qua.cong_viec;
      expect([r.trang_thai, r.so_lan_tra_lai]).toEqual([ma('TT_CV', cu.TrangThai), cu.SoLanTraLai]);
      expect(r.tien_do ?? t.TienDo).toBe(cu.TienDo);
      expect(r.checklist.map((i) => i.xong)).toEqual(
        json<{ x: boolean }[]>(cu.Checklist, []).map((i) => i.x),
      );
      expect(r.doi_chieu).toEqual(json(cu.DoiChieuTK, {}));
      return;
    }
    const bc = rows(v, 'BaoCao')[0];
    const co: CoQuyTrinh = {
      can_duyet_gd: false,
      can_duyet_kh: bc?.CanDuyetKH === 'Có',
      can_xac_nhan: false,
      can_nop_cq: bc?.CanNopCQ === 'Có',
      can_chap_nhan: false,
    };
    const goi = () =>
      xac_nhan_viec({
        ...chung,
        so_muc: cau_hinh(v).duyet_muc.length,
        muc_da_tick: a.p.muc ?? [],
        nguoi_da_lam: da_lam(t),
        checklist: viec_bang(t).checklist,
        tk_chua_doi_chieu: thieu_dc(v, t),
        ngay_gui_duyet: hoac_null(t.NgayGuiDuyet),
        luc: `${v.hom_nay} 06:00:00`,
        bao_cao: bc
          ? {
              trang_thai: tt_bc(bc.TrangThai),
              co,
              quy_trinh: {
                ...QUY_TRINH_MAC_DINH,
                nop_cq: co.can_nop_cq,
                duyet_kh: co.can_duyet_kh,
              },
              nguoi_lap: hoac_null(bc.NguoiLap),
              co_quyen_duyet_c1: true,
            }
          : null,
      });
    if (v.id === 'G15-X9') {
      // Q8: hệ cũ đóng luôn phiếu phải nộp cơ quan; hệ mới chặn.
      expect(v.ket_qua.bao_cao[0].TrangThai).toBe('Hoàn tất');
      return expect(goi).toThrow('luồng Báo cáo');
    }
    if (v.id === 'G15-X10') {
      // Điểm kiểm soát 1: hệ cũ kéo phiếu Nháp tới Hoàn tất; hệ mới chặn phiếu dở dang.
      expect(v.ket_qua.bao_cao[0].TrangThai).toBe('Hoàn tất');
      return expect(goi).toThrow('đang ở bước "Nháp"');
    }
    if (v.ket_qua.loi) return expect(goi).toThrow(v.ket_qua.loi);
    const r = goi();
    const cu = v.ket_qua.cong_viec;
    expect([r.trang_thai, r.ngay_hoan_thanh, r.tien_do]).toEqual([
      'hoan_thanh',
      cu.NgayHoanThanh,
      cu.TienDo,
    ]);
    expect(r.hoan_tat_bao_cao).toBe(v.ket_qua.bao_cao[0]?.TrangThai === 'Hoàn tất');
  });
});

/* ===================== khóa sổ và đối chiếu ===================== */

const ban_khoa = (r: Hang | undefined | null): BanGhiKhoa | null =>
  r
    ? {
        trang_thai: r.TrangThai === 'Đã khóa' ? 'da_khoa' : 'da_mo_khoa',
        ngay_khoa: hoac_null(r.NgayKhoa),
      }
    : null;

describe('golden bộ A: khóa sổ và đối chiếu tài khoản', () => {
  moi('pm_cell_', (v) => {
    const a = v.dau_vao.args as { t: Hang | null; lk: Hang | null; today: string };
    const t = a.t && viec_bang(a.t);
    const r = o_thang_nhap_lieu(
      t && {
        ...t,
        ngay_duyet: hoac_null(a.t!.NgayDuyet),
        hanh_dong_cuoi: t.lich_su_duyet.at(-1)?.hd ?? null,
      },
      a.lk ? { trang_thai: 'da_khoa', ngay_khoa: s(a.lk.NgayKhoa) } : null,
      a.today,
    );
    expect([r.st, r.ngay ?? '', r.tre ?? false, r.tra_lai ?? false]).toEqual([
      v.ket_qua.st,
      v.ket_qua.ngay ?? '',
      v.ket_qua.tre ?? false,
      v.ket_qua.traLai ?? false,
    ]);
  });

  const nguoi = (v: Vector) => nguoi_dung(v).find((u) => u.MaND === v.dau_vao.args.u)!;
  const viec_ky = (v: Vector) => {
    const t = chon_viec_nhap_lieu(rows(v, 'CongViec').map((r) => viec_bang(r)));
    return t?.trang_thai ?? null;
  };

  moi('pm_lock_', (v) => {
    const goi = () =>
      kiem_khoa_so({
        co_quyen: co_quyen_bv(nguoi(v), 'BV_KHOASO'),
        trong_pham_vi: true,
        khoa: ban_khoa(rows(v, 'PMKT_KhoaSo')[0]),
        trang_thai_viec: viec_ky(v),
      });
    if (v.ket_qua.loi || v.ket_qua.r.loi.length) expect(goi).toThrow(LoiNghiepVu);
    else expect(goi).not.toThrow();
  });

  moi('pm_unlock_', (v) => {
    const goi = () =>
      mo_khoa_so({
        co_quyen: co_quyen_bv(nguoi(v), 'BV_MOKHOA'),
        trong_pham_vi: true,
        khoa: ban_khoa(rows(v, 'PMKT_KhoaSo')[0]),
        ly_do: s(v.dau_vao.args.lyDo),
        trang_thai_viec: viec_ky(v),
      });
    if (v.ket_qua.loi) return expect(goi).toThrow(v.ket_qua.loi);
    const r = goi();
    expect(r.viec?.trang_thai).toBe(ma('TT_CV', v.ket_qua.cong_viec[0].TrangThai));
    expect(r.ly_do).toBe(v.ket_qua.khoa[0].LyDoMo);
  });

  moi('pm_canLock_', (v) => {
    const u = (id: string) => ({
      MaND: id,
      VaiTro: ['Admin', 'Quản lý', 'Trưởng nhóm'][Number(id.slice(2)) - 1] ?? 'Nhân viên',
    });
    for (const x of v.ket_qua as { u: string; khoa: boolean; mo: boolean }[]) {
      expect(co_quyen_bv(u(x.u), 'BV_KHOASO')).toBe(x.khoa);
      expect(co_quyen_bv(u(x.u), 'BV_MOKHOA')).toBe(x.mo);
    }
  });

  moi('pm_kyMac_', (v) => expect(ky_nhap_lieu_mac_dinh(v.hom_nay)).toBe(v.ket_qua));

  const chan = (v: Vector, t: Hang) =>
    kiem_chua_khoa_so({
      la_viec_nhap_lieu: t.MaMau === cau_hinh(v).pmkt_mau,
      ky: s(t.Ky),
      khoa: ban_khoa(rows(v, 'PMKT_KhoaSo').find((k) => k.Ky === t.Ky)),
    });

  moi('pm_assertOpen_', (v) => {
    const goi = () => chan(v, v.dau_vao.args.cv as Hang);
    if (v.ket_qua.loi) expect(goi).toThrow(LoiNghiepVu);
    else expect(goi).not.toThrow();
  });

  const can_dc = (v: Vector) => {
    const info = rows(v, 'PMKT_ThongTin')[0];
    return tai_khoan_doi_chieu(s(info?.TaiKhoan), s(info?.TKDoiChieu));
  };

  moi('pm_dcList_', (v) => expect(can_dc(v)).toEqual(v.ket_qua));

  moi('pm_tick_', (v) => {
    const a = v.dau_vao.args as { u: string; tai_khoan: string; done: boolean };
    const t = rows(v, 'CongViec')[0]!;
    const goi = () => {
      const q = quyen_duyet(v, a.u, s(t.NguoiThucHien));
      return tick_doi_chieu({
        duoc_sua: a.u === s(t.NguoiThucHien) || q.trong_pham_vi,
        ky: s(t.Ky),
        khoa: ban_khoa(rows(v, 'PMKT_KhoaSo').find((k) => k.Ky === t.Ky)),
        trang_thai_viec: ma('TT_CV', t.TrangThai)!,
        can: can_dc(v),
        hien_tai: json<DoiChieuTk>(t.DoiChieuTK, {}),
        tai_khoan: a.tai_khoan,
        xong: a.done,
        nguoi: a.u,
        luc: `${v.hom_nay} 06:00:00`,
      });
    };
    if (v.ket_qua.loi) expect(goi).toThrow(LoiNghiepVu);
    else expect(goi()).toEqual(v.ket_qua);
  });

  moi('pm_dcAssert_', (v) => {
    const thieu = tai_khoan_chua_doi_chieu(can_dc(v), json<DoiChieuTk>(v.dau_vao.args.state, {}));
    if (v.ket_qua.loi) expect(v.ket_qua.loi).toContain(`: ${thieu.join(', ')}.`);
    else expect(thieu).toEqual([]);
  });
});

/* ===================== báo cáo ===================== */

const tt_bc = (nhan: unknown) => ma('TT_BC', nhan) as TrangThaiBaoCao;
const co_phieu = (b: Hang): CoQuyTrinh => ({
  can_duyet_gd: b.CanDuyetGD === 'Có',
  can_duyet_kh: b.CanDuyetKH === 'Có',
  can_xac_nhan: b.CanXacNhan !== 'Không',
  can_nop_cq: b.CanNopCQ !== 'Không',
  can_chap_nhan: b.CanNopCQ !== 'Không' && b.CanChapNhan !== 'Không',
});
const ps = (x: unknown) =>
  !s(x)
    ? null
    : x === 'Tất cả'
      ? 'tat_ca'
      : x === 'Không phát sinh'
        ? 'khong_phat_sinh'
        : 'co_phat_sinh';
const cac_quy_trinh = (v: Vector) =>
  rows(v, 'CH_QuyTrinhDuyet').map((r) => ({
    ...doc_quy_trinh_cu(r),
    loai_bc: s(r.LoaiBC),
    tinh_trang_ps: ps(r.TinhTrangPS),
  }));
/** Như sau ETL (Q7): loại đang có dữ liệu luôn có dòng tường minh theo mặc định cũ. */
const quy_trinh_sau_etl = (v: Vector, loai: string, tinh_trang: unknown): QuyTrinhDuyet => {
  const r = chon_quy_trinh(cac_quy_trinh(v), loai, ps(tinh_trang));
  return r === QUY_TRINH_MAC_DINH ? doc_quy_trinh_cu({}) : r;
};
const co_cu = (q: Readonly<QuyTrinhDuyet>) => ({
  gd: q.duyet_gd,
  kh: q.duyet_kh,
  xn: q.xac_nhan_sau_nop,
  nop: q.nop_cq,
  cn: q.cho_chap_nhan,
  file: q.bat_buoc_file,
});

const QUYEN_BC: Record<string, string[]> = {
  'Nhân viên': ['BC_LAP'],
  'Trưởng nhóm': ['BC_LAP', 'BC_DUYET1', 'BC_XACNHAN'],
  'Quản lý': ['BC_LAP', 'BC_DUYET1', 'BC_DUYET2', 'BC_XACNHAN'],
  Admin: ['BC_LAP', 'BC_DUYET1', 'BC_DUYET2', 'BC_XACNHAN', 'KH_DUYETBC'],
  'Khách hàng': ['KH_DUYETBC'],
};
const VAI_CUA_ID: Record<string, string> = {
  ND001: 'Admin',
  ND002: 'Quản lý',
  ND003: 'Trưởng nhóm',
  KH: 'Khách hàng',
};
const vai = (id: string) => VAI_CUA_ID[id] ?? 'Nhân viên';
const quyen_cua = (id: string, q: string) => QUYEN_BC[vai(id)]!.includes(q);

/** Áp kết quả chuyển trạng thái lên phiếu và việc của vector rồi so với mã cũ. */
function so_chuyen(v: Vector, r: ChuyenBaoCao) {
  const cu = v.ket_qua;
  const viec = rows(v, 'CongViec')[0]!;
  expect(r.trang_thai).toBe(tt_bc(cu.bao_cao.TrangThai));
  expect(r.cong_viec?.trang_thai ?? ma('TT_CV', viec.TrangThai)).toBe(
    ma('TT_CV', cu.cong_viec.TrangThai),
  );
  expect(r.cong_viec?.tien_do ?? viec.TienDo).toBe(cu.cong_viec.TienDo);
  expect(r.cong_viec?.ngay_hoan_thanh ?? '').toBe(cu.cong_viec.NgayHoanThanh ?? '');
}
const so_yeu_cau = (v: Vector, ds: { cap: number; noi_dung: string; han_xu_ly: string }[]) =>
  expect(ds.map((y) => [y.cap, y.noi_dung, y.han_xu_ly])).toEqual(
    (v.ket_qua.yeu_cau as Hang[]).map((y) => [y.Cap, y.NoiDung, y.HanXuLy]),
  );

type ThamSo = { u: string; p: Hang };
const phieu = (v: Vector) => rows(v, 'BaoCao')[0]!;
const tham_so = (v: Vector) => v.dau_vao.args as unknown as ThamSo;
const tu_duyet = (v: Vector) => ({
  la_nguoi_lap: phieu(v).NguoiLap === tham_so(v).u,
  cho_tu_duyet: vai(tham_so(v).u) === 'Admin',
});

function chay<T>(v: Vector, goi: () => T, so: (r: T) => void) {
  if (v.ket_qua.loi) expect(goi).toThrow(LoiNghiepVu);
  else so(goi());
}

describe('golden bộ A: báo cáo thuế', () => {
  moi('bc_rule_', (v) => {
    const a = v.dau_vao.args as { LoaiBC: string; TinhTrangPS: string };
    const r = chon_quy_trinh(cac_quy_trinh(v), a.LoaiBC, ps(a.TinhTrangPS));
    if (v.id === 'G18-01' || v.id === 'G18-05') {
      // Q7: hệ cũ bật gần hết khi không có dòng cấu hình; hệ mới chỉ trưởng nhóm duyệt.
      expect(r).toBe(QUY_TRINH_MAC_DINH);
      expect(co_cu(doc_quy_trinh_cu({}))).toEqual(v.ket_qua);
      return;
    }
    expect(co_cu(r)).toEqual(v.ket_qua);
  });

  moi('bc_submit_', (v) => {
    const b = phieu(v);
    const moi_ps = tham_so(v).p.tinhTrangPS ?? b.TinhTrangPS;
    chay(
      v,
      () =>
        gui_duyet_bao_cao({
          co_quyen: quyen_cua(tham_so(v).u, 'BC_LAP'),
          trang_thai: tt_bc(b.TrangThai),
          quy_trinh: quy_trinh_sau_etl(v, s(b.LoaiBC), moi_ps),
          so_yeu_cau_mo: rows(v, 'BaoCao_YeuCau').filter((y) => y.TrangThai !== 'Đã xử lý').length,
          co_file: !!b.FileDinhKem,
        }),
      (r) => {
        so_chuyen(v, r);
        expect(r.co).toEqual(co_phieu(v.ket_qua.bao_cao));
        const cu = phan_loai_hanh_dong(v.ket_qua.lich_su[0]);
        if (v.id === 'G19-S5') {
          // Hệ cũ đọc trạng thái sau khi đã ghi đè nên lần gửi lại vẫn ghi "Gửi duyệt".
          expect([cu, r.hanh_dong]).toEqual(['gui_duyet', 'gui_lai']);
        } else expect(r.hanh_dong).toBe(cu);
      },
    );
  });

  const duyet_theo = (v: Vector) => (cap: 1 | 2) => quyen_cua(tham_so(v).u, `BC_DUYET${cap}`);

  moi('bc_approve_', (v) => {
    const b = phieu(v);
    chay(
      v,
      () =>
        duyet_bao_cao({
          trang_thai: tt_bc(b.TrangThai),
          co: { ...co_phieu(b), can_xac_nhan: b.CanXacNhan === 'Có' },
          ...tu_duyet(v),
          co_quyen: duyet_theo(v),
          nguoi_xem: s(tham_so(v).u),
          nguoi_duyet_c1: hoac_null(b.NguoiDuyetC1),
          hom_nay: v.hom_nay,
        }),
      (r) => so_chuyen(v, r),
    );
  });

  moi('bc_reject_', (v) => {
    chay(
      v,
      () =>
        tra_ve_bao_cao({
          trang_thai: tt_bc(phieu(v).TrangThai),
          co_quyen: duyet_theo(v),
          muc: (tham_so(v).p.items as { NoiDung: string; HanXuLy?: string }[]).map((x) => ({
            noi_dung: x.NoiDung,
            han_xu_ly: x.HanXuLy,
          })),
          hom_nay: v.hom_nay,
        }),
      (r) => {
        so_chuyen(v, r);
        so_yeu_cau(v, r.yeu_cau);
      },
    );
  });

  moi('bc_customerDecide_', (v) => {
    const a = v.dau_vao.args as { quyet: string; note: string };
    const b = phieu(v);
    chay(
      v,
      () =>
        khach_quyet_bao_cao({
          co_quyen: true,
          trang_thai: tt_bc(b.TrangThai),
          co: co_phieu(b),
          dong_y: a.quyet === 'dong-y',
          noi_dung: a.note,
          hom_nay: v.hom_nay,
        }),
      (r) => {
        so_chuyen(v, r);
        so_yeu_cau(v, r.yeu_cau);
      },
    );
  });

  moi('bc_filed_', (v) => {
    const b = phieu(v);
    const p = tham_so(v).p;
    chay(
      v,
      () =>
        nop_co_quan({
          co_quyen: quyen_cua(tham_so(v).u, 'BC_LAP'),
          trang_thai: tt_bc(b.TrangThai),
          co: co_phieu(b),
          bat_buoc_file: quy_trinh_sau_etl(v, s(b.LoaiBC), b.TinhTrangPS).bat_buoc_file,
          co_file_da_ky: !!p.linkDaKy,
          ma_giao_dich: hoac_null(p.maGiaoDich),
          hom_nay: v.hom_nay,
        }),
      (r) => so_chuyen(v, r),
    );
  });

  moi('bc_accepted_', (v) => {
    const b = phieu(v);
    const p = tham_so(v).p;
    chay(
      v,
      () =>
        ket_qua_co_quan({
          co_quyen: quyen_cua(tham_so(v).u, 'BC_LAP'),
          trang_thai: tt_bc(b.TrangThai),
          co: co_phieu(b),
          ket_qua:
            p.ketQua === 'Chấp nhận'
              ? 'chap_nhan'
              : p.ketQua === 'Không chấp nhận'
                ? 'khong_chap_nhan'
                : null,
          co_file: !!p.link,
          ghi_chu: hoac_null(p.ghiChu),
          hom_nay: v.hom_nay,
        }),
      (r) => {
        so_chuyen(v, r);
        so_yeu_cau(v, r.yeu_cau);
      },
    );
  });

  const MUC_CU: Record<string, string> = {
    ketQua: 'ket_qua',
    maGD: 'ma_gd',
    chapNhan: 'chap_nhan',
    hanNop: 'han_nop',
  };
  const muc_moi = (x: string) => MUC_CU[x] ?? x;

  moi('bc_confirm_', (v) => {
    const b = phieu(v);
    const p = tham_so(v).p;
    chay(
      v,
      () =>
        xac_nhan_bao_cao({
          trang_thai: tt_bc(b.TrangThai),
          co: co_phieu(b),
          ...tu_duyet(v),
          co_quyen: quyen_cua(tham_so(v).u, 'BC_XACNHAN'),
          da_danh_dau: Object.entries((p.checklist as Record<string, boolean>) ?? {})
            .filter(([, x]) => x)
            .map(([k]) => muc_moi(k)),
          kiem_tra_lai: !!p.recheck,
          ghi_chu: hoac_null(p.ghiChu),
          hom_nay: v.hom_nay,
        }),
      (r) => so_chuyen(v, r),
    );
  });

  moi('bc_resolve_', (v) =>
    chay(
      v,
      () =>
        kiem_xu_ly_yeu_cau(
          quyen_cua(tham_so(v).u, 'BC_LAP'),
          tt_bc(phieu(v).TrangThai),
          hoac_null(tham_so(v).p.ghiChu),
        ),
      () => expect(v.ket_qua.yeu_cau[0].TrangThai).toBe('Đã xử lý'),
    ),
  );

  moi('bc_checklist_', (v) => {
    const r = [
      { CanNopCQ: 'Không' },
      { CanNopCQ: 'Có', CanChapNhan: 'Không' },
      { CanNopCQ: 'Có', CanChapNhan: 'Có' },
      { CanNopCQ: '', CanChapNhan: '' },
    ].map((x) => muc_xac_nhan(co_phieu(x)));
    expect(r).toEqual((v.ket_qua as string[][]).map((ds) => ds.map(muc_moi)));
  });

  moi('bc_actions_', (v) => {
    const a = v.dau_vao.args as { u: string; o: Hang };
    for (const [nhan, cu] of Object.entries(v.ket_qua as Record<string, string[]>)) {
      const r = thao_tac_cho_phep({
        trang_thai: tt_bc(nhan),
        can_nop_cq: a.o.CanNopCQ !== 'Không',
        la_khach: a.u === 'KH',
        la_nguoi_lap: (a.o.NguoiLap ?? 'ND004') === a.u,
        cho_tu_duyet: vai(a.u) === 'Admin',
        da_duyet_cap_1: false,
        quyen: {
          lap: quyen_cua(a.u, 'BC_LAP'),
          duyet_1: quyen_cua(a.u, 'BC_DUYET1'),
          duyet_2: quyen_cua(a.u, 'BC_DUYET2'),
          xac_nhan: quyen_cua(a.u, 'BC_XACNHAN'),
          khach_duyet: quyen_cua(a.u, 'KH_DUYETBC'),
        },
      });
      expect([nhan, r]).toEqual([nhan, cu]);
    }
  });

  moi('BC_VISIBLE_KH', (v) => {
    const r = ENUM_NGHIEP_VU.TT_BC.ma.filter((m) => khach_thay_bao_cao(m as TrangThaiBaoCao));
    expect([...r].sort()).toEqual((v.ket_qua as string[]).map(tt_bc).sort());
  });

  moi('bc_approver1_', (v) => {
    const nd = new Map(nguoi_dung(v).map((u) => [s(u.MaND), u]));
    const kh = new Map(rows(v, 'KhachHang').map((k) => [s(k.MaKH), k]));
    const mot = (lap: string, ma_kh: string) =>
      nguoi_duyet_cap_1(
        hoac_null(nd.get(lap)?.QuanLyTrucTiep),
        hoac_null(kh.get(ma_kh)?.TruongNhom),
      ) ?? '';
    expect([mot('ND004', 'KH0002'), mot('ND002', 'KH0002'), mot('ND002', 'KHXXXX')]).toEqual(
      v.ket_qua,
    );
  });

  moi('bc_reminders_', (v) => {
    const r = chon_moc_nhac_bao_cao(
      rows(v, 'BaoCao').map((b) => ({
        code: s(b.MaBC),
        trang_thai: tt_bc(b.TrangThai),
        can_nop_cq: co_phieu(b).can_nop_cq,
        can_chap_nhan: co_phieu(b).can_chap_nhan,
        han_nop: hoac_null(b.HanNop),
        ngay_nop_cq: hoac_null(b.NgayNopCQ),
        ngay_gui_kh: hoac_null(b.NgayGuiKH),
      })),
      v.hom_nay,
    );
    const LOAI: [RegExp, string][] = [
      [/Chưa có TB chấp nhận/, 'cho_chap_nhan'],
      [/treo/, 'ho_so_treo'],
      [/Khách chưa duyệt/, 'khach_chua_duyet'],
      [/QUÁ HẠN/, 'qua_han'],
      [/Sắp đến hạn/, 'sap_den_han'],
    ];
    const cu = (v.ket_qua.gui as { nguoi_nhan: string; noi_dung: string }[]).flatMap((g) =>
      g.noi_dung
        .split('\n')
        .filter((d) => d.startsWith('['))
        .map((d) => {
          const loai = LOAI.find(([re]) => re.test(d.slice(0, d.indexOf(']'))))![1];
          return `${/BC\d+/.exec(d)![0]} ${loai} ${g.nguoi_nhan === 'ND004' ? 'nguoi_lap' : 'nguoi_duyet_cap_1'}`;
        }),
    );
    expect(r.map((x) => `${x.code} ${x.loai} ${x.nguoi_nhan}`).sort()).toEqual(cu.sort());
    expect(r.length).toBe(v.ket_qua.so);
  });
});

describe('độ phủ của golden', () => {
  it('mọi vector đều có test', () => {
    expect(VECTOR.filter((v) => !da_so.has(v.id)).map((v) => `${v.id} ${v.ham}`)).toEqual([]);
    expect(VECTOR.length).toBeGreaterThanOrEqual(342);
  });

  it('danh sách khác có chủ đích khớp tài liệu', () => {
    const tai_lieu = readFileSync(new URL('khac-co-chu-dich.md', THU_MUC), 'utf8');
    const trong_bang = [...tai_lieu.matchAll(/^\| `(G[^`]+)` \|/gm)].map((m) => m[1]);
    expect(trong_bang.sort()).toEqual([...KHAC_CO_CHU_DICH].sort());
  });
});
