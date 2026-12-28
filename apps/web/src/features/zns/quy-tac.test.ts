import { describe, expect, it } from 'vitest';
import type { S } from '../../lib/kieu';
import { lyDoXacNhanZns, thanCaiDat, tuCaiDat } from './cai-dat-quy-tac';
import {
  conLaiCd,
  conNganSach,
  chuDuHanMuc,
  chuHanMuc,
  dongChiPhi,
  duHanMuc,
  lyDoTin,
  gioVnTuIso,
  goiYThamSo,
  isoTuGioVn,
  moTaBoLoc,
  thanCd,
  thaoTac,
  tuChienDich,
} from './quy-tac';

const me = (id: string, vai: string, ...quyen: S['MaQuyen'][]) => ({
  id,
  permissions: quyen,
  vai_tro: { code: vai },
});
const xem = (trang_thai: S['ZnsCampaign']['trang_thai'], nguoi: ReturnType<typeof me>) =>
  [...thaoTac({ trang_thai, nguoi_tao: 'a' }, nguoi)].sort();

describe('thaoTac', () => {
  const tacGia = me('a', 'QL', 'ZNS_CD', 'ZNS_DUYET');
  const khac = me('b', 'QL', 'ZNS_CD', 'ZNS_DUYET');
  const admin = me('a', 'AD', 'ZNS_CD', 'ZNS_DUYET');

  it('người tạo không tự duyệt, trừ Admin', () => {
    expect(xem('cho_duyet', tacGia)).toEqual(['gui_thu']);
    expect(xem('cho_duyet', khac)).toEqual(['duyet', 'gui_thu', 'tu_choi']);
    expect(xem('cho_duyet', admin)).toContain('duyet');
  });

  it('chỉ người tạo hoặc Admin sửa bản nháp', () => {
    expect(xem('nhap', tacGia)).toEqual(['gui_duyet', 'gui_thu', 'sua', 'xoa']);
    expect(xem('nhap', khac)).toEqual(['gui_duyet', 'gui_thu', 'xoa']);
  });

  it('theo quyền và trạng thái', () => {
    expect(xem('dang_gui', tacGia)).toEqual(['dung', 'gui_thu']);
    expect(xem('dung', tacGia)).toEqual(['gui_thu', 'tiep_tuc']);
    expect(xem('cho_duyet', me('b', 'NV', 'ZNS_DUYET'))).toEqual(['duyet', 'tu_choi']);
    expect(xem('nhap', me('b', 'NV'))).toEqual([]);
  });
});

describe('form chiến dịch', () => {
  it('mặc định: đang hợp tác, 30 ngày, gửi ngay', () => {
    const t = thanCd({ ...tuChienDich(), ten: ' Tết ', template_id: 'M1' });
    expect(t).toEqual({
      ten: 'Tết',
      template_id: 'M1',
      tham_so: {},
      bo_loc: { trang_thai: ['dang_hop_tac'], khong_nhan_ngay: 30 },
      noi_dung_oa: '',
      lich: 'ngay',
      hen_luc: null,
      moi_ngay: 0,
    });
  });

  it('chưa chọn mẫu hoặc ô số sai thì không gửi', () => {
    expect(thanCd(tuChienDich())).toBeNull();
    const v = { ...tuChienDich(), template_id: 'M1' };
    expect(thanCd({ ...v, khong_nhan_ngay: '-1' })).toBeNull();
    expect(thanCd({ ...v, lich: 'chia_dot', moi_ngay: 'x' })).toBeNull();
  });

  it('giờ hẹn là giờ Việt Nam, đổi hai chiều', () => {
    expect(isoTuGioVn('2027-01-05T08:30')).toBe('2027-01-05T08:30:00+07:00');
    expect(gioVnTuIso('2027-01-05T01:30:00.000Z')).toBe('2027-01-05T08:30');
  });

  it('nói rõ khi gửi mọi trạng thái', () => {
    const d = moTaBoLoc({ trang_thai: [] }, () => '');
    expect(d[0]).toContain('mọi trạng thái');
    expect(d).toContain('Mọi người nhận đều qua ZNS có phí');
  });

  it('gợi ý tham số', () => {
    expect(goiYThamSo('{TenKH}')).toContain('theo từng khách');
    expect(goiYThamSo('{SoTien}')).toContain('Bắt buộc');
    expect(goiYThamSo(undefined)).toContain('Bắt buộc');
    expect(goiYThamSo('Chúc mừng')).toContain('Chúc mừng');
  });
});

