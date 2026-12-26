/**
 * KPI và thù lao nhân viên kế toán (`Manage.js:kk_*`, menu 21). Điểm lấy từ Bảng việc tháng (`diemThang`),
 * thù lao tính ở `@dnl/domain` `kpi-ke-toan.ts`. Đã chốt thì đọc bản chụp.
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  chot_nguoi_nay,
  dem_bi_tra_ve,
  doi_muc_thuong,
  duoc_dat_muc_thuong,
  duoc_xem_nhom,
  duoc_xem_phieu,
  KPI_KE_TOAN_MAC_DINH,
  kiem_chot_thang,
  kiem_mo_chot,
  loai_khach_bang_viec,
  muc_thuong_chuan,
  ngay_trong_thang,
  ngay_viet_nam,
  tinh_kpi_ke_toan,
  type CauHinhKpiKeToan,
  type KhachKeToan,
  type MucThuong,
  type PhieuKpiKeToan,
} from '@dnl/domain';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { diemThang } from '../bang-viec/du-lieu-thang.js';
import { invalid, khoaGhi } from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { guiThongBao } from '../common/thong-bao.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { bangKpiKeToan, dichVu, hoaDonThang, khachHang, khDichVu } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { KY } from './bang-luong.service.js';
import {
  khoaNguoi,
  khongCoQuyen,
  nguoiDuocXem,
  nguoiGoi,
  theoTen,
  tomTatNguoi,
  type NguoiGoi,
} from './chung.js';
import { napNguoi, nhom, so, type NguoiDung, type SoNguoi } from './du-lieu.js';

const tien = z.number().int().min(0).max(999_999_999_999);
const phanTram = z.number().min(0).max(1000).multipleOf(0.01);
const heSo = z.number().min(0).max(100).multipleOf(0.01);
export const AccountingSettingsBody = z.strictObject({
  don_gia_kh: tien,
  don_gia_hd: tien,
  dinh_muc_hd: z.number().int().min(0).max(100_000),
  ty_le: z.strictObject({ A: phanTram, B: phanTram, C: phanTram, D: phanTram }),
  ap_bat: z.boolean(),
  ap_diem: phanTram,
  ap_them: phanTram,
  muc: z.strictObject({ NV: tien, TN: tien, QL: tien }),
  hs: z.strictObject({ dv: heSo, tm: heSo, sx: heSo, xnk: heSo, ld: heSo }),
  ap_dung_tu: KY,
});
export const BonusLevelBody = z.strictObject({
  nhan_vien_id: z.uuid(),
  tu: KY,
  /** `null` = bỏ mức riêng từ tháng đó (về mức theo vai trò). */
  muc: tien.nullable(),
});
export const AccountingCloseBody = z.strictObject({
  ky: KY,
  nhan_vien_id: z.uuid().optional(),
  dieu_chinh: z.number().int().min(-999_999_999_999).max(999_999_999_999).optional(),
  ghi_chu: z.string().trim().max(500).optional(),
});

/** Khóa JSON của `KPIKT_CauHinh` như hệ cũ (`KK_MD`). */
export function cauHinhTuJson(txt: string): CauHinhKpiKeToan {
  let o: Record<string, unknown> = {};
  try {
    o = (JSON.parse(txt || '{}') as Record<string, unknown>) ?? {};
  } catch {
    o = {};
  }
  const md = KPI_KE_TOAN_MAC_DINH;
  const n = (k: string, v: number) => {
    const x = o[k];
    return x === undefined || x === '' || x === null || Number.isNaN(Number(x)) ? v : Number(x);
  };
  return {
    don_gia_kh: n('donGiaKH', md.don_gia_kh),
    don_gia_hd: n('donGiaHD', md.don_gia_hd),
    dinh_muc_hd: n('dinhMucHD', md.dinh_muc_hd),
    ty_le: {
      A: n('tyLeA', md.ty_le.A),
      B: n('tyLeB', md.ty_le.B),
      C: n('tyLeC', md.ty_le.C),
      D: n('tyLeD', md.ty_le.D),
    },
    ap_bat: o.apBat === 'Có',
    ap_diem: n('apDiem', md.ap_diem),
    ap_them: n('apThem', md.ap_them),
    muc: { NV: n('mucNV', md.muc.NV), TN: n('mucTN', md.muc.TN), QL: n('mucQL', md.muc.QL) },
    hs: {
      dv: n('hsDV', md.hs.dv),
      tm: n('hsTM', md.hs.tm),
      sx: n('hsSX', md.hs.sx),
      xnk: n('hsXNK', md.hs.xnk),
      ld: n('hsLD', md.hs.ld),
    },
    ap_dung_tu: /^\d{4}-\d{2}$/.test(String(o.apDungTu)) ? String(o.apDungTu) : md.ap_dung_tu,
  };
}

