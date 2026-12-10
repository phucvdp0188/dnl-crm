/**
 * Cột dẫn xuất và bước hậu xử lý của việc định kỳ, Bảng việc, báo cáo thuế (ADR-008 mục 7).
 * Cùng vai trò với `cong-no.ts`: những gì không diễn tả được bằng quy tắc một ô trong spec.
 */
import { ENUM_NGHIEP_VU, ma_enum, ma_khong_dau, phan_loai_hanh_dong } from '@dnl/domain';
import { chuan_ky_thu, chuan_thoi_diem, ngay_dau_ky } from '../chuan-hoa.js';
import { BO_DONG, type SoIssue } from '../issue.js';
import type { Dong } from '../io.js';
import type { NguCanh } from '../mapping/quy-tac.js';
import { id_cua_ma } from '../uuid.js';
import type { BanGhi, ThongKeSheet } from './transform.js';

function ghi(
  ctx: NguCanh,
  cot: string,
  gia_tri: string,
  ma_loi: string,
  thong_diep: string,
  muc_do: 'canh_bao' | 'thong_tin' = 'canh_bao',
) {
  ctx.issues.them({
    muc_do,
    bang: ctx.sheet,
    code: ctx.code,
    cot,
    gia_tri,
    ma_loi,
    thong_diep,
  });
}

/** Số nguyên ngoài khoảng của CHECK thì để trống và cảnh báo, không bỏ cả dòng. */
function trong_khoang(
  b: BanGhi,
  cot: string,
  tu: number,
  den: number,
  ctx: NguCanh,
  nguon: string,
) {
  const v = b[cot];
  if (typeof v !== 'number' || (v >= tu && v <= den)) return;
  ghi(ctx, nguon, String(v), 'ngoai_khoang', `Ngoài khoảng ${tu}–${den}, để trống`);
  b[cot] = null;
}

const NGAY_LICH = /^(cuoi|[1-9]|[12][0-9]|3[01])$/;

export function chuyen_lich_nghia_vu(b: BanGhi, dong: Dong, ctx: NguCanh): void {
  const phan_tu = (s: string) =>
    s
      .split(/[,;]/)
      .map((x) => x.trim().toLowerCase().normalize('NFC'))
      .filter((x) => x !== '');
  const thang_goc = phan_tu(dong.Thang ?? '');
  const thang = thang_goc.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 12);
  if (thang.length < thang_goc.length) {
    ghi(ctx, 'Thang', dong.Thang!, 'thang_la', 'Có phần tử không phải tháng 1–12, bỏ phần đó');
  }
  b.thang = thang.length ? thang : null;
  const ngay_goc = phan_tu(dong.Ngay ?? '').map((x) =>
    x === 'cuối' ? 'cuoi' : x.replace(/^0+(?=\d)/, ''),
  );
  const ngay = ngay_goc.filter((x) => NGAY_LICH.test(x));
  if (ngay.length < ngay_goc.length) {
    ghi(ctx, 'Ngay', dong.Ngay!, 'ngay_la', 'Có phần tử không phải ngày hoặc "cuối", bỏ phần đó');
  }
  b.ngay = ngay.length ? ngay : null;
  if (b.loai === 'phap_luat' && !b.can_cu) {
    b.can_cu = '(chưa ghi căn cứ)';
    ghi(ctx, 'CanCu', '', 'thieu_can_cu', 'Lịch pháp luật thiếu văn bản căn cứ, cần bổ sung');
  }
  if (b.chu_ky === 'mot_lan' && b.nam_tu == null) {
    b.nam_tu = typeof b.nam_den === 'number' ? b.nam_den : 2026;
    ghi(ctx, 'NamTu', '', 'thieu_nam_tu', `Lịch một lần thiếu năm, lấy ${String(b.nam_tu)}`);
  }
}

export function chuyen_mau_cong_viec(b: BanGhi, ctx: NguCanh): void {
  trong_khoang(b, 'thang_sinh', 1, 12, ctx, 'ThangSinh');
  trong_khoang(b, 'han_cong_thang', 0, 6, ctx, 'HanCongThang');
  if (b.chu_ky !== 'su_vu') {
    trong_khoang(b, 'ngay_sinh', 1, 31, ctx, 'NgaySinh');
    trong_khoang(b, 'han_ngay', 1, 31, ctx, 'HanNgay');
  }
  // Khách lưu lĩnh vực bằng mã enum nên mẫu cũng phải dùng mã mới so được.
  const lv = b.ap_dung_linh_vuc as string[] | null;
  b.ap_dung_linh_vuc =
    lv?.map((x) => {
      const m = ma_enum('LINH_VUC', x);
      if (m === undefined) ghi(ctx, 'ApDung_LinhVuc', x, 'enum_la', 'Lĩnh vực lạ, giữ nguyên chữ');
      return m ?? x;
    }) ?? null;
  b.chi_khach = null;
  b.lich_nghia_vu_id = null;
  b.sinh_ho_so_chung_tu = false;
}

