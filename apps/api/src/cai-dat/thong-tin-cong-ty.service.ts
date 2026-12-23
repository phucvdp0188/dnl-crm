/**
 * Thông tin công ty in trên văn bản, PDF, email (`/v1/settings/company`, `CAIDAT`). Mỗi trường là một dòng
 * `sys.cai_dat`, tên giữ như hệ cũ (`Docs.js:DOC_SETTING_KEYS`). Tài khoản nhận tiền ở
 * `/v1/settings/payment-account`.
 */
import { Inject, Injectable } from '@nestjs/common';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import type { UserActor } from '../auth/actor.js';
import { chiNhanVien, caiDatChu } from '../common/du-lieu.js';
import { logo_hop_le } from '../common/pdf/kieu-pdf.js';
import { ghiCaiDat } from '../cong-no/cau-hinh-cn.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';

/** Data URL phải lọt thân yêu cầu 64 KiB (`app.ts`); web thu nhỏ ảnh trước khi gửi. */
export const LOGO_TOI_DA_GUI = 60_000;

/** Tên trường của API → tên cài đặt. */
const KHOA = {
  ten: 'TenCongTy',
  viet_tat: 'TenVietTat',
  mst: 'MSTCongTy',
  dia_chi: 'DiaChiCongTy',
  sdt: 'SDTCongTy',
  email: 'EmailCongTy',
  website: 'WebsiteCongTy',
  nguoi_dai_dien: 'NguoiDaiDienCongTy',
  chuc_vu_dai_dien: 'ChucVuDaiDien',
  dia_danh: 'DiaDanh',
  han_thanh_toan_ngay: 'HanThanhToanNgay',
  han_nop_chung_tu: 'HanNopChungTu',
  tam_ung_phan_tram: 'TamUngPhanTram',
  phat_vi_pham_phan_tram: 'PhatViPhamPhanTram',
  mau_thuong_hieu: 'MauThuongHieu',
  logo: 'LogoCongTy',
} as const;

type Truong = keyof typeof KHOA;
const TRUONG = Object.keys(KHOA) as Truong[];

/** Một dòng chữ; chuỗi rỗng là xóa giá trị. */
const chu = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^\P{Cc}*$/u);

const hoacTrong = (dung: (v: string) => boolean, max: number) =>
  chu(max).refine((v) => v === '' || dung(v));

const soNguyen = (tu: number, den: number) =>
  hoacTrong((v) => /^\d{1,3}$/.test(v) && Number(v) >= tu && Number(v) <= den, 3);

export const CompanyProfileBody = z.strictObject({
  ten: chu(200).optional(),
  viet_tat: chu(30).optional(),
  mst: hoacTrong((v) => /^\d{10}(-\d{3})?$/.test(v), 14).optional(),
  dia_chi: chu(300).optional(),
  sdt: chu(50).optional(),
  email: hoacTrong((v) => z.email().safeParse(v).success, 200).optional(),
  website: chu(200).optional(),
  nguoi_dai_dien: chu(100).optional(),
  chuc_vu_dai_dien: chu(100).optional(),
  dia_danh: chu(100).optional(),
  han_thanh_toan_ngay: soNguyen(1, 31).optional(),
  han_nop_chung_tu: soNguyen(1, 31).optional(),
  tam_ung_phan_tram: soNguyen(0, 100).optional(),
  phat_vi_pham_phan_tram: soNguyen(0, 100).optional(),
  mau_thuong_hieu: hoacTrong((v) => /^#[0-9a-f]{6}$/i.test(v), 7).optional(),
  logo: z
    .string()
    .max(LOGO_TOI_DA_GUI)
    .refine((v) => v === '' || logo_hop_le(v) !== null)
    .optional(),
});

/** Nhật ký không chứa ảnh, chỉ ghi có hay không và độ dài. */
const choNhatKy = (truong: Truong, v: string) =>
  truong === 'logo' ? { co: v !== '', so_ky_tu: v.length } : v;

@Injectable()
export class ThongTinCongTyService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  private async doc(tx: DbOrTx): Promise<Record<Truong, string>> {
    const kq = {} as Record<Truong, string>;
    for (const t of TRUONG) kq[t] = await caiDatChu(tx, KHOA[t]);
    return kq;
  }

  async get(actor: UserActor) {
    chiNhanVien(actor);
    return this.doc(this.db);
  }

  async save(actor: UserActor, input: z.infer<typeof CompanyProfileBody>, ctx: RequestContext) {
    chiNhanVien(actor);
    return this.db.transaction(async (tx) => {
      const cu = await this.doc(tx);
      const truoc: Record<string, unknown> = {};
      const sau: Record<string, unknown> = {};
      for (const t of TRUONG) {
        const moi = input[t];
        if (moi === undefined || moi === cu[t]) continue;
        await ghiCaiDat(tx, KHOA[t], moi, actor.id);
        truoc[t] = choNhatKy(t, cu[t]);
        sau[t] = choNhatKy(t, moi);
      }
      if (Object.keys(sau).length) {
        await this.audit.record(
          {
            actor,
            action: 'cai_dat.thong_tin_cong_ty',
            entity: 'sys.cai_dat',
            entityId: null,
            before: truoc,
            after: sau,
            ctx,
          },
          tx,
        );
      }
      return this.doc(tx);
    });
  }
}
