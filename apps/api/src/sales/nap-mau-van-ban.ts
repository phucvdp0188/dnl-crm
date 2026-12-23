/**
 * `node dist/cli.js nap-mau-van-ban <thư mục>`: nạp bộ mẫu `docs/mau-van-ban` (S73) vào
 * `sales.mau_van_ban`, đặt đúng `ma_goc` để kiểu mẫu chọn trên báo giá, hợp đồng lấy đúng mẫu
 * (API không nhận `ma_goc`). Chạy lại an toàn: mẫu đã có được giữ nguyên, trừ khi `--ghi-de`.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { bao_dam_mau_hop_le } from '@dnl/domain';
import { eq, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service.js';
import { defineSystemActor } from '../auth/system-actor.js';
import { nextCode } from '../common/code-sequence.js';
import type { Db } from '../db/client.js';
import { mauVanBan } from '../db/schema/index.js';
import { giuMotMacDinh } from './mau-van-ban.service.js';

const ACTOR = defineSystemActor('cli-nap-mau-van-ban', ['CAIDAT']);

interface MauBo {
  /** `MaGoc` của mẫu hệ thống (`Docs.js:doc_mauMacDinh_`). */
  ma_goc: string;
  /** Tên file, không đuôi `.txt`. */
  tep: string;
  ten_mau: string;
  loai_vb: string;
  ap_dung: string | null;
  mac_dinh: boolean;
}

const mau = (
  ma_goc: string,
  ten_mau: string,
  loai_vb: string,
  mac_dinh: boolean,
  ap_dung: string | null = null,
): MauBo => ({
  ma_goc,
  tep: ma_goc.toLowerCase().replace('_', '-'),
  ten_mau,
  loai_vb,
  ap_dung,
  mac_dinh,
});

/** Trùng bảng trong `docs/mau-van-ban/README.md` (test so hai bên). */
export const BO_MAU: readonly MauBo[] = [
  mau('BG', 'Báo giá dịch vụ', 'bao_gia', true),
  mau('XN', 'Xác nhận đơn hàng dịch vụ', 'xac_nhan_don_hang', true),
  mau('HD', 'Hợp đồng dịch vụ', 'hop_dong', true),
  mau('HD_KT', 'Hợp đồng dịch vụ kế toán', 'hop_dong', false, 'Kế toán, Thuế, Bảo hiểm'),
  mau('PL', 'Phụ lục hợp đồng', 'phu_luc_hop_dong', true),
  mau('TT', 'Giấy đề nghị thanh toán', 'de_nghi_thanh_toan', true),
  mau('TL', 'Biên bản thanh lý hợp đồng', 'bien_ban_thanh_ly_hop_dong', true),
  mau('TU', 'Giấy đề nghị tạm ứng', 'de_nghi_tam_ung', true),
  mau('BG_TV', 'Thư đề xuất dịch vụ', 'bao_gia', false),
  mau('UQ', 'Giấy ủy quyền', 'giay_uy_quyen', true),
];

export interface TuyChonNap {
  xem_truoc?: boolean;
  ghi_de?: boolean;
  /** Bỏ chặn "chưa nạp dữ liệu cũ": chỉ cho database sẽ không bao giờ nạp dữ liệu cũ. */
  chua_nap_du_lieu_cu?: boolean;
}

const CO = {
  '--xem-truoc': 'xem_truoc',
  '--ghi-de': 'ghi_de',
  '--chua-nap-du-lieu-cu': 'chua_nap_du_lieu_cu',
} as const;

/** Cờ lạ là lỗi: gõ sai `--xem-truoc` không được thành ghi thật. */
export function doc_tham_so_nap(args: readonly string[]): TuyChonNap & { thu_muc: string } {
  const kq: TuyChonNap = {};
  const thu_muc: string[] = [];
  for (const a of args) {
    if (Object.hasOwn(CO, a)) kq[CO[a as keyof typeof CO]] = true;
    else if (a.startsWith('-')) throw new Error(`Không có cờ "${a}".`);
    else thu_muc.push(a);
  }
  if (thu_muc.length !== 1) {
    throw new Error(
      'Cú pháp: nap-mau-van-ban <thư mục> [--xem-truoc] [--ghi-de] [--chua-nap-du-lieu-cu]',
    );
  }
  return { ...kq, thu_muc: thu_muc[0]! };
}

export interface KetQuaMau {
  ma_goc: string;
  viec: 'them' | 'sua' | 'khong_doi' | 'giu_nguyen';
  /** Mã `MVB…`; trống khi xem trước một mẫu sẽ thêm. */
  code: string | null;
  ghi_chu: string[];
}

