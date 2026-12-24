/**
 * Đơn hàng và thu tiền, viết lại `Sales.js:don_save_`, `don_status_`, `don_pay_` (một đơn),
 * `don_refund_` (thêm kiểm tra phạm vi khách mà bản cũ thiếu), `Links.js:link_orderContract_`.
 * Ngoài phạm vi v1: thu một lần nhiều đơn, chặn đơn trùng (`link_dupCheck_`), theo dõi chữ ký số và
 * hóa đơn điện tử (`sale_syncAssets_`), báo nhà cung cấp.
 */
import {
  chi_thuoc_mang,
  den_ngay_mac_dinh,
  ENUM_NGHIEP_VU,
  KHOAN_MUC_HOA_HONG_GT,
  kiem_doi_trang_thai_don,
  loai_hop_dong_theo_dich_vu,
  ngay_viet_nam,
  so_tien_hoan,
  so_tien_thu,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  invalid,
  khachTrongPhamVi,
  layNhanVien,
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
import { guiThongBao } from '../common/thong-bao.js';
import { nguoiCoQuyen } from '../cong-no/cau-hinh-cn.js';
import { raApi } from '../common/cot.js';
import { moiNhatTruoc, truocCursor } from '../common/cursor-ma.js';
import { pageQuery, paginate } from '../common/cursor.js';
import { chiNhanVien, vatMacDinh } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  baoGia,
  chiTietDon,
  donHang,
  hopDong,
  khachHang,
  nguoiGioiThieu,
  thanhToan,
  users,
} from '../db/schema/index.js';
import { mangDonHang } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import {
  capNhatDon,
  danhMucTheoMa,
  dongCuaDon,
  DongDonBody,
  ghiDongDon,
  kichHoatKhach,
  phieuCuaDon,
  tongDon,
  type DongDonInput,
  type DonHang,
  type KhachHang,
} from './don-hang-ghi.js';
import { taoHopDongNhap } from './hop-dong-moi.js';

const E = ENUM_NGHIEP_VU;
const TT_DON = E.TT_DON.ma as [string, ...string[]];

const SO_DON = [
  'ty_le_hh',
  'tong_tien_hang',
  'tien_vat',
  'tong_tien',
  'tong_gia_nhap',
  'hoa_hong',
  'loi_nhuan',
  'da_thu',
  'con_lai',
  'gia_tri_gt',
  'hoa_hong_ncc',
  'hhncc_da_xn',
  'hhncc_da_nhan',
  'hhngt_gt',
  'tam_ung_pt',
];
const SO_DONG = [
  'so_luong',
  'don_gia',
  'thanh_tien',
  'tien_vat',
  'don_gia_nhap',
  'thanh_tien_nhap',
  'hhncc',
];

