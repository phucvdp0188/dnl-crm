/**
 * Màn Hiệu suất (K25, menu 19): khối lượng, đúng hạn, thời gian xử lý, điểm tắc. Viết lại
 * `Workflow.js:perf_stats_` và phần kỳ của `Bosung.js:bs_range_` (bản 3.16.30). Thuần: không I/O.
 */
import { ngay_trong_thang, so_ngay_giua } from './ky.js';
import type { MangNguoiDung } from './nguoi-dung.js';
import { VAI_TRO_NHAN_VIEN } from './nguoi-dung.js';
import type { MaVaiTro } from './phan-quyen.js';

/**
 * `bs_range_`: m0/m1 tháng này/trước, q0/q1 quý, y0/y1 năm, y3/y5 nhiều năm, c tự chọn. Mã lạ hoặc thiếu
 * ngày: từ đầu tháng đến hôm nay.
 */
export function khoang_hieu_suat(
  ky: string | undefined,
  hom_nay: string,
  tu?: string,
  den?: string,
): { tu: string; den: string } {
  const y = Number(hom_nay.slice(0, 4));
  const m = Number(hom_nay.slice(5, 7));
  const q = Math.ceil(m / 3);
  const thang = (nam: number, tu_thang: number, den_thang: number) => ({
    tu: ngay_trong_thang(nam, tu_thang, 1),
    den: ngay_trong_thang(nam, den_thang, 31),
  });
  const mac_dinh = { tu: `${hom_nay.slice(0, 8)}01`, den: hom_nay };
  switch (ky || 'm0') {
    case 'm0':
      return thang(y, m, m);
    case 'm1':
      return m === 1 ? thang(y - 1, 12, 12) : thang(y, m - 1, m - 1);
    case 'q0':
      return thang(y, q * 3 - 2, q * 3);
    case 'q1':
      return q === 1 ? thang(y - 1, 10, 12) : thang(y, q * 3 - 5, q * 3 - 3);
    case 'y0':
      return thang(y, 1, 12);
    case 'y1':
      return thang(y - 1, 1, 12);
    case 'y3':
      return { tu: `${y - 2}-01-01`, den: hom_nay };
    case 'y5':
      return { tu: `${y - 4}-01-01`, den: hom_nay };
    case 'c': {
      const t = (tu ?? '').slice(0, 10);
      return t ? { tu: t, den: (den ?? '').slice(0, 10) } : mac_dinh;
    }
    default:
      return mac_dinh;
  }
}

export interface NguoiHieuSuat {
  id: string;
  ten: string;
  vai_tro: MaVaiTro;
  mang: MangNguoiDung;
  dang_lam: boolean;
}

export interface ViecHieuSuat {
  code: string;
  nguoi_thuc_hien: string | null;
  danh_muc: string | null;
  trang_thai: string;
  han: string | null;
  ngay_hoan_thanh: string | null;
  bat_dau: string | null;
  ngay_tao: string | null;
  cho_viec: readonly string[];
}

/** `lich_su` của báo cáo: cờ lấy từ nhãn nguyên văn bằng `co_hieu_suat_bao_cao`. */
export interface LichSuHieuSuat {
  ma_bc: string;
  luc: string;
  tra_ve: boolean;
  hoan_tat: boolean;
}

export const co_hieu_suat_bao_cao = (nhan: string) => ({
  tra_ve: /trả về|từ chối/i.test(nhan),
  hoan_tat: /^hoàn tất/i.test(nhan),
});

export interface DuLieuHieuSuat {
  hom_nay: string;
  nguoi: readonly NguoiHieuSuat[];
  viec: readonly ViecHieuSuat[];
  khach: readonly {
    trang_thai: string | null;
    ma_kh: string;
    nv_phu_trach: string | null;
    nv_phap_ly: string | null;
  }[];
  hoa_don: readonly { ma_kh: string; ky: string; so_vao: number | null; so_ra: number | null }[];
  bao_cao: readonly {
    code: string;
    nguoi_lap: string | null;
    trang_thai: string;
    loai: string;
    ngay_lap: string | null;
  }[];
  lich_su: readonly LichSuHieuSuat[];
  de_xuat: readonly {
    code: string;
    ten_loai: string;
    nguoi_tao: string;
    nguoi_duyet: readonly string[];
    cho_duyet: boolean;
    /** Ngày tạo và mọi mốc duyệt, chuyển tiếp. */
    moc: readonly string[];
  }[];
}

