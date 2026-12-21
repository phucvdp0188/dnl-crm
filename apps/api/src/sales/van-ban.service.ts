/**
 * Văn bản sinh từ mẫu và phụ lục hợp đồng (S55, K14, quyết định C8).
 *
 * - Sinh văn bản: chọn mẫu (`chon_mau`), chụp nội dung mẫu + dữ liệu điền vào `sales.van_ban`
 *   (dựng lại PDF luôn đúng bản đã gửi, dù mẫu sau đó đổi).
 * - Nháp sửa tại chỗ; Đã gửi muốn sửa thì tạo phiên bản mới (bản cũ "Thay thế"); Đã ký khóa:
 *   không có API mở khóa, kể cả Admin; thay đổi hợp đồng đã ký chỉ bằng phụ lục.
 * - Quyền đọc/ghi văn bản = quyền với hồ sơ gốc (báo giá, đơn, hợp đồng, khách) qua đúng service
 *   của hồ sơ đó, nên phạm vi dữ liệu và mảng nghiệp vụ không bị vòng qua.
 * - Không gửi email hay Zalo: "gửi" chỉ đổi trạng thái (nhân viên gửi file ra ngoài).
 */
import {
  chon_mau,
  dong_ben_khach,
  dung_van_ban,
  ENUM_NGHIEP_VU,
  kiem_van_ban_sua,
  kiem_van_ban_tao_phien_ban,
  nhan_enum,
  ngay_viet_nam,
  so_phu_luc_ke_tiep,
  so_tien_thanh_chu,
  van_ban_gui_duoc,
  van_ban_ky_duoc,
  viet_hoa_chu_dau,
  type BenKhach,
} from '@dnl/domain';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { invalid, khachTrongPhamVi, notFound, outOfScope, text } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  dichVu,
  hopDong,
  hopDongPhuLuc,
  khachHang,
  mauVanBan,
  vanBan,
} from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { kiemThamChieuTep } from '../tep/tham-chieu.js';
import { ContractsService } from './contracts.service.js';
import { MauVanBanService } from './mau-van-ban.service.js';
import { OrdersService } from './orders.service.js';
import { QuotesService } from './quotes.service.js';
import {
  DU_LIEU_KHOI_TRONG,
  taoPdfVanBan,
  type DongDichVuVb,
  type DuLieuKhoiVb,
} from './van-ban-pdf.js';

/** Bỏ các khóa khỏi một đối tượng (không cần biến thừa). */
function boKhoa<T extends object, K extends keyof T>(o: T, ks: readonly K[]): Omit<T, K> {
  const r = { ...o };
  for (const k of ks) delete r[k];
  return r;
}

const E = ENUM_NGHIEP_VU;
const LOAI_VB = E.LOAI_VB.ma as [string, ...string[]];
/** Loại văn bản chỉ lập được cho một hợp đồng đã có. */
const CAN_HOP_DONG = new Set(['phu_luc_hop_dong', 'bien_ban_thanh_ly_hop_dong']);

const BienBody = z
  .record(z.string().regex(/^\w{1,64}$/), z.string().max(4000))
  .refine((o) => Object.keys(o).length <= 80, 'Quá nhiều biến.');

export const DocumentCreateBody = z.strictObject({
  loai_vb: z.enum(LOAI_VB),
  mau_id: z.uuid().optional(),
  khach_hang_id: z.uuid().optional(),
  bao_gia_id: z.uuid().optional(),
  don_hang_id: z.uuid().optional(),
  hop_dong_id: z.uuid().optional(),
  tieu_de: text(300),
  bien: BienBody.optional(),
});
export const DocumentPatchBody = z.strictObject({
  tieu_de: text(300),
  mau_id: z.uuid().optional(),
  bien: BienBody.optional(),
});
export const DocumentSignBody = z.strictObject({
  ngay_ky: z.iso.date().optional(),
  link_ban_ky: text(1000),
});
export const DocumentQuery = z.object({
  khach_hang_id: z.uuid().optional(),
  bao_gia_id: z.uuid().optional(),
  don_hang_id: z.uuid().optional(),
  hop_dong_id: z.uuid().optional(),
  loai_vb: z.enum(LOAI_VB).optional(),
  ca_phien_ban: z.enum(['true', 'false']).optional(),
});
export const AddendumCreateBody = z.strictObject({
  tieu_de: z.string().trim().min(1).max(300),
  noi_dung: z.string().trim().max(8000).optional(),
  hieu_luc_tu: z.iso.date().optional(),
  den_ngay_moi: z.iso.date().optional(),
  gia_tri_them: z.number().int().min(0).max(999_999_999_999_999).optional(),
  mau_id: z.uuid().optional(),
});

type VanBan = typeof vanBan.$inferSelect;
type PhuLuc = typeof hopDongPhuLuc.$inferSelect;
interface DuLieuVb {
  bien: Record<string, string>;
  khoi: DuLieuKhoiVb;
}