const dauDon = {
  ngay_dang_ky: ngay,
  nguoi_phu_trach: uuidRef,
  ngay_giao: ngay,
  hinh_thuc_giao: maEnum(E.HINH_THUC_GIAO.ma),
  don_vi_vc: text(200),
  ma_van_don: text(100),
  ghi_chu: text(2000),
  /** Mã người giới thiệu; không gửi khi tạo thì theo khách. */
  ngt_code: text(40),
  /** Chỉ người có GIA_NHAP hoặc HH_QL, và đơn có người giới thiệu. */
  ty_le_hh: z.number().min(0).max(100).optional(),
  /** Hoa hồng người giới thiệu trên phần NCC thu, sửa tay; null là tính lại tự động. Cùng quyền như trên. */
  hhngt_gt: z.number().int().min(0).max(999_999_999_999_999).nullable().optional(),
};
export const OrderCreateBody = z.strictObject({
  ...dauDon,
  khach_hang_id: z.uuid(),
  dong: z.array(DongDonBody).min(1).max(100),
});
export const OrderPatchBody = z.strictObject({
  ...dauDon,
  dong: z.array(DongDonBody).min(1).max(100).optional(),
});
export const OrderStatusBody = z.strictObject({ trang_thai: z.enum(TT_DON), ngay_giao: ngay });
export const PaymentBody = z.strictObject({
  /** Không gửi thì thu hết phần còn lại. */
  so_tien: z.number().int().positive().max(999_999_999_999_999).optional(),
  ngay: z.iso.date().optional(),
  hinh_thuc: z.enum(E.HINH_THUC_TT.ma as [string, ...string[]]).optional(),
  ghi_chu: text(1000),
  link_chung_tu: text(1000),
});
export const RefundBody = z.strictObject({
  so_tien: z.number().int().positive().max(999_999_999_999_999),
  ngay: z.iso.date().optional(),
  hinh_thuc: z.enum(E.HINH_THUC_TT.ma as [string, ...string[]]).optional(),
  ghi_chu: text(1000),
});
export const SupplierCollectedBody = z.strictObject({
  /** Ngày NCC xác nhận khách đã trả; null là bỏ xác nhận. */
  ngay: z.iso.date().nullable(),
});
export const OrderContractBody = z.strictObject({
  loai_hd: z.enum(E.LOAI_HD.ma as [string, ...string[]]).optional(),
  tu_ngay: z.iso.date().optional(),
  den_ngay: z.iso.date().optional(),
  ngay_ky: z.iso.date().optional(),
});
export const OrderQuery = z.object({
  q: z.string().trim().max(100).optional(),
  trang_thai: z.enum(TT_DON).optional(),
  trang_thai_tt: z.enum(E.TT_TT_DON.ma as [string, ...string[]]).optional(),
  khach_hang_id: z.uuid().optional(),
  cua_toi: z.enum(['true', 'false']).optional(),
  ...pageQuery,
});

export interface DonMoi {
  actor: UserActor;
  kh: KhachHang;
  dong: DongDonInput[];
  /** Tạo từ báo giá: giá nhập, nhà cung cấp, hoa hồng NCC lấy theo báo giá. */
  quyenGiaNhap: boolean;
  dau: Partial<z.infer<typeof OrderCreateBody>>;
  baoGiaId?: string | null;
  ctx: RequestContext;
}

