/**
 * Golden test bộ A: so hệ mới với **số do mã cũ sinh ra**, từng đồng.
 *
 * Vector ở `docs/input/golden/cong-no/*.jsonl`, sinh bằng `tools/legacy/golden-cong-no/sinh.mjs`
 * (chạy `Billing.js`, `Finance.js` nguyên văn trong `node:vm`, chỉ đọc `E:\Home_PC\DNL_CRM_v1`).
 * Test này **chỉ đọc file JSONL**, không cần thư mục mã cũ, nên chạy được ở CI.
 *
 * Nguyên tắc so (kế hoạch golden mục 5):
 * - So **bằng nhau tuyệt đối** mọi số tiền, ngày, trạng thái, số lượng.
 * - **Không so** câu diễn giải tiếng Việt (`DienGiai`, nhãn bậc, nội dung thư): hệ mới trả mã có cấu
 *   trúc (`chi_tiet`, `nhan`) và tầng trình bày dựng câu, nên chuỗi không thể giống hệ cũ.
 * - Vector nào hệ mới **cố ý khác** phải có trong `khac-co-chu-dich.md` và trong `KHAC_CO_CHU_DICH`
 *   dưới đây; lệch mà không có trong danh sách thì test đỏ.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  doc_ky_no_cu,
  gom_quy_de_nghi_tt,
  kiem_giam_tru,
  lap_cong_no_thang,
  phan_bo_thu,
  tinh_dong_cong_no,
  tinh_lai_cong_no,
  trang_thai_cong_no,
  tuoi_no,
  type CongNoDaCo,
  type CongNoDeThu,
  type CongNoDeTinhLai,
  type KhachLapPhi,
  type TrangThaiCongNo,
} from './cong-no.js';
import { doi_chieu, so_chi_tiet, type CongNoSo, type PhieuThanhToanSo } from './doi-chieu.js';
import {
  ky_thu_cua_thang,
  ngay_dau_ky,
  ngay_trong_thang,
  quy_cua_thang,
  thang_cua_ky,
  type Ky,
  type KyThu,
} from './ky.js';
import { doc_ngay_le, ngay_lam_viec_ke_tiep } from './lich-lam-viec.js';
import { LoiNghiepVu } from './loi.js';
import {
  chon_moc_nhac,
  doc_cau_hinh_nhac_no,
  han_hieu_luc,
  khoan_qua_han,
  type CauHinhNhacNo,
  type CongNoQuaHan,
  type KhachNhacNo,
  type ThuNhacDaGui,
} from './nhac-no.js';
import {
  danh_muc_dich_vu,
  doc_giam_gia_quy,
  gia_co_dinh_dich_vu,
  han_thanh_toan,
  han_thu_quy,
  phi_bac_thang,
  tinh_phi,
  type BoiCanhTinhPhi,
  type CauHinhPhi,
  type DichVuKhach,
  type DongBacThang,
  type DongGiaDichVu,
  type HoaDonThang,
} from './phi-dinh-ky.js';
import {
  cong_ngay_lam_viec,
  de_nghi_gia_han,
  quet_rui_ro,
  so_thang_tron,
  type NguoiDungCay,
} from './rui-ro-no.js';
import { doc_tien, lam_tron_dong } from './tien.js';

/* ===================== đọc vector ===================== */

type Hang = Record<string, unknown>;

interface Vector {
  id: string;
  mo_ta: string;
  ham: string;
  hom_nay: string;
  dau_vao: { args: Hang; du_lieu: Record<string, Hang[]> };
  ket_qua: unknown;
  /** Thao tác ghi mà harness chép lại khi chạy mã cũ (`db_insert_`, `db_update_`…). */
  ghi?: { bang: string; kieu: string; id?: string; du_lieu?: Hang }[];
}

const THU_MUC = new URL('../../../docs/input/golden/cong-no/', import.meta.url);

const TEN_FILE = [
  'a-phi.jsonl',
  'a-ky-han.jsonl',
  'a-lap-tinh-lai.jsonl',
  'a-thu-trang-thai.jsonl',
  'a-so-doi-chieu.jsonl',
  'a-nhac-rui-ro.jsonl',
] as const;

function doc_file(ten: string): Vector[] {
  const dong = readFileSync(new URL(ten, THU_MUC), 'utf8').trim().split('\n');
  // Dòng đầu là dòng nguồn (sha256 + BUILD_ của mã cũ), không phải vector.
  return dong.slice(1).map((l) => JSON.parse(l) as Vector);
}

const VECTOR: Vector[] = TEN_FILE.flatMap((t) => doc_file(t));

/** Vector hệ mới cố ý khác hệ cũ (phải khớp bảng trong `khac-co-chu-dich.md`). */
const KHAC_CO_CHU_DICH = new Set([
  'phi-xnk-phuthu-0-roi-mac-dinh',
  'so-co-giam-tru',
  'ngay-nhap-khong-hop-le',
]);

/** Vector mà cả bộ ca đều lệch theo một dòng của `khac-co-chu-dich.md`. */
const VECTOR_KHAC: Record<string, string> = {
  'no-cu-doc-ky-khong-hop-le': 'ngay-nhap-khong-hop-le',
};

/** Hàm chỉ dựng câu tiếng Việt để in: hệ mới không port, tầng trình bày lo. */
const CHI_TRINH_BAY = new Set(['quyVi_', 'fin_kyVi_', 'cn_month_']);

function v(ham: string): Vector[] {
  return VECTOR.filter((x) => x.ham === ham);
}

function hang(vt: Vector, bang: string): Hang[] {
  return vt.dau_vao.du_lieu[bang] ?? [];
}

const s = (x: unknown): string => String(x ?? '');
const n = (x: unknown): number => Number(x) || 0;

/* ===================== nhãn cũ → mã mới ===================== */