export interface KetQuaNap {
  xem_truoc: boolean;
  chua_nap_du_lieu_cu: boolean;
  mau: KetQuaMau[];
}

type Dong = typeof mauVanBan.$inferSelect;

const chuan = (s: string) =>
  s
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trimEnd();

/** Đọc và kiểm đủ cả bộ trước khi đụng database. */
async function docBoMau(thu_muc: string): Promise<Map<string, string>> {
  const kq = new Map<string, string>();
  const loi: string[] = [];
  for (const m of BO_MAU) {
    try {
      const noi_dung = chuan(await readFile(join(thu_muc, `${m.tep}.txt`), 'utf8'));
      bao_dam_mau_hop_le(noi_dung);
      kq.set(m.ma_goc, noi_dung);
    } catch (e) {
      loi.push(`${m.tep}.txt: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  if (loi.length) throw new Error(`Không nạp gì. ${loi.join(' | ')}`);
  return kq;
}

/** Cột khác nhau giữa mẫu đang có và mẫu trong bộ. */
function khac(d: Dong, m: MauBo, noi_dung: string): string[] {
  return [
    d.maGoc !== m.ma_goc && 'mã gốc',
    d.tenMau !== m.ten_mau && 'tên',
    d.loaiVb !== m.loai_vb && 'loại',
    (d.apDung ?? '') !== (m.ap_dung ?? '') && 'nhóm áp dụng',
    d.macDinh !== m.mac_dinh && 'mặc định',
    chuan(d.noiDung) !== noi_dung && 'nội dung',
  ].filter((x): x is string => x !== false);
}

const gon = (d: Dong) => ({ ...d, noiDung: `[${d.noiDung.length} ký tự]` });

export async function napMauVanBan(
  db: Db,
  thu_muc: string,
  tuy_chon: TuyChonNap = {},
): Promise<KetQuaNap> {
  const xem_truoc = tuy_chon.xem_truoc === true;
  const ghi_de = tuy_chon.ghi_de === true;
  const noi_dung_theo = await docBoMau(thu_muc);
  const audit = new AuditService(db);

  return db.transaction(async (tx) => {
    // Hai lần chạy cùng lúc không tạo trùng; người dùng vẫn đọc được.
    if (!xem_truoc) await tx.execute(sql`lock table sales.mau_van_ban in share row exclusive mode`);

    const so = await tx.execute(sql`select 1 from mig.load_ledger limit 1`);
    const chua_nap = so.rows.length === 0;
    if (chua_nap && !xem_truoc && !tuy_chon.chua_nap_du_lieu_cu) {
      throw new Error(
        'Không ghi gì: database chưa nạp dữ liệu cũ. Mã MVB cấp bây giờ sẽ trùng mã cũ và làm `load` dừng. ' +
          'Nạp dữ liệu cũ (runbook chuyển hẳn) rồi chạy lại. ' +
          'Chỉ khi database này không bao giờ nạp dữ liệu cũ mới thêm --chua-nap-du-lieu-cu.',
      );
    }

    const ds: Dong[] = await tx.select().from(mauVanBan);
    const kq: KetQuaMau[] = [];
    for (const m of BO_MAU) {
      const noi_dung = noi_dung_theo.get(m.ma_goc)!;
      const con = ds.filter((d) => !d.deletedAt);
      // Cùng thứ tự `chon_mau`: mẫu đang bật trước, rồi theo mã.
      const cung_ma = con
        .filter((d) => d.maGoc === m.ma_goc)
        .sort((a, b) => Number(b.kichHoat) - Number(a.kichHoat) || a.code.localeCompare(b.code));
      // Mẫu dán tay qua giao diện không có mã gốc: nhận theo loại và tên.
      const ten = m.ten_mau.toLowerCase();
      const dan_tay = con
        .filter((d) => !d.maGoc && d.loaiVb === m.loai_vb && d.tenMau.trim().toLowerCase() === ten)
        .sort((a, b) => a.code.localeCompare(b.code));
      const cu = cung_ma[0] ?? dan_tay[0];
      const ghi_chu: string[] = [];
      if (cung_ma.length > 1) {
        ghi_chu.push(`còn ${cung_ma.length - 1} mẫu khác cùng mã gốc, không đụng tới`);
      }

      if (cu) {
        const cot = khac(cu, m, noi_dung);
        if (cot.length === 0) {
          kq.push({ ma_goc: m.ma_goc, viec: 'khong_doi', code: cu.code, ghi_chu });
          continue;
        }
        ghi_chu.unshift(`khác: ${cot.join(', ')}`);
        if (!cu.kichHoat) ghi_chu.push('mẫu đang tắt, giữ trạng thái tắt');
        if (!ghi_de) {
          kq.push({ ma_goc: m.ma_goc, viec: 'giu_nguyen', code: cu.code, ghi_chu });
          continue;
        }
        kq.push({ ma_goc: m.ma_goc, viec: 'sua', code: cu.code, ghi_chu });
        if (xem_truoc) continue;
        const [row] = await tx
          .update(mauVanBan)
          .set({
            maGoc: m.ma_goc,
            tenMau: m.ten_mau,
            loaiVb: m.loai_vb,
            apDung: m.ap_dung,
            macDinh: m.mac_dinh,
            noiDung: noi_dung,
            capNhat: new Date().toISOString(),
            version: cu.version + 1,
            updatedAt: new Date(),
            updatedBy: null,
          })
          .where(eq(mauVanBan.id, cu.id))
          .returning();
        await giuMotMacDinh(tx, row!);
        await audit.record(
          {
            actor: ACTOR,
            action: 'mau_van_ban.sua',
            entity: 'sales.mau_van_ban',
            entityId: cu.id,
            before: gon(cu),
            after: gon(row!),
          },
          tx,
        );
        ds[ds.indexOf(cu)] = row!;
        continue;
      }

      if (!ghi_de && ds.some((d) => d.deletedAt && d.maGoc === m.ma_goc)) {
        ghi_chu.push('đã xóa trong app, không tạo lại');
        kq.push({ ma_goc: m.ma_goc, viec: 'giu_nguyen', code: null, ghi_chu });
        continue;
      }
      let mac_dinh = m.mac_dinh;
      const dang_md = con.find(
        (d) => d.macDinh && d.loaiVb === m.loai_vb && (d.apDung ?? '') === (m.ap_dung ?? ''),
      );
      if (mac_dinh && !ghi_de && dang_md) {
        mac_dinh = false;
        ghi_chu.push(`không đặt mặc định vì ${dang_md.code} đang là mặc định`);
      }
      const moi: KetQuaMau = { ma_goc: m.ma_goc, viec: 'them', code: null, ghi_chu };
      kq.push(moi);
      if (xem_truoc) continue;
      const [row] = await tx
        .insert(mauVanBan)
        .values({
          code: await nextCode(tx, 'sales.mau_van_ban'),
          tenMau: m.ten_mau,
          loaiVb: m.loai_vb,
          apDung: m.ap_dung,
          macDinh: mac_dinh,
          kichHoat: true,
          maGoc: m.ma_goc,
          noiDung: noi_dung,
          capNhat: new Date().toISOString(),
        })
        .returning();
      await giuMotMacDinh(tx, row!);
      await audit.record(
        {
          actor: ACTOR,
          action: 'mau_van_ban.tao',
          entity: 'sales.mau_van_ban',
          entityId: row!.id,
          after: gon(row!),
        },
        tx,
      );
      moi.code = row!.code;
      ds.push(row!);
    }
    return { xem_truoc, chua_nap_du_lieu_cu: chua_nap, mau: kq };
  });
}

const NHAN: Record<KetQuaMau['viec'], string> = {
  them: 'thêm',
  sua: 'ghi đè',
  khong_doi: 'không đổi',
  giu_nguyen: 'giữ nguyên',
};

/** Một dòng mỗi mẫu; không in nội dung mẫu. */
export function bao_cao_nap(r: KetQuaNap): string {
  const dong = r.mau.map(
    (m) =>
      `${m.ma_goc.padEnd(6)} ${(m.code ?? '-').padEnd(7)} ${NHAN[m.viec]}` +
      (m.ghi_chu.length ? ` (${m.ghi_chu.join('; ')})` : ''),
  );
  const dem = (v: KetQuaMau['viec']) => r.mau.filter((m) => m.viec === v).length;
  dong.push(
    `${r.xem_truoc ? 'XEM TRƯỚC, không ghi gì. Sẽ' : 'Xong.'} thêm ${dem('them')}, ghi đè ${dem('sua')}, ` +
      `không đổi ${dem('khong_doi')}, giữ nguyên ${dem('giu_nguyen')}.`,
  );
  if (r.xem_truoc && r.chua_nap_du_lieu_cu) {
    dong.push(
      'CẢNH BÁO: database chưa nạp dữ liệu cũ. Chạy thật sẽ bị từ chối để tránh trùng mã khi nạp.',
    );
  }
  return dong.join('\n');
}