/** `QT-MD-…`: dòng quy trình do ETL sinh cho loại báo cáo chưa cấu hình (Q7). */
export const TIEN_TO_QT_SINH = 'QT-MD-';

export function chuyen_quy_trinh(b: BanGhi): void {
  b.tinh_trang_ps ??= 'tat_ca';
  // `Reports.js:bc_rule_` không đọc `DuyetTN`: trưởng nhóm luôn duyệt.
  b.duyet_tn = true;
  // Không nộp cơ quan thì không có thông báo chấp nhận để chờ.
  b.cho_chap_nhan = !!b.cho_chap_nhan && !!b.nop_cq;
}

export function chuyen_bao_cao(b: BanGhi, dong: Dong, ctx: NguCanh): void {
  const ky = chuan_ky_thu(String(b.ky ?? ''));
  b.ngay_dau_ky = ky.gia_tri ? ngay_dau_ky(ky.gia_tri) : null;
  // "yyyy-MM-dd HH:mm:ss → nơi nhận" (`Reports.js`).
  const raw = (dong.NgayGuiKetQua ?? '').trim();
  const [luc = '', ...toi] = raw.split('→');
  const t = chuan_thoi_diem(luc.trim());
  b.ngay_gui_ket_qua = t.gia_tri ?? null;
  b.gui_ket_qua_toi = toi.join('→').trim() || null;
  if (raw !== '' && !t.gia_tri) {
    ghi(ctx, 'NgayGuiKetQua', raw, 'sai_dinh_dang', 'Không đọc được thời điểm, giữ nguyên chuỗi');
    b.gui_ket_qua_toi = raw;
  }
}

/** Thao tác trên bộ hồ sơ (`Hoso.js`) không phải bước duyệt: ghi `khac` là đúng, không phải lỗi. */
const THAO_TAC_FILE = /^(Thêm \d+ file|Bỏ file|Tải lên bản đã ký)/;

export function chuyen_lich_su_bao_cao(b: BanGhi, dong: Dong, ctx: NguCanh): void {
  const goc = (dong.HanhDong ?? '').normalize('NFC').trim();
  const ma = phan_loai_hanh_dong(goc);
  b.hanh_dong = ma;
  if (goc === '' || goc === ENUM_NGHIEP_VU.HANH_DONG_BC.nhan_cua_ma[ma]) return;
  // Giữ số cấp, số lần và nguyên văn lạ.
  const noi_dung = String(b.noi_dung ?? '');
  b.noi_dung = noi_dung ? `${goc} — ${noi_dung}` : goc;
  if (ma === 'khac') {
    ghi(
      ctx,
      'HanhDong',
      goc,
      'hanh_dong_la',
      'Hành động không thuộc luồng duyệt, ghi "khac"',
      THAO_TAC_FILE.test(goc) ? 'thong_tin' : 'canh_bao',
    );
  }
}

export function chuyen_yeu_cau(b: BanGhi, ctx: NguCanh): void {
  trong_khoang(b, 'cap', 1, 4, ctx, 'Cap');
}

/* ---------------------------------------------------------------------------------------------- */

interface NguonHau {
  bang: Map<string, BanGhi[]>;
  thong_ke: Record<string, ThongKeSheet>;
  issues: SoIssue;
  /** Dòng gốc theo `schema.bang` → mã, cho những cột chỉ dùng để nối. */
  nguon: (sheet: string) => ReadonlyMap<string, Dong>;
}

const lay = (n: NguonHau, ten: string) => n.bang.get(ten) ?? [];

/** Số trong mã (`CT000012` → 12), để "dòng cũ nhất" không phụ thuộc thứ tự sheet sau Archive. */
const so_cua_ma = (b: BanGhi) => Number(String(b.code).replace(/\D/g, '') || 0);