@Injectable()
export class OrdersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private trongPhamVi(actor: UserActor) {
    chiNhanVien(actor);
    return and(
      isNull(donHang.deletedAt),
      this.scope.khachCondition(actor, sql`sales.don_hang.khach_hang_id`),
      mangDonHang(mangCuaActor(actor), actor.id),
    )!;
  }

  async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false): Promise<DonHang> {
    const query = tx
      .select()
      .from(donHang)
      .where(and(eq(donHang.id, id), this.trongPhamVi(actor)));
    const [row] = await (lock ? query.for('update') : query);
    if (!row) throw notFound('Không tìm thấy đơn hàng hoặc bạn không có quyền.');
    return row;
  }

  /** Đơn cũ từ ETL có thể mất khách (mồ côi): không ghi dòng, phiếu, hợp đồng cho đơn đó. */
  private canKhach(d: DonHang): string {
    if (!d.khachHangId) {
      throw new ProblemError(409, 'don_chua_co_khach', 'Đơn chưa gắn khách hàng, không ghi được.');
    }
    return d.khachHangId;
  }

  private async khoa(actor: UserActor, id: string, version: number, tx: DbOrTx) {
    const cur = await this.find(actor, id, tx, true);
    if (cur.version !== version) throw versionConflict();
    return cur;
  }

  private async khach(tx: DbOrTx, actor: UserActor, id: string): Promise<KhachHang> {
    const [row] = await tx
      .select()
      .from(khachHang)
      .where(and(eq(khachHang.id, id), khachTrongPhamVi(this.scope, actor)));
    if (!row) throw outOfScope('Bạn không có quyền với khách hàng này.');
    return row;
  }

  /** Khách hàng cuối trên dòng phải trong phạm vi (hệ cũ chỉ kiểm tồn tại). */
  private async kiemKhachCuoi(tx: DbOrTx, actor: UserActor, dong: readonly DongDonInput[]) {
    for (const id of new Set(dong.map((d) => d.khach_hang_cuoi_id).filter(Boolean))) {
      await this.khach(tx, actor, id!);
    }
  }

  private kiemTyLe(
    actor: UserActor,
    dau: { ty_le_hh?: number; hhngt_gt?: number | null },
    ngtCode: string | null,
  ) {
    if (dau.ty_le_hh === undefined && dau.hhngt_gt === undefined) return;
    if (!can(actor, 'GIA_NHAP') && !can(actor, 'HH_QL')) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền sửa tỷ lệ hoa hồng.');
    }
    if (!ngtCode) throw invalid('Đơn không có người giới thiệu.');
  }

  /** Tỷ lệ mặc định của người giới thiệu (`don_save_`). `batBuoc`: mã do người dùng chọn thì phải có. */
  private async tyLeMacDinh(tx: DbOrTx, ngtCode: string | null, batBuoc: boolean): Promise<string> {
    if (!ngtCode) return '0';
    const [n] = await tx
      .select({ tyLe: nguoiGioiThieu.tyLeHh })
      .from(nguoiGioiThieu)
      .where(and(eq(nguoiGioiThieu.code, ngtCode), isNull(nguoiGioiThieu.deletedAt)));
    if (!n && batBuoc) throw invalid(`Không tìm thấy người giới thiệu ${ngtCode}.`);
    return n?.tyLe ?? '0';
  }

  private async view(tx: DbOrTx, actor: UserActor, row: DonHang) {
    const dong = await dongCuaDon(tx, row.id);
    const phieu = await phieuCuaDon(tx, row.id);
    const ten = await tenNguoiDung(tx, [row.nguoiPhuTrach, ...phieu.rows.map((p) => p.nguoiThu)]);
    const [kh] = row.khachHangId
      ? await tx
          .select({ code: khachHang.code, ten: khachHang.tenDn })
          .from(khachHang)
          .where(eq(khachHang.id, row.khachHangId))
      : [];
    const dau = raApi(row, SO_DON);
    // Phiếu hoa hồng NCC trả công ty cho biết giá vốn: chỉ người xem giá nhập hoặc quản lý đối tác.
    const thayHoaHong = can(actor, 'GIA_NHAP') || can(actor, 'DT_QL');
    return {
      ...sanitize(actor, 'don_hang', dau),
      id: row.id,
      code: row.code,
      version: row.version,
      ma_khach_hang: kh?.code ?? null,
      ten_khach_hang: kh?.ten ?? null,
      ten_nguoi_phu_trach: ten(row.nguoiPhuTrach),
      dong: sanitize(
        actor,
        'chi_tiet_don',
        dong.map((l) => {
          const o = raApi(l, SO_DONG);
          for (const k of ['don_hang_id', 'khoi_phuc', 'tai_san', 'version', 'created_at']) {
            delete o[k];
          }
          return o;
        }),
      ),
      thanh_toan: phieu.rows
        .filter((p) => thayHoaHong || p.khoanMuc !== KHOAN_MUC_HOA_HONG_GT)
        .map((p) => ({
          id: p.id,
          code: p.code,
          loai: p.loai,
          ngay_tt: p.ngayTt,
          so_tien: p.soTien === null ? null : Number(p.soTien),
          hinh_thuc: p.hinhThuc,
          doi_tuong: p.doiTuong,
          khoan_muc: p.khoanMuc,
          nguoi_thu: p.nguoiThu,
          ten_nguoi_thu: ten(p.nguoiThu),
          link_chung_tu: p.linkChungTu,
          ghi_chu: p.ghiChu,
          created_at: p.createdAt.toISOString(),
        })),
    };
  }

  async list(actor: UserActor, query: z.infer<typeof OrderQuery>) {
    const q = query.q ? like(query.q) : undefined;
    const rows = await this.db
      .select({ d: donHang, maKh: khachHang.code, tenKh: khachHang.tenDn })
      .from(donHang)
      .leftJoin(khachHang, eq(khachHang.id, donHang.khachHangId))
      .where(
        and(
          this.trongPhamVi(actor),
          q ? or(ilike(donHang.code, q), ilike(khachHang.tenDn, q)) : undefined,
          query.trang_thai ? eq(donHang.trangThai, query.trang_thai) : undefined,
          query.trang_thai_tt ? eq(donHang.trangThaiTt, query.trang_thai_tt) : undefined,
          query.khach_hang_id ? eq(donHang.khachHangId, query.khach_hang_id) : undefined,
          query.cua_toi === 'true' ? eq(donHang.nguoiPhuTrach, actor.id) : undefined,
          truocCursor(donHang.code, query.cursor),
        ),
      )
      .orderBy(...moiNhatTruoc(donHang.code))
      .limit(query.limit + 1);
    const page = paginate(
      rows.map((r) => ({ ...r, code: r.d.code })),
      query.limit,
    );
    const ten = await tenNguoiDung(
      this.db,
      page.rows.map((r) => r.d.nguoiPhuTrach),
    );
    const so = (v: string | null) => (v === null ? null : Number(v));
    return {
      rows: page.rows.map(({ d, maKh, tenKh }) => ({
        id: d.id,
        code: d.code,
        version: d.version,
        ngay_dang_ky: d.ngayDangKy,
        khach_hang_id: d.khachHangId,
        ma_khach_hang: maKh,
        ten_khach_hang: tenKh,
        nguoi_phu_trach: d.nguoiPhuTrach,
        ten_nguoi_phu_trach: ten(d.nguoiPhuTrach),
        tong_tien: so(d.tongTien),
        da_thu: so(d.daThu),
        con_lai: so(d.conLai),
        trang_thai: d.trangThai,
        trang_thai_tt: d.trangThaiTt,
        bao_gia_id: d.baoGiaId,
        hop_dong_id: d.hopDongId,
      })),
      next_cursor: page.next_cursor,
    };
  }

  async get(actor: UserActor, id: string) {
    return this.view(this.db, actor, await this.find(actor, id));
  }

  /**
   * Phần tạo của `don_save_`, dùng cho `POST /orders` và `:accept`. Người phụ trách mặc định:
   * người tạo mảng Pháp lý, NV pháp lý của khách (đơn toàn dịch vụ pháp lý), NV phụ trách khách.
   * Nhân viên luôn tự phụ trách đơn mình tạo.
   */
  async taoDon(tx: DbOrTx, p: DonMoi): Promise<DonHang> {
    const { actor, kh, dau } = p;
    const catalog = await danhMucTheoMa(
      tx,
      p.dong.map((d) => d.ma_dv),
    );
    const toanPhapLy = p.dong.every(
      (d) => chi_thuoc_mang('NhomDV', catalog.get(d.ma_dv)?.[0]?.nhomDv ?? null) === 'phap_ly',
    );
    const nguoi =
      actor.roleCode === 'NV'
        ? actor.id
        : dau.nguoi_phu_trach ||
          (mangCuaActor(actor) === 'phap_ly' ? actor.id : null) ||
          (toanPhapLy ? kh.nvPhapLy : null) ||
          kh.nvPhuTrach ||
          actor.id;
    await layNhanVien(tx, nguoi, 'Người phụ trách đơn');
    const chon = dau.ngt_code !== undefined;
    const ngtCode = chon ? (dau.ngt_code ?? null) : kh.ngtCode;
    this.kiemTyLe(actor, dau, ngtCode);
    const tyLeMacDinh = await this.tyLeMacDinh(tx, ngtCode, chon);

    const [row] = await tx
      .insert(donHang)
      .values({
        code: await nextCode(tx, 'sales.don_hang'),
        // capNhatDon tăng lên 1 khi ghi tổng.
        version: 0,
        khachHangId: kh.id,
        ngayDangKy: dau.ngay_dang_ky ?? ngay_viet_nam(),
        nguoiPhuTrach: nguoi,
        ngtCode,
        tyLeHh: dau.ty_le_hh === undefined ? tyLeMacDinh : String(dau.ty_le_hh),
        ...(dau.hhngt_gt == null ? {} : { hhngtGt: String(dau.hhngt_gt), hhngtGtTay: 'Có' }),
        ngayGiao: dau.ngay_giao ?? null,
        hinhThucGiao: dau.hinh_thuc_giao ?? null,
        donViVc: dau.don_vi_vc ?? null,
        maVanDon: dau.ma_van_don ?? null,
        ghiChu: dau.ghi_chu ?? null,
        trangThai: 'moi',
        baoGiaId: p.baoGiaId ?? null,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await ghiDongDon(
      tx,
      { actor, quyenGiaNhap: p.quyenGiaNhap, don: row!, kh, vatMacDinh: await vatMacDinh(tx) },
      p.dong,
      [],
    );
    const don = await capNhatDon(tx, this.audit, {
      actor,
      cur: row!,
      action: 'don_hang.tao',
      ctx: p.ctx,
    });
    await kichHoatKhach(tx, this.audit, actor, kh.id, `đơn hàng mới ${don.code}`, p.ctx);
    return don;
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof OrderCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const kh = await this.khach(tx, actor, input.khach_hang_id);
    await this.kiemKhachCuoi(tx, actor, input.dong);
    const { dong, khach_hang_id: _kh, ...dau } = input;
    void _kh;
    const don = await this.taoDon(tx, {
      actor,
      kh,
      dong,
      dau,
      quyenGiaNhap: can(actor, 'GIA_NHAP'),
      ctx,
    });
    return this.view(tx, actor, don);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof OrderPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.khoa(actor, id, version, tx);
      const { dong, ...dau } = input;
      if (dau.nguoi_phu_trach === null) throw invalid('Đơn phải có người phụ trách.');
      if (dau.nguoi_phu_trach && dau.nguoi_phu_trach !== cur.nguoiPhuTrach) {
        if (actor.roleCode === 'NV' && dau.nguoi_phu_trach !== actor.id) {
          throw outOfScope('Nhân viên không giao đơn cho người khác.');
        }
        await layNhanVien(tx, dau.nguoi_phu_trach, 'Người phụ trách đơn');
      }
      const ngtCode = dau.ngt_code === undefined ? cur.ngtCode : (dau.ngt_code ?? null);
      const doiNgt = ngtCode !== cur.ngtCode;
      this.kiemTyLe(actor, dau, ngtCode);
      const tyLeMacDinh = doiNgt ? await this.tyLeMacDinh(tx, ngtCode, true) : undefined;
      if (dong) {
        await this.kiemKhachCuoi(tx, actor, dong);
        const [kh] = await tx
          .select()
          .from(khachHang)
          .where(eq(khachHang.id, this.canKhach(cur)));
        await ghiDongDon(
          tx,
          {
            actor,
            quyenGiaNhap: can(actor, 'GIA_NHAP'),
            don: {
              id: cur.id,
              ngayGiao: dau.ngay_giao === undefined ? cur.ngayGiao : dau.ngay_giao,
              ngayDangKy: dau.ngay_dang_ky === undefined ? cur.ngayDangKy : dau.ngay_dang_ky,
            },
            kh: kh!,
            vatMacDinh: await vatMacDinh(tx),
          },
          dong,
          await dongCuaDon(tx, id),
        );
      }
      const patch: Partial<typeof donHang.$inferInsert> = {
        ...(dau.ngay_dang_ky !== undefined ? { ngayDangKy: dau.ngay_dang_ky } : {}),
        ...(dau.nguoi_phu_trach ? { nguoiPhuTrach: dau.nguoi_phu_trach } : {}),
        ...(dau.ngay_giao !== undefined ? { ngayGiao: dau.ngay_giao } : {}),
        ...(dau.hinh_thuc_giao !== undefined ? { hinhThucGiao: dau.hinh_thuc_giao } : {}),
        ...(dau.don_vi_vc !== undefined ? { donViVc: dau.don_vi_vc } : {}),
        ...(dau.ma_van_don !== undefined ? { maVanDon: dau.ma_van_don } : {}),
        ...(dau.ghi_chu !== undefined ? { ghiChu: dau.ghi_chu } : {}),
        ...(doiNgt ? { ngtCode, tyLeHh: tyLeMacDinh } : {}),
        ...(dau.ty_le_hh !== undefined ? { tyLeHh: String(dau.ty_le_hh) } : {}),
        ...(dau.hhngt_gt === undefined
          ? {}
          : dau.hhngt_gt === null
            ? { hhngtGtTay: null }
            : { hhngtGt: String(dau.hhngt_gt), hhngtGtTay: 'Có' }),
      };
      const row = await capNhatDon(tx, this.audit, {
        actor,
        cur,
        patch,
        action: 'don_hang.sua',
        ctx,
      });
      return this.view(tx, actor, row);
    });
  }

  /** `don_status_`. */
  async moveStatus(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof OrderStatusBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoa(actor, id, version, tx);
    if (input.trang_thai === cur.trangThai && input.ngay_giao === undefined) {
      return this.view(tx, actor, cur);
    }
    const phieu = await phieuCuaDon(tx, id);
    kiem_doi_trang_thai_don({
      hien_tai: cur.trangThai,
      moi: input.trang_thai,
      da_thu: phieu.da_thu,
      mo_lai_duoc: can(actor, 'GIA_NHAP'),
    });
    const row = await capNhatDon(tx, this.audit, {
      actor,
      cur,
      patch: {
        trangThai: input.trang_thai,
        ...(input.ngay_giao !== undefined ? { ngayGiao: input.ngay_giao } : {}),
      },
      action: 'don_hang.doi_trang_thai',
      ctx,
    });
    return this.view(tx, actor, row);
  }

  /** Phiếu thu, chi của khách gắn với đơn đã khóa, rồi tính lại đơn. */
  private async ghiPhieu(
    tx: DbOrTx,
    actor: UserActor,
    cur: DonHang,
    p: {
      loai: 'thu' | 'chi';
      soTien: number;
      ngay: string;
      hinhThuc?: string;
      ghiChu?: string | null;
      linkChungTu?: string | null;
    },
    ctx: RequestContext,
  ) {
    const [kh] = await tx
      .select({ code: khachHang.code })
      .from(khachHang)
      .where(eq(khachHang.id, this.canKhach(cur)));
    const [phieu] = await tx
      .insert(thanhToan)
      .values({
        code: await nextCode(tx, 'fin.thanh_toan'),
        loai: p.loai,
        khachHangId: cur.khachHangId,
        ngayTt: p.ngay,
        soTien: String(p.soTien),
        hinhThuc: p.hinhThuc ?? 'chuyen_khoan',
        nguoiThu: actor.id,
        doiTuong: 'khach_hang',
        maDoiTuong: kh?.code ?? null,
        donHangId: cur.id,
        linkChungTu: p.linkChungTu ?? null,
        ghiChu: p.ghiChu || `${p.loai === 'thu' ? 'Thu tiền' : 'Hoàn tiền'} đơn ${cur.code}`,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: p.loai === 'thu' ? 'thanh_toan.thu' : 'thanh_toan.hoan',
        entity: 'fin.thanh_toan',
        entityId: phieu!.id,
        after: phieu,
        ctx,
      },
      tx,
    );
    const row = await capNhatDon(tx, this.audit, {
      actor,
      cur,
      action: p.loai === 'thu' ? 'don_hang.thu_tien' : 'don_hang.hoan_tien',
      ctx,
    });
    const view = await this.view(tx, actor, row);
    return { phieu: view.thanh_toan.find((t) => t.id === phieu!.id)!, don_hang: view };
  }

  /**
   * `don_pay_` cho một đơn. Khóa dòng đơn rồi mới tính số còn lại từ phiếu, nên hai người thu
   * cùng lúc không thu vượt. Không cần If-Match: thu tiền không ghi đè thay đổi của ai.
   */
  async pay(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof PaymentBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    const tong = await tongDon(tx, cur, {});
    const homNay = ngay_viet_nam();
    const ngayThu = input.ngay ?? homNay;
    const soTien = so_tien_thu({
      trang_thai: cur.trangThai,
      con_lai: Number(tong.conLai),
      so_tien: input.so_tien,
      ngay: ngayThu,
      hom_nay: homNay,
    });
    return this.ghiPhieu(
      tx,
      actor,
      cur,
      {
        loai: 'thu',
        soTien,
        ngay: ngayThu,
        hinhThuc: input.hinh_thuc,
        ghiChu: input.ghi_chu,
        linkChungTu: input.link_chung_tu,
      },
      ctx,
    );
  }

  /** `don_refund_`, có kiểm tra phạm vi khách (hệ cũ thiếu, ADR-004). */
  async refund(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof RefundBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    const phieu = await phieuCuaDon(tx, id);
    const homNay = ngay_viet_nam();
    const ngayHoan = input.ngay ?? homNay;
    const soTien = so_tien_hoan({
      da_thu: phieu.da_thu,
      so_tien: input.so_tien,
      ngay: ngayHoan,
      hom_nay: homNay,
    });
    return this.ghiPhieu(
      tx,
      actor,
      cur,
      { loai: 'chi', soTien, ngay: ngayHoan, hinhThuc: input.hinh_thuc, ghiChu: input.ghi_chu },
      ctx,
    );
  }

  /** `gt_confirm0_`: NCC xác nhận khách đã trả tiền cho một dòng NCC thu trực tiếp. */
  async confirmSupplierCollected(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    lineId: string,
    input: z.infer<typeof SupplierCollectedBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    const dong = await dongCuaDon(tx, id);
    const l = dong.find((d) => d.id === lineId);
    if (!l) throw notFound('Không tìm thấy dòng đơn.');
    if (l.cachBan !== 'gioi_thieu_ncc_thu') {
      throw new ProblemError(
        409,
        'khong_phai_ncc_thu',
        'Dòng này không phải dịch vụ NCC thu trực tiếp.',
      );
    }
    if (cur.trangThai === 'huy') throw new ProblemError(409, 'don_da_huy', 'Đơn đã hủy.');
    if (input.ngay && input.ngay > ngay_viet_nam()) throw invalid('Ngày xác nhận ở tương lai.');
    if (!input.ngay) {
      const conXacNhan = dong
        .filter((d) => d.cachBan === 'gioi_thieu_ncc_thu' && d.nccDaThu && d.id !== l.id)
        .reduce((a, d) => a + Number(d.hhncc ?? 0), 0);
      const nhan = (await phieuCuaDon(tx, id)).hh_da_nhan;
      if (nhan > conXacNhan) {
        throw new ProblemError(
          409,
          'da_nhan_hoa_hong',
          'Đã nhận hoa hồng của NCC cho đơn này, không bỏ xác nhận được.',
        );
      }
    }
    const [toi] = await tx.select({ ten: users.hoTen }).from(users).where(eq(users.id, actor.id));
    const [y, m, d] = (input.ngay ?? '').split('-');
    const nhatKy = `${ngay_viet_nam()} ${toi?.ten ?? ''}: ${
      input.ngay
        ? `xác nhận khách đã thanh toán NCC ngày ${d}/${m}/${y}`
        : 'bỏ xác nhận khách đã thanh toán'
    }`;
    await tx
      .update(chiTietDon)
      .set({
        nccDaThu: input.ngay,
        ghiChuNcc: [l.ghiChuNcc, nhatKy].filter(Boolean).join('\n'),
        version: l.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(chiTietDon.id, l.id));
    await this.audit.record(
      {
        actor,
        action: input.ngay ? 'don_hang.ncc_xac_nhan_thu' : 'don_hang.ncc_bo_xac_nhan',
        entity: 'sales.chi_tiet_don',
        entityId: l.id,
        before: { ncc_da_thu: l.nccDaThu },
        after: { ncc_da_thu: input.ngay },
        ctx,
      },
      tx,
    );
    const row = await capNhatDon(tx, this.audit, {
      actor,
      cur,
      action: 'don_hang.ncc_thu',
      ctx,
    });
    if (input.ngay) {
      await guiThongBao(tx, {
        den: [row.nguoiPhuTrach, ...(await nguoiCoQuyen(tx, 'DT_QL'))],
        nguoiGui: actor.id,
        loai: 'td',
        tieuDe: `Khách đã thanh toán NCC: ${l.tenDv ?? l.maDv} – đơn ${row.code}`,
        noiDung: `${toi?.ten ?? ''} xác nhận. Hoa hồng phải thu NCC: ${Number(l.hhncc ?? 0).toLocaleString('vi-VN')} đ.`,
        link: `orders/${row.id}`,
      });
    }
    return this.view(tx, actor, row);
  }

  /** `link_orderContract_`: đơn đã có hợp đồng thì trả hợp đồng đó. */
  async createContract(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof OrderContractBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.find(actor, id, tx, true);
    const [co] = cur.hopDongId
      ? await tx
          .select({ id: hopDong.id })
          .from(hopDong)
          .where(and(eq(hopDong.id, cur.hopDongId), isNull(hopDong.deletedAt)))
      : [];
    if (co) return { hop_dong_id: co.id, da_co: true };
    if (cur.trangThai === 'huy') {
      throw new ProblemError(409, 'don_da_huy', 'Đơn đã hủy.');
    }
    const dong = await dongCuaDon(tx, id);
    const catalog = await danhMucTheoMa(
      tx,
      dong.map((l) => l.maDv ?? ''),
    );
    const loai = (input.loai_hd ??
      loai_hop_dong_theo_dich_vu(
        dong.map((l) => catalog.get(l.maDv ?? '')?.[0]?.nhomDv ?? null),
      )) as Parameters<typeof den_ngay_mac_dinh>[1];
    const homNay = ngay_viet_nam();
    const tu = input.tu_ngay ?? cur.ngayDangKy ?? homNay;
    const hetHan = dong
      .map((l) => l.ngayHetHan)
      .filter((x): x is string => !!x)
      .sort()
      .at(-1);
    const den = input.den_ngay ?? hetHan ?? den_ngay_mac_dinh(tu, loai);
    if (tu > den) throw invalid('Từ ngày phải trước đến ngày.');
    const hd = await taoHopDongNhap(tx, this.audit, {
      actor,
      ctx,
      khachHangId: this.canKhach(cur),
      baoGiaId: cur.baoGiaId,
      donHangId: cur.id,
      loai,
      ngayKy: input.ngay_ky ?? homNay,
      tuNgay: tu,
      denNgay: den,
      giaTri: Number(cur.tongTien ?? 0),
      ghiChu: `Lập từ đơn ${cur.code}`,
    });
    await capNhatDon(tx, this.audit, {
      actor,
      cur,
      patch: { hopDongId: hd.id },
      action: 'don_hang.gan_hop_dong',
      ctx,
    });
    if (cur.baoGiaId) {
      await tx
        .update(baoGia)
        .set({ donHangId: cur.id, updatedAt: new Date() })
        .where(and(eq(baoGia.id, cur.baoGiaId), isNull(baoGia.donHangId)));
    }
    return { hop_dong_id: hd.id, da_co: false };
  }
}