const vn = (n: string | null | undefined) => (n ? n.split('-').reverse().join('/') : '');
const tienVn = (n: number | string | null | undefined) => Number(n ?? 0).toLocaleString('vi-VN');
const ngayChu = (n: string) => {
  const [y, m, d] = n.split('-');
  return `ngày ${Number(d)} tháng ${Number(m)} năm ${y}`;
};

@Injectable()
export class VanBanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly mau: MauVanBanService,
    private readonly quotes: QuotesService,
    private readonly contracts: ContractsService,
    private readonly orders: OrdersService,
  ) {}

  /* ───────────────────────── quyền theo hồ sơ gốc ───────────────────────── */

  /** Kiểm người gọi thấy được hồ sơ gốc của văn bản: ném 403/404 nếu không. */
  private async kiemHoSo(
    actor: UserActor,
    tx: DbOrTx,
    p: {
      khachHangId?: string | null;
      baoGiaId?: string | null;
      donHangId?: string | null;
      hopDongId?: string | null;
    },
  ) {
    chiNhanVien(actor);
    if (p.baoGiaId) await this.quotes.get(actor, p.baoGiaId);
    if (p.hopDongId) await this.contracts.get(actor, p.hopDongId, tx);
    if (p.donHangId) {
      if (!can(actor, 'DH_XEM')) throw outOfScope('Bạn không có quyền xem đơn hàng.');
      await this.orders.get(actor, p.donHangId);
    }
    if (p.khachHangId) {
      const [k] = await tx
        .select({ id: khachHang.id })
        .from(khachHang)
        .where(and(eq(khachHang.id, p.khachHangId), khachTrongPhamVi(this.scope, actor)));
      if (!k) throw outOfScope('Bạn không có quyền với khách hàng này.');
    }
  }

  private async timVb(actor: UserActor, tx: DbOrTx, id: string, lock = false): Promise<VanBan> {
    chiNhanVien(actor);
    const q = tx
      .select()
      .from(vanBan)
      .where(and(eq(vanBan.id, id), isNull(vanBan.deletedAt)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy văn bản hoặc bạn không có quyền.');
    // 404 thay vì 403: không lộ văn bản tồn tại.
    try {
      await this.kiemHoSo(actor, tx, row);
    } catch (e) {
      if (e instanceof ProblemError && (e.status === 403 || e.status === 404)) {
        throw notFound('Không tìm thấy văn bản hoặc bạn không có quyền.');
      }
      throw e;
    }
    return row;
  }

  /* ───────────────────────── dữ liệu điền ───────────────────────── */

  private async nguCanh(
    tx: DbOrTx,
    actor: UserActor,
    p: {
      loai_vb: string;
      khach_hang_id: string | null;
      bao_gia_id: string | null;
      don_hang_id: string | null;
      hop_dong_id: string | null;
      phu_luc?: PhuLuc | null;
    },
  ): Promise<{ khachHangId: string | null; du_lieu: DuLieuVb; nhom_dv: (string | null)[] }> {
    const bg = p.bao_gia_id ? ((await this.quotes.get(actor, p.bao_gia_id)) as Obj) : null;
    const hd = p.hop_dong_id ? ((await this.contracts.get(actor, p.hop_dong_id, tx)) as Obj) : null;
    const dh = p.don_hang_id ? ((await this.orders.get(actor, p.don_hang_id)) as Obj) : null;
    if (bg?.trang_thai === 'thay_the') {
      throw new ProblemError(
        409,
        'bao_gia_da_thay',
        'Báo giá này đã được thay bằng phiên bản mới, hãy lập văn bản từ phiên bản mới.',
      );
    }
    const khIds = new Set(
      [p.khach_hang_id, bg?.khach_hang_id, hd?.khach_hang_id, dh?.khach_hang_id].filter(
        (x): x is string => typeof x === 'string',
      ),
    );
    if (khIds.size > 1) throw invalid('Các hồ sơ chọn thuộc khách hàng khác nhau.');
    const khachHangId = [...khIds][0] ?? null;
    const [kh] = khachHangId
      ? await tx.select().from(khachHang).where(eq(khachHang.id, khachHangId))
      : [];
    await this.kiemHoSo(actor, tx, { khachHangId });

    // Hợp đồng trỏ đúng phiên bản báo giá đã chấp nhận.
    let baoGiaCuaHd: Obj | null = null;
    if (hd?.bao_gia_id && !bg) {
      try {
        baoGiaCuaHd = (await this.quotes.get(actor, String(hd.bao_gia_id))) as Obj;
      } catch {
        baoGiaCuaHd = null;
      }
    }
    const bgNguon = bg ?? baoGiaCuaHd;

    const homNay = ngay_viet_nam();
    const cong = {
      ten: await caiDatChu(tx, 'TenCongTy'),
      viet_tat: await caiDatChu(tx, 'TenVietTat'),
      dia_chi: await caiDatChu(tx, 'VanPhongGiaoDich'),
      mst: await caiDatChu(tx, 'MSTCongTy'),
      dai_dien: await caiDatChu(tx, 'NguoiDaiDienCongTy'),
      dia_danh: await caiDatChu(tx, 'DiaDanh'),
      xet_rang: await caiDatChu(tx, 'HD_XetRang'),
      phat: await caiDatChu(tx, 'PhatViPhamPhanTram'),
      ck: await caiDatChu(tx, 'ThongTinCK'),
    };

    const khach: BenKhach = {
      loai_kh: str(bgNguon?.loai_kh) ?? kh?.loaiKh ?? null,
      ten: kh?.tenDn ?? str(bgNguon?.ten_khach),
      ten_dn_du_kien: kh?.tenDnDuKien ?? str(bgNguon?.ten_dn_du_kien),
      mst: kh?.mst ?? str(bgNguon?.mst),
      dia_chi: kh?.diaChi ?? str(bgNguon?.dia_chi),
      dai_dien: kh?.nguoiDaiDien ?? str(bgNguon?.nguoi_lien_he),
      chuc_vu: kh?.chucVuNdd ?? str(bgNguon?.chuc_vu_ndd),
      sdt: kh?.sdt ?? str(bgNguon?.sdt),
      email: kh?.email ?? str(bgNguon?.email),
      cccd: kh?.cccd ?? str(bgNguon?.cccd),
      ngay_cap_cccd: kh?.ngayCapCccd ?? str(bgNguon?.ngay_cap_cccd),
      noi_cap_cccd: kh?.noiCapCccd ?? str(bgNguon?.noi_cap_cccd),
    };

    // Dịch vụ và tổng: đơn nếu có, rồi báo giá. Không bao giờ lấy giá nhập, hoa hồng.
    const dongNguon = (dh?.dong ?? bgNguon?.dong ?? []) as Obj[];
    const dich_vu: DongDichVuVb[] = dongNguon
      .filter((d) => !d.tuy_chon)
      .map((d) => ({
        ten_dv: str(d.ten_dv),
        so_luong: num(d.so_luong),
        don_gia: num(d.don_gia),
        thanh_tien: num(d.thanh_tien),
        ghi_chu: str(d.ghi_chu),
      }));
    const nguonTong = dh ?? bgNguon;
    const tong = nguonTong
      ? {
          truoc_thue: num(nguonTong.tong_tien_hang ?? nguonTong.tong_truoc_thue) ?? 0,
          tien_vat: num(nguonTong.tien_vat) ?? 0,
          tong_tien: num(nguonTong.tong_tien) ?? 0,
        }
      : null;
    const giaTri = num(hd?.gia_tri) ?? tong?.tong_tien ?? 0;
    const pl = p.phu_luc ?? null;

    const bien: Record<string, string> = {
      NgayVB: vn(homNay),
      NgayVBChu: ngayChu(homNay),
      TenCongTy: cong.ten,
      TenVietTat: cong.viet_tat,
      DiaChiCongTy: cong.dia_chi,
      MSTCongTy: cong.mst,
      NguoiDaiDienCongTy: cong.dai_dien,
      DiaDanh: cong.dia_danh,
      ThongTinCK: cong.ck,
      PhatViPham: cong.phat,
      TenKH: khach.ten ?? '',
      MST: khach.mst ?? '',
      NguoiDaiDienKH: khach.dai_dien ?? '',
      TenDNDuKien: khach.ten_dn_du_kien ?? '',
      NhanBenKhach: p.loai_vb === 'hop_dong' || CAN_HOP_DONG.has(p.loai_vb) ? 'Bên A' : 'Bên mua',
      TongTien: tienVn(giaTri),
      TongTienChu: viet_hoa_chu_dau(so_tien_thanh_chu(giaTri)),
      CoDichVu: dich_vu.length ? '1' : '',
    };
    const vat = str(bgNguon?.thue_vat) ?? str(dongNguon[0]?.thue_vat);
    if (vat) bien.ThueVAT = nhan_enum('VAT', vat) ?? vat;
    const loiMoDau = str(bgNguon?.loi_mo_dau);
    if (loiMoDau) bien.LoiMoDau = loiMoDau;
    if (bgNguon) {
      const pb = Number(bgNguon.phien_ban ?? 1);
      bien.SoBaoGia = `${bgNguon.code}${pb > 1 ? ` (phiên bản ${pb})` : ''}`;
    }
    if (dh) bien.MaDon = String(dh.code);
    if (hd) {
      bien.SoVB = str(hd.so_hd) ?? '';
      bien.SoHDGoc = str(hd.so_hd) ?? '';
      bien.NgayKyHDGoc = vn(str(hd.ngay_ky));
      bien.TuNgay = vn(str(hd.tu_ngay));
      bien.DenNgay = vn(str(hd.den_ngay));
      bien.TuNgayHD = bien.TuNgay;
      bien.DenNgayHD = bien.DenNgay;
      bien.XetRang = str(hd.xet_rang) ?? cong.xet_rang;
    } else {
      bien.SoVB = String(bgNguon?.code ?? dh?.code ?? '');
      if (cong.xet_rang) bien.XetRang = cong.xet_rang;
    }
    if (bgNguon?.hieu_luc_den) bien.HieuLucDen = vn(str(bgNguon.hieu_luc_den));
    if (pl) {
      bien.SoPL = pl.soPl;
      bien.SoVB = pl.soPl;
      bien.TieuDePL = pl.tieuDe;
      bien.NgayPLChu = ngayChu(pl.hieuLucTu ?? homNay);
      bien.HieuLucPL = vn(pl.hieuLucTu ?? homNay);
      if (pl.denNgayMoi) bien.DenNgayMoi = vn(pl.denNgayMoi);
      if (pl.giaTriThem) {
        bien.TongTien = tienVn(pl.giaTriThem);
        bien.TongTienChu = viet_hoa_chu_dau(so_tien_thanh_chu(Number(pl.giaTriThem)));
      }
    }

    const maDv = [...new Set(dongNguon.map((d) => str(d.ma_dv)).filter((x): x is string => !!x))];
    const nhom = maDv.length
      ? [
          ...new Set(
            (
              await tx
                .select({ nhom: dichVu.nhomDv })
                .from(dichVu)
                .where(and(inArray(dichVu.maDv, maDv), isNull(dichVu.deletedAt)))
            ).map((r) => r.nhom),
          ),
        ]
      : [];
    return {
      khachHangId,
      nhom_dv: nhom as string[],
      du_lieu: {
        bien,
        khoi: {
          ...DU_LIEU_KHOI_TRONG,
          ten_cong_ty: cong.ten,
          dia_chi_cong_ty: cong.dia_chi,
          cong_ty: [
            { nhan: 'Tên công ty', gia_tri: cong.ten },
            { nhan: 'Mã số thuế', gia_tri: cong.mst },
            { nhan: 'Địa chỉ', gia_tri: cong.dia_chi },
            { nhan: 'Người đại diện', gia_tri: cong.dai_dien },
          ].filter((x) => x.gia_tri),
          ben_khach: dong_ben_khach(khach),
          dich_vu,
          tong,
          noi_dung_phu_luc: pl?.noiDung ?? '',
        },
      },
    };
  }

  /* ───────────────────────── xem ───────────────────────── */

  private view(d: VanBan) {
    const du = d.duLieu as DuLieuVb;
    return {
      id: d.id,
      code: d.code,
      version: d.version,
      loai_vb: d.loaiVb,
      tieu_de: d.tieuDe,
      khach_hang_id: d.khachHangId,
      bao_gia_id: d.baoGiaId,
      don_hang_id: d.donHangId,
      hop_dong_id: d.hopDongId,
      phu_luc_id: d.phuLucId,
      mau_id: d.mauId,
      mau_code: d.mauCode,
      mau_ten: d.mauTen,
      goc_id: d.gocId ?? d.id,
      phien_ban: d.phienBan,
      trang_thai: d.trangThai,
      ngay_gui: d.ngayGui,
      ngay_ky: d.ngayKy,
      link_ban_ky: d.linkBanKy,
      /** Khóa khi Đã ký hoặc đã bị thay (không có API mở khóa). */
      khoa: d.trangThai === 'da_ky' || d.trangThai === 'thay_the',
      bien: du.bien,
      dong: dung_van_ban(d.mauNoiDung, du.bien),
      created_at: d.createdAt.toISOString(),
    };
  }

  async get(actor: UserActor, id: string) {
    return this.view(await this.timVb(actor, this.db, id));
  }

  async list(actor: UserActor, q: z.infer<typeof DocumentQuery>) {
    chiNhanVien(actor);
    if (!q.khach_hang_id && !q.bao_gia_id && !q.don_hang_id && !q.hop_dong_id) {
      throw invalid('Chọn khách, báo giá, đơn hàng hoặc hợp đồng cần xem văn bản.');
    }
    await this.kiemHoSo(actor, this.db, {
      khachHangId: q.khach_hang_id,
      baoGiaId: q.bao_gia_id,
      donHangId: q.don_hang_id,
      hopDongId: q.hop_dong_id,
    });
    const rows = await this.db
      .select()
      .from(vanBan)
      .where(
        and(
          isNull(vanBan.deletedAt),
          q.khach_hang_id ? eq(vanBan.khachHangId, q.khach_hang_id) : undefined,
          q.bao_gia_id ? eq(vanBan.baoGiaId, q.bao_gia_id) : undefined,
          q.don_hang_id ? eq(vanBan.donHangId, q.don_hang_id) : undefined,
          q.hop_dong_id ? eq(vanBan.hopDongId, q.hop_dong_id) : undefined,
          q.loai_vb ? eq(vanBan.loaiVb, q.loai_vb) : undefined,
          q.ca_phien_ban === 'true' ? undefined : sql`${vanBan.trangThai} <> 'thay_the'`,
        ),
      )
      .orderBy(asc(vanBan.code));
    return {
      rows: rows.map((d) => {
        return boKhoa(this.view(d), ['bien', 'dong'] as const);
      }),
    };
  }

  async pdf(actor: UserActor, id: string) {
    const d = await this.timVb(actor, this.db, id);
    const du = d.duLieu as DuLieuVb;
    const buffer = await taoPdfVanBan({
      tieu_de: d.tieuDe ?? d.code,
      dong: dung_van_ban(d.mauNoiDung, du.bien),
      khoi: du.khoi,
    });
    return { code: `${d.code}-v${d.phienBan}`, buffer };
  }

  /* ───────────────────────── sinh, sửa ───────────────────────── */

  private async chonMau(tx: DbOrTx, loaiVb: string, nhom: (string | null)[], mauId?: string) {
    if (mauId) {
      const m = await this.mau.tim(tx, mauId);
      if (m.loaiVb !== loaiVb) throw invalid('Mẫu không thuộc loại văn bản này.');
      return m;
    }
    const ds = await tx.select().from(mauVanBan).where(isNull(mauVanBan.deletedAt));
    const chon = chon_mau(
      ds.map((m) => ({
        id: m.id,
        code: m.code,
        loai_vb: m.loaiVb,
        ap_dung: m.apDung,
        mac_dinh: m.macDinh,
        kich_hoat: m.kichHoat,
      })),
      { loai_vb: loaiVb, nhom_dv: nhom },
    );
    if (!chon) {
      throw new ProblemError(
        409,
        'chua_co_mau_van_ban',
        `Chưa có mẫu "${nhan_enum('LOAI_VB', loaiVb) ?? loaiVb}" đang bật. Quản trị thêm mẫu ở Cài đặt → Mẫu văn bản.`,
      );
    }
    return ds.find((m) => m.id === chon.id)!;
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof DocumentCreateBody>,
    ctx: RequestContext,
    phuLuc: PhuLuc | null = null,
  ) {
    chiNhanVien(actor);
    if (!input.khach_hang_id && !input.bao_gia_id && !input.don_hang_id && !input.hop_dong_id) {
      throw invalid('Chọn khách, báo giá, đơn hàng hoặc hợp đồng để lập văn bản.');
    }
    if (CAN_HOP_DONG.has(input.loai_vb) && !input.hop_dong_id) {
      throw invalid('Loại văn bản này chỉ lập cho một hợp đồng đã có.');
    }
    const nc = await this.nguCanh(tx, actor, {
      loai_vb: input.loai_vb,
      khach_hang_id: input.khach_hang_id ?? null,
      bao_gia_id: input.bao_gia_id ?? null,
      don_hang_id: input.don_hang_id ?? null,
      hop_dong_id: input.hop_dong_id ?? null,
      phu_luc: phuLuc,
    });
    const m = await this.chonMau(tx, input.loai_vb, nc.nhom_dv, input.mau_id);
    nc.du_lieu.bien = { ...nc.du_lieu.bien, ...(input.bien ?? {}) };
    const id = randomUUID();
    const [row] = await tx
      .insert(vanBan)
      .values({
        id,
        code: await nextCode(tx, 'sales.van_ban'),
        loaiVb: input.loai_vb,
        tieuDe:
          input.tieu_de ??
          `${nhan_enum('LOAI_VB', input.loai_vb) ?? ''} ${nc.du_lieu.bien.SoVB ?? ''}`.trim(),
        khachHangId: nc.khachHangId,
        baoGiaId: input.bao_gia_id ?? null,
        donHangId: input.don_hang_id ?? null,
        hopDongId: input.hop_dong_id ?? null,
        phuLucId: phuLuc?.id ?? null,
        mauId: m.id,
        mauCode: m.code,
        mauTen: m.tenMau,
        mauNoiDung: m.noiDung,
        duLieu: nc.du_lieu,
        gocId: id,
        phienBan: 1,
        trangThai: 'nhap',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'van_ban.tao',
        entity: 'sales.van_ban',
        entityId: row!.id,
        after: this.nhatKy(row!),
        ctx,
      },
      tx,
    );
    return this.view(row!);
  }

  /** Nhật ký không chép cả nội dung mẫu và dữ liệu điền. */
  private nhatKy(d: VanBan) {
    return boKhoa(d, ['mauNoiDung', 'duLieu'] as const);
  }

  private async ghiVb(
    tx: DbOrTx,
    actor: UserActor,
    cur: VanBan,
    patch: Partial<typeof vanBan.$inferInsert>,
    action: string,
    ctx: RequestContext,
  ) {
    const [row] = await tx
      .update(vanBan)
      .set({ ...patch, version: cur.version + 1, updatedAt: new Date(), updatedBy: actor.id })
      .where(eq(vanBan.id, cur.id))
      .returning();
    await this.audit.record(
      {
        actor,
        action,
        entity: 'sales.van_ban',
        entityId: cur.id,
        before: this.nhatKy(cur),
        after: this.nhatKy(row!),
        ctx,
      },
      tx,
    );
    return row!;
  }

  private async khoaVb(tx: DbOrTx, actor: UserActor, id: string, version: number) {
    const cur = await this.timVb(actor, tx, id, true);
    if (cur.version !== version) throw versionConflict();
    return cur;
  }

  private loi<T>(f: () => T): T {
    try {
      return f();
    } catch (e) {
      if (e instanceof Error && e.name === 'LoiNghiepVu') {
        throw new ProblemError(409, (e as unknown as { ma: string }).ma, e.message);
      }
      throw e;
    }
  }

  /** Sửa tại chỗ: chỉ Nháp. Đổi mẫu thì chụp lại nội dung mẫu mới. */
  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof DocumentPatchBody>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const cur = await this.khoaVb(tx, actor, id, version);
      this.loi(() => kiem_van_ban_sua(cur.trangThai));
      const du = cur.duLieu as DuLieuVb;
      const patch: Partial<typeof vanBan.$inferInsert> = {};
      if (input.tieu_de !== undefined) patch.tieuDe = input.tieu_de;
      if (input.mau_id) {
        const m = await this.chonMau(tx, cur.loaiVb, [], input.mau_id);
        Object.assign(patch, {
          mauId: m.id,
          mauCode: m.code,
          mauTen: m.tenMau,
          mauNoiDung: m.noiDung,
        });
      }
      if (input.bien) patch.duLieu = { ...du, bien: { ...du.bien, ...input.bien } };
      return this.view(await this.ghiVb(tx, actor, cur, patch, 'van_ban.sua', ctx));
    });
  }

  async send(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cur = await this.khoaVb(tx, actor, id, version);
    if (!van_ban_gui_duoc(cur.trangThai)) {
      throw new ProblemError(409, 'van_ban_khong_gui', 'Chỉ gửi được văn bản đang Nháp.');
    }
    return this.view(
      await this.ghiVb(
        tx,
        actor,
        cur,
        { trangThai: 'da_gui', ngayGui: ngay_viet_nam() },
        'van_ban.gui',
        ctx,
      ),
    );
  }

  /** Đã gửi → phiên bản mới (Nháp); bản cũ giữ nguyên nội dung, thành "Thay thế". */
  async revise(tx: DbOrTx, actor: UserActor, id: string, version: number, ctx: RequestContext) {
    const cur = await this.khoaVb(tx, actor, id, version);
    this.loi(() => kiem_van_ban_tao_phien_ban(cur.trangThai));
    const goc = cur.gocId ?? cur.id;
    const [{ cao }] = (await tx
      .select({ cao: sql<number>`max(${vanBan.phienBan})` })
      .from(vanBan)
      .where(eq(vanBan.gocId, goc))) as [{ cao: number }];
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
      .insert(vanBan)
      .values({
        ...giu,
        code: await nextCode(tx, 'sales.van_ban'),
        gocId: goc,
        phienBan: Number(cao) + 1,
        trangThai: 'nhap',
        ngayGui: null,
        ngayKy: null,
        linkBanKy: null,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.ghiVb(tx, actor, cur, { trangThai: 'thay_the' }, 'van_ban.thay_the', ctx);
    await this.audit.record(
      {
        actor,
        action: 'van_ban.tao_phien_ban',
        entity: 'sales.van_ban',
        entityId: moi!.id,
        after: this.nhatKy(moi!),
        ctx,
      },
      tx,
    );
    return this.view(moi!);
  }

  async sign(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof DocumentSignBody>,
    ctx: RequestContext,
  ) {
    const cur = await this.khoaVb(tx, actor, id, version);
    if (!van_ban_ky_duoc(cur.trangThai)) {
      throw new ProblemError(
        409,
        cur.trangThai === 'da_ky' ? 'van_ban_da_ky' : 'van_ban_da_thay',
        cur.trangThai === 'da_ky'
          ? 'Văn bản đã ký, đã khóa.'
          : 'Văn bản đã được thay bằng phiên bản mới hơn.',
      );
    }
    const ngayKy = input.ngay_ky ?? ngay_viet_nam();
    if (ngayKy > ngay_viet_nam()) throw invalid('Ngày ký không được ở tương lai.');
    await kiemThamChieuTep(tx, 'hop_dong', cur.hopDongId, [input.link_ban_ky]);
    const row = await this.ghiVb(
      tx,
      actor,
      cur,
      { trangThai: 'da_ky', ngayKy, linkBanKy: input.link_ban_ky ?? cur.linkBanKy },
      'van_ban.ky',
      ctx,
    );
    if (cur.phuLucId) {
      const [pl] = await tx
        .select()
        .from(hopDongPhuLuc)
        .where(eq(hopDongPhuLuc.id, cur.phuLucId))
        .for('update');
      if (pl && pl.trangThai !== 'da_ky') {
        await this.apDungPhuLuc(tx, actor, pl, ngayKy, input.link_ban_ky ?? null, ctx);
      }
    }
    return this.view(row);
  }

  /* ───────────────────────── phụ lục ───────────────────────── */

  private viewPl(p: PhuLuc) {
    return {
      id: p.id,
      code: p.code,
      version: p.version,
      hop_dong_id: p.hopDongId,
      so_pl: p.soPl,
      tieu_de: p.tieuDe,
      noi_dung: p.noiDung,
      hieu_luc_tu: p.hieuLucTu,
      den_ngay_moi: p.denNgayMoi,
      gia_tri_them: p.giaTriThem === null ? null : Number(p.giaTriThem),
      van_ban_id: p.vanBanId,
      trang_thai: p.trangThai,
      ngay_ky: p.ngayKy,
      link_ban_ky: p.linkBanKy,
    };
  }

  async listPl(actor: UserActor, hopDongId: string) {
    await this.contracts.get(actor, hopDongId);
    const rows = await this.db
      .select()
      .from(hopDongPhuLuc)
      .where(and(eq(hopDongPhuLuc.hopDongId, hopDongId), isNull(hopDongPhuLuc.deletedAt)))
      .orderBy(asc(hopDongPhuLuc.soPl));
    return { rows: rows.map((p) => this.viewPl(p)) };
  }

  /**
   * Phụ lục: đường duy nhất đổi hợp đồng đã ký (C8). Chỉ hợp đồng đã rời Nháp, chưa thanh lý.
   * Tạo phụ lục Nháp (+ văn bản Nháp nếu có mẫu); gia hạn, giá trị thêm chỉ áp dụng khi phụ lục được ký.
   */
  async createPl(
    tx: DbOrTx,
    actor: UserActor,
    hopDongId: string,
    input: z.infer<typeof AddendumCreateBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const hd = (await this.contracts.get(actor, hopDongId, tx)) as Obj;
    if (hd.trang_thai === 'nhap' || hd.trang_thai === 'thanh_ly') {
      throw new ProblemError(
        409,
        'hop_dong_khong_lap_phu_luc',
        hd.trang_thai === 'nhap'
          ? 'Hợp đồng còn Nháp: sửa trực tiếp, không cần phụ lục.'
          : 'Hợp đồng đã thanh lý, không lập phụ lục.',
      );
    }
    if (input.den_ngay_moi && str(hd.den_ngay) && input.den_ngay_moi <= String(hd.den_ngay)) {
      throw invalid('Ngày hết hạn mới phải sau ngày hết hạn hiện tại của hợp đồng.');
    }
    // Khóa dòng hợp đồng để hai phụ lục cùng lúc không lấy trùng số.
    await tx
      .select({ id: hopDong.id })
      .from(hopDong)
      .where(eq(hopDong.id, hopDongId))
      .for('update');
    const co = await tx
      .select({ so: hopDongPhuLuc.soPl })
      .from(hopDongPhuLuc)
      .where(eq(hopDongPhuLuc.hopDongId, hopDongId));
    const [pl] = await tx
      .insert(hopDongPhuLuc)
      .values({
        code: await nextCode(tx, 'sales.hop_dong_phu_luc'),
        hopDongId,
        soPl: so_phu_luc_ke_tiep(
          str(hd.so_hd),
          co.map((r) => r.so),
        ),
        tieuDe: input.tieu_de,
        noiDung: input.noi_dung ?? null,
        hieuLucTu: input.hieu_luc_tu ?? null,
        denNgayMoi: input.den_ngay_moi ?? null,
        giaTriThem: input.gia_tri_them === undefined ? null : String(input.gia_tri_them),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'hop_dong_phu_luc.tao',
        entity: 'sales.hop_dong_phu_luc',
        entityId: pl!.id,
        after: pl,
        ctx,
      },
      tx,
    );
    let vb: ReturnType<VanBanService['view']> | null = null;
    try {
      vb = await this.create(
        tx,
        actor,
        {
          loai_vb: 'phu_luc_hop_dong',
          hop_dong_id: hopDongId,
          mau_id: input.mau_id,
          tieu_de: `Phụ lục ${pl!.soPl}`,
        },
        ctx,
        pl!,
      );
    } catch (e) {
      // Chưa có mẫu phụ lục: vẫn ghi phụ lục, văn bản lập sau khi có mẫu.
      if (!(e instanceof ProblemError && e.code === 'chua_co_mau_van_ban')) throw e;
    }
    if (vb) {
      const [moi] = await tx
        .update(hopDongPhuLuc)
        .set({ vanBanId: vb.id })
        .where(eq(hopDongPhuLuc.id, pl!.id))
        .returning();
      return { phu_luc: this.viewPl(moi!), van_ban: vb };
    }
    return { phu_luc: this.viewPl(pl!), van_ban: null };
  }

  /** Ký phụ lục trực tiếp (khi chưa có văn bản sinh từ mẫu) hoặc qua văn bản của nó. */
  async signPl(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof DocumentSignBody>,
    ctx: RequestContext,
  ) {
    const [pl] = await tx
      .select()
      .from(hopDongPhuLuc)
      .where(and(eq(hopDongPhuLuc.id, id), isNull(hopDongPhuLuc.deletedAt)))
      .for('update');
    if (!pl) throw notFound('Không tìm thấy phụ lục.');
    await this.contracts.get(actor, pl.hopDongId, tx);
    if (pl.version !== version) throw versionConflict();
    if (pl.vanBanId) {
      const [vb] = await tx.select().from(vanBan).where(eq(vanBan.id, pl.vanBanId));
      if (vb && vb.trangThai !== 'da_ky') {
        // Đi qua văn bản để trạng thái hai bên luôn khớp.
        await this.sign(tx, actor, vb.id, vb.version, input, ctx);
        const [sau] = await tx.select().from(hopDongPhuLuc).where(eq(hopDongPhuLuc.id, id));
        return this.viewPl(sau!);
      }
    }
    if (pl.trangThai === 'da_ky') {
      throw new ProblemError(409, 'phu_luc_da_ky', 'Phụ lục đã ký, đã khóa.');
    }
    const ngayKy = input.ngay_ky ?? ngay_viet_nam();
    if (ngayKy > ngay_viet_nam()) throw invalid('Ngày ký không được ở tương lai.');
    await kiemThamChieuTep(tx, 'hop_dong', pl.hopDongId, [input.link_ban_ky]);
    return this.viewPl(
      await this.apDungPhuLuc(tx, actor, pl, ngayKy, input.link_ban_ky ?? null, ctx),
    );
  }

  /** Khóa phụ lục và áp dụng gia hạn, giá trị thêm vào hợp đồng (một chỗ duy nhất). */
  private async apDungPhuLuc(
    tx: DbOrTx,
    actor: UserActor,
    pl: PhuLuc,
    ngayKy: string,
    linkBanKy: string | null,
    ctx: RequestContext,
  ): Promise<PhuLuc> {
    const [hd] = await tx.select().from(hopDong).where(eq(hopDong.id, pl.hopDongId)).for('update');
    if (!hd || hd.trangThai === 'thanh_ly') {
      throw new ProblemError(
        409,
        'hop_dong_da_thanh_ly',
        'Hợp đồng đã thanh lý, không ký phụ lục.',
      );
    }
    const [moi] = await tx
      .update(hopDongPhuLuc)
      .set({
        trangThai: 'da_ky',
        ngayKy,
        linkBanKy: linkBanKy ?? pl.linkBanKy,
        version: pl.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(hopDongPhuLuc.id, pl.id))
      .returning();
    const doi: Partial<typeof hopDong.$inferInsert> = {};
    if (pl.denNgayMoi && (!hd.denNgay || pl.denNgayMoi > hd.denNgay)) {
      doi.denNgay = pl.denNgayMoi;
      // Đang Hết hạn thì gia hạn xong trở lại Hiệu lực (job hằng ngày tính lại Sắp hết hạn).
      if (hd.trangThai === 'het_han' || hd.trangThai === 'sap_het_han') doi.trangThai = 'hieu_luc';
    }
    if (pl.giaTriThem && Number(pl.giaTriThem) > 0) {
      doi.giaTri = String(Number(hd.giaTri ?? 0) + Number(pl.giaTriThem));
    }
    if (Object.keys(doi).length) {
      const [sau] = await tx
        .update(hopDong)
        .set({ ...doi, version: hd.version + 1, updatedAt: new Date(), updatedBy: actor.id })
        .where(eq(hopDong.id, hd.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'hop_dong.phu_luc',
          entity: 'sales.hop_dong',
          entityId: hd.id,
          before: hd,
          after: sau,
          ctx,
        },
        tx,
      );
    }
    await this.audit.record(
      {
        actor,
        action: 'hop_dong_phu_luc.ky',
        entity: 'sales.hop_dong_phu_luc',
        entityId: pl.id,
        before: pl,
        after: moi,
        ctx,
      },
      tx,
    );
    return moi!;
  }
}

type Obj = Record<string, unknown>;
const str = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null);
const num = (v: unknown): number | null =>
  typeof v === 'number' ? v : typeof v === 'string' && v !== '' ? Number(v) : null;
