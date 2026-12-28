/**
 * Quy tắc thuần của màn Chiến dịch ZNS (menu 07): nút nào hiện, thân yêu cầu, mô tả bộ lọc, lời báo chi phí.
 * Kiểm tra thật nằm ở API; web dùng lại `kiem_thao_tac_chien_dich` để không hiện nút chắc chắn bị từ chối.
 */
import {
  kiem_thao_tac_chien_dich,
  TRUONG_ZNS,
  viet_tien,
  type HanhDongChienDich,
} from '@dnl/domain';
import type { MauNhan } from '../../components/ui';
import { nhan } from '../../lib/dinh-dang';
import type { S } from '../../lib/kieu';
import type { Me } from '../../lib/phien';

export type TrangThaiCd = S['ZnsCampaign']['trang_thai'];
export type Lich = S['ZnsCampaign']['lich'];

export const MAU_CD: Record<TrangThaiCd, MauNhan> = {
  nhap: 'thuong',
  cho_duyet: 'canh',
  tu_choi: 'xau',
  da_duyet: 'chinh',
  dang_gui: 'chinh',
  dung: 'canh',
  xong: 'tot',
};

export const trangThaiCd = (v: string | null): TrangThaiCd | '' =>
  v && Object.hasOwn(MAU_CD, v) ? (v as TrangThaiCd) : '';

type NguoiDung = Pick<Me, 'id' | 'permissions'> & { vai_tro: { code: string } };

/** Thao tác hiện trên một chiến dịch, theo quyền, trạng thái và người tạo. */
export function thaoTac(
  cd: Pick<S['ZnsCampaign'], 'trang_thai' | 'nguoi_tao'>,
  me: NguoiDung,
): Set<HanhDongChienDich> {
  const la_admin = me.vai_tro.code === 'AD';
  const la_nguoi_tao = cd.nguoi_tao === me.id;
  const ds: HanhDongChienDich[] = [
    'sua',
    'gui_duyet',
    'duyet',
    'tu_choi',
    'dung',
    'tiep_tuc',
    'xoa',
    'gui_thu',
  ];
  return new Set(
    ds.filter((hanh_dong) => {
      // API còn chặn thêm: chỉ người tạo hoặc Admin sửa.
      if (hanh_dong === 'sua' && !la_nguoi_tao && !la_admin) return false;
      try {
        kiem_thao_tac_chien_dich({
          hanh_dong,
          trang_thai: cd.trang_thai,
          co_quyen: (m) => me.permissions.includes(m),
          la_nguoi_tao,
          la_admin,
        });
        return true;
      } catch {
        return false;
      }
    }),
  );
}

export interface NhapCd {
  ten: string;
  template_id: string;
  tham_so: Record<string, string>;
  trang_thai: string[];
  ke_toan: boolean;
  loai_kh: string;
  nv_id: string;
  co_mst: boolean;
  bo_no_qua_han: boolean;
  oa_mien_phi: boolean;
  khong_nhan_ngay: string;
  noi_dung_oa: string;
  lich: Lich;
  /** Giá trị của ô `datetime-local`, giờ Việt Nam. */
  hen_luc: string;
  moi_ngay: string;
}

const LECH_VN = 7 * 3_600_000;

export const isoTuGioVn = (s: string): string | null => (s ? `${s}:00+07:00` : null);

export const gioVnTuIso = (iso: string | null): string =>
  iso ? new Date(Date.parse(iso) + LECH_VN).toISOString().slice(0, 16) : '';

export function tuChienDich(cd?: S['ZnsCampaign']): NhapCd {
  const f: S['ZnsFilter'] = cd?.bo_loc ?? { trang_thai: ['dang_hop_tac'], khong_nhan_ngay: 30 };
  return {
    ten: cd?.ten ?? '',
    template_id: cd?.template_id ?? '',
    tham_so: { ...cd?.tham_so },
    // Thiếu trường nghĩa là "đang hợp tác" (domain); mảng rỗng là mọi trạng thái.
    trang_thai: f.trang_thai ?? ['dang_hop_tac'],
    ke_toan: !!f.ke_toan,
    loai_kh: f.loai_kh ?? '',
    nv_id: f.nv_id ?? '',
    co_mst: !!f.co_mst,
    bo_no_qua_han: !!f.bo_no_qua_han,
    oa_mien_phi: !!f.oa_mien_phi,
    khong_nhan_ngay: String(f.khong_nhan_ngay ?? 0),
    noi_dung_oa: cd?.noi_dung_oa ?? '',
    lich: cd?.lich ?? 'ngay',
    hen_luc: gioVnTuIso(cd?.hen_luc ?? null),
    moi_ngay: cd?.moi_ngay ? String(cd.moi_ngay) : '',
  };
}

