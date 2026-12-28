import { sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';

/** Tiền tố và độ đệm như `Config.js:SCHEMA`; trùng `tools/migrate/src/mapping/spec.ts`. */
const BANG = {
  'sys.users': { tienTo: 'ND', doDem: 3 },
  'ops.bao_cao_nv': { tienTo: 'BN', doDem: 5 },
  'ops.ban_giao_nv': { tienTo: 'BGNV', doDem: 4 },
  'ops.ban_giao_kh': { tienTo: 'BGKH', doDem: 5 },
  'ops.mau_ban_giao': { tienTo: 'MB', doDem: 3 },
  'crm.doi_tac': { tienTo: 'DT', doDem: 3 },
  'crm.nguoi_gioi_thieu': { tienTo: 'GT', doDem: 4 },
  'sales.gioi_thieu_dt': { tienTo: 'GTD', doDem: 5 },
  'fin.hoa_hong': { tienTo: 'HH', doDem: 5 },
  'crm.lien_he': { tienTo: 'LH', doDem: 5 },
  'crm.khach_hang': { tienTo: 'KH', doDem: 4 },
  'crm.co_hoi': { tienTo: 'CH', doDem: 5 },
  'crm.co_hoi_hoat_dong': { tienTo: 'HCH', doDem: 6 },
  'crm.khao_sat': { tienTo: 'KS', doDem: 6 },
  'crm.web_lead': { tienTo: 'WL', doDem: 6 },
  'crm.kh_dich_vu': { tienTo: 'DVK', doDem: 5 },
  'crm.kh_lien_he': { tienTo: 'KLH', doDem: 5 },
  'crm.chu_ky_so': { tienTo: 'CKS', doDem: 5 },
  'crm.dich_vu_co_han': { tienTo: 'DVH', doDem: 5 },
  'sales.bao_gia': { tienTo: 'BG', doDem: 5 },
  'sales.don_hang': { tienTo: 'DH', doDem: 6 },
  'sales.chi_tiet_don': { tienTo: 'CTD', doDem: 7 },
  'sales.hop_dong': { tienTo: 'HDG', doDem: 5 },
  'sales.mau_van_ban': { tienTo: 'MVB', doDem: 3 },
  'sales.van_ban': { tienTo: 'VB', doDem: 6 },
  'sales.hop_dong_phu_luc': { tienTo: 'PL', doDem: 5 },
  'fin.thanh_toan': { tienTo: 'PT', doDem: 6 },
  'fin.cong_no': { tienTo: 'CN', doDem: 6 },
  'fin.hoa_don_thang': { tienTo: 'HD', doDem: 6 },
  'fin.no_thue': { tienTo: 'NT', doDem: 6 },
  'fin.no_bao_hiem': { tienTo: 'NB', doDem: 6 },
  'crm.goi_hddt': { tienTo: 'HDDT', doDem: 5 },
  'crm.co_quan_quan_ly': { tienTo: 'CQ', doDem: 6 },
  'fin.doi_chieu': { tienTo: 'DC', doDem: 6 },
  'fin.nhac_no': { tienTo: 'NN', doDem: 7 },
  'fin.gia_han_tt': { tienTo: 'GH', doDem: 5 },
  'fin.rui_ro_no': { tienTo: 'RR', doDem: 5 },
  'sales.bac_thang': { tienTo: 'BT', doDem: 4 },
  'ops.du_an': { tienTo: 'DA', doDem: 4 },
  'ops.cong_viec_email_kh': { tienTo: 'EK', doDem: 6 },
  'ops.cong_viec': { tienTo: 'CV', doDem: 6 },
  'ops.cong_viec_binh_luan': { tienTo: 'TD', doDem: 7 },
  'ops.loai_de_xuat': { tienTo: 'LDX', doDem: 3 },
  'ops.de_xuat': { tienTo: 'DX', doDem: 6 },
  // Tiền tố riêng: mã `TD` của trao đổi cũ trải trên hai bảng, không để mã mới đụng nhau.
  'ops.de_xuat_binh_luan': { tienTo: 'DXT', doDem: 7 },
  'ops.du_an_binh_luan': { tienTo: 'DAT', doDem: 6 },
  'sys.thong_bao': { tienTo: 'TB', doDem: 7 },
  'sys.tin_di': { tienTo: 'TD', doDem: 7 },
  'crm.zalo_su_kien': { tienTo: 'ZS', doDem: 7 },
  'crm.trao_doi': { tienTo: 'TDO', doDem: 7 },
  'ops.mau_cong_viec': { tienTo: 'M', doDem: 2 },
  'ops.lich_nghia_vu': { tienTo: 'LN', doDem: 4 },
  'ops.ho_so_chung_tu': { tienTo: 'CT', doDem: 6 },
  'ops.bao_cao': { tienTo: 'BC', doDem: 6 },
  'ops.pmkt_thong_tin': { tienTo: 'PM', doDem: 5 },
  'ops.lan_nhan_chung_tu': { tienTo: 'LNCT', doDem: 6 },
  'sys.he_thong_tk': { tienTo: 'HT', doDem: 5 },
  'sys.danh_muc': { tienTo: 'DM', doDem: 4 },
  'sys.quy_trinh_duyet': { tienTo: 'QT', doDem: 3 },
  'sales.dich_vu': { tienTo: 'G', doDem: 4 },
  'hr.che_do_luong': { tienTo: 'CD', doDem: 4 },
  'hr.cau_hinh_3p': { tienTo: 'L3', doDem: 3 },
  'hr.don_gia_cong_doan': { tienTo: 'TL', doDem: 3 },
  'hr.cong_thang': { tienTo: 'CC', doDem: 6 },
  'hr.bang_luong': { tienTo: 'KP', doDem: 6 },
  'hr.bang_kpi_ke_toan': { tienTo: 'KK', doDem: 6 },
  'ops.mau_du_an': { tienTo: 'MDA', doDem: 4 },
  'sys.mang_nghiep_vu': { tienTo: 'MNV', doDem: 3 },
  'crm.zns_mau': { tienTo: 'ZM', doDem: 4 },
  'crm.zns_chien_dich': { tienTo: 'CD', doDem: 4 },
  'crm.zns_gui': { tienTo: 'ZG', doDem: 7 },
} as const;

export type BangCoMa = keyof typeof BANG;

/**
 * Cấp mã kế tiếp (`Db.js:db_nextIds_`) từ `sys.code_sequence`. Dòng đếm bị khóa đến hết
 * transaction nên hai lệnh đồng thời không nhận cùng mã.
 */
export async function nextCode(tx: DbOrTx, bang: BangCoMa): Promise<string> {
  const { tienTo, doDem } = BANG[bang];
  const res = await tx.execute<{ so: string; tien_to: string; do_dem: number }>(sql`
    insert into sys.code_sequence as t (bang, tien_to, do_dem, gia_tri_ke)
    values (${bang}, ${tienTo}, ${doDem}, 2)
    on conflict (bang) do update set gia_tri_ke = t.gia_tri_ke + 1, updated_at = now()
    returning (gia_tri_ke - 1)::text as so, tien_to, do_dem`);
  const row = res.rows[0]!;
  return row.tien_to + row.so.padStart(row.do_dem, '0');
}