const TT_CN: Record<string, TrangThaiCongNo> = {
  'Chờ số liệu': 'cho_so_lieu',
  'Chưa thu': 'chua_thu',
  'Thu 1 phần': 'thu_mot_phan',
  'Đã thu': 'da_thu',
};
const CACH_TINH: Record<string, string> = {
  'Cố định': 'co_dinh',
  'Bậc thang': 'bac_thang',
  'Bằng phí tháng 12': 'bang_phi_thang_12',
};
const CHU_KY: Record<string, string> = {
  Tháng: 'thang',
  Quý: 'quy',
  Năm: 'nam',
  '1 lần': 'mot_lan',
  Gói: 'goi',
};
const VAT: Record<string, string | null> = {
  '0%': 'vat_0',
  '5%': 'vat_5',
  '8%': 'vat_8',
  '10%': 'vat_10',
  KCT: 'kct',
  KKKNT: 'kkknt',
  '': null,
};
const NHAN_VAT: Record<string, string> = {
  vat_0: '0%',
  vat_5: '5%',
  vat_8: '8%',
  vat_10: '10%',
  kct: 'KCT',
  kkknt: 'KKKNT',
};
const TT_KH: Record<string, string> = {
  'Đang hợp tác': 'dang_hop_tac',
  'Tạm dừng': 'tam_dung',
  Ngừng: 'ngung',
  'Đã thanh lý': 'da_thanh_ly',
};
const TT_DV: Record<string, string> = {
  'Đang dùng': 'dang_dung',
  'Tạm dừng': 'tam_dung',
  'Kết thúc': 'ket_thuc',
};
const NHOM_DV: Record<string, string> = { 'Kế toán': 'ke_toan' };
const TUOI_NO: Record<string, string> = {
  'Trong hạn': 'trong_han',
  '1–30 ngày': '1_30_ngay',
  '31–60 ngày': '31_60_ngay',
  'Trên 60 ngày': 'tren_60_ngay',
};

/** `KhachHang.PhuThuXNK` và `PhuThuXNK_MacDinh` của hệ cũ là số phần trăm (10 = 10%). */
function phan_tram_x100(gia_tri: unknown): number | null {
  if (gia_tri === '' || gia_tri === null || gia_tri === undefined) return null;
  const so = Number(String(gia_tri).replace(',', '.'));
  return Number.isFinite(so) ? Math.round(so * 100) : null;
}

/* ===================== bảng cũ → kiểu domain ===================== */

function cai_dat(vt: Vector): Record<string, string> {
  const ra: Record<string, string> = {};
  for (const r of hang(vt, 'CH_DanhMuc')) {
    if (s(r['Nhom']) !== 'CaiDat') continue;
    const gt = s(r['GiaTri']);
    const i = gt.indexOf('=');
    if (i > 0) ra[gt.slice(0, i)] = gt.slice(i + 1);
  }
  return ra;
}

function ngay_le_cua(vt: Vector): ReadonlySet<string> {
  const tu_args = vt.dau_vao.args['ngay_le'];
  if (Array.isArray(tu_args)) return doc_ngay_le(tu_args.map(s));
  return doc_ngay_le(
    hang(vt, 'CH_DanhMuc')
      .filter((r) => s(r['Nhom']) === 'NgayLe')
      .map((r) => s(r['GiaTri'])),
  );
}

function cau_hinh_phi(vt: Vector): CauHinhPhi {
  const cd = cai_dat(vt);
  return {
    phu_thu_xnk_mac_dinh: phan_tram_x100(cd['PhuThuXNK_MacDinh'] ?? ''),
    han_thanh_toan_ngay: cd['HanThanhToanNgay'] ? Number(cd['HanThanhToanNgay']) : null,
    han_thu_quy_ngay: cd['HanThuQuyNgay'] ? Number(cd['HanThuQuyNgay']) : null,
  };
}

function khach_cua(r: Hang): KhachLapPhi {
  return {
    id: s(r['MaKH']),
    linh_vuc: s(r['LinhVuc']) || null,
    thue_vat: VAT[s(r['ThueVAT'])] ?? null,
    co_xnk: s(r['CoXNK']) === 'Có',
    phu_thu_xnk: phan_tram_x100(r['PhuThuXNK']),
    trang_thai: TT_KH[s(r['TrangThai'])] ?? null,
    tam_ngung_no: s(r['TamNgungNo']) || null,
  };
}

function khach_theo_ma(vt: Vector): Map<string, KhachLapPhi> {
  return new Map(hang(vt, 'KhachHang').map((r) => [s(r['MaKH']), khach_cua(r)]));
}

function gia_dich_vu(vt: Vector): DongGiaDichVu[] {
  return hang(vt, 'CH_DichVu').map((r, i) => ({
    ma_dv: s(r['MaDV']),
    ten_dv: s(r['TenDV']),
    khach_hang_id: s(r['MaKH']) || null,
    linh_vuc: s(r['LinhVuc']) || null,
    cach_tinh_phi: CACH_TINH[s(r['CachTinhPhi'])] ?? null,
    nhom_dv: NHOM_DV[s(r['NhomDV'])] ?? null,
    chu_ky_thu: CHU_KY[s(r['ChuKyThu'])] ?? null,
    don_gia: n(r['DonGia']),
    kich_hoat: s(r['KichHoat']) !== 'Không',
    thu_tu: i,
  }));
}

function bac_thang(vt: Vector): DongBacThang[] {
  return hang(vt, 'CH_BacThang').map((r, i) => {
    const tu = n(r['TuSoHD']);
    const den = n(r['DenSoHD']);
    return {
      ma_dv: s(r['MaDV']),
      khach_hang_id: s(r['MaKH']) || null,
      linh_vuc: s(r['LinhVuc']) || null,
      tu_so_hd: tu,
      // Hệ cũ dùng 0 cho cả "bậc không có hóa đơn" (0–0) và "trở lên" (N–0).
      den_so_hd: den > 0 ? den : tu > 0 ? null : 0,
      muc_phi: n(r['MucPhi']),
      moi_them_hd: n(r['MoiThemHD']) || null,
      phi_them: n(r['PhiThem']) || null,
      thu_tu: i,
    };
  });
}

function hoa_don_thang(vt: Vector): HoaDonThang[] {
  return hang(vt, 'HoaDonThang').map((r) => ({
    khach_hang_id: s(r['MaKH']),
    ky: s(r['Ky']) as Ky,
    so_hd_dau_vao: n(r['SoHD_DauVao']),
    so_hd_dau_ra: n(r['SoHD_DauRa']),
    to_khai_xnk: r['ToKhaiXNK'] === '' ? null : n(r['ToKhaiXNK']),
  }));
}