/**
 * Hệ cũ chống trùng bằng mã, hệ mới có unique theo khóa nghiệp vụ: giữ một dòng, bỏ dòng còn lại
 * (mỗi dòng bỏ có một issue `bo_dong` để `verify` đối chiếu số dòng).
 */
function bo_trung(
  n: NguonHau,
  sheet: string,
  ten: string,
  khoa: (b: BanGhi) => string,
  so_sanh: (a: BanGhi, b: BanGhi) => number = (a, b) => so_cua_ma(a) - so_cua_ma(b),
) {
  const giu = new Map<string, BanGhi>();
  for (const b of [...lay(n, ten)].sort(so_sanh)) {
    const k = khoa(b);
    const truoc = giu.get(k);
    if (!truoc) {
      giu.set(k, b);
      continue;
    }
    n.thong_ke[sheet]!.so_bo++;
    n.issues.them({
      muc_do: 'loi',
      bang: sheet,
      code: String(b.code),
      ma_loi: BO_DONG,
      thong_diep: `Trùng khóa nghiệp vụ với ${String(truoc.code)}, giữ ${String(truoc.code)}`,
    });
  }
  const con = new Set(giu.values());
  const bo = new Set(
    lay(n, ten)
      .filter((b) => !con.has(b))
      .map((b) => b.id),
  );
  n.bang.set(
    ten,
    lay(n, ten).filter((b) => con.has(b)),
  );
  return bo;
}

/** Q7: ghi tường minh quy trình duyệt cho mọi loại báo cáo, để số không đổi so với mặc định ngầm. */
function hau_quy_trinh(n: NguonHau) {
  const loai = new Set<string>();
  for (const t of ['ops.bao_cao', 'ops.mau_cong_viec', 'ops.mau_du_an']) {
    for (const b of lay(n, t)) if (b.loai_bc) loai.add(String(b.loai_bc));
  }
  for (const d of lay(n, 'sys.danh_muc')) {
    if (d.nhom === 'LoaiBaoCao' && d.gia_tri) loai.add(String(d.gia_tri));
  }
  const qt = lay(n, 'sys.quy_trinh_duyet');
  const co_mac_dinh = new Set(
    qt.filter((r) => r.tinh_trang_ps === 'tat_ca').map((r) => String(r.loai_bc)),
  );
  const da_dung = new Set(qt.map((r) => String(r.code)));
  let so_sinh = 0;
  for (const l of [...loai].sort()) {
    if (co_mac_dinh.has(l)) continue;
    const goc = TIEN_TO_QT_SINH + (ma_khong_dau(l) || 'khac');
    let code = goc;
    for (let i = 2; da_dung.has(code); i++) code = `${goc}_${i}`;
    da_dung.add(code);
    qt.push({
      id: id_cua_ma('sys.quy_trinh_duyet', code),
      code,
      loai_bc: l,
      ky: null,
      tinh_trang_ps: 'tat_ca',
      // Giá trị `Reports.js:bc_rule_` trả về khi không có dòng nào khớp.
      duyet_tn: true,
      duyet_gd: false,
      duyet_kh: true,
      xac_nhan_sau_nop: true,
      nop_cq: true,
      cho_chap_nhan: true,
      bat_buoc_file: true,
      ghi_chu: 'Sinh khi chuyển dữ liệu từ mặc định ngầm của hệ cũ (Q7), cần rà lại',
    });
    so_sinh++;
  }
  n.bang.set('sys.quy_trinh_duyet', qt);
  n.thong_ke.CH_QuyTrinhDuyet!.so_sinh = so_sinh;

  const co = (v: unknown) => (v ? 'có' : 'không');
  for (const r of qt) {
    n.issues.them({
      muc_do: 'thong_tin',
      bang: 'CH_QuyTrinhDuyet',
      code: String(r.code),
      gia_tri: String(r.loai_bc),
      ma_loi: 'quy_trinh',
      thong_diep:
        `${String(r.tinh_trang_ps)}: GĐ ${co(r.duyet_gd)}, khách ${co(r.duyet_kh)}, ` +
        `nộp CQ ${co(r.nop_cq)}, chờ chấp nhận ${co(r.cho_chap_nhan)}, ` +
        `xác nhận ${co(r.xac_nhan_sau_nop)}, bắt buộc file ${co(r.bat_buoc_file)}` +
        (String(r.code).startsWith(TIEN_TO_QT_SINH) ? ' (ETL sinh)' : ''),
    });
  }

  const tim = (loai_bc: unknown, ps: unknown) =>
    qt.find((r) => r.loai_bc === loai_bc && r.tinh_trang_ps === ps) ??
    qt.find((r) => r.loai_bc === loai_bc && r.tinh_trang_ps === 'tat_ca');
  for (const b of lay(n, 'ops.bao_cao')) {
    // Chỉ phiếu nháp còn theo quy trình: hệ cũ ghi các cờ lên phiếu khi gửi duyệt.
    if (!b.trang_thai || b.trang_thai === 'nhap') {
      const r = tim(b.loai_bc, b.tinh_trang_ps);
      b.can_duyet_gd ??= r?.duyet_gd ?? false;
      b.can_duyet_kh ??= r?.duyet_kh ?? true;
      b.can_xac_nhan ??= r?.xac_nhan_sau_nop ?? true;
      b.can_nop_cq ??= r?.nop_cq ?? true;
      b.can_chap_nhan ??= !!b.can_nop_cq && (r?.cho_chap_nhan ?? true);
      continue;
    }
    // Đã gửi duyệt mà ô trống, đọc như `Reports.js`: GĐ và khách chỉ khi ghi "Có", nộp và chấp
    // nhận trừ khi ghi "Không". Xác nhận: sau nộp thì trừ khi ghi "Không" (`bc_filed_`), không nộp
    // thì chỉ khi ghi "Có" (`bc_afterOK_`).
    b.can_duyet_gd ??= false;
    b.can_duyet_kh ??= false;
    b.can_nop_cq ??= true;
    b.can_chap_nhan ??= !!b.can_nop_cq;
    b.can_xac_nhan ??= !!b.can_nop_cq;
  }
}

