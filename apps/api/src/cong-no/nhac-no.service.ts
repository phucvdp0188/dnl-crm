/**
 * Nhắc nợ (`Finance.js` A2: `fin_overdue_`, `fin_nnDaily_`, `fin_nnSend_`, `fin_nnLog_`, `fin_nnList_`).
 * Q14(b): kênh email + thông báo trong app cho NV phụ trách, mặc định tắt, gồm đơn hàng quá hạn,
 * gửi tay cần `CN_THU`. Gửi tay trả link/nội dung mẫu cho nhân viên tự gửi; chỉ job tự động xếp thư vào
 * `sys.tin_di`. Nhật ký `nhac_no` chỉ thêm; riêng `ket_qua` được hàng đợi cập nhật.
 */
import {
  chon_moc_nhac,
  doc_cau_hinh_nhac_no,
  EMAIL_DU_TRU,
  khoan_qua_han,
  ngay_viet_nam,
  type CauHinhNhacNo,
  type KhoanQuaHan,
} from '@dnl/domain';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { Actor, UserActor } from '../auth/actor.js';
import {
  KH_COLS,
  khachTrongPhamVi,
  notFound,
  outOfScope,
  so,
  iso,
  invalid,
} from '../common/chung.js';
import { nextCode } from '../common/code-sequence.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { guiThongBao } from '../common/thong-bao.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { khachHang, nhacNo } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { sanitize } from '../serialize/sanitize.js';
import { khoaGhi } from '../common/chung.js';
import { canMangTatCa, CAI_DAT_NHAC_NO, docCauHinhNhacNo, ghiCaiDat } from './cau-hinh-cn.js';
import type { EmailSender } from './email-sender.js';
import { dung_thu } from '../tich-hop/email/mau-thu.js';
import { docCauHinhGui } from '../tich-hop/gui-khach/cau-hinh.js';
import { guiChoKhach } from '../tich-hop/gui-khach/thong-bao-khach.js';
import { CHUA_GUI } from '../tich-hop/hang-doi/doi-tuong.js';
import { conLaiDeXep, khoaHanMuc } from '../tich-hop/hang-doi/han-muc.js';
import { khoaNganSach } from '../tich-hop/zns/so-zns.js';
import { daXep, xepTin } from '../tich-hop/hang-doi/xep-tin.js';
import { docKhoanNo } from './so-cai.js';

const ngay = z.iso.date();

export const QueueQuery = z.object({
  nv: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});

export const DunningLogBody = z.strictObject({
  loai: z.enum(['goi_dien', 'zalo', 'gap_truc_tiep', 'khac']),
  ghi_chu: z.string().trim().min(1, 'Ghi nội dung trao đổi với khách').max(1000),
  /** Ngày khách hẹn trả (từ hôm nay trở đi); mỗi ngày hẹn khác nhau đã qua mà còn nợ là một lần lỡ hẹn. */
  hen_tra: ngay.optional(),
});

export const DunningConfigBody = z.strictObject({
  bat: z.boolean(),
  moc: z.array(z.number().int().min(1).max(365)).min(1).max(10),
  han_don: z.number().int().min(1).max(365),
  kem_qr: z.boolean(),
  toi_da_thang: z.number().int().min(1).max(31),
});

const KENH_THEO_LOAI = {
  goi_dien: 'dien_thoai',
  zalo: 'zalo',
  gap_truc_tiep: 'truc_tiep',
  khac: 'khac',
} as const;

type NhacNoRow = typeof nhacNo.$inferSelect;

const dmy = (n: string) => n.split('-').reverse().join('/');
const dong = (n: number) => `${n.toLocaleString('vi-VN')} đ`;

