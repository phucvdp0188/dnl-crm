/**
 * Thẻ KPI và lương của một dự án pháp lý (`Kpi.js:kpi_project_`, `kpi_projectSave_`, `l3p_projectInfo_`,
 * `l3p_projectPatch_`). Xem theo phạm vi dự án; giá vốn chỉ cho người có `GIA_NHAP`.
 */
import { Inject, Injectable } from '@nestjs/common';
import {
  cau_hinh_3p,
  che_do_ap_dung,
  che_do_thang,
  du_an_3p,
  ho_so_kpi,
  moc_3p,
  ngay_viet_nam,
  nguoi_nhan_ho_so,
  thu_tu_dinh_muc,
  thuong_chot,
  tien_duoc_xem,
  ty_le_huong,
} from '@dnl/domain';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { invalid, ngay } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { duAn } from '../db/schema/index.js';
import { ProjectsService } from '../ops/projects.service.js';
import { ScopeService } from '../scope/scope.service.js';
import { nguoiGoi, type NguoiGoi } from './chung.js';
import { napLuong, type DuLieuLuong } from './du-lieu.js';
import { coPhan, kiemTuSua } from './tu-sua.js';

const nguoiHoacTrong = z.uuid().nullable().optional();
export const ProjectKpiPatch = z.strictObject({
  nhom_hs: z.string().trim().max(100).nullable().optional(),
  ngay_nhan_hs: ngay.nullable().optional(),
  phu_trach_hs: nguoiHoacTrong,
  khong_tinh_kpi: z.boolean().optional(),
  ngay_thu_du: ngay.nullable().optional(),
  /** `-` = dự án không tính P3; trống = tự nhận theo tên. */
  nhom_p3: z.string().trim().max(60).nullable().optional(),
  thanh_vien_ph: nguoiHoacTrong,
  so_loi_hs: z.number().int().min(0).max(50).optional(),
  nguoi_chot: nguoiHoacTrong,
  /** Trống = tự chia theo bước công việc. */
  chia_p3: z
    .array(z.strictObject({ nhan_vien_id: z.uuid(), ty_le: z.number().gt(0).max(100) }))
    .max(20)
    .nullable()
    .optional(),
});

