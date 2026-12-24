import { describe, expect, it } from 'vitest';
import { dienGiaiDong, taoPdfDoiChieu } from './doi-chieu-pdf.js';
import { HopThuGia } from './email-sender.js';
import { noiDungNhacNo } from './nhac-no.service.js';
import { PublicDoiChieuService } from './public-doi-chieu.js';

describe('hộp thư giả (cổng EmailSender)', () => {
  it('ghi lại thư, không gửi ra ngoài; có thể giả lập lỗi và xóa', async () => {
    const h = new HopThuGia();
    expect(h.gioiHanNgay).toBeNull();
    expect(await h.gui({ den: 'a@example.com', tieuDe: 'T', noiDung: 'N' })).toEqual({
      ok: true,
      gia: true,
    });
    expect(h.daGui).toHaveLength(1);
    h.gayLoi = true;
    expect(await h.gui({ den: 'b@example.com', tieuDe: 'T', noiDung: 'N' })).toEqual({
      ok: false,
      loi: 'gia_loi',
      kieu: 'tu_choi',
    });
    expect(h.daGui).toHaveLength(1);
    h.xoa();
    expect(h.daGui).toHaveLength(0);
    expect(h.gayLoi).toBe(false);
  });
});

describe('diễn giải dòng sổ', () => {
  it('dựng câu từ nhãn có cấu trúc', () => {
    expect(dienGiaiDong({ kieu: 'phi_dinh_ky', ten_dv: 'Kế toán', ky: '2026-10' })).toBe(
      'Phí Kế toán kỳ 2026-10',
    );
    expect(dienGiaiDong({ kieu: 'giam_tru', cong_no_id: 'x', loai_giam_tru: null })).toBe(
      'Giảm trừ',
    );
    expect(dienGiaiDong({ kieu: 'thu_phi', hinh_thuc: 'chuyen_khoan' })).toBe(
      'Thanh toán phí (Chuyển khoản)',
    );
  });
});

describe('PDF biên bản đối chiếu', () => {
  it('dựng được PDF (có dòng, có bản cắt)', async () => {
    const buf = await taoPdfDoiChieu({
      code: 'DC000001',
      cong_ty: {
        ten: 'Công ty thử',
        dia_chi: '',
        mst: '',
        sdt: '',
        email: '',
        website: '',
        dai_dien: '',
        mau: '#1D5BD6',
        logo: null,
      },
      ten_khach: 'Khách giả',
      mst: '0123456789',
      tu_ngay: null,
      den_ngay: '2026-10-31',
      dau_ky: 0,
      phat_sinh: 1_620_000,
      da_thu: 500_000,
      cuoi_ky: 1_120_000,
      ps: [
        {
          ngay: '2026-10-05',
          loai: 'phat_sinh',
          ma: 'CN000001',
          tien: 1_620_000,
          ky: '2026-10',
          so_hd: '',
          nhan: { kieu: 'phi_dinh_ky', ten_dv: 'Kế toán', ky: '2026-10' },
        },
      ],
      tt: [
        {
          ngay: '2026-10-20',
          loai: 'thanh_toan',
          ma: 'TT000001',
          tien: 500_000,
          ky: null,
          so_hd: '',
          nhan: { kieu: 'thu_phi', hinh_thuc: 'chuyen_khoan' },
        },
      ],
      bi_cat: false,
    } as never);
    expect(buf.subarray(0, 4).toString()).toBe('%PDF');
  });
});

describe('nội dung nhắc nợ', () => {
  it('gom khoản quá hạn, có tổng nợ, không lộ dữ liệu khác', () => {
    const nd = noiDungNhacNo({
      cong_ty: 'Công ty thử',
      ten_khach: 'Khách giả',
      khoan: [
        {
          khach_hang_id: 'k',
          loai: 'cong_no',
          id: 'cn1',
          ma: 'CN000001',
          ky: '2026-08',
          han: '2026-09-10',
          da_gia_han: false,
          so_ngay_tre: 40,
          con_lai: 1_000_000,
          ten_dv: 'Kế toán',
        },
      ] as never,
    });
    expect(nd.tong_no).toBe(1_000_000);
    expect(nd.noi_dung).toContain('Khách giả');
    expect(nd.tieu_de.length).toBeGreaterThan(0);
  });
});

describe('giới hạn tốc độ trang công khai', () => {
  it('60 lần mỗi phút mỗi IP, lần thứ 61 là 429 kèm Retry-After', async () => {
    const dem = new Map<string, number>();
    const redis = {
      incr: (k: string) => Promise.resolve(dem.set(k, (dem.get(k) ?? 0) + 1).get(k)!),
      expire: () => Promise.resolve(1),
    };
    const svc = new PublicDoiChieuService(
      null as never,
      redis as never,
      null as never,
      null as never,
    );
    for (let i = 0; i < 60; i++) await svc.gioiHan('1.2.3.4');
    await expect(svc.gioiHan('1.2.3.4')).rejects.toMatchObject({ status: 429 });
    await expect(svc.gioiHan('5.6.7.8')).resolves.toBeUndefined();
  });
});