export function noiDungNhacNo(p: {
  cong_ty: string;
  ten_khach: string | null;
  khoan: readonly KhoanQuaHan[];
}): { tieu_de: string; noi_dung: string; tong_no: number } {
  const tong = p.khoan.reduce((a, k) => a + k.con_lai, 0);
  const dongKhoan = p.khoan.slice(0, 20).map((k) => {
    const ten =
      k.loai === 'don_hang' ? `Đơn hàng ${k.ma}` : `${k.ten_dv ?? 'Phí'} kỳ ${k.ky ?? ''}`;
    return `- ${ten.trim()}: ${dong(k.con_lai)} (hạn ${dmy(k.han)}, trễ ${k.so_ngay_tre} ngày)`;
  });
  const them = p.khoan.length > 20 ? `\n… và ${p.khoan.length - 20} khoản khác.` : '';
  return {
    tieu_de: `Nhắc thanh toán công nợ – ${p.cong_ty}`,
    tong_no: tong,
    noi_dung:
      `Kính gửi ${p.ten_khach ?? 'Quý khách'},\n\n${p.cong_ty} xin nhắc Quý khách các khoản đã quá hạn thanh toán:\n` +
      `${dongKhoan.join('\n')}${them}\n\nTổng cần thanh toán: ${dong(tong)}.\n` +
      'Nếu đã thanh toán, xin bỏ qua thư này. Xin cảm ơn.',
  };
}

@Injectable()
export class NhacNoService {
  constructor(
    @Inject(DB) readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
  ) {}