function dich_vu_khach(vt: Vector): DichVuKhach[] {
  return hang(vt, 'KH_DichVu').map((r) => ({
    id: s(r['ID']),
    khach_hang_id: s(r['MaKH']),
    ma_dv: s(r['MaDV']),
    trang_thai: TT_DV[s(r['TrangThai'])] ?? null,
    tu_ngay: s(r['TuNgay']) || null,
    den_ngay: s(r['DenNgay']) || null,
    muc_phi_rieng: n(r['MucPhiRieng']) || null,
    ky_thu_phi: CHU_KY[s(r['KyThuPhi'])] ?? null,
    giam_gia: doc_giam_gia_quy(r['GiamGia']),
    han_thu_ngay: n(r['HanThuNgay']) || null,
  }));
}

function boi_canh(vt: Vector): BoiCanhTinhPhi {
  return {
    gia_dich_vu: gia_dich_vu(vt),
    bac_thang: bac_thang(vt),
    hoa_don_thang: hoa_don_thang(vt),
    dich_vu_khach: dich_vu_khach(vt),
    cau_hinh: cau_hinh_phi(vt),
  };
}

function cong_no_qua_han(vt: Vector): CongNoQuaHan[] {
  return hang(vt, 'CongNo').map((r) => ({
    id: s(r['MaCN']),
    ma: s(r['MaCN']),
    khach_hang_id: s(r['MaKH']),
    ky: s(r['Ky']),
    con_lai: n(r['ConLai']),
    han_tt: s(r['HanTT']) || null,
    han_gia_han: s(r['HanGiaHan']) || null,
    trang_thai: TT_CN[s(r['TrangThai'])] ?? 'chua_thu',
  }));
}

/* ===================== kiểm tra khung ===================== */

describe('vector bộ A', () => {
  it('đủ file, đủ vector, không trùng id', () => {
    expect(VECTOR.length).toBeGreaterThanOrEqual(230);
    const id = VECTOR.map((x) => x.id);
    expect(new Set(id).size).toBe(id.length);
  });

  it('khac-co-chu-dich.md liệt kê đúng các id cố ý khác', () => {
    const md = readFileSync(new URL('khac-co-chu-dich.md', THU_MUC), 'utf8');
    for (const id of KHAC_CO_CHU_DICH) expect(md, `thiếu ${id}`).toContain(id);
    // Mọi id xuất hiện trong bảng của tài liệu phải nằm trong KHAC_CO_CHU_DICH.
    for (const vt of VECTOR) {
      if (KHAC_CO_CHU_DICH.has(vt.id) || VECTOR_KHAC[vt.id] !== undefined) continue;
      expect(md, `${vt.id} có trong tài liệu nhưng không khai ở test`).not.toMatch(
        new RegExp('^\\|\\s*`?' + vt.id + '`?\\s*\\|', 'm'),
      );
    }
  });

  it('mọi nhóm hàm đều được so hoặc được ghi là chỉ trình bày', () => {
    const da_so: ReadonlySet<string> = new Set<string>(DA_SO);
    const thieu = [...new Set(VECTOR.map((x) => x.ham))].filter(
      (h) => !da_so.has(h) && !CHI_TRINH_BAY.has(h),
    );
    expect(thieu).toEqual([]);
  });
});

/** Các `ham` của hệ cũ đã có hàm hệ mới so trong file này. */
const DA_SO = [
  'money_',
  'cn_money_',
  'cn_oldKy_',
  'billingKy_',
  'kyMonths_',
  'quyOf_',
  'fin_kyStart_',
  'ymd_',
  'han_thanh_toan',
  'quyDue_',
  'nextWorkday_',
  'rr_months_',
  'rr_workdays_',
  'priceTier_',
  'priceFixed_',
  'dv_catalog_',
  'calcFee_',
  'debt_generate_',
  'debt_recalc_',
  'debtStatus_',
  'cn_tinh_',
  'debt_view_',
  'debt_quickPay_',
  'cn_adjust_',
  'cn_quyGroup_',
  'fin_due_',
  'fin_overdue_',
  'fin_nnDaily_',
  'gh_request_',
  'rr_scan_',
  'fin_ledger_',
  'fin_reconcile_',
] as const;

/* ===================== G0: tiền, kỳ, hạn ===================== */

describe('tiền và nợ cũ', () => {
  it('money_ → lam_tron_dong', () => {
    for (const vt of v('money_')) {
      for (const c of vt.ket_qua as { vao: unknown; ra: number }[]) {
        expect(lam_tron_dong(c.vao), JSON.stringify(c)).toBe(c.ra);
      }
    }
  });

  it('cn_money_ → doc_tien', () => {
    for (const vt of v('cn_money_')) {
      for (const c of vt.ket_qua as { vao: unknown; ra: number | null }[]) {
        expect(doc_tien(c.vao), JSON.stringify(c)).toBe(c.ra);
      }
    }
  });

  it('cn_oldKy_ → doc_ky_no_cu', () => {
    for (const vt of v('cn_oldKy_')) {
      // `ngay-nhap-khong-hop-le`: hệ cũ không kiểm tháng/ngày nên ra kỳ vô lý (`2024-13`);
      // hệ mới trả null. Toàn bộ ca của vector này lệch có chủ đích.
      const khac = VECTOR_KHAC[vt.id] !== undefined;
      for (const c of vt.ket_qua as { vao: unknown; ra: string | null }[]) {
        expect(doc_ky_no_cu(c.vao), JSON.stringify(c)).toBe(khac ? null : c.ra);
      }
    }
  });
});

