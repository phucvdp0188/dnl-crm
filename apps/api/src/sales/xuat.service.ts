/**
 * Xuất danh sách đơn hàng, báo giá, hợp đồng ra CSV và PDF đơn hàng (S55/K14).
 * Dùng lại đúng hàm danh sách của từng module nên phạm vi dữ liệu và bộ lọc không tách đôi; cột giá
 * nhập, lợi nhuận chỉ có khi người xuất có `GIA_NHAP` (qua `sanitize`, như API đơn hàng).
 */

import { nhan_enum, type DongVanBan, type TenEnum } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, inArray, isNull } from 'drizzle-orm';
import type { z } from 'zod';
import { can, type UserActor } from '../auth/actor.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db } from '../db/client.js';
import { donHang } from '../db/schema/index.js';
import { sanitize } from '../serialize/sanitize.js';
import { raApi } from '../common/cot.js';
import { ContractsService, type ContractQuery } from './contracts.service.js';
import { OrdersService, type OrderQuery } from './orders.service.js';
import { QuotesService, type QuoteQuery } from './quotes.service.js';
import { docCongTyPdf } from '../common/pdf/kieu-pdf.js';
import { DU_LIEU_KHOI_TRONG, taoPdfVanBan } from './van-ban-pdf.js';

const nan_enum_nhan = (ten: TenEnum, ma: string | null | undefined) =>
  ma ? (nhan_enum(ten, ma) ?? ma) : '';

/** Quá số dòng này thì bắt lọc hẹp hơn (máy 8 GB RAM, CSV dựng trong bộ nhớ). */
export const XUAT_TOI_DA = 20_000;

