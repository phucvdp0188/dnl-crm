import { describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';
import { SoIssue } from '../issue.js';
import { hash_pbkdf2_cu, hash_sha256_cu } from '../mat-khau.js';
import {
  an_danh,
  an_o,
  BoAnDanh,
  chu_so_kiem_tra_mst,
  COT_AN_DANH,
  COT_GIU_NGUYEN,
} from './anonymize.js';

const KHOA = 'khoa-kiem-thu-an-danh-0123456789abcdef';

function sheet(ten: string, dong: Array<Record<string, string>>): [string, Sheet] {
  return [ten, { ten, cot: Object.keys(dong[0] ?? {}), dong }];
}

describe('BoAnDanh', () => {
  it('giữ định dạng SĐT, CCCD, MST (kể cả chữ số kiểm tra)', () => {
    const bo = new BoAnDanh(KHOA);
    const sdt = bo.thay('sdt', '0912345678');
    expect(sdt).toMatch(/^091\d{7}$/);
    expect(sdt).not.toBe('0912345678');
    expect(bo.thay('cccd', '001234567890')).toMatch(/^001\d{9}$/);
    const mst = bo.thay('mst', '0101234567-001');
    expect(mst).toMatch(/^01\d{8}-\d{3}$/);
    expect(chu_so_kiem_tra_mst(mst.slice(0, 9))).toBe(Number(mst[9]));
    expect(bo.thay('email', 'Ai@Cong-Ty.vn')).toMatch(/@example\.com$/);
  });

  it('cùng gốc → cùng giả, kể cả khi Sheets làm mất số 0 đầu', () => {
    const bo = new BoAnDanh(KHOA);
    const a = bo.thay('mst', '0101234567');
    expect(bo.thay('mst', '0101234567')).toBe(a);
    expect(bo.thay('mst', '101234567')).toBe(a.slice(1));
    expect(bo.thay('sdt', '0912 345 678')).toBe(bo.thay('sdt', '0912345678'));
  });

  it('tất định theo khóa, khác khóa thì khác kết quả', () => {
    expect(new BoAnDanh(KHOA).thay('ten_nguoi', 'Nguyễn Văn A')).toBe(
      new BoAnDanh(KHOA).thay('ten_nguoi', 'Nguyễn Văn A'),
    );
    expect(new BoAnDanh(KHOA + 'x').thay('sdt', '0912345678')).not.toBe(
      new BoAnDanh(KHOA).thay('sdt', '0912345678'),
    );
  });

  it('giữ tính duy nhất', () => {
    const bo = new BoAnDanh(KHOA);
    const goc = Array.from({ length: 2000 }, (_, i) => '09' + String(i).padStart(8, '0'));
    bo.nap_truoc('sdt', goc);
    const gia = new Set(goc.map((s) => bo.thay('sdt', s)));
    expect(gia.size).toBe(goc.length);
  });

  it('không treo khi có hàng nghìn tên công ty cùng tiền tố', () => {
    const bo = new BoAnDanh(KHOA);
    const goc = Array.from({ length: 1500 }, (_, i) => `Công ty TNHH Số ${i}`);
    bo.nap_truoc('ten_dn', goc);
    const gia = goc.map((s) => bo.thay('ten_dn', s));
    expect(new Set(gia).size).toBe(goc.length);
    expect(gia.every((s) => s.startsWith('Công ty TNHH '))).toBe(true);
  });

  it('ô trống giữ trống; khóa ngắn bị từ chối', () => {
    expect(new BoAnDanh(KHOA).thay('ten_nguoi', '')).toBe('');
    expect(() => new BoAnDanh('ngan')).toThrow();
  });
});

describe('an_danh', () => {
  const sheets = new Map([
    sheet('KhachHang', [
      {
        MaKH: 'KH0001',
        TenDN: 'Công ty TNHH Thật',
        MST: '0101234567',
        SDT: '0912345678',
        GhiChu: 'Gọi anh Tuấn 0912345678',
        NV_PhuTrach: 'ND002',
      },
    ]),
    sheet('BaoGia', [
      {
        MaBG: 'BG00001',
        TenKhach: 'Công ty TNHH Thật',
        MST: '0101234567',
        KH_Token: 'bi-mat',
        ChiTiet: '[{"MaDV":"KT01","GhiChu":"riêng tư"}]',
      },
    ]),
    sheet('NguoiDung', [
      {
        MaND: 'ND001',
        TenDangNhap: 'admin',
        MatKhauHash: 'pbkdf2$3000$' + 'a'.repeat(64),
        Salt: 'a1b2c3d4e5f60718',
        HoTen: 'Trần B',
      },
      {
        MaND: 'ND002',
        TenDangNhap: 'tranc',
        MatKhauHash: 'b'.repeat(64),
        Salt: '1.23456789012346E+15',
        HoTen: 'Trần C',
      },
    ]),
    sheet('CH_DichVu', [{ ID: 'G0001', MaDV: 'KT01', TenDV: 'Kế toán trọn gói' }]),
  ]);
  const kq = an_danh(sheets, KHOA, 'matkhau-thu-123', new SoIssue('anonymize'));
  const kh = kq.get('KhachHang')!.dong[0]!;
  const bg = kq.get('BaoGia')!.dong[0]!;
  const nd = kq.get('NguoiDung')!.dong;

  it('thay giá trị cá nhân, giữ mã và tham chiếu', () => {
    expect(kh.MaKH).toBe('KH0001');
    expect(kh.NV_PhuTrach).toBe('ND002');
    expect(kh.TenDN).not.toContain('Thật');
    expect(kh.TenDN).toMatch(/^Công ty TNHH /);
    expect(kh.GhiChu).not.toContain('0912345678');
    expect(kh.GhiChu).not.toContain('Tuấn');
  });

  it('MST và tên khách khớp giữa KhachHang và BaoGia', () => {
    expect(bg.MST).toBe(kh.MST);
    expect(bg.TenKhach).toBe(kh.TenDN);
  });

  it('xóa token, ẩn ghi chú trong JSON, giữ cấu trúc JSON', () => {
    expect(bg.KH_Token).toBe('');
    const ct = JSON.parse(bg.ChiTiet!) as Array<Record<string, string>>;
    expect(ct[0]!.MaDV).toBe('KT01');
    expect(ct[0]!.GhiChu).not.toBe('riêng tư');
  });

  it('thay mật khẩu bằng mật khẩu thử, giữ dạng hash; salt hỏng vẫn hỏng', () => {
    expect(nd[0]!.TenDangNhap).toBe('admin');
    expect(nd[0]!.MatKhauHash).toBe(hash_pbkdf2_cu(nd[0]!.Salt!, 'matkhau-thu-123'));
    expect(nd[1]!.TenDangNhap).toMatch(/^user\d{4}$/);
    expect(nd[1]!.Salt).toBe('1.23456789012346E+15');
    expect(nd[1]!.MatKhauHash).toMatch(/^[0-9a-f]{64}$/);
    expect(nd[1]!.MatKhauHash).not.toBe(hash_sha256_cu('x', 'y'));
  });

  it('bảng cấu hình CH_* giữ nguyên', () => {
    expect(kq.get('CH_DichVu')!.dong[0]).toEqual(sheets.get('CH_DichVu')!.dong[0]);
  });
});

describe('công nợ (S7-CN)', () => {
  const sheets = new Map([
    sheet('CongNo', [
      {
        MaCN: 'CN000001',
        DienGiai: '[DVK00012] Phí kế toán tháng 11 cho anh Tuấn · Thu theo Quý 4/2026',
        LyDoGiamTru: 'Xóa nợ không thu được: khách giải thể (Trần B, 02/11/2026)',
        SoHDXuat: 'C26TAA12345',
      },
      { MaCN: 'CN000002', DienGiai: '[NOCU] Nợ cũ của chị Hoa', LyDoGiamTru: '', SoHDXuat: '' },
    ]),
    sheet('DoiChieuCN', [
      {
        MaDC: 'DC000001',
        Token: 'bi-mat-token',
        KH_Ten: 'Trần B',
        XuLy: 'Đã gọi lại cho khách',
        ChiTiet: '[{"ky":"2026-10","tong":21856000,"ghi_chu":"khách nợ từ tháng 8"}]',
      },
    ]),
    sheet('RuiRoNo', [
      {
        MaRR: 'RR001',
        BuocTiep: 'Gửi văn bản nhắc nợ lần 2',
        NhatKy: '[{"at":"2026-11-11 15:41:01","u":"ND010","t":"Khách hẹn trả cuối tháng"}]',
      },
    ]),
  ]);
  const kq = an_danh(sheets, KHOA, 'matkhau-thu-123', new SoIssue('anonymize'));
  const dong = (ten: string, i = 0) => kq.get(ten)!.dong[i]!;

  it('DienGiai giữ tiền tố [DVK…]/[NOCU] và nhãn thu theo quý, đổi phần chữ', () => {
    const d = dong('CongNo');
    expect(d.DienGiai!.startsWith('[DVK00012] ')).toBe(true);
    expect(d.DienGiai).toMatch(/· Thu theo Quý 4\/2026$/);
    expect(d.DienGiai).not.toContain('anh Tuấn');
    expect(dong('CongNo', 1).DienGiai!.startsWith('[NOCU] ')).toBe(true);
    expect(dong('CongNo', 1).DienGiai).not.toContain('chị Hoa');
  });

  it('LyDoGiamTru giữ nhãn loại giảm trừ để ETL vẫn suy được loai_giam_tru', () => {
    const d = dong('CongNo');
    expect(d.LyDoGiamTru!.startsWith('Xóa nợ không thu được:')).toBe(true);
    expect(d.LyDoGiamTru).not.toContain('Trần B');
    expect(d.SoHDXuat).toMatch(/^[A-Z]\d{2}[A-Z]{3}\d{5}$/);
    expect(d.SoHDXuat).not.toBe('C26TAA12345');
  });

  it('Token bị xóa; JSON giữ số, ngày, kỳ và mã nhưng đổi chữ', () => {
    expect(dong('DoiChieuCN').Token).toBe('');
    expect(dong('DoiChieuCN').KH_Ten).not.toBe('Trần B');
    const ct = JSON.parse(dong('DoiChieuCN').ChiTiet!) as Array<Record<string, unknown>>;
    expect(ct[0]!.ky).toBe('2026-10');
    expect(ct[0]!.tong).toBe(21856000);
    expect(ct[0]!.ghi_chu).not.toContain('tháng 8');
    const nk = JSON.parse(dong('RuiRoNo').NhatKy!) as Array<Record<string, unknown>>;
    expect(nk[0]!.at).toBe('2026-11-11 15:41:01');
    expect(nk[0]!.u).toBe('ND010');
    expect(nk[0]!.t).not.toContain('cuối tháng');
  });
});

describe('việc định kỳ, báo cáo thuế (S7-M2)', () => {
  const bo = new BoAnDanh('khoa-kiem-thu-0123456789abcdef0123456789');

  it.each(Object.keys(COT_GIU_NGUYEN))(
    '%s: mỗi cột được khai là ẩn hoặc giữ nguyên, không cả hai',
    (sheet) => {
      const an = Object.keys(COT_AN_DANH[sheet] ?? {});
      const giu = COT_GIU_NGUYEN[sheet]!;
      expect([...an, ...giu].sort()).toEqual([...TIEU_DE_SHEET[sheet]!].sort());
    },
  );

  it('mọi sheet S7-M2 và Zalo không phải CH_* đều có trong danh sách trên', () => {
    const s7m2 = [
      'HoSoChungTu',
      'BaoCao',
      'BaoCao_LichSu',
      'BaoCao_YeuCau',
      'PMKT_KhoaSo',
      'PMKT_ThongTin',
      'NoThue',
      'NoBaoHiem',
      // K08
      'HoaDonDienTu',
      'KH_CoQuan',
      'CV_EmailKH',
      // S7-M3 lát d
      'ZaloLog',
      'TraoDoi',
      'DeXuat',
      // K26
      'NV_CheDo',
      'L3P_CongThang',
      'KPI_Chot',
      'KPI_KT',
      'ZNS_Mau',
      'ZNS_Gui',
      'ZNS_ChienDich',
    ];
    expect(Object.keys(COT_GIU_NGUYEN).sort()).toEqual(s7m2.sort());
  });

  it('tài khoản nộp tiền: thay số và tên, bỏ hình dạng lạ', () => {
    const tk = (TaiKhoan: string) =>
      an_danh(
        new Map([['KH_CoQuan', { ten: 'KH_CoQuan', cot: ['TaiKhoan'], dong: [{ TaiKhoan }] }]]),
        KHOA,
        'Mat-khau-thu-1',
        new SoIssue('anonymize'),
      ).get('KH_CoQuan')!.dong[0]!.TaiKhoan!;
    const ra = tk('[{"so":"0123456789","nh":"Kho bạc","ten":"Công ty Bí Mật"},"999888777"]');
    expect(ra).not.toMatch(/0123456789|999888777|Bí Mật/);
    expect(ra).toContain('Kho bạc');
    expect(tk('{"so":"0123456789"}')).toBe('[]');
  });

  it('giữ mã trong văn bản, số hiệu tài khoản, thời điểm gửi và số dòng link', () => {
    const cau = an_o(bo, 'van_ban_giu_ma', 'Anh Lê Văn A hỏi về BC000123 và CV000045');
    expect(cau).not.toContain('Lê Văn A');
    expect(cau).toContain('BC000123 CV000045');

    const tk = an_o(bo, 'tk_chi_tiet', '1311 = Công ty Bí Mật\n3311 = Anh Bí Mật').split('\n');
    expect(tk.map((d) => d.split(' = ')[0])).toEqual(['1311', '3311']);
    expect(tk.join(' ')).not.toContain('Bí Mật');

    // Số hiệu có chữ hoặc dấu chấm như quy tắc ETL vẫn giữ; chữ không có số thì không giữ.
    const tk2 = an_o(bo, 'tk_chi_tiet', '1311A = Bí Mật\n131.01: Bí Mật\nTuấn = Bí Mật').split(
      '\n',
    );
    expect(tk2[0]).toMatch(/^1311A = (?!.*Bí Mật)/);
    expect(tk2[1]).toMatch(/^131\.01: (?!.*Bí Mật)/);
    expect(tk2[2]).not.toMatch(/Tuấn|Bí Mật/);
    expect(an_o(bo, 'tk_chi_tiet', 'An = Bí Mật')).not.toContain('An =');

    const moc = an_o(bo, 'moc_gui', '2026-05-02 10:11:12 → khach@congty.vn + ZNS');
    expect(moc.startsWith('2026-05-02 10:11:12 → ')).toBe(true);
    expect(moc.endsWith(' + ZNS')).toBe(true);
    expect(moc).not.toContain('congty');

    const link = an_o(bo, 'ds_link', 'https://x.vn/a\nhttps://x.vn/b').split('\n');
    expect(link).toHaveLength(2);
    expect(link.join()).not.toContain('x.vn');

    expect(an_o(bo, 'ds_nguoi_nhan', 'a@x.vn, Trần Thị B')).not.toMatch(/x\.vn|Trần Thị B/);
    expect(an_o(bo, 'ket_qua_gui', 'Đã gửi')).toBe('Đã gửi');
    expect(an_o(bo, 'ket_qua_gui', 'Lỗi: hộp thư a@x.vn đầy')).toMatch(/^Lỗi: (?!.*x\.vn)/);
  });
});

describe('cột ngoài SCHEMA (đối chiếu 3.16.30, A8)', () => {
  const dong = { MaGTD: 'GTD00001', Serial: 'SERIAL-THAT-123' };
  const issues = new SoIssue('anonymize');
  const kq = an_danh(
    new Map([
      sheet('GioiThieuDT', [dong]),
      sheet('CongViec_LT', [{ MaCV: 'CV000001', CotMoi: 'chữ thật' }]),
    ]),
    KHOA,
    'matkhau-thu-123',
    issues,
  );

  it.each([
    ['GioiThieuDT', 'Serial', 'MaGTD'],
    ['CongViec_LT', 'CotMoi', 'MaCV'],
  ])('%s: bỏ cột lạ %s, giữ %s', (ten, la, giu) => {
    const s = kq.get(ten)!;
    expect(s.cot).toEqual([giu]);
    expect(s.dong[0]).not.toHaveProperty(la);
  });

  it('mỗi cột bỏ một cảnh báo, không chép giá trị', () => {
    expect(issues.ds.filter((i) => i.ma_loi === 'bo_cot_la').map((i) => i.cot)).toEqual([
      'Serial',
      'CotMoi',
    ]);
    expect(JSON.stringify(issues.ds)).not.toContain('SERIAL-THAT');
  });
});

describe('phiếu chi lương nhập tay trong sổ thu chi', () => {
  const phieu = (MaTT: string, o: Record<string, string>) => ({
    MaTT,
    Loai: 'Chi',
    SoTien: '12345000',
    DoiTuong: 'Khác',
    MaDon: '',
    DanhSachCN: '',
    KhoanMuc: '',
    GhiChu: '',
    TenDoiTuong: 'Người Bí Mật',
    ...o,
  });
  const kq = an_danh(
    new Map([
      sheet('ThanhToan', [
        phieu('PT000001', { DoiTuong: 'Nhân viên' }),
        phieu('PT000002', { KhoanMuc: 'Lương chị Bí Mật', SoTien: '7.500.000' }),
        phieu('PT000003', { KhoanMuc: 'Lương & phụ cấp' }),
        phieu('PT000004', { KhoanMuc: 'Thuê văn phòng' }),
        phieu('PT000005', { DoiTuong: 'Nhân viên' }),
        phieu('PT000006', { GhiChu: 'Chi lương', MaDon: 'DH000001' }),
      ]),
      sheet('DeXuat', [{ MaDX: 'DX0001', MaTT: 'PT000005' }]),
    ]),
    KHOA,
    'matkhau-thu-123',
    new SoIssue('anonymize'),
  );
  const [nv, tu_do, goi_y, khac, cua_de_xuat, cua_don] = kq.get('ThanhToan')!.dong;

  it('thay số tiền và thông tin nhận diện', () => {
    for (const d of [nv!, tu_do!, goi_y!]) {
      expect(d.SoTien, d.MaTT).not.toBe('12345000');
      expect(d.SoTien).toMatch(/^\d+000$/);
      expect(d.TenDoiTuong).not.toContain('Bí Mật');
    }
    expect(tu_do!.SoTien).toHaveLength(7);
    expect(tu_do!.KhoanMuc).not.toContain('Bí Mật');
    expect(goi_y!.KhoanMuc).toBe('Lương & phụ cấp');
    // Cùng số gốc → cùng số giả, để tổng theo chứng từ vẫn khớp.
    expect(goi_y!.SoTien).toBe(nv!.SoTien);
  });

  it('phiếu không liên quan, phiếu có chứng từ gốc giữ số', () => {
    for (const d of [khac!, cua_de_xuat!, cua_don!]) expect(d.SoTien, d.MaTT).toBe('12345000');
  });
});