describe('kỳ và hạn', () => {
  it('billingKy_ → ky_thu_cua_thang', () => {
    for (const vt of v('billingKy_')) {
      const chu_ky = CHU_KY[s(vt.dau_vao.args['chu_ky'])] ?? s(vt.dau_vao.args['chu_ky']);
      const ra = ky_thu_cua_thang(chu_ky, s(vt.dau_vao.args['thang']) as Ky);
      expect(ra ?? null, vt.id).toBe((vt.ket_qua as string | null) || null);
    }
  });

  it('kyMonths_ → thang_cua_ky', () => {
    for (const vt of v('kyMonths_')) {
      expect(thang_cua_ky(s(vt.dau_vao.args['ky'])), vt.id).toEqual(vt.ket_qua);
    }
  });

  it('quyOf_ → quy_cua_thang', () => {
    for (const vt of v('quyOf_')) {
      expect(quy_cua_thang(s(vt.dau_vao.args['ky']) as Ky), vt.id).toBe(vt.ket_qua);
    }
  });

  it('fin_kyStart_ → ngay_dau_ky', () => {
    for (const vt of v('fin_kyStart_')) {
      expect(ngay_dau_ky(s(vt.dau_vao.args['ky'])), vt.id).toBe((vt.ket_qua as string) || '');
    }
  });

  it('ymd_ → ngay_trong_thang', () => {
    for (const vt of v('ymd_')) {
      const a = vt.dau_vao.args;
      expect(ngay_trong_thang(n(a['y']), n(a['m']), n(a['d'])), vt.id).toBe(vt.ket_qua);
    }
  });

  it('nextWorkday_ → ngay_lam_viec_ke_tiep', () => {
    for (const vt of v('nextWorkday_')) {
      expect(ngay_lam_viec_ke_tiep(s(vt.dau_vao.args['ngay']), ngay_le_cua(vt)), vt.id).toBe(
        vt.ket_qua,
      );
    }
  });

  it('hạn thanh toán thường → han_thanh_toan', () => {
    for (const vt of v('han_thanh_toan')) {
      const ra = han_thanh_toan(s(vt.dau_vao.args['ky']) as Ky, ngay_le_cua(vt), {
        han_thanh_toan_ngay: n(vt.dau_vao.args['han_thanh_toan_ngay']) || null,
      });
      expect(ra, vt.id).toBe(vt.ket_qua);
    }
  });

  it('quyDue_ → han_thu_quy', () => {
    for (const vt of v('quyDue_')) {
      const dv = dich_vu_khach(vt).find((x) => x.id === s(vt.dau_vao.args['idDVK']))!;
      const ra = han_thu_quy(dv, s(vt.dau_vao.args['ky']) as Ky, ngay_le_cua(vt), cau_hinh_phi(vt));
      expect(ra, vt.id).toBe(vt.ket_qua);
    }
  });

  it('rr_months_ → so_thang_tron', () => {
    for (const vt of v('rr_months_')) {
      const a = vt.dau_vao.args;
      expect(so_thang_tron(s(a['tu']), s(a['den'])), vt.id).toBe(vt.ket_qua as number);
    }
  });

  it('rr_workdays_ → cong_ngay_lam_viec', () => {
    for (const vt of v('rr_workdays_')) {
      const kq = vt.ket_qua as Record<string, string> | string;
      if (typeof kq === 'string') {
        const ra = cong_ngay_lam_viec(
          s(vt.dau_vao.args['ngay']),
          n(vt.dau_vao.args['so']),
          ngay_le_cua(vt),
        );
        expect(ra, vt.id).toBe(kq);
        continue;
      }
      const le = doc_ngay_le((vt.dau_vao.args['ngay_le'] as string[]) ?? []);
      const hom_nay = s(vt.dau_vao.args['hom_nay']);
      expect(cong_ngay_lam_viec(hom_nay, n(vt.dau_vao.args['han1']), le), vt.id).toBe(kq['han1']);
      expect(cong_ngay_lam_viec(hom_nay, n(vt.dau_vao.args['han2']), le), vt.id).toBe(kq['han2']);
    }
  });
});

/* ===================== G1–G4: phí ===================== */

describe('phí định kỳ', () => {
  it('priceTier_ → phi_bac_thang (số tiền)', () => {
    for (const vt of v('priceTier_')) {
      const khach = khach_theo_ma(vt).get(s(vt.dau_vao.args['maKH']))!;
      const ra = phi_bac_thang(
        bac_thang(vt),
        s(vt.dau_vao.args['maDV']),
        khach,
        n(vt.dau_vao.args['soHD']),
      );
      expect(ra.phi, vt.id).toBe((vt.ket_qua as { fee: number }).fee);
    }
  });

  it('priceFixed_ → gia_co_dinh_dich_vu', () => {
    for (const vt of v('priceFixed_')) {
      const khach = khach_theo_ma(vt).get(s(vt.dau_vao.args['maKH']))!;
      const ra = gia_co_dinh_dich_vu(gia_dich_vu(vt), s(vt.dau_vao.args['maDV']), khach);
      expect(ra, vt.id).toBe(vt.ket_qua);
    }
  });

  it('dv_catalog_ → danh_muc_dich_vu', () => {
    for (const vt of v('dv_catalog_')) {
      const ra = danh_muc_dich_vu(gia_dich_vu(vt), s(vt.dau_vao.args['maDV']));
      const cu = vt.ket_qua as Hang | null;
      if (!cu) {
        expect(ra, vt.id).toBeNull();
        continue;
      }
      expect(ra?.ten_dv, vt.id).toBe(s(cu['TenDV']));
      expect(ra?.don_gia, vt.id).toBe(n(cu['DonGia']));
      expect(ra?.cach_tinh_phi, vt.id).toBe(CACH_TINH[s(cu['CachTinhPhi'])] ?? null);
    }
  });

  it('calcFee_ → tinh_phi (mọi số tiền)', () => {
    const vectors = v('calcFee_');
    expect(vectors.length).toBeGreaterThanOrEqual(40);
    for (const vt of vectors) {
      const khach = khach_theo_ma(vt).get(s(vt.dau_vao.args['maKH']))!;
      const dv = dich_vu_khach(vt).find((x) => x.id === s(vt.dau_vao.args['idDVK']))!;
      const ra = tinh_phi(boi_canh(vt), khach, dv, s(vt.dau_vao.args['ky']) as KyThu);
      const cu = vt.ket_qua as Hang;
      const mong_doi = {
        SoLuongHD: ra.so_luong_hd === null ? '' : ra.so_luong_hd,
        DonGia: ra.don_gia,
        PhuThu: ra.phu_thu,
        GiamGia: ra.giam_gia,
        SoTien: ra.so_tien,
        ThueVAT: ra.thue_vat ? NHAN_VAT[ra.thue_vat] : '0%',
        TienVAT: ra.tien_vat,
        TongTien: ra.tong_tien,
        ChoSoLieu: ra.cho_so_lieu,
        TenDV: ra.ten_dv,
      };
      const cu_so = {
        SoLuongHD: cu['SoLuongHD'] === '' ? '' : n(cu['SoLuongHD']),
        DonGia: n(cu['DonGia']),
        PhuThu: n(cu['PhuThu']),
        GiamGia: n(cu['GiamGia']),
        SoTien: n(cu['SoTien']),
        ThueVAT: s(cu['ThueVAT']),
        TienVAT: n(cu['TienVAT']),
        TongTien: n(cu['TongTien']),
        ChoSoLieu: Boolean(cu['ChoSoLieu']),
        TenDV: s(cu['TenDV']),
      };
      if (KHAC_CO_CHU_DICH.has(vt.id)) {
        expect(mong_doi, vt.id).not.toEqual(cu_so);
      } else {
        expect(mong_doi, `${vt.id}: ${vt.mo_ta}`).toEqual(cu_so);
      }
    }
  });
});