const soNguyen = (s: string, max: number): number | null => {
  const t = s.trim();
  if (!t) return 0;
  const n = Number(t);
  return /^\d+$/.test(t) && n <= max ? n : null;
};

/** Thân gửi đi; `null` khi còn ô số sai hoặc chưa chọn mẫu. Tên được để trống khi chỉ xem trước. */
export function thanCd(v: NhapCd): S['ZnsCampaignCreate'] | null {
  const khong_nhan_ngay = soNguyen(v.khong_nhan_ngay, 3650);
  const moi_ngay = v.lich === 'chia_dot' ? soNguyen(v.moi_ngay, 100_000) : 0;
  if (!v.template_id || khong_nhan_ngay === null || moi_ngay === null) return null;
  return {
    ten: v.ten.trim(),
    template_id: v.template_id,
    tham_so: Object.fromEntries(
      Object.entries(v.tham_so)
        .map(([k, x]) => [k, x.trim()])
        .filter(([, x]) => x),
    ),
    bo_loc: {
      trang_thai: v.trang_thai,
      khong_nhan_ngay,
      ...(v.ke_toan ? { ke_toan: true } : {}),
      ...(v.loai_kh ? { loai_kh: v.loai_kh } : {}),
      ...(v.nv_id ? { nv_id: v.nv_id } : {}),
      ...(v.co_mst ? { co_mst: true } : {}),
      ...(v.bo_no_qua_han ? { bo_no_qua_han: true } : {}),
      ...(v.oa_mien_phi ? { oa_mien_phi: true } : {}),
    },
    noi_dung_oa: v.noi_dung_oa.trim(),
    lich: v.lich,
    hen_luc: v.lich === 'ngay' ? null : isoTuGioVn(v.hen_luc),
    moi_ngay,
  };
}

/** Bộ lọc viết thành câu, để thấy rõ ai nhận. */
export function moTaBoLoc(f: S['ZnsFilter'], tenNv: (id: string) => string): string[] {
  const tt = f.trang_thai ?? ['dang_hop_tac'];
  const ra = [
    tt.length
      ? `Trạng thái khách: ${tt.map((m) => nhan('TT_KH', m)).join(', ')}`
      : 'Khách ở mọi trạng thái (kể cả đã ngừng)',
  ];
  if (f.ke_toan) ra.push('Chỉ khách có dịch vụ kế toán');
  if (f.loai_kh) ra.push(`Loại khách: ${nhan('LOAI_KH', f.loai_kh)}`);
  if (f.nv_id) ra.push(`Nhân viên phụ trách: ${tenNv(f.nv_id)}`);
  if (f.co_mst) ra.push('Chỉ khách có mã số thuế');
  ra.push('Loại khách đã từ chối tin quảng bá ZNS');
  if (f.khong_nhan_ngay) {
    ra.push(`Loại khách đã nhận tin chiến dịch trong ${f.khong_nhan_ngay} ngày`);
  }
  if (f.bo_no_qua_han) ra.push('Loại khách còn nợ quá hạn');
  ra.push(
    f.oa_mien_phi
      ? 'Khách đang trong cửa sổ Zalo OA nhận tin OA miễn phí thay ZNS'
      : 'Mọi người nhận đều qua ZNS có phí',
  );
  return ra;
}

export function moTaLich(
  cd: Pick<S['ZnsCampaign'], 'lich' | 'hen_luc' | 'moi_ngay'>,
  luc: (iso: string) => string,
): string {
  if (cd.lich === 'ngay') return 'Gửi ngay sau khi duyệt';
  if (cd.lich === 'hen') return `Hẹn gửi lúc ${cd.hen_luc ? luc(cd.hen_luc) : '—'}`;
  const tu = cd.hen_luc ? `, bắt đầu ${luc(cd.hen_luc)}` : '';
  return `Chia đợt ${cd.moi_ngay} tin mỗi ngày${tu}`;
}

export const dong = (v: number) => `${viet_tien(v)} đ`;

/** Ngân sách còn cho chiến dịch: phần nhỏ hơn giữa ngân sách chiến dịch và ngân sách tháng. */
export const conNganSach = (c: S['ZnsSettings']): number =>
  Math.max(0, Math.min(c.chien_dich - c.da_dung.chien_dich, c.ngan_sach - c.da_dung.thang));

export function dongChiPhi(x: {
  zns: number;
  oa: number;
  chi_phi: number;
  con: number | null;
}): string[] {
  const ra = [
    `${x.zns} tin ZNS có phí, chi phí ước tính ${dong(x.chi_phi)}`,
    `${x.oa} tin Zalo OA miễn phí`,
  ];
  if (x.con !== null) {
    ra.push(
      `Ngân sách chiến dịch còn ${dong(x.con)}${x.chi_phi > x.con ? ' – KHÔNG ĐỦ, sẽ không duyệt được' : ''}`,
    );
  }
  return ra;
}

