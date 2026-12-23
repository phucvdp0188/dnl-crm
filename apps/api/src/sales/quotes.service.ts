/** Báo giá, viết lại `Business.js:quote_price_`, `quote_save_`, `Manage.js:qo_linkApi_`, `qo_send_`. */
import {
  bao_gia_gui_duoc,
  bao_gia_sua_duoc,
  bao_gia_tao_phien_ban_duoc,
  bao_gia_tu_choi_duoc,
  co_hoi_theo_bao_gia,
  ENUM_NGHIEP_VU,
  gia_co_dinh,
  chon_dong_gia,
  giai_doan_khi_gan_bao_gia,
  HIEU_LUC_BAO_GIA_NGAY,
  han_link,
  hoa_hong_ncc_hop_le,
  cong_ngay,
  nhan_enum,
  ngay_viet_nam,
  tinh_bao_gia,
  trang_thai_sau_gui,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  invalid,
  khachTrongPhamVi,
  like,
  mangCuaActor,
  maEnum,
  ngay,
  notFound,
  outOfScope,
  tenNguoiDung,
  text,
  uuidRef,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { raApi, vaoCot } from '../common/cot.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { caiDatChu, chiNhanVien, vatMacDinh } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { ENV, type Env } from '../config/env.js';
import { apDungSuKien, khoaCoHoi, type CoHoiDong } from '../crm/su-kien-co-hoi.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { baoGia, baoGiaDong, coHoi, dichVu, khachHang } from '../db/schema/index.js';
import { mangBaoGia } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import { taoPdfBaoGia } from './bao-gia-pdf.js';
import { MUC_DICH_BAO_GIA, taoLink, tokenCuaLink } from './public-link.js';
import { docCongTyPdf } from '../common/pdf/kieu-pdf.js';

/** Bỏ các khóa khỏi một đối tượng (không cần biến thừa). */
function boKhoa<T extends object, K extends keyof T>(o: T, ks: readonly K[]): Omit<T, K> {
  const r = { ...o };
  for (const k of ks) delete r[k];
  return r;
}

const E = ENUM_NGHIEP_VU;
const TIEN_TOI_DA = 999_999_999_999_999;
const SO_HEADER = ['tong_truoc_thue', 'tien_vat', 'tong_tien', 'gia_tri_gt'];
const SO_DONG = ['don_gia', 'so_luong', 'thanh_tien', 'tien_vat', 'gia_ncc'];

const tgSo = z.number().int().min(0).max(3650).nullable().optional();

const DongBody = z.strictObject({
  ma_dv: z.string().trim().min(1).max(40),
  ten_dv: text(300),
  don_gia: z.number().int().min(0).max(99_999_999_999),
  so_luong: z.number().positive().max(100_000).multipleOf(0.01).nullable().optional(),
  tuy_chon: z.boolean().optional(),
  cach_ban: maEnum(E.CACH_BAN.ma),
  thue_vat: maEnum(E.VAT.ma),
  ghi_chu: text(1000),
  doi_tac_code: text(40),
  hhncc_muc: text(40),
  khach_hang_cuoi_id: uuidRef,
  nhan_ket_qua: text(200),
  tg_set: z.boolean().optional(),
  tg_tu: tgSo,
  tg_den: tgSo,
  tg_don_vi: maEnum(E.TG_DONVI.ma),
  tg_hien_ngay: z.enum(['Có', 'Không']).nullable().optional(),
  tg_ghi_chu: text(200),
});
type DongInput = z.infer<typeof DongBody>;

const fields = {
  khach_hang_id: uuidRef,
  ten_khach: text(300),
  mst: text(40),
  dia_chi: text(500),
  nguoi_lien_he: text(200),
  chuc_vu_ndd: text(100),
  sdt: text(100),
  email: text(300),
  linh_vuc: maEnum(E.LINH_VUC.ma),
  loai_kh: maEnum(E.LOAI_KH.ma),
  cccd: text(40),
  ngay_cap_cccd: ngay,
  noi_cap_cccd: text(200),
  ten_dn_du_kien: text(300),
  thue_vat: maEnum(E.VAT.ma),
  hieu_luc_den: ngay,
  ghi_chu: text(2000),
  loi_mo_dau: text(4000),
  mau_vb: maEnum(E.MAU_VB_BAO_GIA.ma),
  tg_cach: maEnum(E.TG_CACH.ma),
  tg_hien_ngay: maEnum(E.TG_HIEN.ma),
  tg_moc_ngay: ngay,
  tv_vv: text(2000),
  tv_hien_trang: text(4000),
  tv_de_xuat: text(4000),
  tv_luu_y: text(4000),
  tv_cam_ket_hoan: maEnum(E.CAM_KET_HOAN.ma),
  co_hoi_id: uuidRef,
  dong: z.array(DongBody).max(100).optional(),
};
export const QuoteBody = z.strictObject(fields);
type QuoteInput = z.infer<typeof QuoteBody>;

export const PriceBody = z.strictObject({
  ma_dv: z.array(z.string().trim().min(1).max(40)).min(1).max(50),
  khach_hang_id: uuidRef,
  linh_vuc: maEnum(E.LINH_VUC.ma),
});
export const RejectBody = z.strictObject({ ly_do: text(2000) });
export const QuoteQuery = z.object({
  q: z.string().trim().max(100).optional(),
  trang_thai: z.enum(E.TT_BG.ma as [string, ...string[]]).optional(),
  khach_hang_id: z.uuid().optional(),
  co_hoi_id: z.uuid().optional(),
  nguoi_lap: z.uuid().optional(),
  /** Mọi phiên bản của một chuỗi báo giá (id bản gốc hoặc bản bất kỳ trong chuỗi). */
  goc_id: z.uuid().optional(),
  /** Mặc định danh sách ẩn bản đã bị thay; `true` hiện cả. */
  ca_phien_ban: z.enum(['true', 'false']).optional(),
  ...pageQuery,
});

type BaoGia = typeof baoGia.$inferSelect;
type KhachHang = typeof khachHang.$inferSelect;
type DongDong = typeof baoGiaDong.$inferSelect;

export async function docDong(tx: DbOrTx, id: string): Promise<DongDong[]> {
  return tx
    .select()
    .from(baoGiaDong)
    .where(eq(baoGiaDong.baoGiaId, id))
    .orderBy(asc(baoGiaDong.stt));
}

@Injectable()
export class QuotesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(baoGia.deletedAt),
      this.scope.quoteCondition(actor),
      mangBaoGia(mangCuaActor(actor)),
    )!;
  }

  private async find(actor: UserActor, id: string, tx: DbOrTx, lock = false): Promise<BaoGia> {
    const query = tx
      .select()
      .from(baoGia)
      .where(and(eq(baoGia.id, id), this.trongPhamVi(actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy báo giá hoặc bạn không có quyền.');
    return row;
  }

  private async khoa(actor: UserActor, id: string, version: number, tx: DbOrTx) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    return cur;
  }

  async list(actor: UserActor, query: z.infer<typeof QuoteQuery>) {
    const q = query.q ? like(query.q) : undefined;
    const rows = await this.db
      .select()
      .from(baoGia)
      .where(
        and(
          this.trongPhamVi(actor),
          q
            ? or(ilike(baoGia.code, q), ilike(baoGia.tenKhach, q), ilike(baoGia.mst, q))
            : undefined,
          query.trang_thai ? eq(baoGia.trangThai, query.trang_thai) : undefined,
          query.trang_thai || query.goc_id || query.ca_phien_ban === 'true'
            ? undefined
            : sql`${baoGia.trangThai} is distinct from 'thay_the'`,
          query.goc_id
            ? sql`coalesce(${baoGia.gocId}, ${baoGia.id}) = (select coalesce(g.goc_id, g.id) from sales.bao_gia g where g.id = ${query.goc_id}::uuid)`
            : undefined,
          query.khach_hang_id ? eq(baoGia.khachHangId, query.khach_hang_id) : undefined,
          query.co_hoi_id ? eq(baoGia.coHoiId, query.co_hoi_id) : undefined,
          query.nguoi_lap ? eq(baoGia.nguoiLap, query.nguoi_lap) : undefined,
          truocCursor(baoGia.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(baoGia.code))
      .limit(query.limit + 1);
    const page = paginate(rows, query.limit);
    const ten = await tenNguoiDung(
      this.db,
      page.rows.map((r) => r.nguoiLap),
    );
    return {
      rows: page.rows.map((r) => ({
        id: r.id,
        code: r.code,
        version: r.version,
        khach_hang_id: r.khachHangId,
        ten_khach: r.tenKhach,
        mst: r.mst,
        ngay_lap: r.ngayLap,
        hieu_luc_den: r.hieuLucDen,
        tong_tien: r.tongTien === null ? null : Number(r.tongTien),
        trang_thai: r.trangThai,
        goc_id: r.gocId ?? r.id,
        phien_ban: r.phienBan,
        nguoi_lap: r.nguoiLap,
        ten_nguoi_lap: ten(r.nguoiLap),
        co_hoi_id: r.coHoiId,
      })),
      next_cursor: page.next_cursor,
    };
  }

  async view(actor: UserActor, tx: DbOrTx, row: BaoGia) {
    const dong = await docDong(tx, row.id);
    const ten = await tenNguoiDung(tx, [row.nguoiLap]);
    return {
      ...raApi(row, SO_HEADER),
      id: row.id,
      version: row.version,
      goc_id: row.gocId ?? row.id,
      ten_nguoi_lap: ten(row.nguoiLap),
      dong: sanitize(
        actor,
        'bao_gia_dong',
        dong.map((d) => {
          const o = raApi(d, SO_DONG);
          delete o.bao_gia_id;
          delete o.created_at;
          delete o.updated_at;
          delete o.extra;
          return o;
        }),
      ),
    };
  }

  async get(actor: UserActor, id: string) {
    return this.view(actor, this.db, await this.find(actor, id, this.db));
  }

  /** `quote_price_`. Dịch vụ bậc thang chưa có bảng bậc ở hệ mới: không gợi ý giá. */
  async price(actor: UserActor, input: z.infer<typeof PriceBody>) {
    chiNhanVien(actor);
    const kh = input.khach_hang_id ? await this.khach(this.db, actor, input.khach_hang_id) : null;
    const khach = { id: kh?.id ?? null, linh_vuc: kh?.linhVuc ?? input.linh_vuc ?? null };
    const catalog = await this.danhMuc(this.db, input.ma_dv);
    return {
      rows: input.ma_dv.map((ma) => {
        const rows = catalog.get(ma);
        if (!rows) throw invalid(`Không có dịch vụ ${ma}.`);
        const chung = chon_dong_gia(rows, khach)[0] ?? rows[0]!;
        return {
          ma_dv: ma,
          ten_dv: chung.tenDv,
          cach_tinh_phi: chung.cachTinhPhi,
          chu_ky_thu: chung.chuKyThu,
          don_gia: chung.cachTinhPhi === 'bac_thang' ? null : gia_co_dinh(rows, khach),
          thue_vat: chung.thueVatBan,
        };
      }),
    };
  }

  /** Các dòng `CH_DichVu` theo mã, dòng chung đứng trước (`dv_catalog_`). */
  private async danhMuc(tx: DbOrTx, maDv: readonly string[]) {
    const rows = maDv.length
      ? await tx
          .select()
          .from(dichVu)
          .where(and(inArray(dichVu.maDv, [...new Set(maDv)]), isNull(dichVu.deletedAt)))
          .orderBy(dichVu.code)
      : [];
    const chung = (r: (typeof rows)[number]) => (r.khachHangId || r.linhVuc ? 1 : 0);
    const out = new Map<
      string,
      ((typeof rows)[number] & {
        khach_hang_id: string | null;
        linh_vuc: string | null;
        don_gia: number | null;
        kich_hoat: boolean;
      })[]
    >();
    for (const r of [...rows].sort((a, b) => chung(a) - chung(b))) {
      out.set(r.maDv, [
        ...(out.get(r.maDv) ?? []),
        {
          ...r,
          khach_hang_id: r.khachHangId,
          linh_vuc: r.linhVuc,
          don_gia: r.donGia === null ? null : Number(r.donGia),
          kich_hoat: r.kichHoat,
        },
      ]);
    }
    return out;
  }

  private async khach(tx: DbOrTx, actor: UserActor, id: string): Promise<KhachHang> {
    const [row] = await tx
      .select()
      .from(khachHang)
      .where(and(eq(khachHang.id, id), khachTrongPhamVi(this.scope, actor)));
    if (!row) throw outOfScope('Bạn không có quyền với khách hàng này.');
    return row;
  }

  /** Phần dòng và tổng của `quote_save_`. `cu`: dòng đang lưu, để giữ hoa hồng NCC. */
  private async tinhDong(
    tx: DbOrTx,
    actor: UserActor,
    nhap: readonly DongInput[],
    thueVat: string | null,
    cu: readonly DongDong[],
    tuBody = true,
  ) {
    const catalog = await this.danhMuc(
      tx,
      nhap.map((d) => d.ma_dv),
    );
    const giaNhap = can(actor, 'GIA_NHAP');
    const chuanBi = [];
    for (const [i, d] of nhap.entries()) {
      const dv = catalog.get(d.ma_dv)?.[0];
      // Dòng cũ từ ETL có thể mang mã đã bỏ; dòng mới phải có trong danh mục để chấp nhận được.
      if (!dv && tuBody)
        throw invalid(`Dòng ${i + 1}: không có dịch vụ ${d.ma_dv} trong danh mục.`);
      const ncc = d.cach_ban === 'gioi_thieu_ncc_thu';
      let doiTac: string | null = null;
      let hh: string | null = null;
      if (ncc) {
        doiTac = d.doi_tac_code || dv?.doiTacCode || null;
        const ten = `Dòng ${i + 1} (${d.ten_dv || dv?.tenDv || d.ma_dv})`;
        if (!doiTac) throw invalid(`${ten}: chọn nhà cung cấp xuất hóa đơn và thu tiền khách.`);
        const old = cu.find(
          (o) => o.maDv === d.ma_dv && o.doiTacCode === doiTac && o.cachBan === d.cach_ban,
        );
        hh = giaNhap && d.hhncc_muc !== undefined ? d.hhncc_muc : (old?.hhnccMuc ?? null);
        if (hh && !hoa_hong_ncc_hop_le(hh)) {
          throw invalid(`${ten}: hoa hồng NCC ghi dạng 10% hoặc số tiền.`);
        }
      }
      if (d.khach_hang_cuoi_id) await this.khach(tx, actor, d.khach_hang_cuoi_id);
      chuanBi.push({ d, dv, ncc, doiTac, hh });
    }
    const tong = tinh_bao_gia(
      chuanBi.map(({ d, dv, ncc }) => ({
        don_gia: d.don_gia,
        so_luong: d.so_luong ?? null,
        tuy_chon: d.tuy_chon ?? false,
        ncc_thu: ncc,
        thue_vat: d.thue_vat ?? null,
        thue_vat_danh_muc: dv?.thueVatBan ?? null,
      })),
      { thue_vat: thueVat, thue_vat_mac_dinh: await vatMacDinh(tx) },
    );
    if (tong.tong_tien > TIEN_TOI_DA || tong.gia_tri_gt > TIEN_TOI_DA) {
      throw invalid('Tổng tiền quá lớn.');
    }
    const dong = chuanBi.map(({ d, dv, ncc, doiTac, hh }, i) => {
      const t = tong.dong[i]!;
      let tu = d.tg_set ? (d.tg_tu ?? 0) : 0;
      let den = d.tg_set ? (d.tg_den ?? 0) : 0;
      if (tu && den && tu > den) [tu, den] = [den, tu];
      return {
        stt: i + 1,
        maDv: d.ma_dv,
        tenDv: d.ten_dv || dv?.tenDv || d.ma_dv,
        cachTinhPhi: dv?.cachTinhPhi ?? null,
        chuKyThu: dv?.chuKyThu ?? null,
        donGia: String(t.don_gia),
        soLuong: String(t.so_luong),
        thanhTien: String(t.thanh_tien),
        ghiChu: d.ghi_chu ?? null,
        thueVat: t.thue_vat,
        tienVat: String(t.tien_vat),
        tuyChon: t.tuy_chon,
        khachHangCuoiId: d.khach_hang_cuoi_id ?? null,
        nhanKetQua: d.nhan_ket_qua ?? null,
        tgSet: d.tg_set ?? false,
        tgTu: tu || null,
        tgDen: den || tu || null,
        tgDonVi: d.tg_set ? (d.tg_don_vi ?? 'ngay_lam_viec') : null,
        tgHienNgay: d.tg_set ? (d.tg_hien_ngay ?? null) : null,
        tgGhiChu: d.tg_set ? (d.tg_ghi_chu ?? null) : null,
        doiTacCode: doiTac,
        hhnccMuc: hh,
        giaNcc: ncc ? String(t.gia_ncc) : null,
        cachBan: d.cach_ban ?? null,
      };
    });
    return {
      dong,
      tong: {
        thueVat: tong.thue_vat,
        tongTruocThue: String(tong.tong_truoc_thue),
        tienVat: String(tong.tien_vat),
        tongTien: String(tong.tong_tien),
        giaTriGt: String(tong.gia_tri_gt),
      },
    };
  }

  /** Dòng đã lưu → đầu vào, để tính lại khi chỉ đổi thuế suất của báo giá. */
  private thanhNhap(dong: readonly DongDong[]): DongInput[] {
    return dong.map((d) => ({
      ma_dv: d.maDv ?? '',
      ten_dv: d.tenDv,
      don_gia: Number(d.donGia ?? 0),
      so_luong: d.soLuong === null ? null : Number(d.soLuong),
      tuy_chon: d.tuyChon,
      cach_ban: d.cachBan as DongInput['cach_ban'],
      thue_vat: d.thueVat as DongInput['thue_vat'],
      ghi_chu: d.ghiChu,
      doi_tac_code: d.doiTacCode,
      khach_hang_cuoi_id: d.khachHangCuoiId,
      nhan_ket_qua: d.nhanKetQua,
      tg_set: d.tgSet,
      tg_tu: d.tgTu,
      tg_den: d.tgDen,
      tg_don_vi: d.tgDonVi as DongInput['tg_don_vi'],
      tg_hien_ngay: d.tgHienNgay as DongInput['tg_hien_ngay'],
      tg_ghi_chu: d.tgGhiChu,
    }));
  }

  /** Cơ hội được gắn phải do người gửi thấy. */
  private async coHoiGan(tx: DbOrTx, actor: UserActor, id: string): Promise<CoHoiDong> {
    if (!can(actor, 'CO_HOI')) throw outOfScope('Bạn không có quyền với cơ hội này.');
    const [thay] = await tx
      .select({ id: coHoi.id })
      .from(coHoi)
      .where(and(eq(coHoi.id, id), isNull(coHoi.deletedAt), this.scope.leadCondition(actor)));
    const row = thay ? await khoaCoHoi(tx, id) : undefined;
    if (!row) throw outOfScope('Bạn không có quyền với cơ hội này.');
    return row;
  }

  /** `ch_quote_`. */
  private async ghiVaoCoHoi(
    tx: DbOrTx,
    actor: UserActor,
    ch: CoHoiDong,
    bg: BaoGia,
    ctx: RequestContext,
  ) {
    const tong = Number(bg.tongTien ?? 0);
    const moi = giai_doan_khi_gan_bao_gia(ch.giaiDoan);
    await apDungSuKien(tx, this.audit, {
      cur: ch,
      actor,
      ctx,
      them: {
        giaTriDuKien: String(tong),
        ...(!ch.khachHangId && bg.khachHangId ? { khachHangId: bg.khachHangId } : {}),
      },
      suKien: {
        thay_doi: moi ? { giai_doan: moi } : {},
        loai: 'bao_gia',
        noi_dung:
          `Lập báo giá ${bg.code} – ${tong.toLocaleString('vi-VN')} đ (gồm VAT)` +
          (moi ? `. ${nhan_enum('GD_CH', ch.giaiDoan ?? '')} → ${nhan_enum('GD_CH', moi)}` : ''),
      },
    });
  }

  /** Phần tạo của `quote_save_`. */
  async create(tx: DbOrTx, actor: UserActor, input: QuoteInput, ctx: RequestContext) {
    chiNhanVien(actor);
    const { dong: nhap = [], co_hoi_id, khach_hang_id, ...rest } = input;
    const kh = khach_hang_id ? await this.khach(tx, actor, khach_hang_id) : null;
    const lay = <T>(v: T | null | undefined, tuKhach: T | null | undefined) => v ?? tuKhach ?? null;
    const tenKhach = rest.ten_khach || kh?.tenDn || null;
    if (!tenKhach) throw invalid('Nhập tên khách.');
    const loaiKh = rest.loai_kh ?? kh?.loaiKh ?? 'doanh_nghiep';
    const ch = co_hoi_id ? await this.coHoiGan(tx, actor, co_hoi_id) : null;
    const thue = lay(rest.thue_vat, kh?.thueVat as typeof rest.thue_vat);
    const tinh = await this.tinhDong(tx, actor, nhap, thue, []);
    const homNay = ngay_viet_nam();

    const [row] = await tx
      .insert(baoGia)
      .values({
        ...vaoCot<typeof baoGia.$inferInsert>(rest),
        code: await nextCode(tx, 'sales.bao_gia'),
        khachHangId: kh?.id ?? null,
        tenKhach,
        mst: lay(rest.mst, kh?.mst),
        diaChi: lay(rest.dia_chi, kh?.diaChi),
        linhVuc: lay(rest.linh_vuc as string | null, kh?.linhVuc),
        cccd: lay(rest.cccd, kh?.cccd),
        ngayCapCccd: lay(rest.ngay_cap_cccd, kh?.ngayCapCccd),
        noiCapCccd: lay(rest.noi_cap_cccd, kh?.noiCapCccd),
        loaiKh,
        tenDnDuKien: loaiKh === 'ca_nhan' ? lay(rest.ten_dn_du_kien, kh?.tenDnDuKien) : null,
        tgCach: rest.tg_cach ?? 'song_song',
        tgHienNgay: rest.tg_hien_ngay ?? 'theo_tung_dich_vu',
        coHoiId: ch?.id ?? null,
        ...tinh.tong,
        ngayLap: homNay,
        hieuLucDen: rest.hieu_luc_den ?? cong_ngay(homNay, HIEU_LUC_BAO_GIA_NGAY),
        trangThai: 'nhap',
        nguoiLap: actor.id,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    if (tinh.dong.length) {
      await tx.insert(baoGiaDong).values(tinh.dong.map((d) => ({ ...d, baoGiaId: row!.id })));
    }
    if (ch) await this.ghiVaoCoHoi(tx, actor, ch, row!, ctx);
    await this.audit.record(
      { actor, action: 'bao_gia.tao', entity: 'sales.bao_gia', entityId: row!.id, after: row, ctx },
      tx,
    );
    return this.view(actor, tx, row!);
  }

  /** Cập nhật báo giá đã khóa, tăng version và ghi nhật ký. */
  private async ghi(
    tx: DbOrTx,
    actor: UserActor,
    cur: BaoGia,
    patch: Partial<typeof baoGia.$inferInsert>,
    action: string,
    ctx: RequestContext,
  ): Promise<BaoGia> {
    const [row] = await tx
      .update(baoGia)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(baoGia.id, cur.id))
      .returning();
    await this.audit.record(
      { actor, action, entity: 'sales.bao_gia', entityId: cur.id, before: cur, after: row, ctx },
      tx,
    );
    return row!;
  }

  /** Phần sửa của `quote_save_`: chỉ ghi trường có trong body, không đổi trạng thái. */
  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: QuoteInput,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.khoa(actor, id, version, tx);
      if (!bao_gia_sua_duoc(cur.trangThai)) {
        const nhan = nhan_enum('TT_BG', cur.trangThai ?? '') ?? 'không xác định';
        throw new ProblemError(409, 'bao_gia_khong_sua', `Báo giá ${nhan}, không sửa được.`);
      }
      const { dong: nhap, co_hoi_id, ...rest } = input;
      if (rest.khach_hang_id && rest.khach_hang_id !== cur.khachHangId) {
        await this.khach(tx, actor, rest.khach_hang_id);
      }
      if (rest.ten_khach === null) throw invalid('Nhập tên khách.');
      if (co_hoi_id !== undefined && cur.coHoiId && co_hoi_id !== cur.coHoiId) {
        throw invalid('Báo giá đã gắn với một cơ hội, không đổi được.');
      }
      const ch = co_hoi_id && !cur.coHoiId ? await this.coHoiGan(tx, actor, co_hoi_id) : undefined;

      const patch = vaoCot<typeof baoGia.$inferInsert>(rest);
      const loaiKh = rest.loai_kh === undefined ? cur.loaiKh : rest.loai_kh;
      if (loaiKh !== 'ca_nhan') patch.tenDnDuKien = null;
      if (ch) patch.coHoiId = ch.id;

      const doiThue = rest.thue_vat !== undefined && rest.thue_vat !== cur.thueVat;
      if (nhap || doiThue) {
        const dongCu = await docDong(tx, id);
        const tinh = await this.tinhDong(
          tx,
          actor,
          nhap ?? this.thanhNhap(dongCu),
          rest.thue_vat === undefined ? cur.thueVat : rest.thue_vat,
          dongCu,
          !!nhap,
        );
        // Không gửi `dong` thì giữ hoa hồng NCC đang lưu (không đi qua body).
        if (!nhap) tinh.dong.forEach((d, i) => (d.hhnccMuc = dongCu[i]?.hhnccMuc ?? null));
        Object.assign(patch, tinh.tong);
        await tx.delete(baoGiaDong).where(eq(baoGiaDong.baoGiaId, id));
        if (tinh.dong.length) {
          await tx.insert(baoGiaDong).values(tinh.dong.map((d) => ({ ...d, baoGiaId: id })));
        }
      }
      const row = await this.ghi(tx, actor, cur, patch, 'bao_gia.sua', ctx);
      if (ch) await this.ghiVaoCoHoi(tx, actor, ch, row, ctx);
      return this.view(actor, tx, row);
    });
  }

  /** `qo_linkApi_`: thu hồi link cũ, cấp link mới; Nháp, Yêu cầu sửa thành Đã gửi. */
  async send(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    let cur = await this.khoa(actor, id, version, tx);
    if (!bao_gia_gui_duoc(cur.trangThai)) {
      const nhan = nhan_enum('TT_BG', cur.trangThai ?? '') ?? 'không xác định';
      throw new ProblemError(
        409,
        'bao_gia_khong_gui',
        `Báo giá đang ${nhan}, không gửi link duyệt được.`,
      );
    }
    const soNgay = Number(await caiDatChu(tx, 'BG_HanLinkNgay', '30'));
    const han = han_link(cur.hieuLucDen, ngay_viet_nam(), soNgay);
    const linkId = await taoLink(tx, this.env.JWT_ACCESS_SECRET, {
      mucDich: MUC_DICH_BAO_GIA,
      doiTuongId: id,
      hetHan: han,
      nguoiTao: actor.id,
    });
    const moi = trang_thai_sau_gui(cur.trangThai);
    if (moi !== cur.trangThai) {
      cur = await this.ghi(tx, actor, cur, { trangThai: moi }, 'bao_gia.gui', ctx);
      const ch = cur.coHoiId ? await khoaCoHoi(tx, cur.coHoiId) : undefined;
      if (ch) {
        await apDungSuKien(tx, this.audit, {
          cur: ch,
          actor,
          ctx,
          suKien: co_hoi_theo_bao_gia({
            su_kien: 'gui',
            giai_doan: ch.giaiDoan,
            ma_bao_gia: cur.code,
            hom_nay: ngay_viet_nam(),
          }),
        });
      }
    } else {
      await this.audit.record(
        { actor, action: 'bao_gia.gui_lai', entity: 'sales.bao_gia', entityId: id, ctx },
        tx,
      );
    }
    return {
      bao_gia: await this.view(actor, tx, cur),
      link_id: linkId,
      han,
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
    };
  }

  /**
   * Phiên bản mới của báo giá đã gửi (hoặc khách yêu cầu sửa), quyết định C8: bản cũ giữ nguyên
   * nội dung và thành `thay_the` (chỉ đọc, link công khai không còn phản hồi được); bản mới là Nháp,
   * mã mới theo dãy chung `nextCode`, `goc_id` trỏ bản 1. Hợp đồng và đơn tạo từ một bản vẫn trỏ đúng bản đó.
   */
  async revise(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cur = await this.khoa(actor, id, version, tx);
    if (!bao_gia_tao_phien_ban_duoc(cur.trangThai)) {
      const nhan = nhan_enum('TT_BG', cur.trangThai ?? '') ?? 'không xác định';
      throw new ProblemError(
        409,
        'bao_gia_khong_tao_phien_ban',
        `Báo giá đang ${nhan}: chỉ báo giá Đã gửi hoặc Yêu cầu sửa mới tạo phiên bản mới (bản Nháp sửa trực tiếp).`,
      );
    }
    const goc = cur.gocId ?? cur.id;
    const [{ cao }] = (await tx
      .select({ cao: sql<number>`max(${baoGia.phienBan})` })
      .from(baoGia)
      .where(sql`coalesce(${baoGia.gocId}, ${baoGia.id}) = ${goc}::uuid`)) as [{ cao: number }];
    const dong = await docDong(tx, cur.id);
    const giu = boKhoa(cur, [
      'id',
      'code',
      'version',
      'createdAt',
      'createdBy',
      'updatedAt',
      'updatedBy',
      'deletedAt',
    ] as const);
    const [moi] = await tx
      .insert(baoGia)
      .values({
        ...giu,
        code: await nextCode(tx, 'sales.bao_gia'),
        gocId: goc,
        phienBan: Number(cao) + 1,
        trangThai: 'nhap',
        ngayLap: ngay_viet_nam(),
        // Khách chưa quyết định trên bản mới.
        khLuc: null,
        khTen: null,
        khYKien: null,
        linkFile: null,
        nguoiLap: actor.id,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    if (dong.length) {
      await tx.insert(baoGiaDong).values(
        dong.map((x) => ({
          ...boKhoa(x, ['id', 'baoGiaId', 'createdAt', 'updatedAt'] as const),
          baoGiaId: moi!.id,
        })),
      );
    }
    await this.ghi(tx, actor, cur, { trangThai: 'thay_the' }, 'bao_gia.thay_the', ctx);
    await this.audit.record(
      {
        actor,
        action: 'bao_gia.tao_phien_ban',
        entity: 'sales.bao_gia',
        entityId: moi!.id,
        after: moi,
        ctx,
      },
      tx,
    );
    return this.view(actor, tx, moi!);
  }

  /** Mọi phiên bản của chuỗi chứa báo giá `id`, cũ trước; chỉ cho người thấy được báo giá đó. */
  async versions(actor: UserActor, id: string) {
    const cur = await this.find(actor, id, this.db);
    const goc = cur.gocId ?? cur.id;
    const rows = await this.db
      .select()
      .from(baoGia)
      .where(
        and(
          isNull(baoGia.deletedAt),
          sql`coalesce(${baoGia.gocId}, ${baoGia.id}) = ${goc}::uuid`,
          this.trongPhamVi(actor),
        ),
      )
      .orderBy(asc(baoGia.phienBan));
    return {
      rows: rows.map((r) => ({
        id: r.id,
        code: r.code,
        phien_ban: r.phienBan,
        trang_thai: r.trangThai,
        ngay_lap: r.ngayLap,
        tong_tien: r.tongTien === null ? null : Number(r.tongTien),
        hien_hanh: r.trangThai !== 'thay_the',
      })),
    };
  }

  /** Dựng link và nội dung gửi khách. Không lưu token: tính lại từ id link. */
  noiDungGui(r: Awaited<ReturnType<QuotesService['send']>>) {
    const { link_id, cong_ty, ...out } = r;
    const token = tokenCuaLink(this.env.JWT_ACCESS_SECRET, link_id);
    const link = `${this.env.WEB_BASE_URL.replace(/\/$/, '')}/bao-gia/${token}`;
    const bg = out.bao_gia as unknown as {
      code: string;
      ten_khach: string | null;
      tong_tien: number | null;
      email: string | null;
    };
    return {
      ...out,
      link,
      email: bg.email,
      noi_dung_mau:
        `Kính gửi ${bg.ten_khach ?? 'Quý khách'}, ${cong_ty} gửi Quý khách báo giá ${bg.code} – ` +
        `tổng ${(bg.tong_tien ?? 0).toLocaleString('vi-VN')} đ (gồm VAT). Quý khách xem chi tiết ` +
        `và bấm Đồng ý hoặc góp ý tại: ${link}`,
    };
  }

  /** Nhân viên ghi nhận khách từ chối. */
  async reject(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof RejectBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(actor, id, version, tx);
    if (!bao_gia_tu_choi_duoc(cur.trangThai)) {
      throw new ProblemError(
        409,
        'bao_gia_khong_tu_choi',
        'Báo giá này không đánh dấu từ chối được.',
      );
    }
    const row = await this.ghi(tx, actor, cur, { trangThai: 'tu_choi' }, 'bao_gia.tu_choi', ctx);
    const ch = row.coHoiId ? await khoaCoHoi(tx, row.coHoiId) : undefined;
    if (ch) {
      await apDungSuKien(tx, this.audit, {
        cur: ch,
        actor,
        ctx,
        suKien: co_hoi_theo_bao_gia({
          su_kien: 'tu_choi',
          giai_doan: ch.giaiDoan,
          ma_bao_gia: row.code,
          hom_nay: ngay_viet_nam(),
          y_kien: input.ly_do ?? undefined,
        }),
      });
    }
    return this.view(actor, tx, row);
  }

  /** Dữ liệu in PDF, dùng chung cho nhân viên và link công khai. */
  async pdfCua(row: BaoGia): Promise<{ code: string; buffer: Buffer }> {
    const dong = await docDong(this.db, row.id);
    const buffer = await taoPdfBaoGia({
      code: row.code,
      cong_ty: await docCongTyPdf(this.db),
      ten_khach: row.tenKhach,
      mst: row.mst,
      dia_chi: row.diaChi,
      nguoi_lien_he: row.nguoiLienHe,
      ngay_lap: row.ngayLap,
      hieu_luc_den: row.hieuLucDen,
      loi_mo_dau: row.loiMoDau,
      tong_truoc_thue: Number(row.tongTruocThue ?? 0),
      tien_vat: Number(row.tienVat ?? 0),
      tong_tien: Number(row.tongTien ?? 0),
      gia_tri_gt: Number(row.giaTriGt ?? 0),
      dong: dong.map((d) => ({
        ten_dv: d.tenDv,
        so_luong: d.soLuong === null ? null : Number(d.soLuong),
        don_gia: d.donGia === null ? null : Number(d.donGia),
        thanh_tien: d.thanhTien === null ? null : Number(d.thanhTien),
        ghi_chu: d.ghiChu,
        tuy_chon: d.tuyChon,
        ncc_thu: d.cachBan === 'gioi_thieu_ncc_thu',
      })),
    });
    return { code: row.code, buffer };
  }

  async pdf(actor: UserActor, id: string) {
    return this.pdfCua(await this.find(actor, id, this.db));
  }
}