/* ===================== G7, G8: lập và tính lại ===================== */

describe('lập và tính lại công nợ', () => {
  it('debt_generate_ → lap_cong_no_thang (số dòng và tổng tiền)', () => {
    const vectors = v('debt_generate_');
    expect(vectors.length).toBeGreaterThanOrEqual(20);
    for (const vt of vectors) {
      const cu = vt.ket_qua as { congNo: number; tongTien: number; loi?: string };
      if (!Array.isArray(vt.ket_qua) && cu.loi) continue;
      // `debt_generateRange_` chạy nhiều tháng liên tiếp: dòng vừa tạo phải chặn trùng cho tháng sau.
      const tho = vt.dau_vao.args['thang'];
      const cac_thang = Array.isArray(tho) ? tho.map(s) : [s(tho)];
      const da_co: CongNoDaCo[] = hang(vt, 'CongNo').map((r) => ({
        khach_hang_id: s(r['MaKH']),
        ma_dv: s(r['MaDV']) || null,
        ky: s(r['Ky']),
      }));
      const theo_thang: { congNo: number; tongTien: number }[] = [];
      const dong_dich_vu_dong: { id: string; den_ngay: string }[] = [];
      for (const thang of cac_thang) {
        const ra = lap_cong_no_thang({
          thang: thang as Ky,
          khach: [...khach_theo_ma(vt).values()],
          dich_vu_khach: dich_vu_khach(vt),
          cong_no_da_co: da_co,
          boi_canh: boi_canh(vt),
          ngay_le: ngay_le_cua(vt),
          chi_khach_hang_id: s(vt.dau_vao.args['maKH']) || null,
        });
        theo_thang.push({ congNo: ra.dong.length, tongTien: ra.tong_tien });
        dong_dich_vu_dong.push(...ra.dich_vu_ket_thuc);
        for (const d of ra.dong) {
          da_co.push({
            khach_hang_id: d.khach_hang_id,
            ma_dv: d.ma_dv,
            ky: d.ky,
            kh_dich_vu_id: d.kh_dich_vu_id,
          });
        }
      }
      const mong_doi = Array.isArray(vt.ket_qua) ? theo_thang : theo_thang[0];
      expect(mong_doi, `${vt.id}: ${vt.mo_ta}`).toEqual(
        Array.isArray(vt.ket_qua)
          ? (vt.ket_qua as { congNo: number; tongTien: number }[]).map((x) => ({
              congNo: x.congNo,
              tongTien: x.tongTien,
            }))
          : { congNo: cu.congNo, tongTien: cu.tongTien },
      );
      // Dịch vụ "1 lần" bị đóng: hệ cũ ghi `DenNgay = sv.DenNgay || ymd_(y, m, 31)`, tức ngày
      // cuối tháng **thật**. So với thao tác ghi `KH_DichVu` mà harness đã chép lại.
      const cu_dong = (vt.ghi ?? [])
        .filter((g) => g.bang === 'KH_DichVu' && g.du_lieu?.['TrangThai'] === 'Kết thúc')
        .map((g) => ({ id: s(g.id), den_ngay: s(g.du_lieu?.['DenNgay']) }));
      expect(dong_dich_vu_dong, `${vt.id}: đóng dịch vụ 1 lần`).toEqual(cu_dong);
    }
  });

  it('debt_recalc_ → tinh_lai_cong_no (số dòng đổi)', () => {
    for (const vt of v('debt_recalc_')) {
      const khach = khach_theo_ma(vt).get(s(vt.dau_vao.args['maKH']))!;
      const ra = tinh_lai_cong_no({
        khach,
        ky: s(vt.dau_vao.args['ky']) as KyThu,
        cong_no: hang(vt, 'CongNo').map((r): CongNoDeTinhLai => ({
          id: s(r['MaCN']),
          khach_hang_id: s(r['MaKH']),
          ky: s(r['Ky']) as KyThu,
          ma_dv: s(r['MaDV']) || null,
          da_thu: n(r['DaThu']),
          giam_tru: n(r['GiamTru']),
          trang_thai: TT_CN[s(r['TrangThai'])] ?? 'chua_thu',
          han_tt: s(r['HanTT']) || null,
        })),
        dich_vu_khach: dich_vu_khach(vt),
        boi_canh: boi_canh(vt),
        ngay_le: ngay_le_cua(vt),
      });
      expect(ra.length, `${vt.id}: ${vt.mo_ta}`).toBe(vt.ket_qua as number);
    }
  });
});

/* ===================== G9–G12: trạng thái, thu, giảm trừ ===================== */