export interface NguoiXemHieuSuat {
  id: string;
  la_admin: boolean;
  /** Quyền `HQ_XEM` (Admin luôn có). */
  xem_nhom: boolean;
  /** `scopeUsers_`. */
  pham_vi: ReadonlySet<string>;
}

export interface DongHieuSuat {
  nguoi: string;
  ten: string;
  vai_tro: MaVaiTro;
  mang: MangNguoiDung;
  xong: number;
  dung_han: number;
  tre: number;
  dang_mo: number;
  qua_han: number;
  khach: number;
  khach_pl: number;
  hoa_don: number;
  bc_tra_ve: number;
  bc_xong: number;
  dx_cho: number;
  ty_le: number | null;
  tg_tb: number | null;
}

export interface DanhMucHieuSuat {
  danh_muc: string;
  xong: number;
  dung_han: number;
  dang_mo: number;
  qua_han: number;
  ty_le: number | null;
  tg_tb: number | null;
}

export interface DiemTac {
  loai: 'bao_cao' | 'de_xuat';
  /** Báo cáo: trạng thái đang dừng · đề xuất: người đang phải duyệt. */
  khoa: string;
  so: number;
  lau_nhat: number;
  vi_du: string;
  tb_ngay: number;
}

export interface BaoCaoHieuSuat {
  tu: string;
  den: string;
  xem_nhom: boolean;
  hoa_don_ky: string;
  tong: {
    xong: number;
    ty_le: number | null;
    dang_mo: number;
    qua_han: number;
    tg_tb: number | null;
    cho_buoc: number;
  };
  nhan_vien: DongHieuSuat[];
  danh_muc: DanhMucHieuSuat[];
  diem_tac: DiemTac[];
  xu_huong: { ky: string; xong: number; ty_le: number | null }[];
  ds_nhan_vien: { id: string; ten: string }[];
}

const phan_tram_tron = (ok: number, tong: number) => (tong ? Math.round((ok * 100) / tong) : null);
const trung_binh = (tong: number, n: number) => (n ? Math.round((tong * 10) / n) / 10 : null);
const ngay10 = (s: string) => s.slice(0, 10);
const cach_ngay = (den: string, tu: string) => so_ngay_giua(den, tu);
const DONG: readonly string[] = ['hoan_thanh', 'huy'];

