import { describe, expect, it } from 'vitest';
import {
  docZnsDuLieu,
  dongZnsDuLieu,
  hanToken,
  lyDoXacNhan,
  moTaCuaSo,
  nhapTuCauHinh,
  taoPatch,
} from './quy-tac';

const NOW = Date.parse('2026-12-17T00:00:00Z');
const sau = (ngay: number) => new Date(NOW + ngay * 86_400_000).toISOString();

describe('hạn token Zalo', () => {
  it('chưa kết nối', () => {
    expect(hanToken(null, NOW, 'refresh').nhan).toBe('Chưa có');
  });

  it('access hết hạn chỉ cảnh báo, refresh hết hạn phải kết nối lại', () => {
    expect(hanToken(sau(-1), NOW, 'access').mau).toBe('canh');
    expect(hanToken(sau(-1), NOW, 'refresh')).toMatchObject({ mau: 'xau' });
    expect(hanToken(sau(-1), NOW, 'refresh').nhan).toContain('kết nối lại');
  });

  it('refresh dưới 7 ngày thì cảnh báo; access còn hạn là bình thường', () => {
    expect(hanToken(sau(6), NOW, 'refresh').mau).toBe('canh');
    expect(hanToken(sau(8), NOW, 'refresh').mau).toBe('tot');
    expect(hanToken(sau(1), NOW, 'access').mau).toBe('tot');
  });
});

describe('cửa sổ tư vấn', () => {
  const c = { da_lien_ket: true, mo: true, con_gio: 30, het_luc: sau(1) };
  it('mở, đóng, chưa liên kết', () => {
    expect(moTaCuaSo(c)).toContain('còn 30 giờ');
    expect(moTaCuaSo({ ...c, mo: false })).toContain('Đã đóng');
    expect(moTaCuaSo({ ...c, da_lien_ket: false })).toBe('Chưa liên kết');
    expect(moTaCuaSo({ ...c, con_gio: null })).toBe('Đang mở');
  });
});

describe('cấu hình gửi Zalo', () => {
  const goc = {
    so_ngay: 7,
    an_toan_gio: 1,
    giu_ket_noi: false,
    gio_tu: '08:00',
    gio_den: '20:00',
    uu_tien_sau: 3,
    zns_mau: '',
    zns_du_lieu: { ten: 'x' },
    nhac_no_qua_zalo: false,
    bang_kenh: [
      {
        loai: 'chat',
        ten: 'Chat',
        nhom: 'kh',
        vai_tro: '',
        zalo: true,
        email: 'loi',
        zns: 'khong',
      },
      {
        loai: 'nhac_no',
        ten: 'Nhắc nợ',
        nhom: 'kh',
        vai_tro: '',
        zalo: false,
        email: 'song_song',
        zns: 'khong',
      },
    ],
  } as const;
  const cau = goc as unknown as Parameters<typeof nhapTuCauHinh>[0];

  it('không đổi gì thì patch rỗng', () => {
    const r = taoPatch(cau, nhapTuCauHinh(cau));
    expect(r).toEqual({ patch: {}, loi: null });
  });

  it('chỉ gửi trường đã đổi và dòng bảng kênh đã đổi', () => {
    const n = nhapTuCauHinh(cau);
    n.so_ngay = '10';
    n.nhac_no_qua_zalo = true;
    n.bang_kenh[1] = { ...n.bang_kenh[1]!, zalo: true };
    const { patch } = taoPatch(cau, n);
    expect(patch).toEqual({
      so_ngay: 10,
      nhac_no_qua_zalo: true,
      bang_kenh: [{ loai: 'nhac_no', zalo: true, email: 'song_song', zns: 'khong' }],
    });
  });

  it('báo lỗi ô sai, không gửi trường đó', () => {
    const n = nhapTuCauHinh(cau);
    n.so_ngay = '99';
    n.gio_tu = '8h';
    const r = taoPatch(cau, n);
    expect(r.patch).toEqual({});
    expect(r.loi).not.toBeNull();
  });

  it('chỉ hỏi xác nhận khi bật thêm đường gửi', () => {
    const n = nhapTuCauHinh(cau);
    expect(lyDoXacNhan(cau, n)).toEqual([]);
    n.giu_ket_noi = true;
    n.zns_mau = 'MAU1';
    n.bang_kenh[1]!.zalo = true;
    const ly = lyDoXacNhan(cau, n);
    expect(ly).toHaveLength(3);
    expect(ly[2]).toContain('Nhắc nợ');
    // Tắt bớt thì không hỏi.
    const tat = nhapTuCauHinh(cau);
    tat.bang_kenh[0]!.zalo = false;
    tat.bang_kenh[1]!.email = 'khong';
    expect(lyDoXacNhan(cau, tat)).toEqual([]);
  });

  it('đọc dữ liệu ZNS khóa=giá trị, giá trị có thể chứa dấu =', () => {
    expect(docZnsDuLieu('a=1\n\nb = x=y\nxấu')).toEqual({ a: '1', b: 'x=y' });
    expect(dongZnsDuLieu({ a: '1' })).toBe('a=1');
  });
});