describe('trạng thái và thu tiền', () => {
  it('debtStatus_ → trang_thai_cong_no', () => {
    for (const vt of v('debtStatus_')) {
      for (const c of vt.ket_qua as { tong: number; da_thu: number; trang_thai: string }[]) {
        expect(trang_thai_cong_no(c.tong, c.da_thu), JSON.stringify(c)).toBe(TT_CN[c.trang_thai]);
      }
    }
  });

  it('cn_tinh_ → tinh_dong_cong_no', () => {
    for (const vt of v('cn_tinh_')) {
      for (const c of vt.ket_qua as Hang[]) {
        const ra = tinh_dong_cong_no({
          tong_tien: n(c['TongTien']) || n(c['ConLai']) + n(c['DaThu']),
          da_thu: n(c['DaThu']),
          giam_tru: n(c['GiamTru']),
        });
        expect(
          { ConLai: ra.con_lai, DaThu: ra.da_thu, TrangThai: ra.trang_thai },
          JSON.stringify(c),
        ).toEqual({
          ConLai: n(c['ConLai']),
          DaThu: n(c['DaThu']),
          TrangThai: TT_CN[s(c['TrangThai'])],
        });
      }
    }
  });

  it('debt_view_ → tuoi_no', () => {
    for (const vt of v('debt_view_')) {
      const cn = hang(vt, 'CongNo');
      for (const c of vt.ket_qua as Hang[]) {
        const r = cn.find((x) => s(x['MaCN']) === s(c['ma']))!;
        const ra = tuoi_no({
          con_lai: n(r['ConLai']),
          han_tt: s(r['HanTT']) || null,
          hom_nay: vt.hom_nay,
        });
        expect({ so_ngay_qua_han: ra.so_ngay_qua_han, tuoi_no: ra.tuoi_no }, s(c['ma'])).toEqual({
          so_ngay_qua_han: n(c['so_ngay_qua_han']),
          tuoi_no: TUOI_NO[s(c['tuoi_no'])],
        });
      }
    }
  });

  it('debt_quickPay_ → phan_bo_thu', () => {
    for (const vt of v('debt_quickPay_')) {
      const p = vt.dau_vao.args['p'] as Hang;
      const chon_ma = (p['maCN'] as string[]) ?? [];
      const dong: CongNoDeThu[] = hang(vt, 'CongNo')
        .filter((r) => chon_ma.includes(s(r['MaCN'])))
        .map((r) => ({
          id: s(r['MaCN']),
          khach_hang_id: s(r['MaKH']),
          ky: s(r['Ky']) as KyThu,
          han_tt: s(r['HanTT']) || null,
          con_lai: n(r['ConLai']),
          trang_thai: TT_CN[s(r['TrangThai'])] ?? 'chua_thu',
        }));
      const cu = vt.ket_qua as Hang;
      const so_tien = p['soTien'] === '' || p['soTien'] === undefined ? null : n(p['soTien']);
      const ngay = { ngay_thu: s(p['ngay']) || null, hom_nay: vt.hom_nay };
      if (cu['loi']) {
        expect(() => phan_bo_thu(dong, so_tien, ngay), `${vt.id}: ${vt.mo_ta}`).toThrow(
          LoiNghiepVu,
        );
        continue;
      }
      const ra = phan_bo_thu(dong, so_tien, ngay);
      expect(ra.so_tien, vt.id).toBe(n(cu['SoTien']));
      const ds = ra.phan_bo.map((x) => `${x.cong_no_id}:${x.so_tien}`).join(', ');
      expect(ds, `${vt.id}: ${vt.mo_ta}`).toBe(s(cu['DanhSachCN']));
    }
  });

  it('cn_adjust_ → kiem_giam_tru', () => {
    for (const vt of v('cn_adjust_')) {
      const p = vt.dau_vao.args['p'] as Hang;
      const user = vt.dau_vao.args['user'] as Hang;
      const r = hang(vt, 'CongNo').find((x) => s(x['MaCN']) === s(p['maCN']));
      // Dòng không tồn tại: tra cứu là việc của tầng dữ liệu, domain không kiểm.
      if (!r) continue;
      const cu = vt.ket_qua as Hang;
      const goi = () =>
        kiem_giam_tru({
          tong_tien: n(r['TongTien']),
          da_thu: n(r['DaThu']),
          trang_thai: TT_CN[s(r['TrangThai'])] ?? 'chua_thu',
          so_tien: n(p['soTien']),
          loai: s(p['loai']),
          ly_do: s(p['lyDo']),
          // Hệ cũ chặn theo vai trò Admin; hệ mới theo mã quyền CN_GIAMTRU (Q13).
          co_quyen: s(user['VaiTro']) === 'Admin',
        });
      if (cu['loi']) {
        expect(goi, `${vt.id}: ${vt.mo_ta}`).toThrow(LoiNghiepVu);
        continue;
      }
      const ra = goi();
      expect(
        { GiamTru: ra.giam_tru, ConLai: ra.con_lai, TrangThai: ra.trang_thai },
        `${vt.id}: ${vt.mo_ta}`,
      ).toEqual({
        GiamTru: n(cu['GiamTru']),
        ConLai: n(cu['ConLai']),
        TrangThai: TT_CN[s(cu['TrangThai'])],
      });
    }
  });

  it('cn_quyGroup_ → gom_quy_de_nghi_tt', () => {
    for (const vt of v('cn_quyGroup_')) {
      const moi_dong = hang(vt, 'CongNo').map((r) => {
        const ky = s(r['Ky']);
        // Hệ cũ đánh dấu "thu theo quý" bằng câu trong `DienGiai`; hệ mới có cột `quy_thu`.
        const theo_quy = /Thu theo Quý/.test(s(r['DienGiai']));
        return {
          id: s(r['MaCN']),
          khach_hang_id: s(r['MaKH']),
          quy_thu: theo_quy && /^\d{4}-\d{2}$/.test(ky) ? quy_cua_thang(ky as Ky) : null,
          con_lai: n(r['ConLai']),
          trang_thai: TT_CN[s(r['TrangThai'])] ?? 'chua_thu',
        };
      });
      const ma_chon = vt.dau_vao.args['maCN'] as string[];
      const chon = moi_dong.filter((x) => ma_chon.includes(x.id));
      const ra = gom_quy_de_nghi_tt(chon, moi_dong).map((x) => x.id);
      expect(ra, `${vt.id}: ${vt.mo_ta}`).toEqual(vt.ket_qua);
    }
  });
});

/* ===================== G13: sổ và đối chiếu ===================== */

function cong_no_so(vt: Vector): CongNoSo[] {
  return hang(vt, 'CongNo').map((r) => {
    const dien_giai = s(r['DienGiai']);
    const nguon = dien_giai.startsWith('[DVK')
      ? 'phi_dinh_ky'
      : dien_giai.startsWith('[NOCU]')
        ? 'no_cu'
        : 'nhap_tay';
    return {
      id: s(r['MaCN']),
      ma: s(r['MaCN']),
      nguon,
      ky: s(r['Ky']),
      tong_tien: n(r['TongTien']),
      da_thu: n(r['DaThu']),
      giam_tru: n(r['GiamTru']),
      han_tt: s(r['HanTT']) || null,
      trang_thai: TT_CN[s(r['TrangThai'])] ?? 'chua_thu',
      dien_giai,
      so_hd_xuat: s(r['SoHDXuat']),
    };
  });
}

function phieu_so(vt: Vector): PhieuThanhToanSo[] {
  return hang(vt, 'ThanhToan')
    .filter((r) => s(r['DoiTuong']) === 'Khách hàng')
    .map((r) => ({
      ma: s(r['MaTT']),
      ngay: s(r['NgayTT']),
      loai: s(r['Loai']) === 'Chi' ? 'chi' : 'thu',
      so_tien: n(r['SoTien']),
      hinh_thuc: s(r['HinhThuc']),
      don_hang_id: s(r['MaDon']) || null,
      phan_bo: s(r['DanhSachCN'])
        ? s(r['DanhSachCN'])
            .split(',')
            .map((x) => x.trim())
            .filter(Boolean)
            .map((x) => {
              const [ma, tien] = x.split(':');
              return { cong_no_ma: s(ma), so_tien: n(tien) };
            })
        : [],
    }));
}