/** Việc ↔ mẫu, kỳ, phiếu báo cáo. */
function hau_cong_viec(n: NguonHau) {
  const mau = new Map(lay(n, 'ops.mau_cong_viec').map((m) => [String(m.code), m.id]));
  const bc = new Map(lay(n, 'ops.bao_cao').map((b) => [String(b.code), b]));
  const bc_theo_id = new Map(lay(n, 'ops.bao_cao').map((b) => [b.id, b]));
  const ds = lay(n, 'ops.cong_viec');
  const canh_bao = (v: BanGhi, cot: string, gia_tri: string, ma_loi: string, thong_diep: string) =>
    n.issues.them({
      muc_do: 'canh_bao',
      bang: 'CongViec',
      code: String(v.code),
      cot,
      gia_tri,
      ma_loi,
      thong_diep,
    });

  for (const v of ds) {
    const ky_goc = String(v.ky ?? '');
    const ky = chuan_ky_thu(ky_goc);
    const ma_mau = String(v.mau_cong_viec_code ?? '').trim();
    v.mau_cong_viec_id = mau.get(ma_mau) ?? null;
    if (ma_mau && !v.mau_cong_viec_id) {
      canh_bao(v, 'MaMau', ma_mau, 'mo_coi', 'Không có mẫu việc này, không nối');
    }
    if (v.loai === 'dinh_ky' && v.mau_cong_viec_id && ky_goc) {
      if (ky.gia_tri) v.ky = ky.gia_tri;
      else {
        canh_bao(v, 'Ky', ky_goc, 'ky_la', 'Kỳ của việc định kỳ không đọc được, gỡ liên kết mẫu');
        v.mau_cong_viec_id = null;
      }
    }
    v.ngay_dau_ky = ky.gia_tri ? ngay_dau_ky(ky.gia_tri) : null;

    const ma_bc = String(v.bao_cao_code ?? '').trim();
    v.bao_cao_id = bc.get(ma_bc)?.id ?? null;
    if (ma_bc && !v.bao_cao_id) {
      canh_bao(v, 'MaBC', ma_bc, 'mo_coi', 'Không có phiếu báo cáo này, không nối');
    }
  }

  // Như `BangViec.js:pm_tasks_`: việc đã hủy chỉ được giữ liên kết khi không còn việc nào khác.
  const huy = (v: BanGhi) => Number(v.trang_thai === 'huy');
  const da_co = new Map<string, BanGhi>();
  for (const v of [...ds].sort((a, b) => huy(a) - huy(b) || so_cua_ma(a) - so_cua_ma(b))) {
    if (v.loai !== 'dinh_ky' || !v.khach_hang_id || !v.mau_cong_viec_id || !v.ky) continue;
    const k = [v.khach_hang_id, v.mau_cong_viec_id, v.ky].join('|');
    const truoc = da_co.get(k);
    if (!truoc) {
      da_co.set(k, v);
      continue;
    }
    canh_bao(
      v,
      'MaMau',
      String(v.mau_cong_viec_code),
      'viec_dinh_ky_trung',
      `Trùng (khách, mẫu, kỳ) với ${String(truoc.code)}; giữ việc, gỡ liên kết mẫu`,
    );
    v.mau_cong_viec_id = null;
  }

  // Nối hai chiều: bên nào có mã thì bên kia nhận theo.
  const cv_theo_id = new Map(ds.map((v) => [v.id, v]));
  for (const v of ds) {
    const b = bc_theo_id.get(v.bao_cao_id as string);
    if (b) b.cong_viec_id ??= v.id;
  }
  for (const b of lay(n, 'ops.bao_cao')) {
    const v = cv_theo_id.get(b.cong_viec_id as string);
    if (v) v.bao_cao_id ??= b.id;
  }
}