/** Số tin còn lại nhiều nhất khi tiếp tục; tin ZNS có phí không quá số này. */
export function conLaiCd(
  cd: Pick<S['ZnsCampaign'], 'uoc_tinh' | 'uoc_oa' | 'tong_ket'>,
  don_gia: number,
): { tin: number; zns: number; chi_phi: number } {
  const tin = Math.max(0, cd.uoc_tinh + cd.uoc_oa - cd.tong_ket.da_gui);
  const zns = Math.min(tin, cd.uoc_tinh);
  return { tin, zns, chi_phi: zns * don_gia };
}

/** Gợi ý cho ô tham số mẫu: để trống thì API lấy gì. */
export function goiYThamSo(ghep: string | undefined): string {
  if (!ghep) return 'Bắt buộc nhập: mẫu chưa ghép trường nào.';
  const bien = /^\{(\w+)\}$/.exec(ghep)?.[1];
  if (bien && ['TenKH', 'MaKH', 'MST', 'Ngay'].includes(bien)) {
    return `Để trống thì lấy theo từng khách: ${TRUONG_ZNS[bien as keyof typeof TRUONG_ZNS]}.`;
  }
  if (/\{\w+\}/.test(ghep)) return `Bắt buộc nhập: chiến dịch không tự điền được ${ghep}.`;
  return `Để trống thì dùng “${ghep}”.`;
}

/** Tham số của mẫu: tên Zalo khai và tên đã ghép (API điền theo các khóa đã ghép). */
export const thamSoMau = (m: Pick<S['ZnsTemplate'], 'tham_so' | 'ghep_truong'> | undefined) =>
  m ? [...new Set([...m.tham_so, ...Object.keys(m.ghep_truong)])] : [];

export const nhanMau = (m: S['ZnsTemplate']): string =>
  [
    m.ten ?? m.template_id,
    m.don_gia > 0 ? `${dong(m.don_gia)}/tin` : 'chưa có đơn giá',
    m.da_duyet ? null : 'chưa được Zalo duyệt',
  ]
    .filter(Boolean)
    .join(' · ');

export type HanMuc = S['ZnsQuota']['han_muc'];

export const chuHanMuc = (h: HanMuc | undefined): string =>
  h ? `còn ${viet_tien(h.con)} / ${viet_tien(h.tong)} tin` : '—';

/** `zns_cdPreview_.quotaDu`: một ngày cần gửi nhiều nhất bấy nhiêu tin. Không biết hạn mức thì không kết luận. */
export function duHanMuc(
  h: HanMuc | undefined,
  zns: number,
  lich: Lich,
  moi_ngay: number,
): boolean | null {
  if (!h) return null;
  return h.con >= (lich === 'chia_dot' && moi_ngay > 0 ? Math.min(zns, moi_ngay) : zns);
}

export function chuDuHanMuc(
  h: HanMuc | undefined,
  zns: number,
  lich: Lich,
  moi_ngay: number,
): string {
  const du = duHanMuc(h, zns, lich, moi_ngay);
  if (du === null) return '—';
  return du ? `Đủ (${chuHanMuc(h)})` : `Không đủ (${chuHanMuc(h)})`;
}

export const KENH_TIN: Record<S['ZnsMessage']['kenh'], string> = {
  zns: 'ZNS',
  oa: 'Tin OA miễn phí',
  thu: 'Gửi thử',
};

export const MAU_TIN: Record<S['ZnsMessage']['trang_thai'], MauNhan> = {
  dang_cho: 'thuong',
  thanh_cong: 'tot',
  loi: 'xau',
  khong_ro: 'canh',
  chan: 'canh',
};

const LY_DO: Record<string, string> = {
  khong_con_khach: 'Khách không còn trên hệ thống',
  doi_trang_thai: 'Khách đã đổi trạng thái, không còn khớp bộ lọc',
  tu_choi: 'Khách đã từ chối tin quảng bá',
  doi_so: 'Số điện thoại đã chốt không còn là của khách',
  dong_cua_so: 'Cửa sổ Zalo OA đã đóng',
  khach_da_nhan: 'Khách đã nhận qua kênh khác',
  chua_ket_noi: 'Chưa kết nối Zalo OA',
  zalo_mang: 'Không kết nối được Zalo',
  het_han: 'Quá hạn gửi',
  tien_trinh_dung: 'Máy chủ dừng giữa lúc gửi',
};

/** Lý do bị chặn hoặc lỗi của một tin; mã chưa biết thì hiện nguyên mã. */
export function lyDoTin(t: Pick<S['ZnsMessage'], 'ghi_chu' | 'ma_loi'>): string {
  const ma = t.ghi_chu || t.ma_loi;
  if (!ma) return '—';
  return LY_DO[ma] ?? ma;
}