function don_hang_so(vt: Vector) {
  return hang(vt, 'DonHang').map((r) => ({
    ma: s(r['MaDon']),
    ngay: s(r['NgayDangKy']) || s(r['NgayTao']),
    tong_tien: n(r['TongTien']),
    da_thu: n(r['DaThu']),
    da_huy: s(r['TrangThai']) === 'Hủy',
  }));
}

function dong_rut_gon(d: { ngay: string; loai: string; ma: string; tien: number }) {
  return { ngay: d.ngay, loai: d.loai === 'ps' ? 'PS' : 'TT', ma: d.ma, tien: d.tien };
}

function dong_cu_rut_gon(d: Hang) {
  return { ngay: s(d['ngay']), loai: s(d['loai']), ma: s(d['ma']), tien: n(d['tien']) };
}

describe('sổ chi tiết và đối chiếu', () => {
  it('fin_ledger_ → so_chi_tiet (ngày, loại, mã, tiền)', () => {
    for (const vt of v('fin_ledger_')) {
      const ra = so_chi_tiet({
        cong_no: cong_no_so(vt),
        phieu: phieu_so(vt),
        don_hang: don_hang_so(vt),
        hom_nay: vt.hom_nay,
      }).map(dong_rut_gon);
      const cu = (vt.ket_qua as Hang[]).map(dong_cu_rut_gon);
      if (KHAC_CO_CHU_DICH.has(vt.id)) {
        expect(ra, vt.id).not.toEqual(cu);
        // Q10: chỉ thêm đúng một dòng giảm trừ phía TT, phần còn lại khớp.
        expect(ra.length, vt.id).toBe(cu.length + 1);
      } else {
        expect(ra, `${vt.id}: ${vt.mo_ta}`).toEqual(cu);
      }
    }
  });

  it('fin_reconcile_ → doi_chieu (bốn số và danh sách dòng)', () => {
    for (const vt of v('fin_reconcile_')) {
      const ra = doi_chieu({
        dong: so_chi_tiet({
          cong_no: cong_no_so(vt),
          phieu: phieu_so(vt),
          don_hang: don_hang_so(vt),
          hom_nay: vt.hom_nay,
        }),
        tu: s(vt.dau_vao.args['tu']) || null,
        den: s(vt.dau_vao.args['den']) || null,
        hom_nay: vt.hom_nay,
      });
      const cu = vt.ket_qua as Hang;
      expect(
        {
          tu: ra.tu,
          den: ra.den,
          dauKy: ra.dau_ky,
          phatSinh: ra.phat_sinh,
          daThu: ra.da_thu,
          cuoiKy: ra.cuoi_ky,
          ps: ra.ps.map(dong_rut_gon),
          tt: ra.tt.map(dong_rut_gon),
        },
        `${vt.id}: ${vt.mo_ta}`,
      ).toEqual({
        tu: s(cu['tu']),
        den: s(cu['den']),
        dauKy: n(cu['dauKy']),
        phatSinh: n(cu['phatSinh']),
        daThu: n(cu['daThu']),
        cuoiKy: n(cu['cuoiKy']),
        ps: (cu['ps'] as Hang[]).map(dong_cu_rut_gon),
        tt: (cu['tt'] as Hang[]).map(dong_cu_rut_gon),
      });
    }
  });
});

/* ===================== G14–G17: nhắc nợ, gia hạn, rủi ro ===================== */

function cau_hinh_nhac(vt: Vector): CauHinhNhacNo {
  return doc_cau_hinh_nhac_no(cai_dat(vt)['NhacNo_CauHinh'] ?? '');
}

describe('nhắc nợ', () => {
  it('fin_due_ → han_hieu_luc', () => {
    for (const vt of v('fin_due_')) {
      const cn = hang(vt, 'CongNo');
      for (const c of vt.ket_qua as Hang[]) {
        const r = cn.find((x) => s(x['MaCN']) === s(c['ma']))!;
        expect(
          han_hieu_luc({ han_tt: s(r['HanTT']), han_gia_han: s(r['HanGiaHan']) }),
          s(c['ma']),
        ).toBe(s(c['han']));
      }
    }
  });

  it('fin_overdue_ → khoan_qua_han', () => {
    for (const vt of v('fin_overdue_')) {
      const ra = khoan_qua_han({
        cong_no: cong_no_qua_han(vt),
        don_hang: hang(vt, 'DonHang').map((r) => ({
          id: s(r['MaDon']),
          ma: s(r['MaDon']),
          khach_hang_id: s(r['MaKH']),
          ngay_giao: s(r['NgayGiao']) || null,
          ngay_dang_ky: s(r['NgayDangKy']) || null,
          con_lai: n(r['ConLai']),
          da_huy: s(r['TrangThai']) === 'Hủy',
        })),
        hom_nay: vt.hom_nay,
        cau_hinh: cau_hinh_nhac(vt),
        khach_hang_id: s(vt.dau_vao.args['maKH']) || null,
      }).map((x) => ({
        loai: x.loai === 'cong_no' ? 'CN' : 'DH',
        ma: x.ma,
        han: x.han,
        con: x.con_lai,
        tre: x.so_ngay_tre,
      }));
      const cu = (vt.ket_qua as Hang[]).map((c) => ({
        loai: s(c['loai']),
        ma: s(c['ma']),
        han: s(c['han']),
        con: n(c['con']),
        tre: n(c['tre']),
      }));
      expect(ra, `${vt.id}: ${vt.mo_ta}`).toEqual(cu);
    }
  });

  it('fin_nnDaily_ → chon_moc_nhac (khách nào, mốc nào, tổng bao nhiêu)', () => {
    for (const vt of v('fin_nnDaily_')) {
      const cau_hinh = cau_hinh_nhac(vt);
      const khach: KhachNhacNo[] = hang(vt, 'KhachHang').map((r) => ({
        id: s(r['MaKH']),
        email: s(r['Email']) || null,
        trang_thai: TT_KH[s(r['TrangThai'])] ?? null,
      }));
      const da_gui: ThuNhacDaGui[] = hang(vt, 'NhacNo').map((r) => ({
        khach_hang_id: s(r['MaKH']),
        tu_dong: s(r['Loai']) === 'Tự động',
        moc: n(r['Moc']),
        ngay: s(r['NgayGio']).slice(0, 10),
      }));
      const ra = chon_moc_nhac({
        khach,
        khoan: khoan_qua_han({
          cong_no: cong_no_qua_han(vt),
          hom_nay: vt.hom_nay,
          cau_hinh,
        }),
        da_gui,
        hom_nay: vt.hom_nay,
        cau_hinh,
      });
      const cu = ((vt.ghi as { bang: string; kieu: string; du_lieu: Hang }[]) ?? [])
        .filter((g) => g.bang === 'NhacNo' && g.kieu === 'them')
        .map((g) => ({
          khach: s(g.du_lieu['MaKH']),
          moc: n(g.du_lieu['Moc']),
          tong: n(g.du_lieu['SoTien']),
        }));
      expect(
        ra.gui.map((x) => ({ khach: x.khach_hang_id, moc: x.moc, tong: x.tong_no })),
        `${vt.id}: ${vt.mo_ta}`,
      ).toEqual(cu);
    }
  });
});