/** `perf_stats_`. `ky_loc` từ `khoang_hieu_suat`; `loc_nguoi` chỉ xem một người. */
export function tinh_hieu_suat(
  dl: DuLieuHieuSuat,
  xem: NguoiXemHieuSuat,
  ky_loc: { tu: string; den: string },
  loc_nguoi?: string,
): BaoCaoHieuSuat {
  const t0 = dl.hom_nay;
  const { tu, den } = ky_loc;
  const trong_nhom = (u: NguoiHieuSuat) =>
    (VAI_TRO_NHAN_VIEN as readonly string[]).includes(u.vai_tro) &&
    u.dang_lam &&
    u.vai_tro !== 'AD';
  const duoc_xem = (id: string) => xem.la_admin || xem.pham_vi.has(id);
  let staff = dl.nguoi.filter(
    (u) => trong_nhom(u) && (xem.xem_nhom ? duoc_xem(u.id) : u.id === xem.id),
  );
  if (loc_nguoi) staff = staff.filter((u) => u.id === loc_nguoi);
  const ids = new Set(staff.map((u) => u.id));
  const trong_ky = (d: string) => {
    const x = ngay10(d);
    return !!x && x >= tu && x <= den;
  };

  type Dem = DongHieuSuat & { tong_ngay: number };
  const by = new Map<string, Dem>(
    staff.map((u) => [
      u.id,
      { nguoi: u.id, ten: u.ten, vai_tro: u.vai_tro, mang: u.mang, xong: 0, dung_han: 0, tre: 0, tong_ngay: 0, dang_mo: 0, qua_han: 0, khach: 0, khach_pl: 0, hoa_don: 0, bc_tra_ve: 0, bc_xong: 0, dx_cho: 0, ty_le: null, tg_tb: null }, // prettier-ignore
    ]),
  );
  const cat = new Map<string, DanhMucHieuSuat & { tong_ngay: number }>();
  const nam_cuoi = Number(den.slice(0, 4));
  const thang_cuoi = Number(den.slice(5, 7));
  const thang_6 = Array.from({ length: 6 }, (_, i) => {
    const so = nam_cuoi * 12 + thang_cuoi - 1 - (5 - i);
    return `${Math.floor(so / 12)}-${String((so % 12) + 1).padStart(2, '0')}`;
  });
  const thang = new Map(thang_6.map((k) => [k, { xong: 0, dung: 0 }]));

  for (const c of dl.viec) {
    const u = by.get(c.nguoi_thuc_hien ?? '');
    if (!u || c.trang_thai === 'huy') continue;
    const cn = c.danh_muc || 'Khác';
    let dm = cat.get(cn);
    if (!dm) {
      dm = { danh_muc: cn, xong: 0, dung_han: 0, tong_ngay: 0, dang_mo: 0, qua_han: 0, ty_le: null, tg_tb: null }; // prettier-ignore
      cat.set(cn, dm);
    }
    if (c.trang_thai === 'hoan_thanh' && c.ngay_hoan_thanh) {
      const xong_luc = c.ngay_hoan_thanh;
      const dung = !c.han || xong_luc <= c.han;
      const m = thang.get(xong_luc.slice(0, 7));
      if (m) {
        m.xong++;
        if (dung) m.dung++;
      }
      if (!trong_ky(xong_luc)) continue;
      const nd = Math.max(
        0,
        cach_ngay(ngay10(xong_luc), ngay10(c.bat_dau || c.ngay_tao || xong_luc)),
      );
      u.xong++;
      u.tong_ngay += nd;
      dm.xong++;
      dm.tong_ngay += nd;
      if (dung) {
        u.dung_han++;
        dm.dung_han++;
      } else u.tre++;
    } else if (c.trang_thai !== 'hoan_thanh') {
      u.dang_mo++;
      dm.dang_mo++;
      if (c.han && c.han < t0) {
        u.qua_han++;
        dm.qua_han++;
      }
    }
  }

  const kh_cua = new Map(dl.khach.map((k) => [k.ma_kh, k.nv_phu_trach]));
  for (const k of dl.khach) {
    if (k.trang_thai !== 'dang_hop_tac') continue;
    const kt = by.get(k.nv_phu_trach ?? '');
    if (kt) kt.khach++;
    const pl = by.get(k.nv_phap_ly ?? '');
    if (pl && k.nv_phap_ly !== k.nv_phu_trach) pl.khach_pl++;
  }
  // Số hóa đơn của tháng gần nhất có dữ liệu trong kỳ.
  const thang_den = den.slice(0, 7);
  let hd_ky = '';
  for (const h of dl.hoa_don) if (h.ky <= thang_den && h.ky > hd_ky) hd_ky = h.ky;
  for (const h of dl.hoa_don) {
    const u = by.get(kh_cua.get(h.ma_kh) ?? '');
    if (hd_ky && h.ky === hd_ky && u) u.hoa_don += (h.so_vao ?? 0) + (h.so_ra ?? 0);
  }

  const bc_theo_ma = new Map(dl.bao_cao.map((b) => [b.code, b]));
  const lan_cuoi = new Map<string, string>();
  for (const h of dl.lich_su) {
    if (h.luc > (lan_cuoi.get(h.ma_bc) ?? '')) lan_cuoi.set(h.ma_bc, h.luc);
    if (!trong_ky(h.luc)) continue;
    const u = by.get(bc_theo_ma.get(h.ma_bc)?.nguoi_lap ?? '');
    if (!u) continue;
    if (h.tra_ve) u.bc_tra_ve++;
    if (h.hoan_tat) u.bc_xong++;
  }

  type Tac = Omit<DiemTac, 'tb_ngay'> & { tong_ngay: number };
  const moi_tac = (loai: DiemTac['loai'], khoa: string): Tac => ({ loai, khoa, so: 0, tong_ngay: 0, lau_nhat: 0, vi_du: '' }); // prettier-ignore
  const cong_tac = (s: Tac, nd: number, vi_du: string) => {
    s.so++;
    s.tong_ngay += nd;
    if (nd >= s.lau_nhat) {
      s.lau_nhat = nd;
      s.vi_du = vi_du;
    }
  };
  // Điểm tắc 1: báo cáo đang dừng ở bước nào, bao lâu.
  const tac_bc = new Map<string, Tac>();
  for (const b of dl.bao_cao) {
    if (!b.nguoi_lap || !ids.has(b.nguoi_lap)) continue;
    if (['hoan_tat', 'nhap', 'huy'].includes(b.trang_thai) || b.trang_thai.startsWith('khong')) {
      continue;
    }
    const s = tac_bc.get(b.trang_thai) ?? moi_tac('bao_cao', b.trang_thai);
    tac_bc.set(b.trang_thai, s);
    const tu_luc = ngay10(lan_cuoi.get(b.code) || b.ngay_lap || t0);
    cong_tac(s, Math.max(0, cach_ngay(t0, tu_luc)), `${b.code} · ${b.loai}`);
  }
  // Điểm tắc 2: đề xuất chờ duyệt theo người duyệt.
  const tac_dx = new Map<string, Tac>();
  for (const d of dl.de_xuat) {
    if (!d.cho_duyet) continue;
    const moc = d.moc.reduce((a, x) => (x > a ? x : a), '') || t0;
    const nd = Math.max(0, cach_ngay(t0, ngay10(moc)));
    for (const id of d.nguoi_duyet) {
      const u = by.get(id);
      if (u) u.dx_cho++;
      const thay = xem.xem_nhom ? duoc_xem(id) || ids.has(d.nguoi_tao) : id === xem.id;
      if (!thay) continue;
      const s = tac_dx.get(id) ?? moi_tac('de_xuat', id);
      tac_dx.set(id, s);
      cong_tac(s, nd, `${d.code} · ${d.ten_loai}`);
    }
  }
  // Điểm tắc 3: việc đang chờ bước trước.
  const viec_theo_ma = new Map(dl.viec.map((c) => [c.code, c]));
  const cho_buoc = dl.viec.filter(
    (c) =>
      by.has(c.nguoi_thuc_hien ?? '') &&
      !DONG.includes(c.trang_thai) &&
      c.cho_viec.some((id) => {
        const x = viec_theo_ma.get(id);
        return !!x && !DONG.includes(x.trang_thai);
      }),
  ).length;

  const nhan_vien = [...by.values()]
    .map(({ tong_ngay, ...u }) => ({
      ...u,
      ty_le: phan_tram_tron(u.dung_han, u.xong),
      tg_tb: trung_binh(tong_ngay, u.xong),
    }))
    .sort((a, b) => b.xong - a.xong || b.dang_mo - a.dang_mo);
  const danh_muc = [...cat.values()]
    .map(({ tong_ngay, ...c }) => ({
      ...c,
      ty_le: phan_tram_tron(c.dung_han, c.xong),
      tg_tb: trung_binh(tong_ngay, c.xong),
    }))
    .sort((a, b) => b.qua_han - a.qua_han || b.xong - a.xong);
  const diem_tac = [...tac_bc.values(), ...tac_dx.values()]
    .map(({ tong_ngay, ...s }) => ({ ...s, tb_ngay: trung_binh(tong_ngay, s.so) ?? 0 }))
    .sort((a, b) => b.tb_ngay - a.tb_ngay || b.so - a.so);

  const tong = { xong: 0, dung: 0, mo: 0, qua: 0, ngay: 0 };
  for (const u of nhan_vien) {
    tong.xong += u.xong;
    tong.dung += u.dung_han;
    tong.mo += u.dang_mo;
    tong.qua += u.qua_han;
    // Hệ cũ cộng từ trung bình đã làm tròn của từng người.
    tong.ngay += (u.tg_tb ?? 0) * u.xong;
  }

  return {
    tu,
    den,
    xem_nhom: xem.xem_nhom,
    hoa_don_ky: hd_ky,
    tong: {
      xong: tong.xong,
      ty_le: phan_tram_tron(tong.dung, tong.xong),
      dang_mo: tong.mo,
      qua_han: tong.qua,
      tg_tb: trung_binh(tong.ngay, tong.xong),
      cho_buoc,
    },
    nhan_vien,
    danh_muc,
    diem_tac,
    xu_huong: thang_6.map((k) => {
      const x = thang.get(k)!;
      return { ky: k, xong: x.xong, ty_le: phan_tram_tron(x.dung, x.xong) };
    }),
    ds_nhan_vien: xem.xem_nhom
      ? dl.nguoi
          .filter((u) => trong_nhom(u) && duoc_xem(u.id))
          .map((u) => ({ id: u.id, ten: u.ten }))
      : [],
  };
}
