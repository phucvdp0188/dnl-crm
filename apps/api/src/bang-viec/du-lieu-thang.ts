/**
 * Dữ liệu một tháng của Bảng việc từ DB (ADR-008 mục 3.6), dựng đầu vào cho các hàm thuần của `@dnl/domain`
 * (`bang-viec.ts`). Cách chuyển dòng giống `tools/migrate/src/lenh/bang-viec-du-lieu.ts` (bộ so điểm của
 * `verify`), mỗi bảng một truy vấn, chỉ lấy khách và việc của những nhân viên cần tính.
 *
 * Điểm tính trên đủ dữ liệu của nhân viên, **không phụ thuộc người xem**: người gọi kiểm quyền xem nhân
 * viên đó trước.
 */
import {
  bang_cua_nhan_vien,
  chuan_hoa_cau_hinh,
  dem_bi_tra_ve,
  diem_bang_viec,
  diem_chat_luong,
  diem_duyet,
  kpi_thang,
  loai_khach_bang_viec,
  ngay_trong_thang,
  nguoi_duyet_mac_dinh,
  thanh_vien_nhom,
  type BangNhanVien,
  type CauHinhBangViec,
  type DiemBangViec,
  type DuLieuThang,
  type KpiThang,
  type MauChoBang,
  type MucLichSuDuyet,
  type SoCauHinh,
  type ViecBang,
  type ViecThongBao,
} from '@dnl/domain';
import { sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import { ngayLe } from '../common/du-lieu.js';

type Dong = Record<string, unknown>;

const s = (x: unknown) => (x == null ? '' : String(x));
const hoac_null = (x: unknown) => (x == null || x === '' ? null : String(x));
const so = (x: unknown) => Number(x ?? 0) || 0;
const so_null = (x: unknown) => (x == null || x === '' ? null : Number(x));

/** Thời điểm → `yyyy-MM-dd HH:mm:ss` giờ Việt Nam; ngày thuần giữ nguyên. */
export function gioVn(x: unknown): string | null {
  const v = hoac_null(x);
  if (v === null || /^\d{4}-\d{2}-\d{2}$/.test(v)) return v;
  const t = Date.parse(v);
  if (Number.isNaN(t)) return v;
  return new Date(t + 7 * 3600_000).toISOString().replace('T', ' ').slice(0, 19);
}
const ngay = (x: unknown) => gioVn(x)?.slice(0, 10) ?? null;

async function dong(tx: DbOrTx, q: ReturnType<typeof sql>): Promise<Dong[]> {
  const r = await tx.execute<{ r: Dong }>(q);
  return r.rows.map((x) => x.r);
}

export const kyTruoc = (ky: string) => {
  const y = Number(ky.slice(0, 4));
  const m = Number(ky.slice(5, 7)) - 1;
  return m ? `${y}-${String(m).padStart(2, '0')}` : `${y - 1}-12`;
};
const cuoiThang = (ky: string) =>
  ngay_trong_thang(Number(ky.slice(0, 4)), Number(ky.slice(5, 7)), 31);

const lichSu = (x: unknown): MucLichSuDuyet[] => (Array.isArray(x) ? (x as MucLichSuDuyet[]) : []);

export async function mauChoBang(tx: DbOrTx): Promise<MauChoBang[]> {
  const ds = await dong(
    tx,
    sql`select to_jsonb(m) r from ops.mau_cong_viec m where m.deleted_at is null order by m.code`,
  );
  return ds.map((b) => ({
    ma: s(b.code),
    ten_viec: s(b.ten_viec),
    loai_bc: hoac_null(b.loai_bc),
    danh_muc: hoac_null(b.danh_muc),
    chu_ky: hoac_null(b.chu_ky),
    kich_hoat: b.kich_hoat !== false,
    ap_dung_ky_ke_khai: hoac_null(b.ap_dung_ky_ke_khai),
    han_ngay: so_null(b.han_ngay),
    han_cong_thang: so_null(b.han_cong_thang),
  }));
}

/**
 * Dòng `sys.cau_hinh_bang_viec` có `tu_ky` lớn nhất mà `<= ky`, theo định dạng ETL ghi (`so` khóa snake_case
 * cộng `pmkt_mau`, `pmkt_tu`; nhóm, cột đã mở rộng). Không có dòng thì cấu hình mặc định từ danh sách mẫu.
 */
export async function cauHinhCuaKy(
  tx: DbOrTx,
  ky: string,
  mau: readonly MauChoBang[],
): Promise<{ cfg: CauHinhBangViec; tu_ky: string | null }> {
  const [d] = await dong(
    tx,
    sql`select to_jsonb(c) r from sys.cau_hinh_bang_viec c where c.tu_ky <= ${ky}
        order by c.tu_ky desc limit 1`,
  );
  const md = chuan_hoa_cau_hinh({}, mau);
  if (!d) return { cfg: md, tu_ky: null };
  const so_cu = (d.so ?? {}) as Record<string, unknown>;
  const { pmkt_mau, pmkt_tu, ...con_lai } = so_cu;
  const so_moi = { ...md.so };
  for (const [k, v] of Object.entries(con_lai)) {
    if (k in so_moi && v !== '' && v != null && !Number.isNaN(Number(v))) {
      so_moi[k as keyof SoCauHinh] = Number(v);
    }
  }
  const mang = <T>(x: unknown, mac_dinh: T[]): T[] =>
    Array.isArray(x) && x.length ? (x as T[]) : mac_dinh;
  return {
    tu_ky: s(d.tu_ky),
    cfg: {
      so: so_moi,
      nhom: mang(d.nhom, md.nhom),
      cot: mang(d.cot, md.cot),
      buoc: mang(d.buoc, md.buoc),
      duyet_muc: Array.isArray(d.duyet_muc) ? (d.duyet_muc as string[]) : md.duyet_muc,
      pmkt_mau: typeof pmkt_mau === 'string' ? pmkt_mau : md.pmkt_mau,
      pmkt_tu: typeof pmkt_tu === 'string' ? pmkt_tu : md.pmkt_tu,
      chi_khach: {},
    },
  };
}

export interface KhachThang {
  id: string;
  code: string;
  ten: string;
  nv_phu_trach: string | null;
  truong_nhom: string | null;
}

export interface ThangDaNap {
  ky: string;
  hom_nay: string;
  cfg: CauHinhBangViec;
  tu_ky: string | null;
  dl: DuLieuThang;
  khach: Map<string, KhachThang>;
  /** Mã việc → id. */
  viec_id: Map<string, string>;
  lich_su_bao_cao: { nguoi_lap: string | null; luc: string; hanh_dong: string }[];
  /** Điểm các phiếu khảo sát khách trả lời trong tháng, theo nhân viên phụ trách lúc gửi. */
  khao_sat: Map<string, number[]>;
}

/**
 * Nạp dữ liệu tháng cho các nhân viên `nv`: khách họ phụ trách, việc họ làm hoặc của khách đó (có hạn đến cuối
 * tháng, chưa đóng trước tháng; hoặc có lần duyệt trong tháng), dữ liệu ô chứng từ, hóa đơn, phí, thông báo nợ.
 * Lọc rộng ở SQL, `viec_trong_thang` của domain chọn chính xác.
 */
export async function napThang(
  tx: DbOrTx,
  p: { ky: string; hom_nay: string; nv: readonly string[]; mau?: readonly MauChoBang[] },
): Promise<ThangDaNap> {
  const { ky, hom_nay } = p;
  const nv = [...new Set(p.nv)];
  const mau = p.mau ?? (await mauChoBang(tx));
  const { cfg, tu_ky } = await cauHinhCuaKy(tx, ky, mau);
  const d0 = `${ky}-01`;
  const d1 = cuoiThang(ky);
  const truoc = kyTruoc(ky);
  const mangNv = sql`${`{${nv.join(',')}}`}::uuid[]`;

  const khRows = nv.length
    ? await dong(
        tx,
        sql`select jsonb_build_object('id', k.id, 'code', k.code, 'ten', k.ten_dn,
              'trang_thai', k.trang_thai, 'nv_phu_trach', k.nv_phu_trach, 'truong_nhom', k.truong_nhom,
              'ky_ke_khai_thue', k.ky_ke_khai_thue) r
            from crm.khach_hang k
            where k.deleted_at is null and k.nv_phu_trach = any(${mangNv})
            order by k.code`,
      )
    : [];
  const khIds = khRows.map((k) => s(k.id));
  const mangKh = sql`${`{${khIds.join(',')}}`}::uuid[]`;

  const dichVu = khIds.length
    ? await dong(
        tx,
        sql`select jsonb_build_object('khach_hang_id', d.khach_hang_id, 'ma_dv', d.ma_dv,
              'trang_thai', d.trang_thai, 'tu_ngay', d.tu_ngay, 'den_ngay', d.den_ngay,
              'nhom_dv', (select v.nhom_dv from sales.dich_vu v
                          where v.ma_dv = d.ma_dv and v.deleted_at is null limit 1)) r
            from crm.kh_dich_vu d
            where d.deleted_at is null and d.khach_hang_id = any(${mangKh})`,
      )
    : [];
  const dvTheoKh = new Map<string, Dong[]>();
  for (const d of dichVu) {
    const k = s(d.khach_hang_id);
    dvTheoKh.set(k, [...(dvTheoKh.get(k) ?? []), d]);
  }

  const coLichSuTrongKy = sql`exists (select 1 from jsonb_array_elements(
      case when jsonb_typeof(v.lich_su_duyet) = 'array' then v.lich_su_duyet else '[]'::jsonb end) e
      where left(e->>'at', 7) = ${ky})`;
  const viecRows =
    nv.length || khIds.length
      ? await dong(
          tx,
          sql`select to_jsonb(v) || jsonb_build_object(
                'ma_mau', m.code, 'bc_ngay_nop_cq', b.ngay_nop_cq, 'bc_tinh_trang_ps', b.tinh_trang_ps) r
              from ops.cong_viec v
              left join ops.mau_cong_viec m on m.id = v.mau_cong_viec_id
              left join ops.bao_cao b on b.id = v.bao_cao_id
              where v.deleted_at is null and not v.luu_tru
                and (v.nguoi_thuc_hien = any(${mangNv}) or v.khach_hang_id = any(${mangKh}))
                and ((v.han_xu_ly <= ${d1} and (v.han_xu_ly >= ${d0}
                        or v.trang_thai is null or v.trang_thai not in ('hoan_thanh', 'huy')
                        or v.ngay_hoan_thanh is null or v.ngay_hoan_thanh >= ${d0}
                        or b.ngay_nop_cq >= ${d0}))
                     or ${coLichSuTrongKy})
              order by v.code`,
        )
      : [];
  const viecIds = viecRows.map((v) => s(v.id));
  const mangViec = sql`${`{${viecIds.join(',')}}`}::uuid[]`;
  const checklist = viecIds.length
    ? await dong(
        tx,
        sql`select jsonb_build_object('cong_viec_id', c.cong_viec_id, 'xong', c.xong) r
            from ops.cong_viec_checklist c where c.cong_viec_id = any(${mangViec}) order by c.stt`,
      )
    : [];
  const ckTheoViec = new Map<string, { xong: boolean }[]>();
  for (const c of checklist) {
    const k = s(c.cong_viec_id);
    ckTheoViec.set(k, [...(ckTheoViec.get(k) ?? []), { xong: c.xong === true }]);
  }

  const khoanNo = khIds.length
    ? await dong(
        tx,
        sql`select jsonb_build_object('id', n.id, 'khach_hang_id', n.khach_hang_id, 'han_nop', n.han_nop,
              'trang_thai', n.trang_thai, 'so_phai_nop', n.so_phai_nop, 'con_no', n.con_no) r
            from (select id, khach_hang_id, han_nop, trang_thai, so_phai_nop, con_no, deleted_at
                    from fin.no_thue
                  union all
                  select id, khach_hang_id, han_nop, trang_thai, so_phai_nop, con_no, deleted_at
                    from fin.no_bao_hiem) n
            where n.deleted_at is null and n.khach_hang_id = any(${mangKh})
              and n.han_nop between ${d0} and ${d1}`,
      )
    : [];
  const khoanIds = khoanNo.map((k) => s(k.id));
  // Việc nào đã thông báo khoản nợ nào (`CongViec.MaNo`), kể cả việc ngoài tháng.
  const viecThongBao = khoanIds.length
    ? await dong(
        tx,
        sql`select jsonb_build_object('id', v.id, 'trang_thai', v.trang_thai,
              'ngay_hoan_thanh', v.ngay_hoan_thanh,
              'khoan_no', (select jsonb_agg(x.khoan_no_id) from ops.cong_viec_khoan_no x
                           where x.cong_viec_id = v.id),
              'ngay_email', (select min(e.luc) from ops.cong_viec_email_kh e
                             where e.cong_viec_id = v.id and e.deleted_at is null
                               and coalesce(e.ket_qua, '') not like 'Lỗi%')) r
            from ops.cong_viec v
            where v.deleted_at is null and exists (select 1 from ops.cong_viec_khoan_no x
              where x.cong_viec_id = v.id
                and x.khoan_no_id = any(${`{${khoanIds.join(',')}}`}::uuid[]))`,
      )
    : [];
  const noCuaViec = new Map(
    viecThongBao.map((v) => [s(v.id), ((v.khoan_no as unknown[]) ?? []).map(String)]),
  );

  const viec: ViecBang[] = viecRows.map((v) => ({
    code: s(v.code),
    ma_kh: hoac_null(v.khach_hang_id),
    tieu_de: s(v.tieu_de),
    ma_mau: hoac_null(v.ma_mau),
    han: ngay(v.han_xu_ly),
    trang_thai: s(v.trang_thai),
    tien_do: so_null(v.tien_do),
    checklist: ckTheoViec.get(s(v.id)) ?? [],
    nguoi_thuc_hien: hoac_null(v.nguoi_thuc_hien),
    ngay_gui_duyet: gioVn(v.ngay_gui_duyet),
    ngay_hoan_thanh: ngay(v.ngay_hoan_thanh),
    lich_su_duyet: lichSu(v.lich_su_duyet),
    khoan_no: noCuaViec.get(s(v.id)) ?? [],
    du_an: !!v.du_an_id,
    bao_cao: v.bao_cao_id
      ? { ngay_nop_cq: ngay(v.bc_ngay_nop_cq), tinh_trang_ps: hoac_null(v.bc_tinh_trang_ps) }
      : null,
  }));
  const thong_bao: ViecThongBao[] = viecThongBao.map((v) => ({
    khoan_no: noCuaViec.get(s(v.id)) ?? [],
    trang_thai: s(v.trang_thai),
    ngay_hoan_thanh: ngay(v.ngay_hoan_thanh),
    ngay_email: gioVn(v.ngay_email),
  }));

  const [chungTu, hoaDon, congNo] = khIds.length
    ? await Promise.all([
        dong(
          tx,
          sql`select jsonb_build_object('ma_kh', c.khach_hang_id, 'ky', c.ky, 'trang_thai', c.trang_thai,
                'ngay_nhan', c.ngay_nhan) r
              from ops.ho_so_chung_tu c
              where c.deleted_at is null and c.ky = ${truoc} and c.khach_hang_id = any(${mangKh})`,
        ),
        dong(
          tx,
          sql`select jsonb_build_object('ma_kh', h.khach_hang_id, 'ky', h.ky,
                'so_hoa_don', h.so_hd_dau_vao + h.so_hd_dau_ra) r
              from fin.hoa_don_thang h
              where h.deleted_at is null and h.ky = ${truoc} and h.khach_hang_id = any(${mangKh})`,
        ),
        dong(
          tx,
          sql`select jsonb_build_object('ma_kh', c.khach_hang_id, 'ky', c.ky, 'han_tt', c.han_tt,
                'han_gia_han', c.han_gia_han, 'trang_thai', c.trang_thai, 'tong_tien', c.tong_tien,
                'con_lai', c.con_lai) r
              from fin.cong_no c
              where c.deleted_at is null and c.khach_hang_id = any(${mangKh})`,
        ),
      ])
    : [[], [], []];

  const lichSuBc = nv.length
    ? await dong(
        tx,
        sql`select jsonb_build_object('nguoi_lap', b.nguoi_lap, 'luc', h.luc, 'hanh_dong', h.hanh_dong) r
            from ops.bao_cao_lich_su h join ops.bao_cao b on b.id = h.bao_cao_id
            where h.deleted_at is null and b.nguoi_lap = any(${mangNv})
              and to_char(h.luc at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') = ${ky}`,
      )
    : [];

  const khaoSatRows = nv.length
    ? await dong(
        tx,
        sql`select jsonb_build_object('nv', k.nv_id, 'diem', k.diem) r
            from crm.khao_sat k
            where k.deleted_at is null and k.diem > 0 and k.nv_id = any(${mangNv})
              and to_char(k.luc_tra_loi at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') = ${ky}`,
      )
    : [];
  const khaoSat = new Map<string, number[]>();
  for (const r of khaoSatRows) {
    khaoSat.set(s(r.nv), [...(khaoSat.get(s(r.nv)) ?? []), so(r.diem)]);
  }

  const cuoi = cuoiThang(ky);
  const khach = new Map<string, KhachThang>();
  const dl: DuLieuThang = {
    ky,
    hom_nay,
    cau_hinh: cfg,
    mau,
    khach: khRows.map((k) => {
      khach.set(s(k.id), {
        id: s(k.id),
        code: s(k.code),
        ten: s(k.ten),
        nv_phu_trach: hoac_null(k.nv_phu_trach),
        truong_nhom: hoac_null(k.truong_nhom),
      });
      return {
        ma: s(k.id),
        ten: s(k.ten),
        trang_thai: hoac_null(k.trang_thai),
        nv_phu_trach: hoac_null(k.nv_phu_trach),
        ky_ke_khai_thue: hoac_null(k.ky_ke_khai_thue),
        loai: loai_khach_bang_viec(
          hoac_null(k.trang_thai),
          (dvTheoKh.get(s(k.id)) ?? []).map((d) => ({
            ma_dv: s(d.ma_dv),
            trang_thai: hoac_null(d.trang_thai),
            tu_ngay: ngay(d.tu_ngay),
            den_ngay: ngay(d.den_ngay),
            nhom_dv: hoac_null(d.nhom_dv),
          })),
          cuoi,
        ),
      };
    }),
    viec,
    chung_tu: chungTu.map((r) => ({
      ma_kh: s(r.ma_kh),
      ky: s(r.ky),
      trang_thai: s(r.trang_thai),
      ngay_nhan: ngay(r.ngay_nhan),
    })),
    hoa_don: hoaDon.map((r) => ({ ma_kh: s(r.ma_kh), ky: s(r.ky), so_hoa_don: so(r.so_hoa_don) })),
    cong_no: congNo.map((r) => ({
      ma_kh: s(r.ma_kh),
      ky: s(r.ky),
      han_tt: ngay(r.han_tt),
      han_gia_han: ngay(r.han_gia_han),
      trang_thai: s(r.trang_thai),
      tong_tien: so(r.tong_tien),
      con_lai: so(r.con_lai),
    })),
    khoan_no: khoanNo.map((r) => ({
      id: s(r.id),
      ma_kh: s(r.khach_hang_id),
      han_nop: ngay(r.han_nop),
      trang_thai: hoac_null(r.trang_thai),
      so_phai_nop: so(r.so_phai_nop),
      con_no: so(r.con_no),
    })),
    thong_bao,
  };
  return {
    ky,
    hom_nay,
    cfg,
    tu_ky,
    dl,
    khach,
    viec_id: new Map(viecRows.map((v) => [s(v.code), s(v.id)])),
    lich_su_bao_cao: lichSuBc.map((h) => ({
      nguoi_lap: hoac_null(h.nguoi_lap),
      luc: gioVn(h.luc) ?? '',
      hanh_dong: s(h.hanh_dong),
    })),
    khao_sat: khaoSat,
  };
}

/** Bảng và điểm cơ bản (`bv_compute_` + `bv_score_`) của một nhân viên trên dữ liệu đã nạp. */
export function diemCoBan(t: ThangDaNap, nv: string): { bang: BangNhanVien; diem: DiemBangViec } {
  const bang = bang_cua_nhan_vien(nv, t.dl);
  const tra = dem_bi_tra_ve({ nv, ky: t.ky, lich_su_bao_cao: t.lich_su_bao_cao, viec: t.dl.viec });
  const cl = diem_chat_luong(
    tra.bao_cao + tra.viec,
    t.khao_sat.get(nv) ?? [],
    t.cfg.so.tra_ve_toi_da,
  );
  return { bang, diem: diem_bang_viec(bang.don_vi, t.cfg, cl.diem) };
}

export interface NguoiTrongCay {
  id: string;
  ho_ten: string;
  quan_ly_truc_tiep: string | null;
  dang_lam: boolean;
  /** Phạm vi của vai trò là cây quản lý: có phần điểm quản lý (hệ cũ: trưởng nhóm, quản lý). */
  co_kpi_quan_ly: boolean;
}

/** Nhân viên (mọi người dùng loại staff), để dựng cây quản lý và tên. */
export async function nhanVienCongTy(tx: DbOrTx): Promise<Map<string, NguoiTrongCay>> {
  const ds = await dong(
    tx,
    sql`select jsonb_build_object('id', u.id, 'ho_ten', u.ho_ten, 'quan_ly', u.quan_ly_truc_tiep,
          'dang_lam', u.status = 'hoat_dong' and u.deleted_at is null,
          'cay', r.pham_vi = 'cay_quan_ly') r
        from sys.users u join sys.roles r on r.id = u.role_id
        where r.actor_type = 'staff'`,
  );
  return new Map(
    ds.map((u) => [
      s(u.id),
      {
        id: s(u.id),
        ho_ten: s(u.ho_ten),
        quan_ly_truc_tiep: hoac_null(u.quan_ly),
        dang_lam: u.dang_lam === true,
        co_kpi_quan_ly: u.cay === true,
      },
    ]),
  );
}

/** Cấp dưới đệ quy theo `quan_ly_truc_tiep` (không gồm chính mình; dừng khi dữ liệu có vòng). */
export function capDuoi(nv: string, ds: ReadonlyMap<string, NguoiTrongCay>): string[] {
  const out = new Set<string>();
  const hang = [nv];
  while (hang.length) {
    const x = hang.pop()!;
    for (const u of ds.values()) {
      if (u.quan_ly_truc_tiep === x && u.id !== nv && !out.has(u.id)) {
        out.add(u.id);
        hang.push(u.id);
      }
    }
  }
  return [...out];
}

/** Người đang phụ trách ít nhất một khách đang hợp tác. */
export async function nguoiCoKhach(tx: DbOrTx): Promise<Set<string>> {
  const ds = await dong(
    tx,
    sql`select jsonb_build_object('id', k.nv_phu_trach) r from crm.khach_hang k
        where k.deleted_at is null and k.trang_thai = 'dang_hop_tac' and k.nv_phu_trach is not null
        group by k.nv_phu_trach`,
  );
  return new Set(ds.map((d) => s(d.id)));
}

/** Thành viên tính vào trung bình nhóm của `nv` (`bv_members_`). */
export function thanhVien(
  nv: string,
  ds: ReadonlyMap<string, NguoiTrongCay>,
  coKhach: ReadonlySet<string>,
): string[] {
  const u = ds.get(nv);
  if (!u?.co_kpi_quan_ly) return [];
  return thanh_vien_nhom({
    nv,
    pham_vi: capDuoi(nv, ds).map((id) => ({ id, dang_lam: !!ds.get(id)?.dang_lam })),
    khach: [...coKhach].map((id) => ({ nv_phu_trach: id, trang_thai: 'dang_hop_tac' })),
  });
}

/**
 * Điểm duyệt (`bv_reviewScore_`) của những người `nv`: mọi lần gửi duyệt trong tháng, người duyệt mặc định
 * là trưởng nhóm của khách rồi quản lý trực tiếp của người làm.
 */
export async function diemDuyetThang(
  tx: DbOrTx,
  p: {
    ky: string;
    hom_nay: string;
    so: Pick<SoCauHinh, 'han_duyet' | 'han_duyet_ngay'>;
    nv: readonly string[];
    ds: ReadonlyMap<string, NguoiTrongCay>;
  },
): Promise<Map<string, number | null>> {
  const out = new Map<string, number | null>();
  if (!p.nv.length) return out;
  const rows = await dong(
    tx,
    sql`select jsonb_build_object('han', v.han_xu_ly, 'lich_su', v.lich_su_duyet,
          'nguoi', v.nguoi_thuc_hien, 'truong_nhom', k.truong_nhom) r
        from ops.cong_viec v left join crm.khach_hang k on k.id = v.khach_hang_id
        where v.deleted_at is null and not v.luu_tru
          and exists (select 1 from jsonb_array_elements(
            case when jsonb_typeof(v.lich_su_duyet) = 'array' then v.lich_su_duyet else '[]'::jsonb end) e
            where e->>'hd' = 'gui' and left(e->>'at', 7) = ${p.ky})`,
  );
  const le = await ngayLe(tx);
  const viec = rows.map((r) => {
    const nguoi = hoac_null(r.nguoi);
    return {
      han: ngay(r.han),
      lich_su_duyet: lichSu(r.lich_su),
      nguoi_duyet_mac_dinh: nguoi_duyet_mac_dinh(
        nguoi,
        hoac_null(r.truong_nhom),
        nguoi ? (p.ds.get(nguoi)?.quan_ly_truc_tiep ?? null) : null,
      ),
    };
  });
  for (const nv of p.nv) {
    out.set(
      nv,
      diem_duyet({ nguoi_duyet: nv, ky: p.ky, hom_nay: p.hom_nay, so: p.so, ngay_le: le, viec })
        .diem,
    );
  }
  return out;
}

export interface DiemDayDu {
  co_ban: DiemBangViec;
  kpi: KpiThang;
  thanh_vien: string[];
  diem_duyet: number | null;
}

/**
 * KPI tháng (`bv_kpi_`) của các nhân viên `nv`: nạp thêm thành viên nhóm của người có phần quản lý, tính
 * điểm cơ bản cho tất cả rồi ghép.
 */
export async function diemThang(
  tx: DbOrTx,
  p: { ky: string; hom_nay: string; nv: readonly string[]; ds?: Map<string, NguoiTrongCay> },
): Promise<{ thang: ThangDaNap; diem: Map<string, DiemDayDu>; ds: Map<string, NguoiTrongCay> }> {
  const ds = p.ds ?? (await nhanVienCongTy(tx));
  const coKhach = await nguoiCoKhach(tx);
  const tv = new Map(p.nv.map((id) => [id, thanhVien(id, ds, coKhach)]));
  const tat_ca = [...new Set([...p.nv, ...[...tv.values()].flat()])];
  const thang = await napThang(tx, { ky: p.ky, hom_nay: p.hom_nay, nv: tat_ca });
  const coBan = new Map(tat_ca.map((id) => [id, diemCoBan(thang, id).diem]));
  const ql = p.nv.filter((id) => (tv.get(id) ?? []).length);
  const duyet = await diemDuyetThang(tx, {
    ky: p.ky,
    hom_nay: p.hom_nay,
    so: thang.cfg.so,
    nv: ql,
    ds,
  });
  const diem = new Map<string, DiemDayDu>();
  for (const id of p.nv) {
    const thanh_vien = tv.get(id) ?? [];
    const dd = duyet.get(id) ?? null;
    const co_ban = coBan.get(id)!;
    diem.set(id, {
      co_ban,
      thanh_vien,
      diem_duyet: dd,
      kpi: kpi_thang({
        co_ban,
        co_kpi_quan_ly: !!ds.get(id)?.co_kpi_quan_ly,
        diem_thanh_vien: thanh_vien.map((x) => coBan.get(x)!.diem),
        diem_duyet: dd,
        so: thang.cfg.so,
      }),
    });
  }
  return { thang, diem, ds };
}