function hau_mau_cong_viec(n: NguonHau) {
  const mau = new Map(lay(n, 'ops.mau_cong_viec').map((m) => [String(m.code), m]));

  const lich_goc = n.nguon('CH_LichNam');
  const theo_mau = new Map<string, BanGhi[]>();
  for (const l of lay(n, 'ops.lich_nghia_vu')) {
    const ma = (lich_goc.get(String(l.code))?.MaMau ?? '').trim();
    if (ma === '') continue;
    theo_mau.set(ma, [...(theo_mau.get(ma) ?? []), l]);
  }
  for (const [ma, ds] of theo_mau) {
    const m = mau.get(ma);
    if (!m) {
      n.issues.them({
        muc_do: 'canh_bao',
        bang: 'CH_LichNam',
        code: String(ds[0]!.code),
        cot: 'MaMau',
        gia_tri: ma,
        ma_loi: 'mo_coi',
        thong_diep: 'Không có mẫu việc này',
      });
      continue;
    }
    // Nhiều dòng lịch cùng một mẫu: lấy dòng còn hiệu lực, mới nhất.
    const uu_tien = (l: BanGhi) =>
      (l.kich_hoat ? 1e6 : 0) + (l.nam_den == null ? 1e5 : 0) + Number(l.nam_tu ?? 0);
    m.lich_nghia_vu_id = [...ds].sort((a, b) => uu_tien(b) - uu_tien(a))[0]!.id;
  }

  const cai_dat = (ten: string) =>
    lay(n, 'sys.cai_dat').find((c) => c.ten === ten)?.gia_tri as string | undefined;
  const sinh = mau.get((cai_dat('MauSinhChecklist') ?? 'M01').trim());
  if (sinh) sinh.sinh_ho_so_chung_tu = true;
}

const KHOA_CAU_TRUC = new Set(['nhom', 'cot', 'buoc', 'duyetMuc', 'chiKhach']);