describe('gia hạn và rủi ro nợ', () => {
  it('gh_request_ → de_nghi_gia_han', () => {
    for (const vt of v('gh_request_')) {
      const p = vt.dau_vao.args['p'] as Hang;
      const user = vt.dau_vao.args['user'] as Hang;
      const kr = hang(vt, 'KhachHang').find((x) => s(x['MaKH']) === s(p['maKH']))!;
      const ids = (p['ids'] as string[]) ?? [];
      const khoan = hang(vt, 'CongNo')
        .filter((r) => ids.includes(s(r['MaCN'])))
        .map((r) => ({
          id: s(r['MaCN']),
          ma: s(r['MaCN']),
          khach_hang_id: s(r['MaKH']),
          con_lai: n(r['ConLai']),
          han_tt: s(r['HanTT']) || null,
          han_gia_han: s(r['HanGiaHan']) || null,
          gia_han_lan: n(r['GiaHanLan']),
        }));
      const dang_cho = new Set(
        hang(vt, 'GiaHanTT')
          .filter((r) => s(r['TrangThai']) === 'Chờ duyệt')
          .flatMap((r) =>
            s(r['DsCN'])
              .split(',')
              .map((x) => x.trim()),
          ),
      );
      const nguoi_dung: NguoiDungCay[] = hang(vt, 'NguoiDung').map((r) => ({
        id: s(r['MaND']),
        quan_ly_id: s(r['QuanLyTrucTiep']) || null,
      }));
      const cu = vt.ket_qua as Hang;
      const goi = () =>
        de_nghi_gia_han({
          khach: {
            id: s(kr['MaKH']),
            truong_nhom_id: s(kr['TruongNhom']) || null,
            nv_phu_trach_id: s(kr['NV_PhuTrach']) || null,
          },
          khoan,
          han_moi: s(p['hanMoi']),
          thoa_thuan: s(p['thoaThuan']),
          nguoi_de_nghi_id: s(user['MaND']),
          hom_nay: vt.hom_nay,
          dang_cho_duyet: dang_cho,
          nguoi_dung,
        });
      if (cu['loi']) {
        expect(goi, `${vt.id}: ${vt.mo_ta}`).toThrow(LoiNghiepVu);
        continue;
      }
      const ra = goi();
      expect(
        {
          CapDuyet: ra.cap_duyet === 'giam_doc' ? 'Giám đốc' : 'Trưởng nhóm',
          DsCN: ra.cong_no_id.join(','),
          HanCu: ra.han_cu,
          HanMoi: ra.han_moi,
          Lan: ra.lan,
          SoTien: ra.so_tien,
          NguoiDuyet: ra.nguoi_duyet_du_kien ?? '',
        },
        `${vt.id}: ${vt.mo_ta}`,
      ).toEqual({
        CapDuyet: s(cu['CapDuyet']),
        DsCN: s(cu['DsCN']),
        HanCu: s(cu['HanCu']),
        HanMoi: s(cu['HanMoi']),
        Lan: n(cu['Lan']),
        SoTien: n(cu['SoTien']),
        NguoiDuyet: s(cu['NguoiDuyet']),
      });
    }
  });

  it('rr_scan_ → quet_rui_ro', () => {
    for (const vt of v('rr_scan_')) {
      const ra = quet_rui_ro({
        cong_no: cong_no_qua_han(vt),
        hen_tra: hang(vt, 'NhacNo').map((r) => ({
          khach_hang_id: s(r['MaKH']),
          hen_tra: s(r['HenTra']) || null,
        })),
        hom_nay: vt.hom_nay,
        cau_hinh: { ...CAU_HINH_QUET_NHU_HE_CU },
      });
      const cu = vt.ket_qua as Record<string, Hang>;
      const ra_tho: Record<string, unknown> = {};
      for (const [ma, h] of ra) {
        ra_tho[ma] = {
          tong: h.tong_no,
          oldest: h.no_som_nhat,
          thang: h.so_thang,
          so: h.so_khoan,
          loHen: h.lo_hen,
          muc: h.muc,
        };
      }
      const cu_tho: Record<string, unknown> = {};
      for (const [ma, h] of Object.entries(cu)) {
        cu_tho[ma] = {
          tong: n(h['tong']),
          oldest: s(h['oldest']),
          thang: n(h['thang']),
          so: n(h['so']),
          loHen: n(h['loHen']),
          muc: n(h['muc']),
        };
      }
      expect(ra_tho, `${vt.id}: ${vt.mo_ta}`).toEqual(cu_tho);
    }
  });
});

/** Hệ cũ bật quét rủi ro mặc định; hệ mới mặc định tắt (Q16), nên golden truyền `bat: true`. */
const CAU_HINH_QUET_NHU_HE_CU = {
  bat: true,
  m1: 3,
  m2: 6,
  m3: 12,
  nguong: 500_000,
  han1: 7,
  han2: 15,
  han3: 7,
  han_tb2: 15,
  gui_tb: true,
  tao_viec: true,
  lo_hen: 2,
  nguong_gd: 10_000_000,
  ngay_gd: 60,
  toi_da_lan: 2,
} as const;
