/**
 * Mã QR chuyển khoản (VietQR) và đề nghị thanh toán (`Qr.js:vqr_make_`, `Docs.js:1429`, `Finance.js:147,339`).
 * Chỉ đọc: chọn các khoản còn nợ của **một** khách, tính số tiền, dựng QR đúng số tiền và nội dung chuyển khoản.
 * Tài khoản nhận tiền lấy từ cài đặt `NganHang_BIN`, `SoTK`, `ChuTaiKhoan` (đổi bằng `PUT /v1/settings/payment-account`).
 */
import {
  gom_quy_de_nghi_tt,
  noi_dung_ck_ascii,
  noi_dung_ck_mac_dinh,
  tim_ngan_hang,
  vietqr_payload,
  LoiNghiepVu,
  NGAN_HANG_VIETQR,
  type KyQuy,
  type TrangThaiCongNo,
} from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { khachTrongPhamVi, notFound } from '../common/chung.js';
import { caiDatChu, chiNhanVien } from '../common/du-lieu.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { congNo, khachHang } from '../db/schema/index.js';
import { ScopeService } from '../scope/scope.service.js';
import { ghiCaiDat } from './cau-hinh-cn.js';
import { taoPdfDeNghiThanhToan } from './de-nghi-thanh-toan-pdf.js';
import { ReceivablesService } from './receivables.service.js';
import { veQrSvg } from './qr-ve.js';
import { docCongTyPdf } from '../common/pdf/kieu-pdf.js';

export const PaymentRequestBody = z.strictObject({
  khach_hang_id: z.uuid(),
  /** Bỏ trống: mọi khoản còn nợ (chưa lưu trữ, không chờ số liệu) của khách. */
  cong_no_ids: z.array(z.uuid()).min(1).max(100).optional(),
  /** Ghi đè tổng tiền (đồng); mặc định là tổng còn lại của các khoản. */
  so_tien: z.number().int().positive().max(999_999_999_999).optional(),
  /** Ghi đè nội dung chuyển khoản; mặc định `<MST hoặc mã khách> TT cong no`. */
  noi_dung: z.string().trim().max(120).optional(),
});

export const PaymentAccountBody = z.strictObject({
  bin: z.string().regex(/^\d{6}$/, 'Mã ngân hàng (BIN) gồm 6 chữ số'),
  so_tai_khoan: z.string().regex(/^\d{4,19}$/, 'Số tài khoản gồm 4–19 chữ số'),
  chu_tai_khoan: z.string().trim().max(100).optional(),
});

const chuaCauHinh = () =>
  new ProblemError(
    409,
    'chua_cau_hinh_ngan_hang',
    'Chưa cài tài khoản nhận tiền (ngân hàng, số tài khoản). Vào Cài đặt để nhập.',
  );

