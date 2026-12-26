/** Quy tắc hiển thị thuần của các màn Zalo. Cách tính cửa sổ và liên kết nằm ở API. */
import type { MauNhan } from '../../components/ui';
import { thoiDiem } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';

export const CHE_DO: Record<S['ZaloStatus']['che_do'], string> = {
  tat: 'Đang tắt',
  gia: 'Giả (chỉ dùng khi phát triển, không gọi Zalo)',
  that: 'Thật',
};

/** Refresh token còn dưới số ngày này thì cảnh báo (bình thường được gia hạn mỗi ngày). */
export const NGAY_CANH_BAO = 7;

export interface HanToken {
  mau: MauNhan;
  nhan: string;
}

export function hanToken(han: string | null, now: number, loai: 'access' | 'refresh'): HanToken {
  if (!han) return { mau: 'thuong', nhan: 'Chưa có' };
  const con = new Date(han).getTime() - now;
  if (con <= 0) {
    return loai === 'access'
      ? { mau: 'canh', nhan: `Đã hết hạn ${thoiDiem(han)}, hệ thống tự làm mới khi cần` }
      : { mau: 'xau', nhan: `Đã hết hạn ${thoiDiem(han)}, cần kết nối lại` };
  }
  if (loai === 'refresh' && con < NGAY_CANH_BAO * 86_400_000) {
    return { mau: 'canh', nhan: `Sắp hết hạn: ${thoiDiem(han)}` };
  }
  return { mau: 'tot', nhan: `Đến ${thoiDiem(han)}` };
}

export function moTaCuaSo(c: S['ZaloWindow']): string {
  if (!c.da_lien_ket) return 'Chưa liên kết';
  if (!c.mo) return 'Đã đóng (khách cần nhắn lại vào OA)';
  if (c.con_gio === null || !c.het_luc) return 'Đang mở';
  return `Đang mở, còn ${c.con_gio} giờ (đến ${thoiDiem(c.het_luc)})`;
}

type Cau = S['ZaloConfig'];
type Patch = S['ZaloConfigPatch'];

/** Bản nháp của form cấu hình: mọi ô là chuỗi hoặc bool để gõ dở được. */
export interface NhapCauHinh {
  so_ngay: string;
  an_toan_gio: string;
  giu_ket_noi: boolean;
  gio_tu: string;
  gio_den: string;
  uu_tien_sau: string;
  zns_mau: string;
  zns_du_lieu: string;
  nhac_no_qua_zalo: boolean;
  bang_kenh: Cau['bang_kenh'];
}

/** `khoa=giá trị` mỗi dòng. Giá trị có thể chứa `=`. */
export function dongZnsDuLieu(d: Record<string, string>): string {
  return Object.entries(d)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');
}

export function docZnsDuLieu(s: string): Record<string, string> {
  const r: Record<string, string> = {};
  for (const dong of s.split('\n')) {
    const i = dong.indexOf('=');
    if (i <= 0) continue;
    r[dong.slice(0, i).trim()] = dong.slice(i + 1).trim();
  }
  return r;
}

export function nhapTuCauHinh(c: Cau): NhapCauHinh {
  return {
    so_ngay: String(c.so_ngay),
    an_toan_gio: String(c.an_toan_gio),
    giu_ket_noi: c.giu_ket_noi,
    gio_tu: c.gio_tu,
    gio_den: c.gio_den,
    uu_tien_sau: String(c.uu_tien_sau),
    zns_mau: c.zns_mau,
    zns_du_lieu: dongZnsDuLieu(c.zns_du_lieu),
    nhac_no_qua_zalo: c.nhac_no_qua_zalo,
    bang_kenh: c.bang_kenh.map((r) => ({ ...r })),
  };
}

const GIO = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

