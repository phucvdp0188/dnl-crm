/**
 * Dữ liệu Bảng việc từ các bảng của hệ mới (ADR-008 mục 3.6) cho `verify`: một bộ chuyển dùng chung cho
 * kết quả `transform` (jsonl) và DB (`to_jsonb`), để điểm tính từ hai phía so được với nhau.
 * Công thức là của `@dnl/domain` (`bang-viec.ts`), ở đây chỉ dựng đầu vào.
 */
import {
  bang_cua_nhan_vien,
  buoc_cua_viec,
  dem_bi_tra_ve,
  diem_bang_viec,
  diem_chat_luong,
  loai_khach_bang_viec,
  ngay_trong_thang,
  viec_trong_thang,
  type CauHinhBangViec,
  type DiemBangViec,
  type DichVuCuaKhach,
  type DuLieuThang,
  type KhachSinhViec,
  type MauChoBang,
  type SoCauHinh,
  type ThemBo,
  type ViecBang,
  type ViecThongBao,
} from '@dnl/domain';

export type Dong = Record<string, unknown>;
/** Tên bảng (`ops.cong_viec`…) → các dòng, cột như trong DB. */
export type CacBang = ReadonlyMap<string, readonly Dong[]>;

const s = (x: unknown) => (x == null ? '' : String(x));
const hoac_null = (x: unknown) => (x == null || x === '' ? null : String(x));
const so = (x: unknown) => Number(x ?? 0) || 0;
const so_null = (x: unknown) => (x == null || x === '' ? null : Number(x));

/**
 * Thời điểm → `yyyy-MM-dd HH:mm:ss` giờ Việt Nam, bất kể nguồn ghi offset nào (transform ghi `+07:00`,
 * DB trả theo múi giờ phiên). Ngày thuần (`date`) giữ nguyên.
 */