describe('chi phí', () => {
  it('ngân sách còn lấy phần nhỏ hơn, không âm', () => {
    const c = {
      ngan_sach: 1000,
      chien_dich: 700,
      da_dung: { thang: 900, chien_dich: 100, tu_dong: 800, ngay: 0, so_tin: 1 },
    } as S['ZnsSettings'];
    expect(conNganSach(c)).toBe(100);
    expect(conNganSach({ ...c, ngan_sach: 800 })).toBe(0);
  });

  it('báo không đủ ngân sách', () => {
    expect(dongChiPhi({ zns: 3, oa: 1, chi_phi: 900, con: 500 })[2]).toContain('KHÔNG ĐỦ');
  });

  it('tiếp tục: số còn lại theo danh sách đã chốt', () => {
    const tong_ket = { da_gui: 4 } as S['ZnsCampaign']['tong_ket'];
    expect(conLaiCd({ uoc_tinh: 5, uoc_oa: 1, tong_ket }, 200)).toEqual({
      tin: 2,
      zns: 2,
      chi_phi: 400,
    });
  });
});

describe('cài đặt ZNS', () => {
  const c = {
    ngan_sach: 1000,
    tu_dong: 300,
    chien_dich: 700,
    tran_ngay: 100,
    canh_bao: 80,
    toi_da_khach: 4,
    khong_trung: 3,
    vuot_gap: false,
    vong_gui: false,
    gio_tu: '08:00',
    gio_den: '20:00',
    loai_mau: [{ loai: 'chungTu', ten: 'Chứng từ', mau: '', toi_da: 0 }],
  } as S['ZnsSettings'];
  const goc = tuCaiDat(c);

  it('chỉ gửi ô đã đổi', () => {
    expect(thanCaiDat({ ...goc, tran_ngay: '200' }, goc)).toEqual({
      patch: { tran_ngay: 200 },
      loi: null,
    });
    expect(lyDoXacNhanZns({ ...goc, tran_ngay: '200' }, goc, c)).toEqual([]);
  });

  it('chặn phần vượt ngân sách tháng và ô không phải số', () => {
    expect(thanCaiDat({ ...goc, tu_dong: '400' }, goc).loi).toContain('ngân sách tháng');
    expect(thanCaiDat({ ...goc, tran_ngay: '' }, goc).loi).toContain('Trần chi');
  });

  it('hỏi lại khi bật vòng gửi hoặc gán mẫu', () => {
    const v = { ...goc, vong_gui: true, loai_mau: [{ loai: 'chungTu', mau: 'M1', toi_da: '0' }] };
    const ly = lyDoXacNhanZns(v, goc, c);
    expect(ly).toHaveLength(2);
    expect(ly[1]).toContain('Chứng từ');
  });
});

describe('hạn mức Zalo và nhật ký', () => {
  const h = { tong: 500, con: 100 };
  it('chia đợt chỉ cần đủ cho một ngày', () => {
    expect(duHanMuc(h, 200, 'ngay', 0)).toBe(false);
    expect(duHanMuc(h, 200, 'chia_dot', 100)).toBe(true);
    expect(duHanMuc(h, 100, 'ngay', 0)).toBe(true);
  });
  it('không biết hạn mức thì không kết luận', () => {
    expect(duHanMuc(null, 1, 'ngay', 0)).toBeNull();
    expect(chuHanMuc(undefined)).toBe('—');
    expect(chuDuHanMuc(null, 1, 'ngay', 0)).toBe('—');
    expect(chuDuHanMuc(h, 101, 'ngay', 0)).toBe('Không đủ (còn 100 / 500 tin)');
  });
  it('lý do: ưu tiên ghi chú, mã lạ giữ nguyên', () => {
    expect(lyDoTin({ ghi_chu: 'tu_choi', ma_loi: null })).toBe('Khách đã từ chối tin quảng bá');
    expect(lyDoTin({ ghi_chu: null, ma_loi: '-216' })).toBe('-216');
    expect(lyDoTin({ ghi_chu: null, ma_loi: null })).toBe('—');
  });
});