/** Ô CSV: chống chèn công thức (Excel) và escape theo RFC 4180. */
export function oCsv(v: unknown): string {
  if (v === null || v === undefined) return '';
  let s = typeof v === 'number' || typeof v === 'boolean' ? String(v) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function dungCsv(cot: readonly string[], dong: readonly (readonly unknown[])[]): string {
  return `\uFEFF${[cot, ...dong].map((d) => d.map(oCsv).join(',')).join('\r\n')}\r\n`;
}

const tienVn = (n: number | null | undefined) => (n ?? 0).toLocaleString('vi-VN');

@Injectable()
export class XuatService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly orders: OrdersService,
    private readonly quotes: QuotesService,
    private readonly contracts: ContractsService,
  ) {}

  private async tatCa<T extends object>(
    lay: (cursor: string | undefined) => Promise<{ rows: T[]; next_cursor: string | null }>,
  ): Promise<T[]> {
    const out: T[] = [];
    let cursor: string | undefined;
    do {
      const page = await lay(cursor);
      out.push(...page.rows);
      if (out.length > XUAT_TOI_DA) {
        throw new ProblemError(
          400,
          'xuat_qua_nhieu',
          `Quá ${XUAT_TOI_DA.toLocaleString('vi-VN')} dòng, hãy lọc hẹp hơn rồi xuất lại.`,
        );
      }
      cursor = page.next_cursor ?? undefined;
    } while (cursor);
    return out;
  }

  async donHangCsv(actor: UserActor, q: z.infer<typeof OrderQuery>) {
    const ds = await this.tatCa((cursor) => this.orders.list(actor, { ...q, limit: 200, cursor }));
    // Cột giá vốn, lợi nhuận: đọc đầy đủ theo id (lại qua phạm vi) rồi lọc cột theo quyền.
    const day = new Map<string, Record<string, unknown>>();
    for (let i = 0; i < ds.length; i += 500) {
      const rows = await this.db
        .select()
        .from(donHang)
        .where(
          and(
            isNull(donHang.deletedAt),
            inArray(
              donHang.id,
              ds.slice(i, i + 500).map((d) => d.id),
            ),
          ),
        );
      for (const r of rows) {
        day.set(
          r.id,
          sanitize(actor, 'don_hang', raApi(r, ['tong_gia_nhap', 'loi_nhuan', 'ngay_giao'])),
        );
      }
    }
    const giaNhap = can(actor, 'GIA_NHAP');
    const cot = [
      'Mã đơn',
      'Ngày đăng ký',
      'Mã khách',
      'Khách hàng',
      'Người phụ trách',
      'Trạng thái',
      'Thanh toán',
      'Tổng tiền (gồm VAT)',
      'Đã thu',
      'Còn lại',
      'Ngày giao',
      ...(giaNhap ? ['Giá vốn', 'Lợi nhuận'] : []),
    ];
    return dungCsv(
      cot,
      ds.map((d) => {
        const x = day.get(d.id) ?? {};
        return [
          d.code,
          d.ngay_dang_ky,
          d.ma_khach_hang,
          d.ten_khach_hang,
          d.ten_nguoi_phu_trach,
          nan_enum_nhan('TT_DON', d.trang_thai),
          nan_enum_nhan('TT_TT_DON', d.trang_thai_tt),
          d.tong_tien,
          d.da_thu,
          d.con_lai,
          x.ngay_giao ?? '',
          ...(giaNhap ? [x.tong_gia_nhap ?? '', x.loi_nhuan ?? ''] : []),
        ];
      }),
    );
  }

  async baoGiaCsv(actor: UserActor, q: z.infer<typeof QuoteQuery>) {
    const ds = await this.tatCa((cursor) => this.quotes.list(actor, { ...q, limit: 200, cursor }));
    return dungCsv(
      [
        'Mã báo giá',
        'Phiên bản',
        'Ngày lập',
        'Hiệu lực đến',
        'Khách hàng',
        'MST',
        'Trạng thái',
        'Tổng tiền (gồm VAT)',
        'Người lập',
      ],
      ds.map((d) => [
        d.code,
        d.phien_ban,
        d.ngay_lap,
        d.hieu_luc_den,
        d.ten_khach,
        d.mst,
        nan_enum_nhan('TT_BG', d.trang_thai),
        d.tong_tien,
        d.ten_nguoi_lap,
      ]),
    );
  }

  async hopDongCsv(actor: UserActor, q: z.infer<typeof ContractQuery>) {
    const ds = await this.tatCa((cursor) =>
      this.contracts.list(actor, { ...q, limit: 200, cursor }),
    );
    return dungCsv(
      [
        'Mã',
        'Số hợp đồng',
        'Loại',
        'Khách hàng',
        'Ngày ký',
        'Từ ngày',
        'Đến ngày',
        'Giá trị',
        'Cách tính',
        'Trạng thái',
      ],
      ds.map((d) => {
        const r = d as unknown as Record<string, unknown>;
        return [
          r.code,
          r.so_hd,
          nan_enum_nhan('LOAI_HD', r.loai_hd as string | null),
          r.ten_khach_hang,
          r.ngay_ky,
          r.tu_ngay,
          r.den_ngay,
          r.gia_tri,
          r.cach_tinh_gia === 'theo_thang' ? 'Theo tháng' : 'Trọn gói',
          nan_enum_nhan('TT_HD', r.trang_thai as string | null),
        ];
      }),
    );
  }

  /** PDF đơn hàng: chỉ dữ liệu khách được thấy (không giá nhập, hoa hồng). */
  async donHangPdf(actor: UserActor, id: string) {
    const d = (await this.orders.get(actor, id)) as Record<string, unknown>;
    const dong = (d.dong as Record<string, unknown>[]).map((l) => ({
      ten_dv: (l.ten_dv as string | null) ?? null,
      so_luong: (l.so_luong as number | null) ?? null,
      don_gia: (l.don_gia as number | null) ?? null,
      thanh_tien: (l.thanh_tien as number | null) ?? null,
      ghi_chu: (l.ghi_chu as string | null) ?? null,
    }));
    const ct = await docCongTyPdf(this.db);
    const doan = (text: string, dam = false) => ({ kieu: 'doan' as const, doan: [{ text, dam }] });
    const noiDung: DongVanBan[] = [
      { kieu: 'khoi', ten: 'DAU_TRANG', tham_so: '' },
      { kieu: 'h1', doan: [{ text: `ĐƠN HÀNG ${String(d.code)}` }] },
      doan(`Khách hàng: ${String(d.ten_khach_hang ?? '')}`),
      doan(
        `Ngày đăng ký: ${String(d.ngay_dang_ky ?? '')
          .split('-')
          .reverse()
          .join('/')}`,
      ),
      { kieu: 'khoi', ten: 'BANG_DICH_VU', tham_so: '' },
      doan(`Đã thu: ${tienVn(d.da_thu as number)} đ`),
      doan(`Còn lại: ${tienVn(d.con_lai as number)} đ`, true),
    ];
    const buffer = await taoPdfVanBan({
      tieu_de: `Đơn hàng ${String(d.code)}`,
      loai_vb: 'don_hang',
      bien: {},
      dong: noiDung,
      logo: ct.logo,
      khoi: {
        ...DU_LIEU_KHOI_TRONG,
        ten_cong_ty: ct.ten,
        dia_chi_cong_ty: ct.dia_chi,
        cong_ty_in: {
          mau: ct.mau,
          mst: ct.mst,
          sdt: ct.sdt,
          email: ct.email,
          website: ct.website,
          khau_hieu: '',
          van_phong: '',
          gcn: '',
          ten_viet_tat: '',
          dai_dien: ct.dai_dien,
          chuc_vu_dai_dien: '',
        },
        dich_vu: dong,
        tong: {
          truoc_thue: Number(d.tong_tien_hang ?? 0),
          tien_vat: Number(d.tien_vat ?? 0),
          tong_tien: Number(d.tong_tien ?? 0),
        },
      },
    });
    return { code: String(d.code), buffer };
  }
}