  private async khach(tx: DbOrTx, actor: UserActor, id: string, ghi: boolean) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const [kh] = await tx
      .select({
        id: khachHang.id,
        code: khachHang.code,
        ten: khachHang.tenDn,
        email: khachHang.email,
        nv: khachHang.nvPhuTrach,
      })
      .from(khachHang)
      .where(and(eq(khachHang.id, id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw ghi ? outOfScope('Bạn không có quyền với khách hàng này.') : notFound();
    return kh;
  }

  view(actor: Actor, r: NhacNoRow) {
    return sanitize(actor, 'nhac_no', {
      id: r.id,
      code: r.code,
      khach_hang_id: r.khachHangId,
      luc: iso(r.luc),
      loai: r.loai,
      loai_goc: r.loaiGoc,
      moc: r.moc,
      so_tien: so(r.soTien),
      kenh: r.kenh,
      nguoi_thuc_hien: r.nguoiThucHien,
      ket_qua: r.ketQua,
      ghi_chu: r.ghiChu,
      hen_tra: r.henTra,
    });
  }

  /** `fin_nnList_`: khách trong phạm vi có khoản quá hạn, sắp theo trễ lớn nhất rồi tổng nợ. */
  async queue(actor: UserActor, q: z.infer<typeof QueueQuery>) {
    chiNhanVien(actor);
    canMangTatCa(actor);
    const homNay = ngay_viet_nam();
    const cauHinh = await docCauHinhNhacNo(this.db);
    const cond = this.scope.customerCondition(actor, KH_COLS);
    const no = await docKhoanNo(this.db, cond);
    const khoan = khoan_qua_han({ ...no, hom_nay: homNay, cau_hinh: cauHinh });
    const theoKhach = new Map<string, KhoanQuaHan[]>();
    for (const k of khoan)
      theoKhach.set(k.khach_hang_id, [...(theoKhach.get(k.khach_hang_id) ?? []), k]);
    const ids = [...theoKhach.keys()];
    const khs = ids.length
      ? await this.db
          .select({
            id: khachHang.id,
            code: khachHang.code,
            ten: khachHang.tenDn,
            email: khachHang.email,
            sdt: khachHang.sdt,
            nv: khachHang.nvPhuTrach,
            trang_thai: khachHang.trangThai,
          })
          .from(khachHang)
          .where(and(inArray(khachHang.id, ids), isNull(khachHang.deletedAt)))
      : [];
    const rows = khs
      .filter((k) => !q.nv || k.nv === q.nv)
      .map((k) => {
        const ds = theoKhach.get(k.id)!;
        return {
          khach_hang_id: k.id,
          ma_khach_hang: k.code,
          ten_khach_hang: k.ten,
          email: k.email,
          sdt: k.sdt,
          nv_phu_trach: k.nv,
          trang_thai_khach: k.trang_thai,
          tong_no: ds.reduce((a, x) => a + x.con_lai, 0),
          so_khoan: ds.length,
          tre_nhat: Math.max(...ds.map((x) => x.so_ngay_tre)),
          han_som_nhat: ds.reduce((a, x) => (a && a <= x.han ? a : x.han), ''),
        };
      })
      .sort(
        (a, b) =>
          b.tre_nhat - a.tre_nhat ||
          b.tong_no - a.tong_no ||
          a.ma_khach_hang!.localeCompare(b.ma_khach_hang!),
      )
      .slice(0, q.limit);
    return { rows };
  }

  async history(actor: UserActor, khachId: string) {
    await this.khach(this.db, actor, khachId, false);
    const rows = await this.db
      .select()
      .from(nhacNo)
      .where(and(eq(nhacNo.khachHangId, khachId), isNull(nhacNo.deletedAt)))
      .orderBy(
        sql`${nhacNo.luc} desc nulls last`,
        sql`length(${nhacNo.code}) desc`,
        sql`${nhacNo.code} desc`,
      )
      .limit(200);
    return { rows: rows.map((r) => this.view(actor, r)) };
  }

  /** Khoản quá hạn của một khách (CN + đơn hàng). */
  private async khoanCuaKhach(tx: DbOrTx, khachId: string, cauHinh: CauHinhNhacNo) {
    const no = await docKhoanNo(tx, sql`crm.khach_hang.id = ${khachId}`);
    return khoan_qua_han({
      ...no,
      hom_nay: ngay_viet_nam(),
      cau_hinh: cauHinh,
      khach_hang_id: khachId,
    });
  }

  /**
   * `fin_nnSend_`: nhắc tay. Không gửi: ghi nhật ký và trả nội dung mẫu cho nhân viên tự gửi
   * (email, Zalo). Khách không có email vẫn ghi, kênh `khac`, để gọi điện hoặc nhắn Zalo.
   */
  async guiTay(tx: DbOrTx, actor: UserActor, khachId: string, ctx: RequestContext) {
    const kh = await this.khach(tx, actor, khachId, true);
    const cauHinh = await docCauHinhNhacNo(tx);
    const khoan = await this.khoanCuaKhach(tx, kh.id, cauHinh);
    if (!khoan.length) {
      throw invalid('Khách không có khoản quá hạn để nhắc.');
    }
    const nd = noiDungNhacNo({
      cong_ty: await caiDatChu(tx, 'TenCongTy'),
      ten_khach: kh.ten,
      khoan,
    });
    const coEmail = !!kh.email;
    const [row] = await tx
      .insert(nhacNo)
      .values({
        code: await nextCode(tx, 'fin.nhac_no'),
        khachHangId: kh.id,
        luc: new Date(),
        loai: 'gui_tay',
        moc: Math.max(...khoan.map((k) => k.so_ngay_tre)),
        soTien: String(nd.tong_no),
        kenh: coEmail ? 'email' : 'khac',
        nguoiThucHien: actor.id,
        ketQua: coEmail ? 'Soạn thư nhắc nợ' : 'Khách chưa có email, nhắc bằng kênh khác',
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'nhac_no.gui_tay',
        entity: 'fin.nhac_no',
        entityId: row!.id,
        after: { khach_hang_id: kh.id, so_khoan: khoan.length, tong_no: nd.tong_no },
        ctx,
      },
      tx,
    );
    return {
      nhac_no: this.view(actor, row!),
      email: kh.email,
      co_email: coEmail,
      tieu_de: nd.tieu_de,
      noi_dung_mau: nd.noi_dung,
      tong_no: nd.tong_no,
      khoan,
    };
  }

  /** `fin_nnLog_`: ghi gọi điện, Zalo, gặp trực tiếp, hẹn trả. Chỉ thêm. */
  async ghiNhatKy(
    tx: DbOrTx,
    actor: UserActor,
    khachId: string,
    input: z.infer<typeof DunningLogBody>,
    ctx: RequestContext,
  ) {
    const kh = await this.khach(tx, actor, khachId, true);
    const homNay = ngay_viet_nam();
    if (input.hen_tra && input.hen_tra < homNay) {
      throw invalid('Ngày hẹn trả không được trước hôm nay.');
    }
    const khoan = await this.khoanCuaKhach(tx, kh.id, await docCauHinhNhacNo(tx));
    const [row] = await tx
      .insert(nhacNo)
      .values({
        code: await nextCode(tx, 'fin.nhac_no'),
        khachHangId: kh.id,
        luc: new Date(),
        loai: input.loai,
        moc: khoan.length ? Math.max(...khoan.map((k) => k.so_ngay_tre)) : 0,
        soTien: String(khoan.reduce((a, k) => a + k.con_lai, 0)),
        kenh: KENH_THEO_LOAI[input.loai],
        nguoiThucHien: actor.id,
        ketQua: input.hen_tra ? 'Hẹn trả' : 'Ghi nhận',
        ghiChu: input.ghi_chu,
        henTra: input.hen_tra ?? null,
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'nhac_no.ghi_nhat_ky',
        entity: 'fin.nhac_no',
        entityId: row!.id,
        after: { khach_hang_id: kh.id, loai: input.loai, hen_tra: input.hen_tra ?? null },
        ctx,
      },
      tx,
    );
    return this.view(actor, row!);
  }

  async cauHinh(actor: UserActor) {
    chiNhanVien(actor);
    return this.cauHinhView(await docCauHinhNhacNo(this.db));
  }

  private cauHinhView(c: CauHinhNhacNo) {
    return {
      bat: c.bat,
      moc: [...c.moc],
      han_don: c.han_don,
      kem_qr: c.kem_qr,
      toi_da_thang: c.toi_da_thang,
    };
  }

  async luuCauHinh(
    actor: UserActor,
    input: z.infer<typeof DunningConfigBody>,
    ctx: RequestContext,
  ) {
    chiNhanVien(actor);
    const moc = [...new Set(input.moc)].sort((a, b) => a - b);
    return this.db.transaction(async (tx) => {
      const cu = await ghiCaiDat(
        tx,
        CAI_DAT_NHAC_NO,
        JSON.stringify({
          bat: input.bat,
          moc,
          hanDon: input.han_don,
          kemQR: input.kem_qr,
          toiDaThang: input.toi_da_thang,
        }),
        actor.id,
      );
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.nhac_no',
          entity: 'sys.cai_dat',
          before: cu ? this.cauHinhView(doc_cau_hinh_nhac_no(cu)) : null,
          after: { ...input, moc },
          ctx,
        },
        tx,
      );
      return this.cauHinhView(doc_cau_hinh_nhac_no(await caiDatChu(tx, CAI_DAT_NHAC_NO)));
    });
  }
}