function jsonTuCauHinh(c: CauHinhKpiKeToan, cu: string): string {
  let o: Record<string, unknown>;
  try {
    o = (JSON.parse(cu || '{}') as Record<string, unknown>) ?? {};
  } catch {
    o = {};
  }
  return JSON.stringify({
    ...o,
    donGiaKH: c.don_gia_kh,
    donGiaHD: c.don_gia_hd,
    dinhMucHD: c.dinh_muc_hd,
    tyLeA: c.ty_le.A,
    tyLeB: c.ty_le.B,
    tyLeC: c.ty_le.C,
    tyLeD: c.ty_le.D,
    apBat: c.ap_bat ? 'Có' : 'Không',
    apDiem: c.ap_diem,
    apThem: c.ap_them,
    mucNV: c.muc.NV,
    mucTN: c.muc.TN,
    mucQL: c.muc.QL,
    hsDV: c.hs.dv,
    hsTM: c.hs.tm,
    hsSX: c.hs.sx,
    hsXNK: c.hs.xnk,
    hsLD: c.hs.ld,
    apDungTu: c.ap_dung_tu,
  });
}

/** `KPIKT_MucThuong`: `{ "ND002": [{ "tu": "2026-11", "muc": 3000000 }] }`. */
function docMucThuong(txt: string): Record<string, Record<string, unknown>[]> {
  try {
    const o = JSON.parse(txt || '{}') as unknown;
    return o && typeof o === 'object' ? (o as Record<string, Record<string, unknown>[]>) : {};
  } catch {
    return {};
  }
}
const dsMucThuong = (o: Record<string, Record<string, unknown>[]>): MucThuong[] =>
  Object.entries(o).flatMap(([nguoi, ds]) =>
    (Array.isArray(ds) ? ds : []).map((x) => ({
      nguoi,
      tu: String(x.tu),
      muc: Number(x.muc) || 0,
    })),
  );

type Bang = typeof bangKpiKeToan.$inferSelect;

const thangVn = (ky: string) => `${ky.slice(5)}/${ky.slice(0, 4)}`;

