/**
 * Khách rủi ro nợ phí (`Finance.js:rr_scan_`, `rr_sync_`, `rr_act_`, `rr_daily_`, `rr_notice_`,
 * `rr_result_`, `rr_propose_`, `rr_decide_`, `rr_restore_`). Q16(a): giữ 3 mức, tự gửi thông báo, tự
 * tạo việc, duyệt tạm ngừng bằng `CN_DUYET`; mặc định tắt (`RuiRoNo_CauHinh.bat`). Q18(a): lỡ hẹn đếm như cũ.
 * Hồ sơ là ảnh chụp toàn bộ nợ của khách nên cần tài khoản không giới hạn mảng.
 */
import {
  BUOC_CHO_KHOI_PHUC,
  dong_bo_rui_ro,
  ENUM_NGHIEP_VU,
  ket_qua_rui_ro,
  KET_QUA_RUI_RO,
  ngay_viet_nam,
  quet_rui_ro,
  truong_nhom_phu_trach,
  viec_cua_muc,
  cong_ngay,
  type CauHinhRuiRo,
  type HoSoRuiRo,
  type TrangThaiRuiRo,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { Actor, UserActor } from '../auth/actor.js';
import {
  khachTrongPhamVi,
  khoaGhi,
  notFound,
  outOfScope,
  so,
  iso,
  invalid,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { caiDatChu, chiNhanVien, ngayLe } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { guiThongBao } from '../common/thong-bao.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khachHang, nhacNo, ruiRoNo, ruiRoNoNhatKy, users } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import {
  canMangTatCa,
  CAI_DAT_RUI_RO,
  docCauHinhRuiRo,
  ghiCaiDat,
  nguoiCoQuyen,
} from './cau-hinh-cn.js';
import { nhanDaGui, type ChoGui, type EmailSender } from './email-sender.js';
import { noiDungNhacNo } from './nhac-no.service.js';
import {
  ghiNhatKyRR,
  hoSoDangMo,
  huyGiaHanDaThuDu,
  huyViecRuiRo,
  taoViecRuiRo,
  type RuiRoRow,
} from './rui-ro-ho-so.js';
import { docHenTra, docKhoanNo } from './so-cai.js';
import { doc_cau_hinh_rui_ro } from '@dnl/domain';

const E = ENUM_NGHIEP_VU;
const ngay = z.iso.date();

export const RiskListQuery = z.object({
  muc: z.coerce.number().int().min(1).max(3).optional(),
  nv: z.uuid().optional(),
  trang_thai: z.enum(E.TT_RR.ma as [string, ...string[]]).optional(),
  /** `true`: cả hồ sơ đã giải quyết. */
  ca_cu: z.enum(['true', 'false']).optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});
export const RiskOpenBody = z.strictObject({ khach_hang_id: z.uuid() });
export const RiskNoticeBody = z.strictObject({ lan: z.union([z.literal(1), z.literal(2)]) });
export const RiskResultBody = z.strictObject({
  ket_qua: z.enum(KET_QUA_RUI_RO),
  ghi_chu: z.string().trim().min(1, 'Ghi nội dung trao đổi với khách').max(1000),
  hen_tra: ngay.optional(),
  kenh: z.enum(['dien_thoai', 'zalo', 'truc_tiep', 'email', 'khac']).default('truc_tiep'),
});
export const RiskProposeBody = z.strictObject({
  ly_do: z.string().trim().min(1, 'Ghi lý do đề xuất tạm ngừng').max(1000),
});
export const RiskDecideBody = z
  .strictObject({
    duyet: z.boolean(),
    ly_do: z.string().trim().max(1000).optional(),
    /** Ngày bắt đầu tạm ngừng (mặc định hôm nay). */
    ngay: ngay.optional(),
  })
  .refine((b) => b.duyet || !!b.ly_do, { message: 'Ghi lý do chưa tạm ngừng / hướng xử lý tiếp.' });
export const RiskRestoreBody = z.strictObject({ ghi_chu: z.string().trim().max(1000).optional() });
export const RiskConfigBody = z.strictObject({
  bat: z.boolean(),
  m1: z.number().int().min(1).max(120),
  m2: z.number().int().min(1).max(120),
  m3: z.number().int().min(1).max(120),
  nguong: z.number().int().min(0).max(999_999_999_999),
  han1: z.number().int().min(1).max(60),
  han2: z.number().int().min(1).max(60),
  han3: z.number().int().min(1).max(60),
  han_tb2: z.number().int().min(1).max(60),
  gui_tb: z.boolean(),
  tao_viec: z.boolean(),
  lo_hen: z.number().int().min(1).max(20),
  nguong_gd: z.number().int().min(0).max(999_999_999_999),
  ngay_gd: z.number().int().min(1).max(3650),
  toi_da_lan: z.number().int().min(1).max(20),
});

const dmy = (n: string | null) => (n ? n.split('-').reverse().join('/') : '');
const dong = (n: number) => `${n.toLocaleString('vi-VN')} đ`;
const tt = (s: string): TrangThaiRuiRo => s as TrangThaiRuiRo;

interface KhachRR {
  id: string;
  code: string;
  ten: string | null;
  email: string | null;
  nv: string | null;
  tn: string | null;
  trang_thai: string | null;
  tam_ngung_no: string | null;
  version: number;
}

async function docKhach(tx: DbOrTx, id: string): Promise<KhachRR> {
  const [k] = await tx
    .select({
      id: khachHang.id,
      code: khachHang.code,
      ten: khachHang.tenDn,
      email: khachHang.email,
      nv: khachHang.nvPhuTrach,
      tn: khachHang.truongNhom,
      trang_thai: khachHang.trangThai,
      tam_ngung_no: khachHang.tamNgungNo,
      version: khachHang.version,
    })
    .from(khachHang)
    .where(eq(khachHang.id, id));
  if (!k) throw notFound();
  return k;
}

/** `rr_lead_`: trưởng nhóm của khách → quản lý trực tiếp của NV phụ trách → NV phụ trách. */
async function truongNhomCua(tx: DbOrTx, k: KhachRR): Promise<string | null> {
  const ids = [k.nv].filter((x): x is string => !!x);
  const cay = ids.length
    ? await tx
        .select({ id: users.id, quan_ly_id: users.quanLyTrucTiep })
        .from(users)
        .where(inArray(users.id, ids))
    : [];
  return truong_nhom_phu_trach({ id: k.id, truong_nhom_id: k.tn, nv_phu_trach_id: k.nv }, '', cay);
}

/** `rr_scan_` cho một khách (`khachId`) hoặc mọi khách (null). */
export async function quetRuiRoDb(
  tx: DbOrTx,
  cauHinh: CauHinhRuiRo,
  homNay: string,
  khachId: string | null,
): Promise<Map<string, HoSoRuiRo>> {
  const no = await docKhoanNo(tx, khachId ? sql`crm.khach_hang.id = ${khachId}` : null, false);
  return quet_rui_ro({
    cong_no: no.cong_no,
    hen_tra: await docHenTra(tx, khachId),
    hom_nay: homNay,
    cau_hinh: cauHinh,
  });
}

async function baoGiamDoc(
  tx: DbOrTx,
  actor: Actor,
  tieuDe: string,
  noiDung: string,
  khoa?: string,
) {
  await guiThongBao(tx, {
    den: await nguoiCoQuyen(tx, 'CN_DUYET'),
    nguoiGui: actor.kind === 'user' ? actor.id : null,
    loai: 'cn',
    tieuDe,
    noiDung,
    link: 'debt-risk',
    ...(khoa ? { khoaTrung: khoa } : {}),
  });
}

/**
 * `rr_sync_`: tính lại hồ sơ đang mở của khách theo nợ hiện tại (đóng, chờ khôi phục, hạ mức).
 * Chạy trong transaction của phía gọi; thao tác ghi tiền (thu, giảm trừ) và job dùng chung.
 */
export async function dongBoRuiRo(
  tx: DbOrTx,
  audit: AuditService,
  actor: Actor,
  khachId: string,
  cauHinh: CauHinhRuiRo,
  homNay: string,
  ctx?: RequestContext,
): Promise<'dong' | 'cho_khoi_phuc' | 'ha_muc' | 'tra_mot_phan' | null> {
  const cs = await hoSoDangMo(tx, khachId, true);
  if (!cs) return null;
  const k = await docKhach(tx, khachId);
  const s = (await quetRuiRoDb(tx, cauHinh, homNay, khachId)).get(khachId);
  const nguoi = actor.kind === 'user' ? actor.id : null;
  const kq = dong_bo_rui_ro({
    ho_so: {
      trang_thai: tt(cs.trangThai),
      muc: cs.muc,
      tong_no: so(cs.tongNo) ?? 0,
      buoc_tiep: cs.buocTiep,
    },
    tinh_trang: s,
  });
  const traTxt = (tra: number) =>
    tra > 0 ? `Khách đã thanh toán / giảm nợ ${dong(tra)}` : 'Khách đã thanh toán';
  const soLieu = { soThang: s?.so_thang ?? 0, tongNo: String(s?.tong_no ?? 0) };
  let ra: Awaited<ReturnType<typeof dongBoRuiRo>> = null;

  // Hết diện rủi ro: đóng việc nhắc nợ, hủy đề nghị đã thu đủ, kể cả khi hồ sơ đang chờ khôi phục.
  let them = '';
  if (!s?.muc) {
    const nv = await huyViecRuiRo(tx, khachId, 1, 'khách đã thanh toán');
    const ng = await huyGiaHanDaThuDu(tx, khachId, nguoi);
    them = `${nv ? ` · đóng ${nv} việc nhắc nợ` : ''}${ng ? ` · hủy ${ng} đề nghị gia hạn` : ''}`;
  }

  switch (kq.kieu) {
    case 'dong': {
      await ghiNhatKyRR(
        tx,
        cs,
        nguoi,
        `${s ? `${traTxt(kq.tra)} – nợ quá hạn còn dưới mốc theo dõi, tự đóng` : `${traTxt(kq.tra)} – hết nợ quá hạn, tự đóng`}${them}`,
        { trangThai: 'da_giai_quyet', ngayDong: new Date(), ...soLieu },
      );
      if (kq.rut_de_xuat) {
        await baoGiamDoc(
          tx,
          actor,
          `Rút đề xuất tạm ngừng: ${k.ten ?? ''}`,
          'Khách đã thanh toán nợ quá hạn – hồ sơ tự đóng',
        );
      }
      ra = 'dong';
      break;
    }
    case 'cho_khoi_phuc': {
      await ghiNhatKyRR(
        tx,
        cs,
        nguoi,
        `${traTxt(kq.tra)} – hết nợ quá hạn, chờ Giám đốc khôi phục dịch vụ${them}`,
        { buocTiep: BUOC_CHO_KHOI_PHUC, hanBuoc: homNay, ...soLieu },
      );
      await baoGiamDoc(
        tx,
        actor,
        `Khách đã trả đủ – khôi phục dịch vụ: ${k.ten ?? ''}`,
        'Vào Công nợ → Khách rủi ro nợ, bấm Khôi phục',
      );
      ra = 'cho_khoi_phuc';
      break;
    }
    case 'ha_muc': {
      const lead = (await truongNhomCua(tx, k)) ?? null;
      const han = await hanBuocTheoMuc(tx, kq.muc, homNay, cauHinh);
      if (kq.muc < 2)
        await huyViecRuiRo(tx, khachId, 2, `khách đã trả 1 phần, hạ về mức ${kq.muc}`);
      await ghiNhatKyRR(
        tx,
        cs,
        nguoi,
        `${traTxt(kq.tra)} – hạ từ mức ${cs.muc} xuống mức ${kq.muc} (còn nợ quá hạn ${dong(s!.tong_no)}, ${s!.so_thang} tháng)`,
        {
          muc: kq.muc,
          trangThai: 'dang_xu_ly',
          buocTiep:
            kq.muc === 1
              ? 'Theo dõi khách trả phần nợ còn lại (đã trả 1 phần)'
              : 'Gặp khách thống nhất lịch trả phần nợ còn lại (gia hạn có duyệt) hoặc ghi Không đạt',
          hanBuoc: han,
          nguoiXuLy: kq.muc === 1 ? k.nv : lead,
          ...soLieu,
        },
      );
      if (kq.rut_de_xuat) {
        await baoGiamDoc(
          tx,
          actor,
          `Rút đề xuất tạm ngừng: ${k.ten ?? ''}`,
          `Khách đã trả 1 phần – hạ về mức ${kq.muc}`,
        );
      }
      ra = 'ha_muc';
      break;
    }
    case 'tra_mot_phan': {
      await huyGiaHanDaThuDu(tx, khachId, nguoi);
      await ghiNhatKyRR(
        tx,
        cs,
        nguoi,
        `${traTxt(kq.tra)} – còn nợ quá hạn ${dong(s!.tong_no)} (${s!.so_thang} tháng), giữ mức ${cs.muc}`,
        soLieu,
      );
      ra = 'tra_mot_phan';
      break;
    }
    case 'khong_doi': {
      if (s && (cs.soThang !== s.so_thang || so(cs.tongNo) !== s.tong_no)) {
        await tx
          .update(ruiRoNo)
          .set({ ...soLieu, version: cs.version + 1, updatedAt: new Date() })
          .where(eq(ruiRoNo.id, cs.id));
      }
      break;
    }
  }
  if (ra) {
    await audit.record(
      {
        actor,
        action: `rui_ro.dong_bo_${ra}`,
        entity: 'fin.rui_ro_no',
        entityId: cs.id,
        before: { trang_thai: cs.trangThai, muc: cs.muc },
        after: { ket_qua: ra },
        ...(ctx ? { ctx } : {}),
      },
      tx,
    );
  }
  return ra;
}

async function hanBuocTheoMuc(tx: DbOrTx, muc: 1 | 2 | 3, homNay: string, c: CauHinhRuiRo) {
  const r = viec_cua_muc({
    muc,
    hom_nay: homNay,
    ngay_le: await ngayLe(tx),
    cau_hinh: c,
    nv_phu_trach_id: null,
    truong_nhom_id: null,
  });
  return r.ho_so.han_buoc;
}

/** Gọi sau thao tác ghi tiền (`rr_touchFlush_`): chỉ khi cấu hình rủi ro bật. */
export async function dongBoSauGhiTien(
  tx: DbOrTx,
  audit: AuditService,
  actor: Actor,
  khachId: string,
  ctx?: RequestContext,
): Promise<void> {
  const cauHinh = await docCauHinhRuiRo(tx);
  if (!cauHinh.bat) return;
  await khoaGhi(tx, `rui_ro.${khachId}`);
  await dongBoRuiRo(tx, audit, actor, khachId, cauHinh, ngay_viet_nam(), ctx);
}

interface ThuRuiRoCho {
  nhacNoId: string;
  cho: ChoGui;
  tieuDe: string;
  noiDung: string;
}

interface GuiThongBaoNo {
  /** null = không có cổng hoặc máy chủ email không dùng được. */
  email: EmailSender | null;
  /** Lý do ghi vào nhật ký hồ sơ khi `email` null. */
  lyDo: string;
  /** Thư đã giữ chỗ, gửi sau commit. */
  thu: ThuRuiRoCho[];
  /** Thông báo nợ đến hạn gửi nhưng không gửi được. */
  chuaGui: number;
}

const LY_DO_KHONG_GUI: Record<string, string> = {
  het_han_muc: 'hết hạn mức email trong ngày',
  dia_chi_sai: 'địa chỉ email không hợp lệ',
  bo_qua: 'địa chỉ ngoài danh sách được gửi',
  redis_loi: 'lỗi đếm hạn mức email',
};

/**
 * `rr_act_`: việc của mức. Trả phần cập nhật hồ sơ, ghi chú log, thư chờ gửi (gửi sau khi commit).
 */
async function lamViecCuaMuc(
  tx: DbOrTx,
  audit: AuditService,
  actor: Actor,
  p: {
    k: KhachRR;
    muc: 1 | 2 | 3;
    cauHinh: CauHinhRuiRo;
    homNay: string;
    /** null = thao tác tay: không gửi thư, không ghi nhật ký thông báo. */
    gui: GuiThongBaoNo | null;
  },
) {
  const lead = await truongNhomCua(tx, p.k);
  const v = viec_cua_muc({
    muc: p.muc,
    hom_nay: p.homNay,
    ngay_le: await ngayLe(tx),
    cau_hinh: p.cauHinh,
    nv_phu_trach_id: p.k.nv,
    truong_nhom_id: lead,
  });
  const ghi: string[] = [];
  /** Ghi vào nhật ký hồ sơ và báo NV phụ trách gửi tay; không ghi `nhac_no` (không tính là đã gửi). */
  const chuaGui = async (lan: 1 | 2, lyDo: string) => {
    ghi.push(`chưa gửi thông báo nợ lần ${lan} (${lyDo})`);
    if (!p.gui) return;
    p.gui.chuaGui++;
    await guiThongBao(tx, {
      den: [p.k.nv, lead],
      nguoiGui: null,
      loai: 'cn',
      tieuDe: `Cần gửi tay thông báo nợ lần ${lan}: ${p.k.ten ?? ''}`,
      noiDung: `Hệ thống chưa gửi được (${lyDo}).`,
      link: 'debt-risk',
      khoaTrung: `rr-chua-gui:${p.k.id}:${lan}:${p.homNay}`,
    });
  };
  if (v.thong_bao_khach && !p.gui) {
    ghi.push(`chưa gửi thông báo nợ lần ${v.thong_bao_khach} (chưa có cổng gửi email)`);
  } else if (v.thong_bao_khach && p.gui) {
    const lan = v.thong_bao_khach;
    const no = await docKhoanNo(tx, sql`crm.khach_hang.id = ${p.k.id}`, false);
    const khoan = (await import('@dnl/domain')).khoan_qua_han({
      cong_no: no.cong_no,
      hom_nay: p.homNay,
    });
    if (p.k.email && khoan.length) {
      // Không chừa dự trữ: rủi ro nợ chạy sau nhắc nợ và hệ cũ (`rr_act_`) cũng không chừa.
      const giu = p.gui.email ? await p.gui.email.giuCho(p.k.email) : null;
      if (!giu?.ok) {
        await chuaGui(lan, giu ? (LY_DO_KHONG_GUI[giu.loi] ?? giu.loi) : p.gui.lyDo);
      } else {
        const nd = noiDungNhacNo({
          cong_ty: await caiDatChu(tx, 'TenCongTy'),
          ten_khach: p.k.ten,
          khoan,
        });
        const [row] = await tx
          .insert(nhacNo)
          .values({
            code: await nextCode(tx, 'fin.nhac_no'),
            khachHangId: p.k.id,
            luc: new Date(),
            loai: lan === 1 ? 'thong_bao_no_1' : 'thong_bao_no_2',
            moc: Math.max(...khoan.map((x) => x.so_ngay_tre)),
            soTien: String(nd.tong_no),
            kenh: 'email',
            nguoiThucHien: null,
            ketQua: 'Đang gửi',
          })
          .returning();
        p.gui.thu.push({
          nhacNoId: row!.id,
          cho: giu,
          tieuDe:
            lan === 1
              ? nd.tieu_de
              : `${nd.tieu_de} (lần 2, hạn ${dmy(cong_ngay(p.homNay, p.cauHinh.han_tb2))})`,
          noiDung: nd.noi_dung,
        });
        ghi.push(`gửi thông báo nợ lần ${lan}`);
      }
    }
  }
  if (v.tao_viec) {
    const code = await taoViecRuiRo(tx, {
      khachId: p.k.id,
      tieuDe: v.tao_viec.tieu_de,
      nguoiThucHien: v.tao_viec.nguoi_thuc_hien_id ?? p.k.nv,
      phoiHop: v.tao_viec.phoi_hop_id,
      han: v.tao_viec.han,
      ghiChu: v.tao_viec.ghi_chu,
    });
    ghi.push(`tạo việc ${code}`);
  }
  if (v.bao_giam_doc) {
    await baoGiamDoc(
      tx,
      actor,
      `Đề xuất tạm ngừng dịch vụ: ${p.k.ten ?? ''}`,
      `Khách nợ phí mức 3 – cần quyết định trước ${dmy(v.ho_so.han_buoc)}`,
    );
    ghi.push('trình giám đốc duyệt tạm ngừng');
  }
  void audit;
  return {
    note: ghi.join(' · '),
    patch: {
      ...(v.ho_so.trang_thai ? { trangThai: v.ho_so.trang_thai } : {}),
      buocTiep: v.ho_so.buoc_tiep,
      hanBuoc: v.ho_so.han_buoc,
      nguoiXuLy: v.ho_so.nguoi_xu_ly_id,
    },
  };
}

@Injectable()
export class RuiRoService {
  constructor(
    @Inject(DB) readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private phamVi(actor: UserActor) {
    return and(
      isNull(ruiRoNo.deletedAt),
      this.scope.khachCondition(actor, sql`fin.rui_ro_no.khach_hang_id`),
    )!;
  }

  private async find(actor: UserActor, id: string, tx: DbOrTx = this.db, lock = false) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const q = tx
      .select()
      .from(ruiRoNo)
      .where(and(eq(ruiRoNo.id, id), this.phamVi(actor)));
    const [row] = await (lock ? q.for('update') : q);
    if (!row) throw notFound('Không tìm thấy hồ sơ hoặc bạn không có quyền.');
    return row;
  }

  private async view(actor: UserActor, tx: DbOrTx, r: RuiRoRow, nhatKy = false) {
    const k = await docKhach(tx, r.khachHangId);
    const nk = nhatKy
      ? await tx
          .select()
          .from(ruiRoNoNhatKy)
          .where(eq(ruiRoNoNhatKy.ruiRoNoId, r.id))
          .orderBy(sql`${ruiRoNoNhatKy.stt} desc`)
      : [];
    return sanitize(actor, 'rui_ro_no', {
      id: r.id,
      code: r.code,
      version: r.version,
      khach_hang_id: r.khachHangId,
      ma_khach_hang: k.code,
      ten_khach_hang: k.ten,
      nv_phu_trach: k.nv,
      trang_thai_khach: k.trang_thai,
      muc: r.muc,
      ngay_vao: iso(r.ngayVao),
      ngay_len_muc: iso(r.ngayLenMuc),
      so_thang: r.soThang,
      tong_no: so(r.tongNo),
      buoc_tiep: r.buocTiep,
      han_buoc: r.hanBuoc,
      nguoi_xu_ly: r.nguoiXuLy,
      trang_thai: r.trangThai,
      ngay_dong: iso(r.ngayDong),
      ...(nhatKy
        ? {
            nhat_ky: nk.map((n) => ({
              stt: n.stt,
              luc: iso(n.luc),
              nguoi: n.nguoi,
              noi_dung: n.noiDung,
            })),
          }
        : {}),
    });
  }

  async list(actor: UserActor, q: z.infer<typeof RiskListQuery>) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const loc = and(
      this.phamVi(actor),
      q.ca_cu === 'true' ? undefined : sql`${ruiRoNo.trangThai} <> 'da_giai_quyet'`,
      q.muc ? eq(ruiRoNo.muc, q.muc) : undefined,
      q.trang_thai ? eq(ruiRoNo.trangThai, q.trang_thai) : undefined,
      q.nv
        ? sql`${ruiRoNo.khachHangId} in (select id from crm.khach_hang where nv_phu_trach = ${q.nv})`
        : undefined,
    );
    const rows = await this.db
      .select()
      .from(ruiRoNo)
      .where(loc)
      .orderBy(
        sql`(${ruiRoNo.trangThai} = 'da_giai_quyet')`,
        sql`${ruiRoNo.muc} desc`,
        sql`${ruiRoNo.soThang} desc nulls last`,
        sql`${ruiRoNo.tongNo} desc nulls last`,
      )
      .limit(q.limit);
    const nhom = await this.db
      .select({ muc: ruiRoNo.muc, trang_thai: ruiRoNo.trangThai, so: sql<number>`count(*)::int` })
      .from(ruiRoNo)
      .where(loc)
      .groupBy(ruiRoNo.muc, ruiRoNo.trangThai);
    const dem = { muc_1: 0, muc_2: 0, muc_3: 0, tam_ngung: 0 };
    for (const n of nhom) {
      if (n.trang_thai === 'da_tam_ngung') dem.tam_ngung += n.so;
      else if (n.trang_thai !== 'da_giai_quyet') dem[`muc_${n.muc}` as 'muc_1'] += n.so;
    }
    return { rows: await Promise.all(rows.map((r) => this.view(actor, this.db, r))), dem };
  }

  async get(actor: UserActor, id: string) {
    const r = await this.find(actor, id);
    const cauHinh = await docCauHinhRuiRo(this.db);
    const s = (await quetRuiRoDb(this.db, cauHinh, ngay_viet_nam(), r.khachHangId)).get(
      r.khachHangId,
    );
    return {
      ...(await this.view(actor, this.db, r, true)),
      tinh_trang_hien_tai: s
        ? {
            muc: s.muc,
            tong_no: s.tong_no,
            so_thang: s.so_thang,
            so_khoan: s.so_khoan,
            lo_hen: s.lo_hen,
            no_som_nhat: s.no_som_nhat,
          }
        : null,
    };
  }

  /** `rr_need_`: mở hồ sơ cho khách đang trong diện rủi ro mà chưa có hồ sơ. */
  async mo(tx: DbOrTx, actor: UserActor, khachId: string, ctx: RequestContext) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const [ok] = await tx
      .select({ id: khachHang.id })
      .from(khachHang)
      .where(and(eq(khachHang.id, khachId), khachTrongPhamVi(this.scope, actor)));
    if (!ok) throw outOfScope('Bạn không có quyền với khách hàng này.');
    await khoaGhi(tx, `rui_ro.${khachId}`);
    const co = await hoSoDangMo(tx, khachId);
    if (co) return this.view(actor, tx, co, true);
    const cauHinh = await docCauHinhRuiRo(tx);
    const s = (await quetRuiRoDb(tx, cauHinh, ngay_viet_nam(), khachId)).get(khachId);
    if (!s || !s.muc) {
      throw new ProblemError(
        409,
        'khong_trong_dien_rui_ro',
        'Khách không nằm trong danh sách rủi ro nợ phí.',
      );
    }
    const [row] = await tx
      .insert(ruiRoNo)
      .values({
        code: await nextCode(tx, 'fin.rui_ro_no'),
        khachHangId: khachId,
        muc: s.muc,
        ngayVao: new Date(),
        ngayLenMuc: new Date(),
        soThang: s.so_thang,
        tongNo: String(s.tong_no),
        trangThai: 'dang_xu_ly',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    const moi = await ghiNhatKyRR(
      tx,
      row!,
      actor.id,
      `Mở hồ sơ mức ${s.muc} (nợ ${s.so_thang} tháng, ${dong(s.tong_no)})`,
    );
    await this.audit.record(
      {
        actor,
        action: 'rui_ro.mo',
        entity: 'fin.rui_ro_no',
        entityId: row!.id,
        after: { khach_hang_id: khachId, muc: s.muc },
        ctx,
      },
      tx,
    );
    return this.view(actor, tx, moi, true);
  }

  /** `rr_notice_`: soạn thông báo nợ lần 1/2, ghi nhật ký; nhân viên tự gửi (không qua EmailSender). */
  async thongBao(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    input: z.infer<typeof RiskNoticeBody>,
    ctx: RequestContext,
  ) {
    const cs = await this.find(actor, id, tx, true);
    if (cs.trangThai === 'da_giai_quyet') {
      throw new ProblemError(409, 'ho_so_da_dong', 'Hồ sơ đã giải quyết.');
    }
    const k = await docKhach(tx, cs.khachHangId);
    const no = await docKhoanNo(tx, sql`crm.khach_hang.id = ${k.id}`, false);
    const { khoan_qua_han } = await import('@dnl/domain');
    const khoan = khoan_qua_han({ cong_no: no.cong_no, hom_nay: ngay_viet_nam() });
    if (!khoan.length) throw invalid('Khách không còn khoản phí quá hạn.');
    const cauHinh = await docCauHinhRuiRo(tx);
    const nd = noiDungNhacNo({
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
      ten_khach: k.ten,
      khoan,
    });
    const homNay = ngay_viet_nam();
    const noiDung =
      input.lan === 2
        ? `${nd.noi_dung}\n\nĐề nghị thanh toán trước ngày ${dmy(cong_ngay(homNay, cauHinh.han_tb2))}.`
        : nd.noi_dung;
    const [nn] = await tx
      .insert(nhacNo)
      .values({
        code: await nextCode(tx, 'fin.nhac_no'),
        khachHangId: k.id,
        luc: new Date(),
        loai: input.lan === 1 ? 'thong_bao_no_1' : 'thong_bao_no_2',
        moc: Math.max(...khoan.map((x) => x.so_ngay_tre)),
        soTien: String(nd.tong_no),
        kenh: k.email ? 'email' : 'khac',
        nguoiThucHien: actor.id,
        ketQua: k.email ? 'Soạn thư' : 'Khách chưa có email',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    const moi = await ghiNhatKyRR(tx, cs, actor.id, `Soạn thông báo nợ lần ${input.lan}`);
    await this.audit.record(
      {
        actor,
        action: 'rui_ro.thong_bao',
        entity: 'fin.rui_ro_no',
        entityId: id,
        after: { lan: input.lan, nhac_no_id: nn!.id },
        ctx,
      },
      tx,
    );
    return {
      ho_so: await this.view(actor, tx, moi, true),
      email: k.email,
      co_email: !!k.email,
      tieu_de: nd.tieu_de,
      noi_dung_mau: noiDung,
    };
  }

  /** `rr_result_`. */
  async ketQua(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof RiskResultBody>,
    ctx: RequestContext,
  ) {
    const cs = await this.find(actor, id, tx, true);
    if (cs.version !== version) throw versionConflict();
    if (cs.trangThai === 'da_giai_quyet') {
      throw new ProblemError(409, 'ho_so_da_dong', 'Hồ sơ đã giải quyết.');
    }
    const homNay = ngay_viet_nam();
    if (input.hen_tra && input.hen_tra < homNay)
      throw invalid('Ngày hẹn trả không được trước hôm nay.');
    const qd = ket_qua_rui_ro({
      ket_qua: input.ket_qua,
      ghi_chu: input.ghi_chu,
      hen_tra: input.hen_tra ?? null,
      muc: cs.muc,
      trang_thai: tt(cs.trangThai),
    });
    const NHAN: Record<string, string> = {
      hen_tra: 'Hẹn trả',
      cam_ket_tra: 'Cam kết trả',
      khong_dat: 'Không đạt',
      ghi_chu: 'Ghi chú',
    };
    await tx.insert(nhacNo).values({
      code: await nextCode(tx, 'fin.nhac_no'),
      khachHangId: cs.khachHangId,
      luc: new Date(),
      loai: 'rui_ro_ket_qua',
      moc: 0,
      soTien: cs.tongNo,
      kenh: input.kenh,
      nguoiThucHien: actor.id,
      ketQua: NHAN[input.ket_qua],
      ghiChu: qd.ghi_chu,
      henTra: qd.hen_tra,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    let cur = await ghiNhatKyRR(
      tx,
      cs,
      actor.id,
      `${NHAN[input.ket_qua]}: ${qd.ghi_chu}${qd.hen_tra ? ` · hẹn ${dmy(qd.hen_tra)}` : ''}`,
      qd.buoc_tiep ? { buocTiep: qd.buoc_tiep, hanBuoc: qd.han_buoc } : {},
    );
    if (qd.len_muc_3)
      cur = await this.lenMuc3(tx, actor, cur, 'Lên mức 3 sau khi gặp khách không đạt');
    await this.audit.record(
      {
        actor,
        action: 'rui_ro.ket_qua',
        entity: 'fin.rui_ro_no',
        entityId: id,
        before: { muc: cs.muc, trang_thai: cs.trangThai },
        after: { ket_qua: input.ket_qua, muc: cur.muc, trang_thai: cur.trangThai },
        ctx,
      },
      tx,
    );
    return this.view(actor, tx, cur, true);
  }

  /** Lên mức 3: chờ Giám đốc duyệt tạm ngừng (`rr_act_` mức 3). */
  private async lenMuc3(tx: DbOrTx, actor: UserActor, cs: RuiRoRow, lyDo: string) {
    const cauHinh = await docCauHinhRuiRo(tx);
    const k = await docKhach(tx, cs.khachHangId);
    const a = await lamViecCuaMuc(tx, this.audit, actor, {
      k,
      muc: 3,
      cauHinh,
      homNay: ngay_viet_nam(),
      gui: null,
    });
    return ghiNhatKyRR(tx, cs, actor.id, `${lyDo}: ${a.note}`, {
      ...a.patch,
      muc: 3,
      ngayLenMuc: new Date(),
    });
  }

  /** `rr_propose_`: trình tạm ngừng sớm (quyền `CN_LAP`, như trưởng nhóm trở lên). */
  async deXuatTamNgung(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof RiskProposeBody>,
    ctx: RequestContext,
  ) {
    const cs = await this.find(actor, id, tx, true);
    if (cs.version !== version) throw versionConflict();
    if (cs.trangThai !== 'dang_xu_ly') {
      throw new ProblemError(
        409,
        'ho_so_khong_de_xuat',
        `Hồ sơ đang ở trạng thái: ${cs.trangThai}`,
      );
    }
    const moi = await this.lenMuc3(tx, actor, cs, `Đề xuất tạm ngừng: ${input.ly_do}`);
    await this.audit.record(
      {
        actor,
        action: 'rui_ro.de_xuat_tam_ngung',
        entity: 'fin.rui_ro_no',
        entityId: id,
        before: { trang_thai: cs.trangThai, muc: cs.muc },
        after: { trang_thai: moi.trangThai, ly_do: input.ly_do },
        ctx,
      },
      tx,
    );
    return this.view(actor, tx, moi, true);
  }

  /** `rr_decide_`: Giám đốc (quyền `CN_DUYET`) duyệt hoặc chưa duyệt tạm ngừng. */
  async quyetDinhTamNgung(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof RiskDecideBody>,
    ctx: RequestContext,
  ) {
    const cs = await this.find(actor, id, tx, true);
    if (cs.version !== version) throw versionConflict();
    if (cs.trangThai !== 'cho_gd_duyet_tam_ngung') {
      throw new ProblemError(409, 'ho_so_chua_trinh', 'Hồ sơ chưa trình tạm ngừng.');
    }
    const homNay = ngay_viet_nam();
    const k = await docKhach(tx, cs.khachHangId);
    const lead = await truongNhomCua(tx, k);
    const lyDo = (input.ly_do ?? '').trim();
    if (!input.duyet) {
      const moi = await ghiNhatKyRR(tx, cs, actor.id, `Giám đốc chưa duyệt tạm ngừng: ${lyDo}`, {
        trangThai: 'dang_xu_ly',
        buocTiep: `Theo dõi theo chỉ đạo: ${lyDo.slice(0, 120)}`,
        hanBuoc: cong_ngay(homNay, 30),
        nguoiXuLy: lead,
      });
      await this.audit.record(
        {
          actor,
          action: 'rui_ro.khong_duyet_tam_ngung',
          entity: 'fin.rui_ro_no',
          entityId: id,
          before: { trang_thai: cs.trangThai },
          after: { trang_thai: 'dang_xu_ly', ly_do: lyDo },
          ctx,
        },
        tx,
      );
      return { ho_so: await this.view(actor, tx, moi, true) };
    }
    const ngayTn = input.ngay ?? homNay;
    // Khóa dòng khách rồi đặt trạng thái: lập phí đọc `tam_ngung_no` ở kỳ sau.
    const [khMoi] = await tx
      .update(khachHang)
      .set({
        trangThai: 'tam_dung',
        tamNgungNo: ngayTn,
        version: k.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(khachHang.id, k.id))
      .returning({ id: khachHang.id });
    await this.audit.record(
      {
        actor,
        action: 'khach_hang.tam_ngung_no',
        entity: 'crm.khach_hang',
        entityId: k.id,
        before: { trang_thai: k.trang_thai, tam_ngung_no: k.tam_ngung_no },
        after: { trang_thai: 'tam_dung', tam_ngung_no: ngayTn },
        ctx,
      },
      tx,
    );
    const moi = await ghiNhatKyRR(
      tx,
      cs,
      actor.id,
      `Duyệt tạm ngừng dịch vụ từ ${dmy(ngayTn)}${lyDo ? ` · ${lyDo}` : ''}`,
      {
        trangThai: 'da_tam_ngung',
        buocTiep: 'Chờ khách thanh toán để khôi phục',
        hanBuoc: null,
        nguoiXuLy: k.nv,
      },
    );
    await tx.insert(nhacNo).values({
      code: await nextCode(tx, 'fin.nhac_no'),
      khachHangId: k.id,
      luc: new Date(),
      loai: 'thong_bao_tam_ngung',
      moc: 0,
      soTien: cs.tongNo,
      kenh: 'noi_bo',
      nguoiThucHien: actor.id,
      ketQua: `Tạm ngừng từ ${dmy(ngayTn)}`,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
    await guiThongBao(tx, {
      den: [k.nv, lead],
      nguoiGui: actor.id,
      loai: 'cn',
      tieuDe: `Tạm ngừng dịch vụ: ${k.ten ?? ''}`,
      noiDung: `Từ ${dmy(ngayTn)} – không lập phí kỳ mới cho đến khi khách trả nợ`,
      link: `customers/${k.id}`,
    });
    await this.audit.record(
      {
        actor,
        action: 'rui_ro.duyet_tam_ngung',
        entity: 'fin.rui_ro_no',
        entityId: id,
        before: { trang_thai: cs.trangThai },
        after: { trang_thai: 'da_tam_ngung', ngay: ngayTn },
        ctx,
      },
      tx,
    );
    void khMoi;
    return { ho_so: await this.view(actor, tx, moi, true) };
  }

  /** `rr_restore_`: khôi phục dịch vụ sau tạm ngừng, đóng hồ sơ. */
  async khoiPhuc(
    tx: DbOrTx,
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof RiskRestoreBody>,
    ctx: RequestContext,
  ) {
    const cs = await this.find(actor, id, tx, true);
    if (cs.version !== version) throw versionConflict();
    if (cs.trangThai !== 'da_tam_ngung') {
      throw new ProblemError(409, 'ho_so_chua_tam_ngung', 'Hồ sơ không ở trạng thái đã tạm ngừng.');
    }
    const k = await docKhach(tx, cs.khachHangId);
    await tx
      .update(khachHang)
      .set({
        trangThai: 'dang_hop_tac',
        tamNgungNo: null,
        version: k.version + 1,
        updatedAt: new Date(),
        updatedBy: actor.id,
      })
      .where(eq(khachHang.id, k.id));
    const moi = await ghiNhatKyRR(
      tx,
      cs,
      actor.id,
      `Khôi phục dịch vụ${input.ghi_chu ? `: ${input.ghi_chu}` : ''}`,
      { trangThai: 'da_giai_quyet', ngayDong: new Date() },
    );
    await this.audit.record(
      {
        actor,
        action: 'rui_ro.khoi_phuc',
        entity: 'fin.rui_ro_no',
        entityId: id,
        before: { trang_thai: cs.trangThai, khach_trang_thai: k.trang_thai },
        after: { trang_thai: 'da_giai_quyet', khach_trang_thai: 'dang_hop_tac' },
        ctx,
      },
      tx,
    );
    return this.view(actor, tx, moi, true);
  }

  async cauHinh(actor: UserActor) {
    chiNhanVien(actor);
    return cauHinhView(await docCauHinhRuiRo(this.db));
  }

  async luuCauHinh(actor: UserActor, input: z.infer<typeof RiskConfigBody>, ctx: RequestContext) {
    chiNhanVien(actor);
    if (!(input.m1 < input.m2 && input.m2 < input.m3)) {
      throw invalid('Mốc tháng phải tăng dần: mức 1 < mức 2 < mức 3.');
    }
    return this.db.transaction(async (tx) => {
      const cu = await ghiCaiDat(
        tx,
        CAI_DAT_RUI_RO,
        JSON.stringify({
          bat: input.bat,
          m1: input.m1,
          m2: input.m2,
          m3: input.m3,
          nguong: input.nguong,
          han1: input.han1,
          han2: input.han2,
          han3: input.han3,
          hanTB2: input.han_tb2,
          guiTB: input.gui_tb,
          taoViec: input.tao_viec,
          loHen: input.lo_hen,
          nguongGD: input.nguong_gd,
          ngayGD: input.ngay_gd,
          toiDaLan: input.toi_da_lan,
        }),
        actor.id,
      );
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.rui_ro',
          entity: 'sys.cai_dat',
          before: cu ? cauHinhView(doc_cau_hinh_rui_ro(cu)) : null,
          after: input,
          ctx,
        },
        tx,
      );
      return cauHinhView(await docCauHinhRuiRo(tx));
    });
  }
}

function cauHinhView(c: CauHinhRuiRo) {
  return { ...c };
}

/* ===================== Bước job `rui_ro_no` (`rr_daily_`) ===================== */

export interface KetQuaRuiRoTuDong {
  bat: boolean;
  /** Hồ sơ mới mở. */
  moi: number;
  len_muc: number;
  /** Hồ sơ đóng hoặc hạ mức do khách đã trả. */
  dong_bo: number;
  da_gui: number;
  loi: number;
}

/**
 * Quét hằng ngày: đồng bộ hồ sơ đang mở, mở hồ sơ cho khách mức > 0 chưa có, lên mức hồ sơ
 * `dang_xu_ly`. Thư thông báo ghi nhật ký trước, gửi sau khi commit (như nhắc nợ): không gửi trùng.
 */
export async function ruiRoTuDong(
  db: Db,
  audit: AuditService,
  actor: Actor,
  email: EmailSender | null,
  homNay: string,
): Promise<KetQuaRuiRoTuDong> {
  const kq: KetQuaRuiRoTuDong = { bat: false, moi: 0, len_muc: 0, dong_bo: 0, da_gui: 0, loi: 0 };
  let gui: GuiThongBaoNo | null = null;
  if (email && (await docCauHinhRuiRo(db)).bat) {
    // Kiểm trước transaction: máy chủ email hỏng thì hồ sơ, việc vẫn chạy, chỉ không ghi là đã thông báo.
    const san = await email.sanSang();
    if (!san.ok) {
      process.stderr.write(`Rủi ro nợ: máy chủ email không dùng được (${san.loi}), không gửi\n`);
    }
    gui = { email: san.ok ? email : null, lyDo: 'máy chủ email lỗi', thu: [], chuaGui: 0 };
  }
  await db.transaction(async (tx) => {
    await khoaGhi(tx, 'jobs.daily.rui_ro_no');
    const cauHinh = await docCauHinhRuiRo(tx);
    if (!cauHinh.bat) return;
    kq.bat = true;
    const dienRuiRo = await quetRuiRoDb(tx, cauHinh, homNay, null);

    const dangMo = await tx
      .select({ khach: ruiRoNo.khachHangId })
      .from(ruiRoNo)
      .where(and(sql`${ruiRoNo.trangThai} <> 'da_giai_quyet'`, isNull(ruiRoNo.deletedAt)))
      .orderBy(ruiRoNo.khachHangId);
    // Giữ mọi khóa hồ sơ trước khi cấp mã: `nextCode` khóa dòng bộ đếm đến hết transaction, nên người đang
    // giữ một hồ sơ và chờ cùng bộ đếm sẽ deadlock với job.
    const canKhoa = new Set(dangMo.map((d) => d.khach));
    for (const [khachId, s] of dienRuiRo) if (s.muc) canKhoa.add(khachId);
    for (const khachId of [...canKhoa].sort()) {
      await khoaGhi(tx, `rui_ro.${khachId}`);
      await hoSoDangMo(tx, khachId, true);
    }
    // Quét lại sau khi giữ khóa: khoản vừa thu trong lúc chờ không còn tính.
    const quet = await quetRuiRoDb(tx, cauHinh, homNay, null);

    for (const d of dangMo) {
      const r = await dongBoRuiRo(tx, audit, actor, d.khach, cauHinh, homNay);
      if (r === 'dong' || r === 'ha_muc') kq.dong_bo++;
    }

    for (const [khachId, s] of [...quet.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (!s.muc) continue;
      await khoaGhi(tx, `rui_ro.${khachId}`);
      const k = await docKhach(tx, khachId);
      if (k.trang_thai === 'ngung' || k.trang_thai === 'da_thanh_ly') continue;
      const cs = await hoSoDangMo(tx, khachId, true);
      const muc = s.muc as 1 | 2 | 3;
      if (!cs) {
        const [row] = await tx
          .insert(ruiRoNo)
          .values({
            code: await nextCode(tx, 'fin.rui_ro_no'),
            khachHangId: khachId,
            muc,
            ngayVao: new Date(),
            ngayLenMuc: new Date(),
            soThang: s.so_thang,
            tongNo: String(s.tong_no),
            trangThai: 'dang_xu_ly',
          })
          .returning();
        const a = await lamViecCuaMuc(tx, audit, actor, { k, muc, cauHinh, homNay, gui });
        const moi = await ghiNhatKyRR(
          tx,
          row!,
          null,
          `Vào danh sách mức ${muc} (nợ ${s.so_thang} tháng, ${dong(s.tong_no)})${a.note ? `: ${a.note}` : ''}`,
          a.patch,
        );
        await audit.record(
          {
            actor,
            action: 'rui_ro.tu_dong_mo',
            entity: 'fin.rui_ro_no',
            entityId: moi.id,
            after: { khach_hang_id: khachId, muc },
          },
          tx,
        );
        kq.moi++;
        continue;
      }
      const patch: { soThang: number; tongNo: string } = {
        soThang: s.so_thang,
        tongNo: String(s.tong_no),
      };
      if (cs.trangThai === 'dang_xu_ly' && muc > cs.muc) {
        const a = await lamViecCuaMuc(tx, audit, actor, { k, muc, cauHinh, homNay, gui });
        const moi = await ghiNhatKyRR(
          tx,
          cs,
          null,
          `Lên mức ${muc} (nợ ${s.so_thang} tháng${s.lo_hen ? `, lỡ hẹn ${s.lo_hen} lần` : ''})${a.note ? `: ${a.note}` : ''}`,
          { ...patch, ...a.patch, muc, ngayLenMuc: new Date() },
        );
        await audit.record(
          {
            actor,
            action: 'rui_ro.tu_dong_len_muc',
            entity: 'fin.rui_ro_no',
            entityId: moi.id,
            before: { muc: cs.muc },
            after: { muc },
          },
          tx,
        );
        kq.len_muc++;
      } else if (cs.soThang !== patch.soThang || so(cs.tongNo) !== s.tong_no) {
        await tx
          .update(ruiRoNo)
          .set({ ...patch, version: cs.version + 1, updatedAt: new Date() })
          .where(eq(ruiRoNo.id, cs.id));
      }
    }
  });
  if (!kq.bat) return kq;

  kq.loi += gui?.chuaGui ?? 0;
  for (const t of gui?.thu ?? []) {
    let ket: string;
    try {
      const r = await t.cho.gui({ tieuDe: t.tieuDe, noiDung: t.noiDung });
      ket = r.ok ? nhanDaGui(r) : `Lỗi gửi (${r.loi ?? 'khong_ro'})`;
      if (r.ok) kq.da_gui++;
      else kq.loi++;
    } catch (e) {
      ket = `Lỗi gửi (${e instanceof Error ? e.name : 'Error'})`;
      kq.loi++;
    }
    await db.update(nhacNo).set({ ketQua: ket }).where(eq(nhacNo.id, t.nhacNoId));
  }
  return kq;
}
