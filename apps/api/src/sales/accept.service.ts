/**
 * `POST /v1/quotes/{id}:accept`, viết lại `Business.js:quote_accept_`,
 * `Links.js:link_orderFromQuote_`, `Projects.js:da_onQuoteAccept_`, `Leads.js:ch_onQuote_` (accept).
 *
 * Một transaction: lỗi ở bất kỳ bước nào thì không có gì được ghi. Báo giá bị khóa dòng từ đầu nên
 * hai lần chấp nhận cùng lúc chỉ một lần chạy, lần sau thấy đã Chấp nhận.
 * Khác hệ cũ: kiểm phạm vi báo giá và khách; chỉ nhận báo giá còn mở; không đóng vai Admin để
 * tạo đơn: quyền HD_SUA trên báo giá là đủ cho cả chuỗi, như hành vi của hệ cũ.
 */
import {
  co_hoi_theo_bao_gia,
  den_ngay_mac_dinh,
  dich_vu_dang_dung,
  ENUM_NGHIEP_VU,
  gia_co_dinh,
  kiem_chap_nhan,
  kiem_nv_ke_toan,
  la_dich_vu_ke_toan,
  loai_hinh_tu_loai_kh,
  loai_hop_dong_khi_chap_nhan,
  muc_phi_rieng,
  ngay_viet_nam,
  tach_dong_chap_nhan,
  truong_nhom_mac_dinh,
  type LoaiHopDong,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import {
  invalid,
  khachTrongPhamVi,
  layNhanVien,
  mangCuaActor,
  maEnum,
  notFound,
  outOfScope,
  timNhanVien,
  uuidRef,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { CustomersService } from '../crm/customers.service.js';
import { apDungSuKien, khoaCoHoi } from '../crm/su-kien-co-hoi.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import {
  baoGia,
  chiTietDon,
  coHoi,
  donHang,
  duAn,
  duAnDongDon,
  khachHang,
  khDichVu,
  users,
} from '../db/schema/index.js';
import { mangBaoGia } from '../scope/mang-sql.js';
import { ScopeService } from '../scope/scope.service.js';
import {
  capNhatDon,
  danhMucTheoMa,
  dongCuaDon,
  kichHoatKhach,
  type KhachHang,
} from './don-hang-ghi.js';
import { taoHopDongNhap } from './hop-dong-moi.js';
import { OrdersService } from './orders.service.js';
import { docDong, QuotesService } from './quotes.service.js';

const E = ENUM_NGHIEP_VU;

export const AcceptBody = z.strictObject({
  /** NV kế toán phụ trách khách (bắt buộc khi khách bắt đầu dùng dịch vụ kế toán). */
  nv_phu_trach: uuidRef,
  truong_nhom: uuidRef,
  tu_ngay: z.iso.date().optional(),
  den_ngay: z.iso.date().optional(),
  ngay_ky: z.iso.date().optional(),
  loai_hd: z.enum(E.LOAI_HD.ma as [string, ...string[]]).optional(),
  /** Chỉ dùng khi báo giá chưa có khách: tạo hồ sơ khách mới. */
  ky_ke_khai_thue: maEnum(E.KY_KE_KHAI.ma),
  co_lao_dong: z.boolean().optional(),
  loai_hinh: maEnum(E.LOAI_HINH.ma),
});
type AcceptInput = z.infer<typeof AcceptBody>;

@Injectable()
export class AcceptService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly customers: CustomersService,
    private readonly orders: OrdersService,
    private readonly quotes: QuotesService,
  ) {}

  async accept(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: AcceptInput,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const [bg] = await tx
      .select()
      .from(baoGia)
      .where(
        and(
          eq(baoGia.id, id),
          isNull(baoGia.deletedAt),
          this.scope.quoteCondition(actor),
          mangBaoGia(mangCuaActor(actor)),
        ),
      )
      .for('update');
    if (!bg) throw notFound('Không tìm thấy báo giá hoặc bạn không có quyền.');
    if (bg.trangThai === 'chap_nhan') {
      throw new ProblemError(409, 'bao_gia_da_chap_nhan', 'Báo giá đã được chấp nhận trước đó.');
    }
    if (bg.version !== version) throw versionConflict();
    kiem_chap_nhan(bg.trangThai);

    const homNay = ngay_viet_nam();
    const tuNgay = input.tu_ngay ?? homNay;
    const dongBg = await docDong(tx, id);
    const catalog = await danhMucTheoMa(
      tx,
      dongBg.map((d) => d.maDv ?? ''),
    );
    const dm = (ma: string | null) => catalog.get(ma ?? '')?.[0];
    const chiTiet = dongBg.map((d) => ({
      d,
      tuy_chon: d.tuyChon,
      ncc_thu: d.cachBan === 'gioi_thieu_ncc_thu',
      cach_tinh_phi: d.cachTinhPhi ?? dm(d.maDv)?.cachTinhPhi ?? null,
      chu_ky_thu: dm(d.maDv)?.chuKyThu ?? d.chuKyThu,
      loai_sp: dm(d.maDv)?.loaiSp ?? null,
    }));
    const { dinh_ky, mot_lan } = tach_dong_chap_nhan(chiTiet);
    const conLai = chiTiet.filter((x) => !x.tuy_chon);
    if (!conLai.length) throw invalid('Báo giá chưa có dòng dịch vụ.');

    const ch = bg.coHoiId ? await khoaCoHoi(tx, bg.coHoiId) : undefined;
    let kh = bg.khachHangId
      ? await this.khachTrongPhamVi(tx, actor, bg.khachHangId)
      : await this.taoKhach(tx, actor, bg, input, ch, ctx);

    if (conLai.some((x) => la_dich_vu_ke_toan(dm(x.d.maDv)?.nhomDv ?? null))) {
      kh = await this.kiemNvKeToan(tx, actor, kh, input, homNay, ctx);
    }

    // Đơn hàng: dùng lại đơn đã gắn báo giá (chưa hủy), không thì tạo từ dòng thu một lần.
    let don =
      bg.donHangId && mot_lan.length
        ? (
            await tx
              .select()
              .from(donHang)
              .where(
                and(
                  eq(donHang.id, bg.donHangId),
                  isNull(donHang.deletedAt),
                  ne(donHang.trangThai, 'huy'),
                ),
              )
              .for('update')
          )[0]
        : undefined;
    if (!don && mot_lan.length) {
      don = await this.orders.taoDon(tx, {
        actor,
        kh,
        quyenGiaNhap: true,
        baoGiaId: bg.id,
        ctx,
        dau: { ghi_chu: `Từ báo giá ${bg.code}` },
        dong: mot_lan.map(({ d }) => ({
          ma_dv: d.maDv!,
          ten_dv: d.tenDv,
          so_luong: d.soLuong === null ? 1 : Number(d.soLuong),
          don_gia: Number(d.donGia ?? 0),
          thue_vat: (d.thueVat || bg.thueVat || null) as never,
          cach_ban: (d.cachBan === 'gioi_thieu_ncc_thu'
            ? 'gioi_thieu_ncc_thu'
            : 'cong_ty_ban') as never,
          ...(d.cachBan === 'gioi_thieu_ncc_thu'
            ? { doi_tac_code: d.doiTacCode, hhncc_muc: d.hhnccMuc }
            : {}),
          khach_hang_cuoi_id: d.khachHangCuoiId,
          nhan_ket_qua: d.nhanKetQua,
        })),
      });
    }

    // Dịch vụ định kỳ → dịch vụ khách dùng.
    for (const { d, cach_tinh_phi } of dinh_ky) {
      const rows = catalog.get(d.maDv ?? '') ?? [];
      const chuan =
        cach_tinh_phi === 'bac_thang'
          ? 0
          : gia_co_dinh(
              rows.map((r) => ({
                khach_hang_id: r.khachHangId,
                linh_vuc: r.linhVuc,
                don_gia: r.donGia === null ? null : Number(r.donGia),
                kich_hoat: r.kichHoat,
              })),
              { id: kh.id, linh_vuc: kh.linhVuc },
            );
      const rieng = muc_phi_rieng({
        cach_tinh_phi,
        don_gia: Number(d.donGia ?? 0),
        gia_chuan: chuan,
      });
      const [dv] = await tx
        .insert(khDichVu)
        .values({
          code: await nextCode(tx, 'crm.kh_dich_vu'),
          khachHangId: kh.id,
          maDv: d.maDv!,
          mucPhiRieng: rieng === null ? null : String(rieng),
          tuNgay,
          trangThai: 'dang_dung',
          ghiChu: `Từ báo giá ${bg.code}`,
          createdBy: actor.id,
          updatedBy: actor.id,
        })
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'kh_dich_vu.tao',
          entity: 'crm.kh_dich_vu',
          entityId: dv!.id,
          after: dv,
          ctx,
        },
        tx,
      );
    }

    const loai = (input.loai_hd ??
      loai_hop_dong_khi_chap_nhan(conLai.map((x) => dm(x.d.maDv)?.nhomDv ?? null))) as LoaiHopDong;
    const denNgay = input.den_ngay ?? den_ngay_mac_dinh(tuNgay, loai);
    if (tuNgay > denNgay) throw invalid('Từ ngày phải trước đến ngày.');
    const hd = await taoHopDongNhap(tx, this.audit, {
      actor,
      ctx,
      khachHangId: kh.id,
      baoGiaId: bg.id,
      donHangId: don?.id ?? null,
      loai,
      ngayKy: input.ngay_ky ?? homNay,
      tuNgay,
      denNgay,
      giaTri: Number(bg.tongTien ?? 0),
    });

    const [bgSau] = await tx
      .update(baoGia)
      .set({
        trangThai: 'chap_nhan',
        khachHangId: kh.id,
        donHangId: don?.id ?? bg.donHangId,
        version: bg.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(baoGia.id, bg.id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'bao_gia.chap_nhan',
        entity: 'sales.bao_gia',
        entityId: bg.id,
        before: bg,
        after: bgSau,
        ctx,
      },
      tx,
    );

    if (ch) {
      await apDungSuKien(tx, this.audit, {
        cur: ch,
        actor,
        ctx,
        them: {
          ...(don && !ch.donHangId ? { donHangId: don.id } : {}),
          ...(!ch.khachHangId ? { khachHangId: kh.id } : {}),
        },
        suKien: co_hoi_theo_bao_gia({
          su_kien: 'chap_nhan',
          giai_doan: ch.giaiDoan,
          ma_bao_gia: bg.code,
          hom_nay: homNay,
          ma_don: don?.code ?? null,
        }),
      });
    }
    await kichHoatKhach(tx, this.audit, actor, kh.id, `chấp nhận báo giá ${bg.code}`, ctx);

    let duAnGan: string[] = [];
    if (don) {
      don = await capNhatDon(tx, this.audit, {
        actor,
        cur: don,
        patch: { hopDongId: hd.id, baoGiaId: bg.id },
        action: 'don_hang.gan_hop_dong',
        ctx,
      });
      duAnGan = await this.ganDuAn(tx, actor, bg.id, don.id, ctx);
    }

    return {
      bao_gia: await this.quotes.view(actor, tx, bgSau!),
      khach_hang_id: kh.id,
      ma_khach_hang: kh.code,
      khach_moi: !bg.khachHangId,
      don_hang_id: don?.id ?? null,
      ma_don_hang: don?.code ?? null,
      hop_dong_id: hd.id,
      so_hop_dong: hd.soHd!,
      so_dich_vu_dinh_ky: dinh_ky.length,
      du_an_gan: duAnGan,
    };
  }

  private async khachTrongPhamVi(tx: DbOrTx, actor: UserActor, id: string): Promise<KhachHang> {
    const [row] = await tx
      .select()
      .from(khachHang)
      .where(and(eq(khachHang.id, id), khachTrongPhamVi(this.scope, actor)))
      .for('update');
    if (!row) throw outOfScope('Bạn không có quyền với khách hàng của báo giá này.');
    return row;
  }

  /** Báo giá cho khách chưa có hồ sơ: tạo khách như `kh_save_(…, fromQuote)`. Trùng MST thì dừng. */
  private async taoKhach(
    tx: DbOrTx,
    actor: UserActor,
    bg: typeof baoGia.$inferSelect,
    input: AcceptInput,
    ch: typeof coHoi.$inferSelect | undefined,
    ctx: RequestContext,
  ): Promise<KhachHang> {
    const kh = await this.customers.create(
      tx,
      actor,
      {
        ten_dn: bg.tenKhach,
        mst: bg.mst,
        dia_chi: bg.diaChi,
        nguoi_dai_dien: bg.nguoiLienHe,
        chuc_vu_ndd: bg.chucVuNdd,
        linh_vuc: bg.linhVuc as never,
        thue_vat: bg.thueVat as never,
        nv_phu_trach: input.nv_phu_trach ?? null,
        truong_nhom: input.truong_nhom ?? null,
        ky_ke_khai_thue: input.ky_ke_khai_thue ?? 'quy',
        co_lao_dong: input.co_lao_dong ?? false,
        loai_hinh: (input.loai_hinh ?? loai_hinh_tu_loai_kh(bg.loaiKh)) as never,
        loai_kh: (bg.loaiKh ?? 'doanh_nghiep') as never,
        nguon_khach: ch?.nguonKhach ?? null,
        cccd: bg.cccd,
        ngay_cap_cccd: bg.ngayCapCccd,
        noi_cap_cccd: bg.noiCapCccd,
        ten_dn_du_kien: bg.tenDnDuKien,
        trang_thai: 'dang_hop_tac',
        ghi_chu: `Tạo từ báo giá ${bg.code}`,
      },
      ctx,
      // SĐT, email chép nguyên từ báo giá, như `:convert`.
      {
        sdt: bg.sdt,
        email: bg.email,
        lienHeId: ch?.lienHeId ?? null,
        ngtCode: ch?.ngtCode ?? null,
      },
    );
    const [row] = await tx.select().from(khachHang).where(eq(khachHang.id, kh.id)).for('update');
    return row!;
  }

  /**
   * `kh_keToan_`, `kt_checkNv_`: khách chưa dùng dịch vụ kế toán nào thì phải có NV kế toán hợp lệ;
   * chọn người khác người đang phụ trách thì người đó phải trong nhóm (hoặc có CV_GIAO).
   */
  private async kiemNvKeToan(
    tx: DbOrTx,
    actor: UserActor,
    kh: KhachHang,
    input: AcceptInput,
    homNay: string,
    ctx: RequestContext,
  ): Promise<KhachHang> {
    if (kh.trangThai === 'dang_hop_tac') {
      const dv = await tx
        .select()
        .from(khDichVu)
        .where(and(eq(khDichVu.khachHangId, kh.id), isNull(khDichVu.deletedAt)));
      const nhom = await danhMucTheoMa(
        tx,
        dv.map((x) => x.maDv),
      );
      const dang = dv.some(
        (x) =>
          dich_vu_dang_dung(
            { trang_thai: x.trangThai, tu_ngay: x.tuNgay, den_ngay: x.denNgay },
            homNay,
          ) && la_dich_vu_ke_toan(nhom.get(x.maDv)?.[0]?.nhomDv ?? null),
      );
      if (dang) return kh;
    }
    const nvId = input.nv_phu_trach ?? kh.nvPhuTrach;
    const nv = nvId ? await timNhanVien(tx, nvId) : null;
    const [u] = nvId
      ? await tx.select({ status: users.status }).from(users).where(eq(users.id, nvId))
      : [];
    kiem_nv_ke_toan(
      nv && {
        ho_ten: nv.ho_ten,
        dang_hoat_dong: u?.status === 'hoat_dong',
        mang: nv.mang,
      },
    );
    if (nv!.id === kh.nvPhuTrach) return kh;
    const trongNhom = async (id: string) =>
      actor.phamVi === 'tat_ca' ||
      can(actor, 'CV_GIAO') ||
      (await this.scope.userIdsInScope(actor, tx)).includes(id);
    if (!(await trongNhom(nv!.id))) {
      throw outOfScope('Chỉ giao khách cho nhân viên trong nhóm của bạn.');
    }
    // Trưởng nhóm quyết định ai thấy khách (`customerCondition`): cùng điều kiện như NV phụ trách.
    if (input.truong_nhom) {
      await layNhanVien(tx, input.truong_nhom, 'Trưởng nhóm');
      if (!(await trongNhom(input.truong_nhom))) {
        throw outOfScope('Chỉ chọn trưởng nhóm trong nhóm của bạn.');
      }
    }
    const truongNhom = input.truong_nhom ?? truong_nhom_mac_dinh(nv!);
    const [sau] = await tx
      .update(khachHang)
      .set({
        nvPhuTrach: nv!.id,
        truongNhom,
        version: kh.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(khachHang.id, kh.id))
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'khach_hang.giao_nv_ke_toan',
        entity: 'crm.khach_hang',
        entityId: kh.id,
        before: { nv_phu_trach: kh.nvPhuTrach, truong_nhom: kh.truongNhom },
        after: { nv_phu_trach: nv!.id, truong_nhom: truongNhom },
        ctx,
      },
      tx,
    );
    return sau!;
  }

  /**
   * `da_onQuoteAccept_`: dự án đã mở từ báo giá (chưa có đơn) nhận đơn và các dòng chưa thuộc
   * dự án nào. Nhiều dự án thì dòng về dự án có tên chứa tên dịch vụ (hệ cũ chấm điểm gần đúng),
   * không có thì về dự án đầu tiên.
   */
  private async ganDuAn(
    tx: DbOrTx,
    actor: UserActor,
    baoGiaId: string,
    donId: string,
    ctx: RequestContext,
  ): Promise<string[]> {
    const ds = await tx
      .select()
      .from(duAn)
      .where(
        and(
          eq(duAn.baoGiaId, baoGiaId),
          isNull(duAn.donHangId),
          isNull(duAn.deletedAt),
          sql`${duAn.trangThai} is distinct from 'huy'`,
        ),
      )
      .orderBy(asc(duAn.code))
      .for('update');
    if (!ds.length) return [];
    const dong = (await dongCuaDon(tx, donId)).filter((l) => l.cachBan !== 'gioi_thieu_ncc_thu');
    const daNhan = new Set(
      (
        await tx
          .select({ id: duAnDongDon.chiTietDonId })
          .from(duAnDongDon)
          .innerJoin(chiTietDon, eq(chiTietDon.id, duAnDongDon.chiTietDonId))
          .where(eq(chiTietDon.donHangId, donId))
      ).map((r) => r.id),
    );
    const chia = new Map<string, string[]>(ds.map((d) => [d.id, []]));
    for (const l of dong.filter((x) => !daNhan.has(x.id))) {
      const ten = (l.tenDv ?? '').toLowerCase();
      const hop = ds.find((d) => ten && (d.tenDa ?? '').toLowerCase().includes(ten)) ?? ds[0]!;
      chia.get(hop.id)!.push(l.id);
    }
    for (const d of ds) {
      const ids = chia.get(d.id)!;
      if (ids.length) {
        await tx
          .insert(duAnDongDon)
          .values(ids.map((chiTietDonId, i) => ({ duAnId: d.id, chiTietDonId, stt: i + 1 })));
      }
      const [sau] = await tx
        .update(duAn)
        .set({
          donHangId: donId,
          version: d.version + 1,
          updatedAt: new Date(),
          updatedBy: actor.id,
        })
        .where(eq(duAn.id, d.id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'du_an.gan_don',
          entity: 'ops.du_an',
          entityId: d.id,
          before: d,
          after: sau,
          ctx,
        },
        tx,
      );
    }
    return ds.map((d) => d.code);
  }
}