export function gio_vn(x: unknown): string | null {
  const v = hoac_null(x);
  if (v === null || /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const t = Date.parse(v);
  if (Number.isNaN(t)) return v;
  return new Date(t + 7 * 3600_000).toISOString().replace('T', ' ').slice(0, 19);
}

const ngay = (x: unknown) => gio_vn(x)?.slice(0, 10) ?? null;

/** `ops.mau_cong_viec` → phần mẫu việc Bảng việc cần. */
export function mau_cho_bang(b: Dong): MauChoBang {
  return {
    ma: s(b.code),
    ten_viec: s(b.ten_viec),
    loai_bc: hoac_null(b.loai_bc),
    danh_muc: hoac_null(b.danh_muc),
    chu_ky: hoac_null(b.chu_ky),
    kich_hoat: b.kich_hoat !== false,
    ap_dung_ky_ke_khai: hoac_null(b.ap_dung_ky_ke_khai),
    han_ngay: so_null(b.han_ngay),
    han_cong_thang: so_null(b.han_cong_thang),
  };
}

/**
 * Cấu hình đã mở rộng → cột của `sys.cau_hinh_bang_viec`. `so` gồm các số của `SoCauHinh` (khóa của
 * domain) cộng `pmkt_mau`, `pmkt_tu`. `chi_khach` không lưu ở đây: đã thành `ops.mau_cong_viec.chi_khach`.
 */
export function dong_cau_hinh(cfg: CauHinhBangViec): Dong {
  return {
    nhom: cfg.nhom,
    cot: cfg.cot,
    buoc: cfg.buoc,
    duyet_muc: cfg.duyet_muc,
    so: { ...cfg.so, pmkt_mau: cfg.pmkt_mau, pmkt_tu: cfg.pmkt_tu },
  };
}

/** Ngược của `dong_cau_hinh`. */
export function doc_cau_hinh(d: Dong): CauHinhBangViec {
  const so_cu = (d.so ?? {}) as Record<string, unknown>;
  const { pmkt_mau, pmkt_tu, ...con_lai } = so_cu;
  return {
    so: Object.fromEntries(
      Object.entries(con_lai).map(([k, v]) => [k, Number(v)]),
    ) as unknown as SoCauHinh,
    nhom: (d.nhom ?? []) as CauHinhBangViec['nhom'],
    cot: (d.cot ?? []) as CauHinhBangViec['cot'],
    buoc: (d.buoc ?? []) as CauHinhBangViec['buoc'],
    duyet_muc: (d.duyet_muc ?? []) as string[],
    pmkt_mau: s(pmkt_mau),
    pmkt_tu: s(pmkt_tu),
    chi_khach: {},
  };
}

/** `crm.khach_hang` → khách theo quy tắc sinh việc (khóa `ma` = id). */
export function khach_sinh_viec(k: Dong): KhachSinhViec {
  const co = (x: unknown) => (typeof x === 'boolean' ? x : null);
  const tb = (x: unknown) => (x && typeof x === 'object' ? (x as ThemBo) : null);
  return {
    ma: s(k.id),
    trang_thai: hoac_null(k.trang_thai),
    ngay_bat_dau: ngay(k.ngay_bat_dau),
    ky_ke_khai_thue: hoac_null(k.ky_ke_khai_thue),
    co_lao_dong: co(k.co_lao_dong),
    co_xnk: co(k.co_xnk),
    linh_vuc: hoac_null(k.linh_vuc),
    nv_phu_trach: hoac_null(k.nv_phu_trach),
    nv_phap_ly: hoac_null(k.nv_phap_ly),
    bo_chung_tu: tb(k.bo_chung_tu),
    nhap_lieu_rieng: tb(k.nhap_lieu_rieng),
    ky_ket_xuat: hoac_null(k.ky_ket_xuat),
    ky_kiem_ke: hoac_null(k.ky_kiem_ke),
  };
}

/** Thứ tự tất định theo `code` (rồi `stt`) như thứ tự dòng của Sheet: vài ô lấy dòng đầu / cuối. */
const theo_ma = (ds: readonly Dong[] | undefined): Dong[] =>
  [...(ds ?? [])].sort(
    (a, b) =>
      s(a.code).localeCompare(s(b.code)) ||
      s(a.cong_viec_id).localeCompare(s(b.cong_viec_id)) ||
      so(a.stt) - so(b.stt),
  );

const gom = (ds: readonly Dong[], khoa: string) => {
  const m = new Map<string, Dong[]>();
  for (const d of ds) {
    const k = s(d[khoa]);
    const a = m.get(k);
    if (a) a.push(d);
    else m.set(k, [d]);
  }
  return m;
};

type DichVuBang = DichVuCuaKhach & { nhom_dv: string | null };

/** Mọi thứ Bảng việc đọc, đã chuyển sang kiểu của domain; dựng một lần cho nhiều tháng. */
export interface NguonBangViec {
  cau_hinh: { tu_ky: string; cfg: CauHinhBangViec }[];
  mau: MauChoBang[];
  khach: (KhachSinhViec & { ten: string })[];
  dich_vu: Map<string, DichVuBang[]>;
  tai_khoan: Map<string, string[]>;
  viec: ViecBang[];
  checklist: Map<string, string[]>;
  /** Kỳ của việc **định kỳ** (việc sự vụ không có mặt): checklist sinh theo bước chỉ áp cho việc định kỳ. */
  ky_viec: Map<string, string | null>;
  chung_tu: DuLieuThang['chung_tu'];
  hoa_don: DuLieuThang['hoa_don'];
  cong_no: DuLieuThang['cong_no'];
  khoan_no: DuLieuThang['khoan_no'];
  thong_bao: ViecThongBao[];
  lich_su_bao_cao: { nguoi_lap: string | null; luc: string; hanh_dong: string }[];
  /** Điểm khảo sát đã trả lời, khóa `kỳ|id nhân viên`. */
  khao_sat: Map<string, number[]>;
}

export function dung_nguon(bang: CacBang): NguonBangViec {
  const lay = (ten: string) => theo_ma(bang.get(ten));
  const mau_theo_id = new Map(lay('ops.mau_cong_viec').map((m) => [s(m.id), s(m.code)]));
  const bao_cao = new Map(lay('ops.bao_cao').map((b) => [s(b.id), b]));
  const checklist = gom(lay('ops.cong_viec_checklist'), 'cong_viec_id');
  const khoan = gom(lay('ops.cong_viec_khoan_no'), 'cong_viec_id');
  const email = new Map<string, string | null>();
  for (const e of lay('ops.cong_viec_email_kh')) {
    const id = s(e.cong_viec_id);
    if (id && !email.has(id)) email.set(id, gio_vn(e.luc));
  }

  const khao_sat = new Map<string, number[]>();
  for (const k of lay('crm.khao_sat')) {
    const ky = gio_vn(k.luc_tra_loi)?.slice(0, 7);
    const nv = hoac_null(k.nv_id);
    if (!ky || !nv || !(so(k.diem) > 0)) continue;
    khao_sat.set(`${ky}|${nv}`, [...(khao_sat.get(`${ky}|${nv}`) ?? []), so(k.diem)]);
  }
  const viec: ViecBang[] = [];
  const thong_bao: ViecThongBao[] = [];
  const ten_buoc = new Map<string, string[]>();
  const ky_viec = new Map<string, string | null>();
  for (const v of lay('ops.cong_viec')) {
    const id = s(v.id);
    const bc = bao_cao.get(s(v.bao_cao_id));
    const ck = checklist.get(id) ?? [];
    const no = (khoan.get(id) ?? []).map((k) => s(k.khoan_no_id));
    const lsd = Array.isArray(v.lich_su_duyet)
      ? (v.lich_su_duyet as ViecBang['lich_su_duyet'])
      : [];
    const t: ViecBang = {
      code: s(v.code),
      ma_kh: hoac_null(v.khach_hang_id),
      tieu_de: s(v.tieu_de),
      ma_mau: mau_theo_id.get(s(v.mau_cong_viec_id)) ?? null,
      han: ngay(v.han_xu_ly),
      trang_thai: s(v.trang_thai),
      tien_do: so_null(v.tien_do),
      checklist: ck.map((c) => ({ xong: c.xong === true })),
      nguoi_thuc_hien: hoac_null(v.nguoi_thuc_hien),
      ngay_gui_duyet: gio_vn(v.ngay_gui_duyet),
      ngay_hoan_thanh: ngay(v.ngay_hoan_thanh),
      lich_su_duyet: lsd,
      khoan_no: no,
      du_an: !!v.du_an_id,
      bao_cao: bc
        ? { ngay_nop_cq: ngay(bc.ngay_nop_cq), tinh_trang_ps: hoac_null(bc.tinh_trang_ps) }
        : null,
    };
    viec.push(t);
    ten_buoc.set(
      t.code,
      ck.map((c) => s(c.noi_dung)),
    );
    if (v.loai === 'dinh_ky') ky_viec.set(t.code, hoac_null(v.ky));
    if (no.length) {
      thong_bao.push({
        khoan_no: no,
        trang_thai: t.trang_thai,
        ngay_hoan_thanh: t.ngay_hoan_thanh,
        ngay_email: email.get(id) ?? null,
      });
    }
  }

  const nhom_dv = new Map(lay('sales.dich_vu').map((d) => [s(d.ma_dv), hoac_null(d.nhom_dv)]));
  const dich_vu = new Map<string, DichVuBang[]>();
  for (const d of lay('crm.kh_dich_vu')) {
    const k = s(d.khach_hang_id);
    const a = dich_vu.get(k) ?? [];
    a.push({
      ma_dv: s(d.ma_dv),
      trang_thai: hoac_null(d.trang_thai),
      tu_ngay: ngay(d.tu_ngay),
      den_ngay: ngay(d.den_ngay),
      nhom_dv: nhom_dv.get(s(d.ma_dv)) ?? null,
    });
    dich_vu.set(k, a);
  }

  const khoan_no = [...lay('fin.no_thue'), ...lay('fin.no_bao_hiem')].map((r) => ({
    id: s(r.id),
    ma_kh: s(r.khach_hang_id),
    han_nop: ngay(r.han_nop),
    trang_thai: hoac_null(r.trang_thai),
    so_phai_nop: so(r.so_phai_nop),
    con_no: so(r.con_no),
  }));

  return {
    cau_hinh: lay('sys.cau_hinh_bang_viec')
      .map((d) => ({ tu_ky: s(d.tu_ky), cfg: doc_cau_hinh(d) }))
      .sort((a, b) => a.tu_ky.localeCompare(b.tu_ky)),
    mau: lay('ops.mau_cong_viec').map(mau_cho_bang),
    khach: lay('crm.khach_hang').map((k) => ({ ...khach_sinh_viec(k), ten: s(k.ten_dn) })),
    dich_vu,
    tai_khoan: new Map(
      lay('ops.pmkt_thong_tin').map((p) => [
        s(p.khach_hang_id),
        Array.isArray(p.tai_khoan) ? p.tai_khoan.map(String) : [],
      ]),
    ),
    viec,
    checklist: ten_buoc,
    ky_viec,
    chung_tu: lay('ops.ho_so_chung_tu').map((r) => ({
      ma_kh: s(r.khach_hang_id),
      ky: s(r.ky),
      trang_thai: s(r.trang_thai),
      ngay_nhan: ngay(r.ngay_nhan),
    })),
    hoa_don: lay('fin.hoa_don_thang').map((r) => ({
      ma_kh: s(r.khach_hang_id),
      ky: s(r.ky),
      so_hoa_don: so(r.so_hd_dau_vao) + so(r.so_hd_dau_ra),
    })),
    cong_no: lay('fin.cong_no').map((r) => ({
      ma_kh: s(r.khach_hang_id),
      ky: s(r.ky),
      han_tt: ngay(r.han_tt),
      han_gia_han: ngay(r.han_gia_han),
      trang_thai: s(r.trang_thai),
      tong_tien: so(r.tong_tien),
      // DB có cột sinh; kết quả transform thì tính như cột sinh.
      con_lai: r.con_lai != null ? so(r.con_lai) : so(r.tong_tien) - so(r.da_thu) - so(r.giam_tru),
    })),
    khoan_no,
    thong_bao,
    lich_su_bao_cao: lay('ops.bao_cao_lich_su').map((h) => ({
      nguoi_lap: hoac_null(bao_cao.get(s(h.bao_cao_id))?.nguoi_lap),
      luc: gio_vn(h.luc) ?? '',
      hanh_dong: s(h.hanh_dong),
    })),
    khao_sat,
  };
}

/** Dòng cấu hình có `tu_ky` lớn nhất mà `<= ky` (ADR-008 mục 3.6). */
export function cau_hinh_cua_ky(n: NguonBangViec, ky: string): CauHinhBangViec | null {
  let kq: CauHinhBangViec | null = null;
  for (const c of n.cau_hinh) if (c.tu_ky <= ky) kq = c.cfg;
  return kq;
}

const cuoi_thang = (ky: string) =>
  ngay_trong_thang(Number(ky.slice(0, 4)), Number(ky.slice(5, 7)), 31);

export function du_lieu_thang(
  n: NguonBangViec,
  ky: string,
  hom_nay: string,
  cau_hinh: CauHinhBangViec,
): DuLieuThang {
  const cuoi = cuoi_thang(ky);
  return {
    ky,
    hom_nay,
    cau_hinh,
    mau: n.mau,
    khach: n.khach.map((k) => ({
      ma: k.ma,
      ten: k.ten,
      trang_thai: k.trang_thai,
      nv_phu_trach: k.nv_phu_trach,
      ky_ke_khai_thue: k.ky_ke_khai_thue,
      loai: loai_khach_bang_viec(k.trang_thai, n.dich_vu.get(k.ma) ?? [], cuoi),
    })),
    viec: n.viec,
    chung_tu: n.chung_tu,
    hoa_don: n.hoa_don,
    cong_no: n.cong_no,
    khoan_no: n.khoan_no,
    thong_bao: n.thong_bao,
  };
}

export interface DiemNhanVien {
  nv: string;
  diem: DiemBangViec;
}

/**
 * Điểm cơ bản (`bv_score_`) của mọi nhân viên có mặt trong tháng: phụ trách khách đang hợp tác hoặc thực
 * hiện việc của tháng. Khảo sát lấy từ phiếu đã chuyển; `khao_sat(nv)` thay bằng nguồn khác (so với điểm
 * hệ cũ).
 */
export function diem_thang(
  n: NguonBangViec,
  ky: string,
  hom_nay: string,
  khao_sat: (nv: string) => readonly number[] = (nv) => n.khao_sat.get(`${ky}|${nv}`) ?? [],
): DiemNhanVien[] | null {
  const cfg = cau_hinh_cua_ky(n, ky);
  if (!cfg) return null;
  const dl = du_lieu_thang(n, ky, hom_nay, cfg);
  const nv = new Set<string>();
  for (const k of dl.khach) {
    if (k.trang_thai === 'dang_hop_tac' && k.nv_phu_trach) nv.add(k.nv_phu_trach);
  }
  for (const o of viec_trong_thang(n.viec, ky, hom_nay)) {
    if (o.viec.nguoi_thuc_hien) nv.add(o.viec.nguoi_thuc_hien);
  }
  return [...nv].sort().map((id) => {
    const tra = dem_bi_tra_ve({ nv: id, ky, lich_su_bao_cao: n.lich_su_bao_cao, viec: n.viec });
    const cl = diem_chat_luong(tra.bao_cao + tra.viec, khao_sat(id), cfg.so.tra_ve_toi_da);
    return { nv: id, diem: diem_bang_viec(bang_cua_nhan_vien(id, dl).don_vi, cfg, cl.diem) };
  });
}

/**
 * So điểm hệ cũ (`BangViec_Diem.csv`: `Ky, MaND, Diem`, tùy chọn `KhaoSatTB`) với điểm hệ mới.
 * Điểm chất lượng cộng 10 khi khảo sát hài lòng trung bình từ 4 sao (`bv_quality_`). Có cột `KhaoSatTB`
 * (trung bình của nhân viên trong tháng, trống = không có phiếu) thì dùng cột; không thì dùng phiếu đã
 * chuyển. Không có cả hai thì dòng chỉ khớp khi cộng thưởng khảo sát được đếm riêng (`nho_thuong`).
 */
export function so_diem_he_cu(p: {
  n: NguonBangViec;
  cu: readonly Record<string, string | undefined>[];
  co_cot_ks: boolean;
  /** Mã người dùng → id. */
  id_nd: ReadonlyMap<string, string>;
  hom_nay: string;
  /** Điểm không có khảo sát theo kỳ (để dùng lại kết quả đã tính); mặc định tính mới. */
  diem_goc?: (ky: string) => DiemNhanVien[] | null;
}): { lech: string[]; nho_thuong: number; tom_tat: string } {
  const { n, cu, co_cot_ks, id_nd, hom_nay } = p;
  const so_csv = (x: string | undefined) => Number((x ?? '').trim().replace(',', '.'));
  const ks = new Map<string, number[]>();
  for (const d of cu) {
    const tb = so_csv(d.KhaoSatTB);
    const id = id_nd.get((d.MaND ?? '').trim());
    if (id && tb > 0) ks.set(`${(d.Ky ?? '').trim()}|${id}`, [tb]);
  }
  const nho = new Map<string, DiemNhanVien[] | null>();
  const tinh = (ky: string, cach: 'goc' | 'csv' | 'thuong') => {
    const k = `${cach}|${ky}`;
    if (!nho.has(k)) {
      nho.set(
        k,
        cach === 'goc'
          ? (p.diem_goc?.(ky) ?? diem_thang(n, ky, hom_nay))
          : diem_thang(n, ky, hom_nay, (nv) =>
              cach === 'csv' ? (ks.get(`${ky}|${nv}`) ?? []) : [5],
            ),
      );
    }
    return nho.get(k)!;
  };
  const lech: string[] = [];
  let nho_thuong = 0;
  for (const d of cu) {
    const ky = (d.Ky ?? '').trim();
    const ma = (d.MaND ?? '').trim();
    const diem_cu = so_csv(d.Diem);
    const tim = (ds: DiemNhanVien[] | null) => ds?.find((r) => r.nv === id_nd.get(ma));
    const x = /^\d{4}-\d{2}$/.test(ky) ? tim(tinh(ky, co_cot_ks ? 'csv' : 'goc')) : undefined;
    if (x?.diem.diem === diem_cu) continue;
    if (
      x &&
      !co_cot_ks &&
      n.khao_sat.size === 0 &&
      tim(tinh(ky, 'thuong'))?.diem.diem === diem_cu
    ) {
      nho_thuong++;
      continue;
    }
    lech.push(
      `Điểm hệ cũ ${ky} ${ma}: ${d.Diem ?? ''} ≠ hệ mới ${x ? String(x.diem.diem) : 'không có'}`,
    );
  }
  return {
    lech,
    nho_thuong,
    tom_tat:
      `So ${cu.length} điểm hệ cũ: ${lech.length} lệch` +
      (co_cot_ks
        ? ', đã tính khảo sát theo cột KhaoSatTB'
        : `, ${nho_thuong} chỉ khớp khi cộng thưởng khảo sát (không có cột KhaoSatTB lẫn sheet KhaoSat)`),
  };
}

/** Rút gọn điểm để so: điểm tổng, chất lượng, từng nhóm (`ok`, `fail`, `pend`, điểm, trọng số thực). */
export const tom_tat_diem = (d: DiemBangViec) => ({
  diem: d.diem,
  chat_luong: d.chat_luong,
  nhom: d.nhom.map((g) => [g.id, g.ok, g.fail, g.pend, g.diem, g.w_thuc]),
});

export interface ChecklistNhapLieu {
  code: string;
  ky: string;
  buoc: string[];
  /** `buoc_cua_viec` theo cấu hình của kỳ (trước cấu hình đầu tiên: cấu hình sớm nhất); null khi không thấy khách. */
  mong: string[] | null;
}

/** Việc nhập liệu (định kỳ, mẫu `pmkt_mau` của cấu hình kỳ đó, kỳ tháng) và các bước checklist của nó. */
export function checklist_nhap_lieu(n: NguonBangViec): ChecklistNhapLieu[] {
  const khach = new Map(n.khach.map((k) => [k.ma, k]));
  const out: ChecklistNhapLieu[] = [];
  for (const v of n.viec) {
    const ky = n.ky_viec.get(v.code) ?? '';
    if (!/^\d{4}-\d{2}$/.test(ky) || !v.ma_mau) continue;
    // Việc trước `tu_ky` đầu tiên (tạo tay ở hệ cũ): nhận diện theo cấu hình sớm nhất.
    const cfg = cau_hinh_cua_ky(n, ky) ?? n.cau_hinh[0]?.cfg;
    if (!cfg?.pmkt_mau || v.ma_mau !== cfg.pmkt_mau) continue;
    const kh = v.ma_kh ? khach.get(v.ma_kh) : undefined;
    out.push({
      code: v.code,
      ky,
      buoc: n.checklist.get(v.code) ?? [],
      mong: kh
        ? buoc_cua_viec({
            buoc: cfg.buoc,
            khach: kh,
            ky,
            tai_khoan: n.tai_khoan.get(kh.ma) ?? [],
          })
        : null,
    });
  }
  return out;
}
