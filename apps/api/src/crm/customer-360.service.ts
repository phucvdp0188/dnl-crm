/**
 * Hồ sơ 360 rút gọn (`Business.js:kh_360_`, `Leads.js:lk_ofKH_`): chỉ các bảng pilot.
 * Mỗi phần cần quyền đọc của bảng đó; dữ liệu khác mảng bị lọc như `mang_filter_`.
 */
import { thuoc_mang, type MangRieng } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { can, type UserActor } from '../auth/actor.js';
import { DB, type Db } from '../db/client.js';
import {
  baoGia,
  baoGiaDong,
  chiTietDon,
  coHoi,
  donHang,
  duAn,
  hopDong,
  khDichVu,
  khLienHe,
  lienHe,
} from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import { danhMucDichVu, mangCuaActor, so, tenNguoiDung } from '../common/chung.js';
import { CustomersService, toCustomer } from './customers.service.js';
import { leadViews } from './lead-view.js';
import { demViec } from './tasks-count.js';

@Injectable()
export class Customer360Service {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly customers: CustomersService,
  ) {}

  async get(actor: UserActor, id: string) {
    const kh = await this.customers.find(actor, id);
    const laKhach = actor.actorType === 'customer';
    const mang = mangCuaActor(actor);
    const ten = await tenNguoiDung(this.db, [kh.nvPhuTrach, kh.truongNhom, kh.nvPhapLy]);
    const viec = (await demViec(this.db, actor, [id])).get(id) ?? { mo: 0, qua_han: 0 };
    const hopDongs = can(actor, 'HD_XEM') ? await this.hopDong(id, mang) : [];

    return {
      version: kh.version,
      body: {
        khach_hang: sanitize(actor, 'khach_hang', toCustomer(kh)),
        nv_phu_trach: ten(kh.nvPhuTrach),
        truong_nhom: ten(kh.truongNhom),
        nv_phap_ly: ten(kh.nvPhapLy),
        tong_quan: {
          viec_mo: viec.mo,
          viec_qua_han: viec.qua_han,
          hop_dong_hieu_luc: hopDongs.filter(
            (h) => h.trang_thai === 'hieu_luc' || h.trang_thai === 'sap_het_han',
          ).length,
        },
        lien_he: await this.lienHe(id, kh.lienHeId),
        dich_vu: await this.dichVu(actor, id, mang),
        co_hoi: can(actor, 'CO_HOI')
          ? await leadViews(
              this.db,
              and(eq(coHoi.khachHangId, id), this.scope.leadCondition(actor))!,
              'moi_nhat',
            )
          : [],
        bao_gia: can(actor, 'HD_XEM') && !laKhach ? await this.baoGia(id, mang) : [],
        hop_dong: hopDongs,
        don_hang: can(actor, 'DH_XEM') ? await this.donHang(actor, id, mang) : [],
        du_an: can(actor, 'DA_XEM') ? await this.duAn(actor, id, mang) : [],
      },
    };
  }

  /** `lk_ofKH_`: đầu mối chính đứng đầu, kể cả khi không có dòng KH_LienHe. */
  private async lienHe(khachHangId: string, dauMoi: string | null) {
    const rows = await this.db
      .select({ lh: lienHe, vaiTro: khLienHe.vaiTro, nhanTb: khLienHe.nhanTb })
      .from(khLienHe)
      .innerJoin(lienHe, eq(lienHe.id, khLienHe.lienHeId))
      .where(
        and(
          eq(khLienHe.khachHangId, khachHangId),
          isNull(khLienHe.deletedAt),
          isNull(lienHe.deletedAt),
        ),
      )
      .orderBy(khLienHe.code);
    const view = (l: typeof lienHe.$inferSelect, vai_tro: string | null, nhan_tb: boolean) => ({
      lien_he_id: l.id,
      code: l.code,
      ho_ten: l.hoTen,
      sdt: l.sdt,
      email: l.email,
      chuc_danh: l.chucDanh,
      vai_tro,
      nhan_tb,
      la_chinh: l.id === dauMoi,
    });
    const out = new Map<string, ReturnType<typeof view>>();
    for (const r of rows) {
      if (!out.has(r.lh.id)) out.set(r.lh.id, view(r.lh, r.vaiTro, r.nhanTb));
    }
    if (dauMoi && !out.has(dauMoi)) {
      const [l] = await this.db
        .select()
        .from(lienHe)
        .where(and(eq(lienHe.id, dauMoi), isNull(lienHe.deletedAt)));
      if (l) out.set(l.id, view(l, 'Chủ DN', false));
    }
    return [...out.values()].sort((a, b) => Number(b.la_chinh) - Number(a.la_chinh));
  }

  private async dichVu(actor: UserActor, khachHangId: string, mang: MangRieng | null) {
    const rows = await this.db
      .select()
      .from(khDichVu)
      .where(and(eq(khDichVu.khachHangId, khachHangId), isNull(khDichVu.deletedAt)))
      .orderBy(khDichVu.code);
    const dv = await danhMucDichVu(
      this.db,
      rows.map((r) => r.maDv),
    );
    return sanitize(
      actor,
      'kh_dich_vu',
      rows
        .filter((r) => thuoc_mang(mang, 'NhomDV', dv.get(r.maDv)?.nhom ?? null))
        .map((r) => ({
          id: r.id,
          code: r.code,
          ma_dv: r.maDv,
          ten_dv: dv.get(r.maDv)?.ten ?? r.maDv,
          muc_phi_rieng: so(r.mucPhiRieng),
          tu_ngay: r.tuNgay,
          den_ngay: r.denNgay,
          trang_thai: r.trangThai,
          ky_thu_phi: r.kyThuPhi,
          giam_gia: r.giamGia,
        })),
    );
  }

  /** Nhóm dịch vụ của từng dòng, theo cha (báo giá hoặc đơn). Cha không có dòng thì luôn hiện. */
  private async hienTheoDong(
    mang: MangRieng | null,
    dong: { cha: string; maDv: string | null }[],
  ): Promise<(cha: string) => boolean> {
    if (!mang) return () => true;
    const dv = await danhMucDichVu(
      this.db,
      dong.map((d) => d.maDv ?? ''),
    );
    const out = new Map<string, boolean>();
    for (const d of dong) {
      const ok = thuoc_mang(mang, 'NhomDV', dv.get(d.maDv ?? '')?.nhom ?? null);
      out.set(d.cha, (out.get(d.cha) ?? false) || ok);
    }
    return (cha) => out.get(cha) ?? true;
  }

  private async baoGia(khachHangId: string, mang: MangRieng | null) {
    const rows = await this.db
      .select()
      .from(baoGia)
      .where(and(eq(baoGia.khachHangId, khachHangId), isNull(baoGia.deletedAt)))
      .orderBy(desc(baoGia.code));
    const dong = rows.length
      ? await this.db
          .select({ cha: baoGiaDong.baoGiaId, maDv: baoGiaDong.maDv })
          .from(baoGiaDong)
          .where(
            inArray(
              baoGiaDong.baoGiaId,
              rows.map((r) => r.id),
            ),
          )
      : [];
    const hien = await this.hienTheoDong(mang, dong);
    return rows
      .filter((r) => hien(r.id))
      .map((r) => ({
        id: r.id,
        code: r.code,
        trang_thai: r.trangThai,
        tong_tien: so(r.tongTien),
        ngay_lap: r.ngayLap,
        hieu_luc_den: r.hieuLucDen,
      }));
  }

  private async hopDong(khachHangId: string, mang: MangRieng | null) {
    const rows = await this.db
      .select()
      .from(hopDong)
      .where(and(eq(hopDong.khachHangId, khachHangId), isNull(hopDong.deletedAt)))
      .orderBy(desc(hopDong.code));
    return rows
      .filter((r) => thuoc_mang(mang, 'LoaiHD', r.loaiHd))
      .map((r) => ({
        id: r.id,
        code: r.code,
        so_hd: r.soHd,
        loai_hd: r.loaiHd,
        trang_thai: r.trangThai,
        gia_tri: so(r.giaTri),
        ngay_ky: r.ngayKy,
        tu_ngay: r.tuNgay,
        den_ngay: r.denNgay,
      }));
  }

  private async donHang(actor: UserActor, khachHangId: string, mang: MangRieng | null) {
    const rows = await this.db
      .select()
      .from(donHang)
      .where(and(eq(donHang.khachHangId, khachHangId), isNull(donHang.deletedAt)))
      .orderBy(desc(donHang.code));
    const dong = rows.length
      ? await this.db
          .select({ cha: chiTietDon.donHangId, maDv: chiTietDon.maDv })
          .from(chiTietDon)
          .where(
            and(
              inArray(
                chiTietDon.donHangId,
                rows.map((r) => r.id),
              ),
              isNull(chiTietDon.deletedAt),
            ),
          )
      : [];
    const hien = await this.hienTheoDong(mang, dong);
    return sanitize(
      actor,
      'don_hang',
      rows
        .filter((r) => r.nguoiPhuTrach === actor.id || r.createdBy === actor.id || hien(r.id))
        .map((r) => ({
          id: r.id,
          code: r.code,
          ngay_dang_ky: r.ngayDangKy,
          trang_thai: r.trangThai,
          trang_thai_tt: r.trangThaiTt,
          tong_tien: so(r.tongTien),
          da_thu: so(r.daThu),
          con_lai: so(r.conLai),
          loi_nhuan: so(r.loiNhuan),
        })),
    );
  }

  private async duAn(actor: UserActor, khachHangId: string, mang: MangRieng | null) {
    const rows = await this.db
      .select()
      .from(duAn)
      .where(and(eq(duAn.khachHangId, khachHangId), isNull(duAn.deletedAt)))
      .orderBy(desc(sql`${duAn.code}`));
    return rows
      .filter(
        (r) =>
          r.quanLyDa === actor.id ||
          (r.thanhVien ?? []).includes(actor.id) ||
          thuoc_mang(mang, 'LoaiDA', r.loaiDa),
      )
      .map((r) => ({
        id: r.id,
        code: r.code,
        ten_da: r.tenDa,
        loai_da: r.loaiDa,
        trang_thai: r.trangThai,
        ngay_bat_dau: r.ngayBatDau,
        han_hoan_thanh: r.hanHoanThanh,
      }));
  }
}
