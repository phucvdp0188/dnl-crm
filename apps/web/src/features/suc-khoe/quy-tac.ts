/** Quy tắc thuần của màn Sức khỏe hệ thống. */

/** Trang web của bản ghi mà kiểm dữ liệu trả về (`doi_tuong` là `schema.bảng`); null nếu web không có trang. */
const TRANG_BAN_GHI: Record<string, string> = {
  'crm.khach_hang': '/customers',
  'fin.cong_no': '/receivables',
  'sales.don_hang': '/orders',
  'sales.bao_gia': '/quotes',
  'sales.hop_dong': '/contracts',
  'crm.co_hoi': '/leads',
  'crm.lien_he': '/contacts',
  'ops.du_an': '/projects',
  'ops.cong_viec': '/tasks',
  'sys.users': '/users',
};

export function duongBanGhi(doiTuong: string, id: string): string | null {
  const trang = TRANG_BAN_GHI[doiTuong];
  return trang ? `${trang}/${id}` : null;
}

export function dungLuong(byte: number): string {
  const [so, don_vi] = byte >= 1024 ** 3 ? [byte / 1024 ** 3, 'GB'] : [byte / 1024 ** 2, 'MB'];
  return `${so.toLocaleString('vi-VN', { maximumFractionDigits: 1 })} ${don_vi}`;
}