/* ===================== Bước job `nhac_no` (`fin_nnDaily_`) ===================== */

export interface KetQuaNhacNoTuDong {
  bat: boolean;
  /** Số thư đã xếp vào hàng đợi (`sys.tin_di`). */
  da_xep: number;
  /** Khách không xếp được (địa chỉ sai, hàng rào). */
  loi: number;
}

/** Thư nhắc nợ chưa gửi được sau 48 giờ thì bỏ: số nợ trong thư đã cũ, lần chạy sau xét lại. */
const HAN_GUI_MS = 48 * 3600_000;

/**
 * Chọn khách cần nhắc hôm nay, ghi nhật ký và **xếp tin trong cùng transaction** (ADR-010 mục 1.1): chạy lại
 * hay hai tiến trình cùng lúc không xếp trùng, tiến trình chết giữa chừng không mất tin.
 *
 * Không xếp được (hết hạn mức sau khi chừa dự trữ, hàng rào, địa chỉ sai) thì không ghi gì, mốc còn nguyên cho
 * lần chạy sau (như `fin_nnDaily_`). Thư đã xếp mà rốt cuộc chắc chắn chưa đi thì `TinDiWorker` ghi
 * `Chưa gửi (…)` và dòng đó không tính là đã nhắc.
 */
export async function nhacNoTuDong(
  db: Db,
  audit: AuditService,
  actor: Actor,
  email: EmailSender | null,
  homNay: string,
  /** Zalo bật và OA đã kết nối (Q19). */
  zalo = false,
): Promise<KetQuaNhacNoTuDong> {
  // Không có cổng gửi: không ghi gì, để mốc còn nguyên cho khi gửi được.
  if (!email) return { bat: (await docCauHinhNhacNo(db)).bat, da_xep: 0, loi: 0 };
  return db.transaction(async (tx) => {
    await khoaGhi(tx, 'jobs.daily.nhac_no');
    const cauHinh = await docCauHinhNhacNo(tx);
    if (!cauHinh.bat) return { bat: false, da_xep: 0, loi: 0 };
    const no = await docKhoanNo(tx, null);
    const khoan = khoan_qua_han({ ...no, hom_nay: homNay, cau_hinh: cauHinh });
    const ids = [...new Set(khoan.map((k) => k.khach_hang_id))];
    if (!ids.length) return { bat: true, da_xep: 0, loi: 0 };
    const khs = await tx
      .select({
        id: khachHang.id,
        ten: khachHang.tenDn,
        email: khachHang.email,
        trang_thai: khachHang.trangThai,
        nv: khachHang.nvPhuTrach,
        tn: khachHang.truongNhom,
      })
      .from(khachHang)
      .where(and(inArray(khachHang.id, ids), isNull(khachHang.deletedAt)));
    const daGui = await tx
      .select({ khach: nhacNo.khachHangId, moc: nhacNo.moc, luc: nhacNo.luc })
      .from(nhacNo)
      .where(
        and(
          inArray(nhacNo.khachHangId, ids),
          eq(nhacNo.loai, 'tu_dong'),
          isNull(nhacNo.deletedAt),
          // Thư chắc chắn chưa đi không tính mốc và không tính vào số lần trong tháng.
          sql`coalesce(${nhacNo.ketQua}, '') not like ${`${CHUA_GUI}%`}`,
        ),
      );
    await khoaHanMuc(tx);
    // Có thể phát ZNS: khóa ngân sách sau khóa hạn mức và trước khi xếp tin nào.
    if (zalo) await khoaNganSach(tx);
    let conLai = await conLaiDeXep(tx, email.gioiHanNgay);
    const quyetDinh = chon_moc_nhac({
      khach: khs.map((k) => ({ id: k.id, email: k.email, trang_thai: k.trang_thai })),
      khoan,
      da_gui: daGui.map((d) => ({
        khach_hang_id: d.khach,
        tu_dong: true,
        moc: d.moc,
        ngay: ngay_viet_nam(d.luc ?? new Date()),
      })),
      hom_nay: homNay,
      cau_hinh: cauHinh,
      quota_email: conLai,
    });
    const congTy = await caiDatChu(tx, 'TenCongTy');
    // Q19: chỉ khi bật cài đặt mới đi theo bảng kênh (Zalo, người liên hệ); mặc định email hồ sơ như cũ.
    const quaZalo = zalo && (await docCauHinhGui(tx)).nhac_no_qua_zalo;
    let daXepSo = 0;
    let boQua = 0;
    // `chon_moc_nhac` chỉ so hạn mức một lần: trừ dần theo số địa chỉ của từng khách, chừa dự trữ. Khách không
    // còn chỗ thì không ghi gì, lần chạy sau xét lại.
    for (const qd of quyetDinh.gui) {
      const k = khs.find((x) => x.id === qd.khach_hang_id)!;
      const kiem = email.kiemNguoiNhan(k.email!);
      if (!kiem.ok) {
        boQua++;
        if (kiem.loi === 'dia_chi_sai') {
          await guiThongBao(tx, {
            den: [k.nv, k.tn],
            nguoiGui: null,
            loai: 'cn',
            tieuDe: `Chưa gửi được nhắc nợ: ${k.ten ?? ''}`,
            noiDung: 'Địa chỉ email của khách không hợp lệ. Sửa địa chỉ để hệ thống gửi lại.',
            link: `customers/${k.id}`,
            khoaTrung: `nhac-no-dia-chi:${k.id}:${qd.moc}`,
          });
        }
        continue;
      }
      if (conLai !== null && conLai - kiem.so < EMAIL_DU_TRU) continue;
      const khoaTrung = `nhac-no:${k.id}:${qd.moc}:${homNay}`;
      if (await daXep(tx, khoaTrung)) continue;
      const nd = noiDungNhacNo({
        cong_ty: congTy,
        ten_khach: k.ten,
        khoan: khoan.filter((x) => x.khach_hang_id === k.id),
      });
      const id = randomUUID();
      let kenh: 'email' | 'zalo' = 'email';
      let soEmail = kiem.so;
      if (quaZalo) {
        const r = await guiChoKhach(tx, {
          khachId: k.id,
          loai: 'thanhToan',
          noiDung: nd.noi_dung,
          tieuDeThu: nd.tieu_de,
          zalo: true,
          email,
          doiTuong: 'fin.nhac_no',
          doiTuongId: id,
        });
        // Không kênh nào gửi được thì không ghi, mốc còn nguyên.
        if (!r.nhom_id) {
          boQua++;
          continue;
        }
        if (r.tin_zalo || r.zns) kenh = 'zalo';
        soEmail = r.email;
      }
      const [row] = await tx
        .insert(nhacNo)
        .values({
          id,
          code: await nextCode(tx, 'fin.nhac_no'),
          khachHangId: k.id,
          luc: new Date(),
          loai: 'tu_dong',
          moc: qd.moc,
          soTien: String(qd.tong_no),
          kenh,
          nguoiThucHien: null,
          ketQua: 'Đang gửi',
        })
        .returning();
      if (!quaZalo) {
        await xepTin(tx, {
          loai: 'nhac_no',
          den: k.email!,
          soNguoiNhan: kiem.so,
          noiDung: {
            tieu_de: nd.tieu_de,
            ...dung_thu({ ten_cong_ty: congTy, noi_dung: nd.noi_dung }),
          },
          khoaTrung,
          khachHangId: k.id,
          doiTuong: 'fin.nhac_no',
          doiTuongId: row!.id,
          hetHanLuc: new Date(Date.now() + HAN_GUI_MS),
        });
      }
      if (conLai !== null) conLai -= soEmail;
      daXepSo++;
      await audit.record(
        {
          actor,
          action: 'nhac_no.tu_dong',
          entity: 'fin.nhac_no',
          entityId: row!.id,
          after: { khach_hang_id: k.id, moc: qd.moc, tong_no: qd.tong_no, so_khoan: qd.so_khoan },
        },
        tx,
      );
      // Thông báo trong app cho người phụ trách (Q14 b); khóa trùng theo khách + mốc + ngày.
      await guiThongBao(tx, {
        den: [k.nv, k.tn],
        nguoiGui: null,
        loai: 'cn',
        tieuDe: `Đã nhắc nợ tự động: ${k.ten ?? ''}`,
        noiDung: `${dong(qd.tong_no)} · trễ ${qd.so_ngay_tre} ngày (mốc ${qd.moc})`,
        link: `customers/${k.id}`,
        khoaTrung,
      });
    }
    return { bat: true, da_xep: daXepSo, loi: boQua };
  });
}