@Injectable()
export class KpiKeToanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private async nguoi(tx: DbOrTx, actor: UserActor) {
    const soNguoi = await napNguoi(tx);
    const u = await nguoiGoi(this.scope, tx, actor, soNguoi);
    return { soNguoi, u };
  }

  private async cauHinh(tx: DbOrTx) {
    return cauHinhTuJson(await caiDatChu(tx, 'KPIKT_CauHinh'));
  }

  private async mucRieng(tx: DbOrTx) {
    return dsMucThuong(docMucThuong(await caiDatChu(tx, 'KPIKT_MucThuong')));
  }

  /** `kk_staff_`: người đang phụ trách khách đang hợp tác, người gọi xem được. */
  private async nhanSu(tx: DbOrTx, u: NguoiGoi, soNguoi: SoNguoi): Promise<NguoiDung[]> {
    const rows = await tx
      .selectDistinct({ nv: khachHang.nvPhuTrach })
      .from(khachHang)
      .where(and(isNull(khachHang.deletedAt), eq(khachHang.trangThai, 'dang_hop_tac')));
    const co = new Set(rows.map((r) => r.nv));
    return soNguoi.ds
      .filter(
        (n) =>
          co.has(n.uuid) &&
          n.dang_lam &&
          duoc_xem_phieu(u, n.id) &&
          (n.mang !== 'phap_ly' || n.vai_tro !== 'NV'),
      )
      .sort(theoTen);
  }

  /** Tính phiếu tháng `ky` cho từng người trong `ds` từ dữ liệu hiện tại. */
  private async tinh(tx: DbOrTx, soNguoi: SoNguoi, ky: string, ds: readonly NguoiDung[]) {
    const out = new Map<string, PhieuKpiKeToan>();
    if (!ds.length) return out;
    const cfg = await this.cauHinh(tx);
    const muc_rieng = await this.mucRieng(tx);
    const cuoi = ngay_trong_thang(Number(ky.slice(0, 4)), Number(ky.slice(5, 7)), 31);
    const { thang, diem } = await diemThang(tx, {
      ky,
      hom_nay: ngay_viet_nam(),
      nv: ds.map((n) => n.uuid),
    });

    const khs = await tx
      .select()
      .from(khachHang)
      .where(
        and(
          isNull(khachHang.deletedAt),
          inArray(
            khachHang.nvPhuTrach,
            ds.map((n) => n.uuid),
          ),
        ),
      )
      .orderBy(khachHang.code);
    const khIds = khs.map((k) => k.id);
    const dvs = khIds.length
      ? await tx
          .select()
          .from(khDichVu)
          .where(and(isNull(khDichVu.deletedAt), inArray(khDichVu.khachHangId, khIds)))
      : [];
    const nhomDv = new Map(
      (
        await tx
          .select({ maDv: dichVu.maDv, nhomDv: dichVu.nhomDv })
          .from(dichVu)
          .where(isNull(dichVu.deletedAt))
      ).map((d) => [d.maDv, d.nhomDv]),
    );
    const dvTheoKh = nhom(dvs, (d) => d.khachHangId);
    const khach: KhachKeToan[] = khs.map((k) => ({
      ma_kh: k.code,
      ten: k.tenDn ?? '',
      nv_phu_trach: soNguoi.ma(k.nvPhuTrach),
      trang_thai: k.trangThai,
      linh_vuc: k.linhVuc,
      co_xnk: !!k.coXnk,
      co_lao_dong: !!k.coLaoDong,
      dung_ke_toan:
        loai_khach_bang_viec(
          k.trangThai,
          (dvTheoKh.get(k.id) ?? []).map((d) => ({
            ma_dv: d.maDv,
            trang_thai: d.trangThai,
            tu_ngay: d.tuNgay,
            den_ngay: d.denNgay,
            nhom_dv: nhomDv.get(d.maDv) ?? null,
          })),
          cuoi,
        ) === 'kt',
    }));
    const maKhach = new Map(khs.map((k) => [k.id, k.code]));
    const hd = khIds.length
      ? await tx
          .select()
          .from(hoaDonThang)
          .where(
            and(
              isNull(hoaDonThang.deletedAt),
              eq(hoaDonThang.ky, ky),
              inArray(hoaDonThang.khachHangId, khIds),
            ),
          )
      : [];
    const hoa_don = hd.map((h) => ({
      ma_kh: maKhach.get(h.khachHangId) ?? '',
      ky,
      so_vao: so(String(h.soHdDauVao)),
      so_ra: so(String(h.soHdDauRa)),
    }));

    for (const n of ds) {
      const d = diem.get(n.uuid)!;
      const tra = dem_bi_tra_ve({
        nv: n.uuid,
        ky,
        lich_su_bao_cao: thang.lich_su_bao_cao,
        viec: thang.dl.viec,
      });
      out.set(
        n.uuid,
        tinh_kpi_ke_toan({
          cfg,
          nguoi: { id: n.id, vai_tro: n.vai_tro },
          ky,
          khach,
          hoa_don,
          muc_rieng,
          diem: {
            diem: d.kpi.diem,
            xep_loai: d.kpi.xep_loai,
            nhom: d.co_ban.nhom,
            so_tra_ve: tra.bao_cao + tra.viec,
            ds_tra_ve: [],
          },
        }),
      );
    }
    return out;
  }

  private async dong(tx: DbOrTx, ky: string) {
    const rows = await tx
      .select()
      .from(bangKpiKeToan)
      .where(and(eq(bangKpiKeToan.ky, ky), isNull(bangKpiKeToan.deletedAt)));
    return new Map(rows.map((r) => [r.nhanVienId, r]));
  }

  private chot(cl: Bang | undefined, soNguoi: SoNguoi) {
    if (!cl) return null;
    return {
      trang_thai: cl.trangThai,
      version: cl.version,
      nguoi_chot: cl.nguoiChot ? (soNguoi.theoUuid.get(cl.nguoiChot)?.ho_ten ?? null) : null,
      ngay_chot: cl.ngayChot,
      thu_lao: so(cl.thuLao),
      dieu_chinh: so(cl.dieuChinh),
      ghi_chu: cl.ghiChu,
    };
  }

  private async xem(tx: DbOrTx, u: NguoiGoi, soNguoi: SoNguoi, nv: NguoiDung, ky: string) {
    const cl = (await this.dong(tx, ky)).get(nv.uuid);
    const cfg = await this.cauHinh(tx);
    const ap_dung = ky >= cfg.ap_dung_tu;
    let phieu = (cl?.phieu as PhieuKpiKeToan | null | undefined) ?? null;
    if (!cl && ap_dung) phieu = (await this.tinh(tx, soNguoi, ky, [nv])).get(nv.uuid)!;
    return {
      nhan_vien: tomTatNguoi(nv),
      ky,
      /** Công thức hiện tại không áp dụng cho tháng này: chỉ xem được bản đã chốt. */
      ap_dung,
      phieu,
      chot: this.chot(cl, soNguoi),
      quyen: {
        chot: ap_dung && (u.la_admin || (u.kpi_chot && nv.id !== u.id)),
        mo_chot: u.la_admin && !!cl,
      },
    };
  }

  async get(actor: UserActor, nvId: string, ky: string) {
    const { soNguoi, u } = await this.nguoi(this.db, actor);
    return this.xem(this.db, u, soNguoi, nguoiDuocXem(u, soNguoi, nvId), ky);
  }

  async team(actor: UserActor, kyHoi: string | undefined) {
    const { soNguoi, u } = await this.nguoi(this.db, actor);
    if (!duoc_xem_nhom(u)) throw khongCoQuyen('Bạn không có quyền xem KPI của nhóm.');
    const ky = kyHoi ?? ngay_viet_nam().slice(0, 7);
    const cfg = await this.cauHinh(this.db);
    const ap_dung = ky >= cfg.ap_dung_tu;
    const chot = await this.dong(this.db, ky);
    const dangPhuTrach = await this.nhanSu(this.db, u, soNguoi);
    const ids = new Set(dangPhuTrach.map((n) => n.uuid));
    const daNghi = [...chot.keys()].flatMap((x) => {
      const id = x ?? '';
      const n = soNguoi.theoUuid.get(id);
      return n && !ids.has(id) && duoc_xem_phieu(u, n.id) ? [n] : [];
    });
    const ds = [...dangPhuTrach, ...daNghi].sort(theoTen);
    const moi = ap_dung
      ? await this.tinh(
          this.db,
          soNguoi,
          ky,
          ds.filter((n) => !chot.has(n.uuid)),
        )
      : new Map<string, PhieuKpiKeToan>();
    return {
      ky,
      ap_dung,
      chot: u.la_admin || u.kpi_chot,
      cai_dat: u.cai_dat,
      data: ds.map((n) => {
        const cl = chot.get(n.uuid);
        const d = (cl?.phieu as PhieuKpiKeToan | null | undefined) ?? moi.get(n.uuid);
        return {
          nhan_vien: tomTatNguoi(n),
          trang_thai: cl ? cl.trangThai : 'chua_chot',
          so_kh: d?.so_kh ?? null,
          so_hd: d?.so_hd ?? null,
          ty_le_bao_cao: d?.bao_cao?.ty_le ?? null,
          tre: d?.bao_cao?.tre ?? null,
          tra_ve: d?.tra_ve?.so ?? null,
          ty_le_viec: d?.viec?.ty_le ?? null,
          diem: cl ? (cl.diem === null ? null : Number(cl.diem)) : (d?.diem ?? null),
          xep_loai: cl ? cl.xepLoai : (d?.xep_loai ?? null),
          thu_lao: cl ? so(cl.thuLao) + so(cl.dieuChinh) : (d?.thu_lao ?? null),
        };
      }),
    };
  }

  /** `kk_close_`: chốt cả nhóm bỏ qua người đã chốt; chốt riêng một người thì tính lại. */
  async close(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof AccountingCloseBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const { soNguoi, u } = await this.nguoi(tx, actor);
    kiem_chot_thang(u, { ky: input.ky, hom_nay: ngay_viet_nam(), loai: 'ke_toan' });
    const cfg = await this.cauHinh(tx);
    if (input.ky < cfg.ap_dung_tu) {
      throw invalid(`Công thức KPI kế toán áp dụng từ tháng ${thangVn(cfg.ap_dung_tu)}.`);
    }
    const ca_nhom = !input.nhan_vien_id;
    const ung_vien = input.nhan_vien_id
      ? [nguoiDuocXem(u, soNguoi, input.nhan_vien_id)]
      : await this.nhanSu(tx, u, soNguoi);
    await khoaNguoi(
      tx,
      ung_vien.map((n) => n.uuid),
    );
    const cu = await this.dong(tx, input.ky);
    const chon = ung_vien.filter((n) =>
      chot_nguoi_nay(u, {
        nguoi: n.id,
        loai: 'ke_toan',
        da_chot: cu.has(n.uuid) ? 'da_chot' : null,
        ca_nhom,
      }),
    );
    if (!ca_nhom && !chon.length) {
      throw khongCoQuyen('Bạn không chốt được KPI của người này.');
    }
    const moi = await this.tinh(tx, soNguoi, input.ky, chon);
    for (const nv of chon) {
      const d = moi.get(nv.uuid)!;
      const cl = cu.get(nv.uuid);
      const rec = {
        trangThai: 'da_chot',
        phieu: d,
        diem: String(d.diem),
        xepLoai: d.xep_loai,
        thuLao: String(d.thu_lao),
        dieuChinh: String(input.dieu_chinh ?? so(cl?.dieuChinh)),
        ghiChu: input.ghi_chu ?? cl?.ghiChu ?? null,
        nguoiChot: actor.id,
        ngayChot: new Date(),
        updatedBy: actor.id,
        updatedAt: new Date(),
      };
      const [row] = cl
        ? await tx
            .update(bangKpiKeToan)
            .set({ ...rec, version: cl.version + 1 })
            .where(eq(bangKpiKeToan.id, cl.id))
            .returning()
        : await tx
            .insert(bangKpiKeToan)
            .values({
              ...rec,
              code: await nextCode(tx, 'hr.bang_kpi_ke_toan'),
              nhanVienId: nv.uuid,
              ky: input.ky,
              createdBy: actor.id,
            })
            .returning();
      await this.audit.record(
        {
          actor,
          action: 'kpi_ke_toan.chot',
          entity: 'hr.bang_kpi_ke_toan',
          entityId: row!.id,
          before: cl,
          after: row,
          ctx,
        },
        tx,
      );
      await guiThongBao(tx, {
        den: [nv.uuid],
        nguoiGui: actor.id,
        loai: 'kpi',
        tieuDe: `KPI kế toán tháng ${thangVn(input.ky)} đã chốt`,
        noiDung: 'Vào mục KPI kế toán để xem.',
        link: `/accounting-kpi?ky=${input.ky}`,
      });
    }
    return { ky: input.ky, da_chot: chon.map((n) => n.uuid) };
  }

  async reopen(tx: DbOrTx, actor: UserActor, nvId: string, ky: string, ctx: RequestContext) {
    await khoaNguoi(tx, [nvId]);
    const { soNguoi, u } = await this.nguoi(tx, actor);
    const nv = nguoiDuocXem(u, soNguoi, nvId);
    const cl = (await this.dong(tx, ky)).get(nv.uuid);
    if (!u.la_admin) throw khongCoQuyen('Chỉ Admin mở lại bảng đã chốt.');
    kiem_mo_chot(u, { da_chot: cl ? 'da_chot' : null, phieu_chi: [] });
    await tx
      .update(bangKpiKeToan)
      .set({ deletedAt: new Date(), updatedBy: actor.id, updatedAt: new Date() })
      .where(eq(bangKpiKeToan.id, cl!.id));
    await this.audit.record(
      {
        actor,
        action: 'kpi_ke_toan.mo_chot',
        entity: 'hr.bang_kpi_ke_toan',
        entityId: cl!.id,
        before: cl,
        ctx,
      },
      tx,
    );
    return this.xem(tx, u, soNguoi, nv, ky);
  }

  async settings(actor: UserActor) {
    chiNhanVien(actor);
    return this.cauHinh(this.db);
  }

  async saveSettings(
    actor: UserActor,
    input: z.infer<typeof AccountingSettingsBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cau_hinh_luong');
      const cu = await caiDatChu(tx, 'KPIKT_CauHinh');
      await ghiCaiDat(tx, 'KPIKT_CauHinh', jsonTuCauHinh(input, cu), actor.id);
      await this.audit.record(
        {
          actor,
          action: 'cau_hinh_luong.kpi_ke_toan',
          entity: 'sys.cai_dat',
          entityId: null,
          before: cauHinhTuJson(cu),
          after: input,
          ctx,
        },
        tx,
      );
      return input;
    });
  }

  async bonusLevels(actor: UserActor, tx: DbOrTx = this.db) {
    const { soNguoi, u } = await this.nguoi(tx, actor);
    const cfg = await this.cauHinh(tx);
    const lich_su = await this.mucRieng(tx);
    const ky = ngay_viet_nam().slice(0, 7);
    const ds = await this.nhanSu(tx, u, soNguoi);
    return {
      sua: u.cai_dat,
      mac_dinh: cfg.muc,
      data: ds.map((n) => ({
        nhan_vien: tomTatNguoi(n),
        sua: duoc_dat_muc_thuong(u, n.id),
        ...muc_thuong_chuan(lich_su, { id: n.id, vai_tro: n.vai_tro }, ky, cfg),
        lich_su: lich_su
          .filter((x) => x.nguoi === n.id)
          .sort((a, b) => b.tu.localeCompare(a.tu))
          .map((x) => ({ tu: x.tu, muc: x.muc })),
      })),
    };
  }

  async saveBonusLevel(
    actor: UserActor,
    input: z.infer<typeof BonusLevelBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      await khoaGhi(tx, 'cau_hinh_luong');
      await khoaNguoi(tx, [input.nhan_vien_id]);
      const { soNguoi, u } = await this.nguoi(tx, actor);
      const nv = soNguoi.theoUuid.get(input.nhan_vien_id);
      if (!nv) throw invalid('Không tìm thấy nhân viên.');
      if (!duoc_dat_muc_thuong(u, nv.id)) {
        throw khongCoQuyen('Bạn không tự đặt được mức thưởng của chính mình.');
      }
      const all = docMucThuong(await caiDatChu(tx, 'KPIKT_MucThuong'));
      const da_chot = await tx
        .select({ ky: bangKpiKeToan.ky })
        .from(bangKpiKeToan)
        .where(and(eq(bangKpiKeToan.nhanVienId, nv.uuid), isNull(bangKpiKeToan.deletedAt)));
      const moi = doi_muc_thuong(u, {
        nguoi: nv.id,
        tu: input.tu,
        muc: input.muc === null ? '' : input.muc,
        lich_su: dsMucThuong(all),
        thang_da_chot: da_chot.map((r) => r.ky),
      });
      // Giữ người ghi, lúc ghi của các dòng cũ.
      const cu = all[nv.id] ?? [];
      const dongMoi = moi.map(
        (x) =>
          cu.find((c) => c.tu === x.tu && x.tu !== input.tu) ?? {
            tu: x.tu,
            muc: x.muc,
            boi: actor.code,
            luc: new Date().toISOString(),
          },
      );
      await ghiCaiDat(
        tx,
        'KPIKT_MucThuong',
        JSON.stringify({ ...all, [nv.id]: dongMoi }),
        actor.id,
      );
      await this.audit.record(
        {
          actor,
          action: 'cau_hinh_luong.muc_thuong',
          entity: 'sys.users',
          entityId: nv.uuid,
          before: cu,
          after: dongMoi,
          ctx,
        },
        tx,
      );
      return this.bonusLevels(actor, tx);
    });
  }
}