/** Chỉ trường đã đổi. Trả `loi` khi có ô không hợp lệ (API cũng kiểm, đây để báo sớm bằng tiếng Việt). */
export function taoPatch(goc: Cau, nhap: NhapCauHinh): { patch: Patch; loi: string | null } {
  const patch: Patch = {};
  const so = (ten: string, v: string, min: number, max: number): number | null => {
    const n = Number(v);
    if (v.trim() === '' || !Number.isInteger(n) || n < min || n > max) {
      loi = `${ten} phải là số nguyên từ ${min} đến ${max}.`;
      return null;
    }
    return n;
  };
  let loi: string | null = null;
  const soNgay = so('Số ngày cửa sổ', nhap.so_ngay, 1, 30);
  const anToan = so('Số giờ an toàn', nhap.an_toan_gio, 0, 72);
  const uuTien = so('Số bước ưu tiên', nhap.uu_tien_sau, 1, 10);
  if (soNgay !== null && soNgay !== goc.so_ngay) patch.so_ngay = soNgay;
  if (anToan !== null && anToan !== goc.an_toan_gio) patch.an_toan_gio = anToan;
  if (uuTien !== null && uuTien !== goc.uu_tien_sau) patch.uu_tien_sau = uuTien;
  if (nhap.giu_ket_noi !== goc.giu_ket_noi) patch.giu_ket_noi = nhap.giu_ket_noi;
  for (const k of ['gio_tu', 'gio_den'] as const) {
    if (!GIO.test(nhap[k])) loi ??= 'Giờ phải có dạng HH:mm, ví dụ 08:00.';
    else if (nhap[k] !== goc[k]) patch[k] = nhap[k];
  }
  const mau = nhap.zns_mau.trim();
  if (!/^[A-Za-z0-9_-]*$/.test(mau)) loi ??= 'Mã mẫu ZNS chỉ gồm chữ, số, gạch nối, gạch dưới.';
  else if (mau !== goc.zns_mau) patch.zns_mau = mau;
  const du = docZnsDuLieu(nhap.zns_du_lieu);
  if (JSON.stringify(du) !== JSON.stringify(goc.zns_du_lieu)) patch.zns_du_lieu = du;
  if (nhap.nhac_no_qua_zalo !== goc.nhac_no_qua_zalo)
    patch.nhac_no_qua_zalo = nhap.nhac_no_qua_zalo;
  const dong = nhap.bang_kenh
    .filter((r, i) => {
      const g = goc.bang_kenh[i];
      return !g || r.zalo !== g.zalo || r.email !== g.email || r.zns !== g.zns;
    })
    .map((r) => ({ loai: r.loai, zalo: r.zalo, email: r.email, zns: r.zns }));
  if (dong.length) patch.bang_kenh = dong;
  return { patch, loi };
}

/** Những gì vừa được bật thêm khiến khách hoặc đối tác nhận thêm tin: phải hỏi lại trước khi lưu. */
export function lyDoXacNhan(goc: Cau, nhap: NhapCauHinh): string[] {
  const ly: string[] = [];
  if (nhap.giu_ket_noi && !goc.giu_ket_noi)
    ly.push('Bật giữ kết nối: việc hằng ngày sẽ nhắn khách qua Zalo.');
  if (nhap.nhac_no_qua_zalo && !goc.nhac_no_qua_zalo)
    ly.push('Bật nhắc nợ qua Zalo: khách sẽ nhận tin nhắc nợ.');
  if (nhap.zns_mau.trim() && !goc.zns_mau)
    ly.push('Đặt mã mẫu ZNS: khách có thể nhận tin ZNS (tính phí).');
  const them = nhap.bang_kenh.filter((r, i) => {
    const g = goc.bang_kenh[i];
    return (
      !!g &&
      ((r.zalo && !g.zalo) ||
        (r.email !== 'khong' && g.email === 'khong') ||
        (r.zns !== 'khong' && g.zns === 'khong'))
    );
  });
  if (them.length)
    ly.push(`Bật thêm kênh gửi cho khách hoặc đối tác: ${them.map((r) => r.ten).join(', ')}.`);
  return ly;
}

export const EMAIL_KENH: Record<S['ZaloChannelRow']['email'], string> = {
  khong: 'Không gửi',
  song_song: 'Gửi song song với Zalo',
  loi: 'Chỉ khi Zalo lỗi',
};

export const ZNS_KENH: Record<S['ZaloChannelRow']['zns'], string> = {
  khong: 'Không dùng',
  loi: 'Chỉ khi Zalo lỗi',
};