@Injectable()
export class HoSoKpiService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly projects: ProjectsService,
    private readonly audit: AuditService,
    private readonly scope: ScopeService,
  ) {}

  async get(actor: UserActor, id: string, tx: DbOrTx = this.db) {
    chiNhanVien(actor);
    const d = await this.projects.find(actor, id, tx);
    const data = await napLuong(tx, ngay_viet_nam());
    const u = await nguoiGoi(this.scope, tx, actor, data.nguoi);
    const sua =
      actor.roleCode === 'AD' ||
      (!coPhan(data, d.code, actor.code) &&
        (can(actor, 'KPI_CHOT') || (await this.projects.duocSua(tx, actor, d))));
    return {
      du_an_id: d.id,
      version: d.version,
      sua,
      gia_tri: {
        nhom_hs: d.nhomHs,
        ngay_nhan_hs: d.ngayNhanHs,
        phu_trach_hs: d.phuTrachHs,
        khong_tinh_kpi: !!d.khongTinhKpi,
        ngay_thu_du: d.ngayThuDu,
        nhom_p3: d.nhomP3,
        thanh_vien_ph: d.thanhVienPh,
        so_loi_hs: d.soLoiHs ?? 0,
        nguoi_chot: d.nguoiChot,
        chia_p3: d.chiaP3,
      },
      nhom_ho_so: [...new Set(data.don_gia.map((r) => r.nhom_hs))],
      ho_so: this.hoSo(actor, u, data, d.code),
      p3: this.p3(u, data, d.code),
    };
  }

  private hoSo(actor: UserActor, u: NguoiGoi, data: DuLieuLuong, ma: string) {
    const files = ho_so_kpi(data.dl, data.don_gia);
    const f = files.find((x) => x.ma_da === ma);
    if (!f) return null;
    const ten = (x: string) => data.nguoi.theoMa.get(x)?.ho_ten ?? x;
    const ky = f.ngay_nhan.slice(0, 7);
    const thu_tu = thu_tu_dinh_muc(files, f.chu, ky).get(f.ma_da) ?? 0;
    const dinh_muc = che_do_thang(data.dl.che_do, f.chu, ky)?.dinh_muc || 15;
    const nhan = nguoi_nhan_ho_so(f);
    return {
      nhom_hs: f.nhom_hs,
      nhom_tu_dong: f.nhom_tu_dong,
      ngay_nhan: f.ngay_nhan,
      chu: f.chu ? { code: f.chu, ho_ten: ten(f.chu) } : null,
      thu_tu,
      dinh_muc,
      vuot: f.khong_tinh || !thu_tu || thu_tu > dinh_muc,
      khong_tinh: f.khong_tinh,
      tien_cong_doan: f.tien.map((x, i) => tien_duoc_xem(u, nhan.cong_doan[i]!, x)),
      cong_doan: f.cong_doan.slice(0, 3).map((s) => ({
        xong: s.xong,
        ngay: s.ngay,
        nguoi: s.nguoi ? ten(s.nguoi) : '',
        tu_dong: s.tu_dong,
        so_viec: s.n,
      })),
      thu_du: f.thu_du,
      doanh_thu: f.dt,
      doanh_thu_chinh: f.dt_chinh,
      gia_von: can(actor, 'GIA_NHAP') ? f.von : null,
      ma_don: f.ma_don,
      up_sell: f.up_sell.map((x) => ({
        ...x,
        hoa_hong: tien_duoc_xem(u, nhan.up_sell, x.hoa_hong),
      })),
      tran_phan_tram: f.tran,
    };
  }

  private p3(u: NguoiGoi, data: DuLieuLuong, ma: string) {
    const rows = data.cau_hinh;
    const moc = moc_3p(rows);
    const nay = data.dl.hom_nay.slice(0, 7);
    if (nay < moc.thu && nay < moc.chinh) return null;
    const cfg = cau_hinh_3p(rows, nay);
    const chung = {
      ap: nay >= moc.chinh ? ('chinh' as const) : ('thu' as const),
      nhom: cfg.nhom.map((r) => ({ ma: r.ma, ten: r.ten, so_tien: r.so_tien ?? 0 })),
      chot_cach: cfg.chu('CHOT_CACH', 'Theo nhóm'),
      chot_pt: cfg.so('CHOT_PT', 5),
    };
    const f = du_an_3p(data.dl, rows).du_an.find((x) => x.ma_da === ma);
    if (!f) return { ...chung, du_an: null };
    const ky_tra = f.mo ? f.mo.slice(0, 7) : '';
    const ky = ky_tra || nay;
    const gia = cau_hinh_3p(rows, ky).nhom.find((x) => x.ma === f.nhom_p3)?.so_tien ?? 0;
    const sh = ty_le_huong(data.dl, rows, f, ky);
    const tron = (v: number) => Math.round(v * 10) / 10;
    const nguoi = (x: string) => ({
      code: x,
      ho_ten: data.nguoi.theoMa.get(x)?.ho_ten ?? x,
      khong_3p: che_do_ap_dung(data.dl, rows, x, ky) === null,
    });
    const chia = Object.entries(f.chia)
      .map(([x, ty_le]) => ({
        ...nguoi(x),
        ty_le: tron(ty_le),
        huong: tron(sh.huong[x] ?? 0),
        tien: tien_duoc_xem(u, x, Math.round((gia * (sh.huong[x] ?? 0)) / 100)),
        phan_viec: f.phan[x] ?? [],
        chinh: x === f.chinh,
      }))
      .sort((a, b) => Number(b.chinh) - Number(a.chinh) || b.ty_le - a.ty_le);
    const tong = (o: Record<string, number>) => Object.values(o).reduce((a, x) => a + x, 0);
    const con_lai = tong(f.chia) - tong(sh.huong);
    const trang_thai = f.huy
      ? 'Hủy – không tính P3'
      : f.mo
        ? f.mo < `${moc.thu}-01`
          ? 'Đủ 2 điều kiện trước khi áp dụng 3P'
          : `Đủ 2 điều kiện – trả kỳ lương ${ky_tra.slice(5)}/${ky_tra.slice(0, 4)}`
        : f.xong
          ? 'Treo: xong dự án – chờ khách trả đủ'
          : f.thu
            ? 'Treo: khách đã trả – chờ xong dự án'
            : 'Đang thực hiện';
    return {
      ...chung,
      du_an: {
        nhom_p3: f.nhom_p3,
        nhom_tu_dong: f.nhom_tu_dong,
        don_gia: gia,
        chia,
        chia_tay: f.chia_tay,
        cong_ty_giu: con_lai > 0.05 ? Math.round((gia * con_lai) / 100) : 0,
        tu_van_chot: f.chot
          ? {
              ...nguoi(f.chot),
              tien: tien_duoc_xem(u, f.chot, thuong_chot(cau_hinh_3p(rows, ky), f)),
              ghi_tay: f.chot_tay,
              doanh_thu: f.dt,
            }
          : null,
        ngay_xong: f.xong,
        ngay_thu: f.thu,
        ky_tra,
        huy: f.huy,
        ma_don: f.ma_don,
        con_no: f.con_no,
        trang_thai,
      },
    };
  }

  async patch(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof ProjectKpiPatch>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      const d = await this.projects.find(actor, id, tx, true);
      const la = (...ds: string[]) => ds.includes(actor.roleCode);
      const chot = can(actor, 'KPI_CHOT') || la('AD');
      if (!chot && !(await this.projects.duocSua(tx, actor, d))) {
        throw new ProblemError(
          403,
          'forbidden',
          'Chỉ quản lý dự án / người chốt KPI được sửa thông tin KPI của hồ sơ.',
        );
      }
      if (d.version !== version) throw versionConflict();
      const data = await napLuong(tx, ngay_viet_nam());
      const nhanVien = (uid: string, ten: string) => {
        const u = data.nguoi.theoUuid.get(uid);
        if (!u?.dang_lam) throw invalid(`${ten} không hợp lệ.`);
        return u;
      };
      if (input.phu_trach_hs) nhanVien(input.phu_trach_hs, 'Người phụ trách hồ sơ');
      if (input.thanh_vien_ph) nhanVien(input.thanh_vien_ph, 'Thành viên phối hợp');
      if (input.nhom_hs && !data.don_gia.some((r) => r.nhom_hs === input.nhom_hs)) {
        throw invalid('Nhóm hồ sơ không có trong bảng đơn giá.');
      }
      if (
        input.nhom_p3 &&
        input.nhom_p3 !== '-' &&
        !cau_hinh_3p(data.cau_hinh, '').nhom.some((r) => r.ma === input.nhom_p3)
      ) {
        throw invalid('Nhóm khoán P3 không có trong cài đặt lương 3P.');
      }

      let chiaP3: string | null | undefined;
      if (input.chia_p3 !== undefined) {
        const ds = input.chia_p3 ?? [];
        const tong = ds.reduce((a, x) => a + x.ty_le, 0);
        if (ds.length && Math.abs(tong - 100) > 0.5) {
          throw invalid(`Tổng tỷ lệ chia P3 phải bằng 100% (đang là ${tong}%).`);
        }
        chiaP3 = ds.length
          ? ds
              .map((x) => `${nhanVien(x.nhan_vien_id, 'Người được chia P3').id}=${x.ty_le}`)
              .join('; ')
          : null;
      }
      const doiChot = input.nguoi_chot !== undefined && input.nguoi_chot !== d.nguoiChot;
      const doiChia = chiaP3 !== undefined && (chiaP3 ?? '') !== (d.chiaP3 ?? '');
      if ((doiChot || doiChia) && !(chot || la('TN', 'QL'))) {
        throw new ProblemError(
          403,
          'forbidden',
          'Người tư vấn – chốt và tỷ lệ chia P3 do trưởng nhóm / quản lý ghi nhận.',
        );
      }
      if (doiChot && input.nguoi_chot) nhanVien(input.nguoi_chot, 'Người tư vấn – chốt');
      if (input.so_loi_hs !== undefined && input.so_loi_hs !== (d.soLoiHs ?? 0)) {
        const cua_minh = (d.phuTrachHs ?? d.quanLyDa) === actor.id && !la('AD');
        if (!(chot || la('TN')) || cua_minh) {
          throw new ProblemError(
            403,
            'forbidden',
            'Số lần hồ sơ bị trả do lỗi do trưởng nhóm / quản lý ghi nhận.',
          );
        }
      }

      const moi = {
        nhomHs: input.nhom_hs === undefined ? undefined : input.nhom_hs || null,
        ngayNhanHs: input.ngay_nhan_hs,
        phuTrachHs: input.phu_trach_hs,
        khongTinhKpi: input.khong_tinh_kpi,
        ngayThuDu: input.ngay_thu_du,
        nhomP3: input.nhom_p3 === undefined ? undefined : input.nhom_p3 || null,
        thanhVienPh: input.thanh_vien_ph,
        soLoiHs: input.so_loi_hs,
        nguoiChot: input.nguoi_chot,
        chiaP3,
      };
      const doi = Object.entries(moi).some(
        ([k, v]) => v !== undefined && (v ?? null) !== (d[k as keyof typeof d] ?? null),
      );
      if (doi) await kiemTuSua(tx, actor, d.code, data);
      await tx
        .update(duAn)
        .set({ ...moi, version: d.version + 1, updatedBy: actor.id, updatedAt: new Date() })
        .where(eq(duAn.id, d.id));
      if (doi) await kiemTuSua(tx, actor, d.code);
      await this.audit.record(
        {
          actor,
          action: 'du_an.kpi',
          entity: 'ops.du_an',
          entityId: d.id,
          before: Object.fromEntries(
            Object.keys(moi)
              .filter((k) => moi[k as keyof typeof moi] !== undefined)
              .map((k) => [k, d[k as keyof typeof d]]),
          ),
          after: moi,
          ctx,
        },
        tx,
      );
      return this.get(actor, d.id, tx);
    });
  }
}