@Injectable()
export class DeNghiThanhToanService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly receivables: ReceivablesService,
  ) {}

  async taiKhoan(tx: DbOrTx) {
    const bin = (await caiDatChu(tx, 'NganHang_BIN')).replace(/\D/g, '');
    const so_tk = (await caiDatChu(tx, 'SoTK')).replace(/\s/g, '');
    const chu =
      (await caiDatChu(tx, 'ChuTaiKhoan')) || noi_dung_ck_ascii(await caiDatChu(tx, 'TenCongTy'));
    const nh = tim_ngan_hang(bin);
    return {
      da_cai: /^\d{6}$/.test(bin) && so_tk.length > 0,
      bin,
      so_tai_khoan: so_tk,
      chu_tai_khoan: chu,
      ten_ngan_hang: nh?.ten ?? null,
      ten_day_du: nh?.ten_day_du ?? null,
    };
  }

  async docTaiKhoan(actor: UserActor) {
    chiNhanVien(actor);
    return {
      ...(await this.taiKhoan(this.db)),
      ngan_hang_ho_tro: NGAN_HANG_VIETQR.map((b) => ({ bin: b[0], ten: b[1], ten_day_du: b[2] })),
    };
  }

  async luuTaiKhoan(
    actor: UserActor,
    input: z.infer<typeof PaymentAccountBody>,
    ctx: RequestContext,
  ) {
    if (!tim_ngan_hang(input.bin)) {
      throw new ProblemError(400, 'validation', 'Ngân hàng (BIN) không có trong danh sách VietQR.');
    }
    await this.db.transaction(async (tx) => {
      const cu = await this.taiKhoan(tx);
      await ghiCaiDat(tx, 'NganHang_BIN', input.bin, actor.id);
      // `NganHang` là tên in trên văn bản; đổi ngân hàng thì tên phải đổi theo, không đổi thì giữ tên đang có.
      if (input.bin !== cu.bin || !(await caiDatChu(tx, 'NganHang'))) {
        await ghiCaiDat(tx, 'NganHang', tim_ngan_hang(input.bin)!.ten, actor.id);
      }
      await ghiCaiDat(tx, 'SoTK', input.so_tai_khoan, actor.id);
      if (input.chu_tai_khoan !== undefined) {
        await ghiCaiDat(tx, 'ChuTaiKhoan', input.chu_tai_khoan, actor.id);
      }
      await this.audit.record(
        {
          actor,
          action: 'cai_dat.tai_khoan_nhan_tien',
          entity: 'sys.cai_dat',
          entityId: null,
          before: { bin: cu.bin },
          after: { bin: input.bin },
          ctx,
        },
        tx,
      );
    });
    return this.docTaiKhoan(actor);
  }

  /** Dữ liệu đề nghị thanh toán: khách, các dòng, tổng tiền và QR. */
  async dung(actor: UserActor, input: z.infer<typeof PaymentRequestBody>) {
    chiNhanVien(actor);
    const [kh] = await this.db
      .select({ id: khachHang.id, code: khachHang.code, ten: khachHang.tenDn, mst: khachHang.mst })
      .from(khachHang)
      .where(and(eq(khachHang.id, input.khach_hang_id), khachTrongPhamVi(this.scope, actor)));
    if (!kh) throw notFound('Không tìm thấy khách hàng hoặc bạn không có quyền.');
    const tuongLai = await this.db
      .select()
      .from(congNo)
      .where(and(eq(congNo.khachHangId, kh.id), this.receivables.trongPhamVi(actor)))
      .orderBy(congNo.ngayDauKy, congNo.code);
    const conNo = tuongLai.filter(
      (r) => !r.luuTru && r.trangThai !== 'cho_so_lieu' && Number(r.conLai) > 0,
    );
    const dangDong = (r: (typeof tuongLai)[number]) => ({
      id: r.id,
      khach_hang_id: r.khachHangId,
      quy_thu: (r.quyThu as KyQuy | null) ?? null,
      con_lai: Number(r.conLai),
      trang_thai: r.trangThai as TrangThaiCongNo,
    });
    let chon = conNo;
    if (input.cong_no_ids) {
      const ids = new Set(input.cong_no_ids);
      const co = tuongLai.filter((r) => ids.has(r.id));
      // Ngoài phạm vi, khác khách, hoặc không tồn tại: cùng một câu trả lời.
      if (co.length !== ids.size)
        throw notFound('Không tìm thấy dòng công nợ hoặc bạn không có quyền.');
      const hopLe = co.filter(
        (r) => !r.luuTru && r.trangThai !== 'cho_so_lieu' && Number(r.conLai) > 0,
      );
      if (!hopLe.length) {
        throw new ProblemError(409, 'khong_co_no', 'Các khoản đã chọn không còn phải thu.');
      }
      // `cn_quyGroup_`: chọn đúng một dòng của khách thu theo quý thì gom các tháng cùng quý còn nợ.
      const gom = gom_quy_de_nghi_tt(hopLe.map(dangDong), conNo.map(dangDong));
      const gomIds = new Set(gom.map((g) => g.id));
      chon = conNo.filter((r) => gomIds.has(r.id));
    }
    if (!chon.length) {
      throw new ProblemError(409, 'khong_co_no', 'Khách không còn khoản nào phải thu.');
    }
    const tong = chon.reduce((a, r) => a + Number(r.conLai), 0);
    const so_tien = input.so_tien ?? tong;
    const tk = await this.taiKhoan(this.db);
    if (!tk.da_cai) throw chuaCauHinh();
    const noi_dung = input.noi_dung
      ? noi_dung_ck_ascii(input.noi_dung, 50)
      : noi_dung_ck_mac_dinh(kh.mst || kh.code);
    let payload: string;
    try {
      payload = vietqr_payload({ bin: tk.bin, so_tai_khoan: tk.so_tai_khoan, so_tien, noi_dung });
    } catch (e) {
      if (e instanceof LoiNghiepVu) throw new ProblemError(409, e.ma, e.message);
      throw e;
    }
    return {
      khach_hang: { id: kh.id, code: kh.code, ten: kh.ten, mst: kh.mst },
      dong: chon.map((r) => ({
        cong_no_id: r.id,
        code: r.code,
        ky: r.ky,
        dien_giai: r.dienGiai,
        han_tt: r.hanTt,
        con_lai: Number(r.conLai),
      })),
      tong_con_lai: tong,
      so_tien,
      noi_dung,
      qr: {
        payload,
        svg: veQrSvg(payload),
        ngan_hang: { bin: tk.bin, ten: tk.ten_ngan_hang, ten_day_du: tk.ten_day_du },
        so_tai_khoan: tk.so_tai_khoan,
        chu_tai_khoan: tk.chu_tai_khoan,
      },
    };
  }

  async pdf(actor: UserActor, input: z.infer<typeof PaymentRequestBody>) {
    const d = await this.dung(actor, input);
    const buffer = await taoPdfDeNghiThanhToan({
      cong_ty: await docCongTyPdf(this.db),
      ten_khach: d.khach_hang.ten,
      mst: d.khach_hang.mst,
      dong: d.dong,
      so_tien: d.so_tien,
      noi_dung: d.noi_dung,
      payload: d.qr.payload,
      ngan_hang: d.qr.ngan_hang.ten_day_du ?? d.qr.ngan_hang.ten ?? d.qr.ngan_hang.bin,
      so_tai_khoan: d.qr.so_tai_khoan,
      chu_tai_khoan: d.qr.chu_tai_khoan,
    });
    return { code: `DNTT-${d.khach_hang.code}`, buffer };
  }
}