/** `BangViec_CauHinh` (JSON trong cài đặt) → một dòng cấu hình có hiệu lực từ tháng. */
function hau_cau_hinh_bang_viec(n: NguonHau) {
  const dong = lay(n, 'sys.cai_dat').find((c) => c.ten === 'BangViec_CauHinh');
  n.bang.set('sys.cau_hinh_bang_viec', []);
  if (!dong) return;
  const loi = (ma_loi: string, thong_diep: string, gia_tri?: string) =>
    n.issues.them({
      muc_do: 'canh_bao',
      bang: 'CH_DanhMuc',
      code: String(dong.code),
      cot: 'BangViec_CauHinh',
      gia_tri,
      ma_loi,
      thong_diep,
    });
  let cfg: Record<string, unknown>;
  try {
    const v = JSON.parse(String(dong.gia_tri)) as unknown;
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('không phải object');
    cfg = v as Record<string, unknown>;
  } catch {
    loi('json_loi', 'Không đọc được cấu hình Bảng việc, dùng mặc định của hệ mới');
    return;
  }

  const mau = new Map(lay(n, 'ops.mau_cong_viec').map((m) => [String(m.code), m]));
  const kh = new Map(lay(n, 'crm.khach_hang').map((k) => [String(k.code), String(k.id)]));
  const chi = (cfg.chiKhach ?? {}) as Record<string, unknown>;
  for (const [ma, ds] of Object.entries(chi)) {
    const m = mau.get(ma);
    if (!m || !Array.isArray(ds)) {
      loi('mo_coi', 'chiKhach trỏ mẫu việc không có', ma);
      continue;
    }
    const ids = ds.flatMap((x) => kh.get(String(x)) ?? []);
    if (ids.length < ds.length) loi('mo_coi', 'chiKhach có khách không tồn tại, bỏ', ma);
    m.chi_khach = ids.length ? ids : null;
    // Cột rỗng nghĩa là mọi khách, còn hệ cũ (`bv_skipTpl_`) thì không sinh cho ai: tắt mẫu.
    if (ds.length && !ids.length) {
      m.kich_hoat = false;
      loi('chi_khach_rong', 'Không khách nào trong chiKhach tồn tại: tắt mẫu, cần rà lại', ma);
    }
  }

  const ky_co_du_lieu = [
    ...lay(n, 'ops.ho_so_chung_tu'),
    ...lay(n, 'ops.khoa_so'),
    ...lay(n, 'ops.cong_viec').filter((v) => v.loai === 'dinh_ky'),
  ]
    .map((b) => String(b.ky ?? ''))
    .filter((ky) => /^\d{4}-(0[1-9]|1[0-2])$/.test(ky))
    .sort();
  const tu_ky = ky_co_du_lieu[0] ?? '2020-01';
  const so = Object.fromEntries(Object.entries(cfg).filter(([k]) => !KHOA_CAU_TRUC.has(k)));
  n.bang.set('sys.cau_hinh_bang_viec', [
    {
      id: id_cua_ma('sys.cau_hinh_bang_viec', 'he_cu'),
      tu_ky,
      nhom: cfg.nhom ?? null,
      cot: cfg.cot ?? null,
      buoc: cfg.buoc ?? null,
      duyet_muc: Array.isArray(cfg.duyetMuc) ? cfg.duyetMuc.map(String) : null,
      so,
      ghi_chu: 'Chuyển từ cài đặt BangViec_CauHinh của hệ cũ',
    },
  ]);
}

/** Các bước cần nhiều bảng cùng lúc, chạy sau khi mọi sheet đã chuyển. */
export function hau_viec_dinh_ky(n: NguonHau): void {
  bo_trung(n, 'CH_QuyTrinhDuyet', 'sys.quy_trinh_duyet', (b) =>
    [b.loai_bc, b.tinh_trang_ps].join('|'),
  );
  bo_trung(n, 'CH_HeThongTK', 'sys.he_thong_tk', (b) => [b.che_do, b.so_hieu].join('|'));
  const da_xong = (b: BanGhi) => b.trang_thai === 'da_nhan' || b.trang_thai === 'khong_phat_sinh';
  bo_trung(
    n,
    'HoSoChungTu',
    'ops.ho_so_chung_tu',
    (b) => [b.khach_hang_id, b.ky, b.loai_chung_tu].join('|'),
    (a, b) =>
      Number(da_xong(b)) - Number(da_xong(a)) ||
      Number(!a.link_file) - Number(!b.link_file) ||
      so_cua_ma(a) - so_cua_ma(b),
  );
  // Hệ cũ đọc hai sheet này thành map, dòng sau ghi đè dòng trước (`pm_lockMap_`, `pm_infoKH_`).
  const dong_cuoi = (ten: string) => {
    const thu_tu = new Map(lay(n, ten).map((b, i) => [b, i]));
    return (a: BanGhi, b: BanGhi) => thu_tu.get(b)! - thu_tu.get(a)!;
  };
  const khoa_so_bo = bo_trung(
    n,
    'PMKT_KhoaSo',
    'ops.khoa_so',
    (b) => [b.khach_hang_id, b.ky].join('|'),
    dong_cuoi('ops.khoa_so'),
  );
  n.bang.set(
    'ops.khoa_so_nhat_ky',
    lay(n, 'ops.khoa_so_nhat_ky').filter((c) => !khoa_so_bo.has(c.khoa_so_id)),
  );
  bo_trung(
    n,
    'PMKT_ThongTin',
    'ops.pmkt_thong_tin',
    (b) => String(b.khach_hang_id),
    dong_cuoi('ops.pmkt_thong_tin'),
  );

  hau_quy_trinh(n);
  hau_cong_viec(n);
  hau_mau_cong_viec(n);
  hau_cau_hinh_bang_viec(n);
}
