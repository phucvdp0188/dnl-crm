/** Phần không có hàm cũ để so bằng golden: hàm mới của S7-M2 và các nhánh biên. */
import { describe, expect, it } from 'vitest';
import {
  chuan_hoa_cau_hinh,
  cot_cua_mau,
  diem_bang_viec,
  kiem_cau_hinh,
  gui_duyet_viec,
  tai_khoan_doi_chieu,
  tick_doi_chieu,
  tra_lai_viec,
  ten_cot_tu_mau,
  tim_mau_pmkt,
  xac_nhan_viec,
  xep_loai_kpi,
  type MauChoBang,
} from './bang-viec.js';
import {
  chon_quy_trinh,
  chot_co_quy_trinh,
  nguoi_duyet_cap_1,
  phieu_dong_duoc_qua_bang_viec,
  QUY_TRINH_MAC_DINH,
  type CoQuyTrinh,
} from './bao-cao-thue.js';
import { kiem_khoa_so, ky_nhap_lieu_mac_dinh, mo_khoa_so } from './khoa-so.js';
import { canh_bao_lech_han, han_nop_to_khai, type DongLich } from './lich-nghia-vu.js';
import { MA_QUYEN, MA_QUYEN_BANG_VIEC_MOI } from './phan-quyen.js';
import {
  doan_danh_muc,
  doc_quy_tac_chung_tu,
  han_cua_ky,
  ky_va_han_cua_mau,
  loai_chung_tu_cua_khach,
  xet_buoc_nhap_lieu,
  BUOC_NHAP_LIEU_MAC_DINH,
  QUY_TAC_CHUNG_TU_MAC_DINH,
  type KhachSinhViec,
} from './viec-dinh-ky.js';

const KHONG_LE = new Set<string>();

const khach: KhachSinhViec = {
  ma: 'KH1',
  trang_thai: 'dang_hop_tac',
  ngay_bat_dau: null,
  ky_ke_khai_thue: 'thang',
  co_lao_dong: null,
  co_xnk: null,
  linh_vuc: 'dich_vu',
  nv_phu_trach: 'u1',
};

describe('hạn theo kỳ (Q2)', () => {
  it('mốc cộng tháng của mẫu năm là tháng sinh việc của năm sau', () => {
    const mau = { thang_sinh: 3, han_ngay: 31, han_cong_thang: 0 };
    expect(han_cua_ky(mau, '2026', KHONG_LE)).toBe('2027-03-31');
  });

  it('sinh đúng lịch hay sinh bù đều ra cùng một hạn', () => {
    const mau = {
      chu_ky: 'quy' as const,
      thang_sinh: null,
      ngay_sinh: 5,
      han_ngay: 30,
      han_cong_thang: 0,
    };
    const dung_lich = ky_va_han_cua_mau(mau, '2027-01-05', KHONG_LE)!;
    expect(dung_lich.han).toBe(han_cua_ky(mau, dung_lich.ky, KHONG_LE));
  });

  it('chu kỳ sự vụ không tự sinh', () => {
    const mau = {
      chu_ky: 'su_vu' as const,
      thang_sinh: null,
      ngay_sinh: null,
      han_ngay: null,
      han_cong_thang: null,
    };
    expect(ky_va_han_cua_mau(mau, '2026-12-10', KHONG_LE)).toBeNull();
  });
});

describe('chứng từ và bước nhập liệu', () => {
  it('chỉnh riêng "bỏ" thắng "thêm"', () => {
    const k = { ...khach, bo_chung_tu: { them: ['Bảng lương', 'Khác'], bo: ['Bảng lương'] } };
    expect(loai_chung_tu_cua_khach(k, ['Bảng lương', 'Khác', 'Tờ khai hải quan'])).toEqual([
      'Khác',
    ]);
  });

  it('cho biết lý do áp dụng bước', () => {
    const r = xet_buoc_nhap_lieu({
      buoc: BUOC_NHAP_LIEU_MAC_DINH,
      khach: { ...khach, nhap_lieu_rieng: { them: ['Tính giá thành'], bo: ['Lương nhân viên'] } },
      ky: null,
      tai_khoan: ['1121'],
    });
    const buoc = (t: string) => r.find((x) => x.t === t)!;
    expect(buoc('Tính giá thành')).toMatchObject({ ap_dung: true, rieng: 'them' });
    expect(buoc('Lương nhân viên')).toMatchObject({ ap_dung: false, rieng: 'bo' });
    expect(buoc('Hạch toán sổ phụ ngân hàng')).toMatchObject({
      ap_dung: true,
      theo_tai_khoan: true,
      rieng: null,
    });
    expect(buoc('Khấu hao tài sản cố định').theo_quy_tac).toBe(false);
  });

  it.each([
    ['Gia hạn chữ ký số', 'Chữ ký số'],
    ['Phát hành hóa đơn', 'Hóa đơn'],
    ['Báo tăng/giảm lao động', 'Bảo hiểm'],
    ['Tờ khai thuế', 'Thuế'],
    ['Báo cáo tài chính', 'Kế toán'],
    ['Đăng ký thay đổi', 'Pháp lý – ĐKKD'],
    ['Gọi khách', ''],
  ])('đoán danh mục: %s', (ten_viec, dm) => {
    expect(doan_danh_muc({ loai_bc: null, ten_viec })).toBe(dm);
  });
});

describe('cảnh báo lệch hạn (Q4)', () => {
  const dong: DongLich = {
    chu_ky: 'thang',
    thang: null,
    ngay: '20',
    khong_lui: false,
    nam_tu: null,
    nam_den: null,
  };

  it('khớp hạn thì không cảnh báo', () => {
    // 20/12/2026 là Chủ nhật.
    expect(canh_bao_lech_han('2026-12-21', dong, KHONG_LE)).toBeNull();
  });

  it('lệch thì nêu hạn theo lịch', () => {
    expect(canh_bao_lech_han('2026-12-25', dong, KHONG_LE)).toEqual({
      han_viec: '2026-12-25',
      han_lich: ['2026-12-21'],
    });
  });

  it('lịch không có hạn trong tháng đó thì bỏ qua', () => {
    expect(canh_bao_lech_han('2026-11-25', { ...dong, thang: '12' }, KHONG_LE)).toBeNull();
  });

  it('tờ khai thiếu dữ liệu trả chuỗi rỗng', () => {
    expect(han_nop_to_khai({ kieu: 'M', ky: 'sai' }, KHONG_LE)).toBe('');
  });
});

describe('cấu hình Bảng việc', () => {
  const mau: MauChoBang[] = [
    {
      ma: 'M1',
      ten_viec: 'Nhập liệu phần mềm kế toán hằng tháng',
      loai_bc: null,
      danh_muc: null,
      chu_ky: 'thang',
      kich_hoat: true,
    },
  ];

  it('cấu hình mặc định qua được kiểm tra', () => {
    expect(() => kiem_cau_hinh(chuan_hoa_cau_hinh({}, mau))).not.toThrow();
  });

  it('chuẩn hóa lại không đổi', () => {
    const c = chuan_hoa_cau_hinh({}, mau);
    expect(c.pmkt_mau).toBe('M1');
    expect(cot_cua_mau(c, 'M1')).toMatchObject({ ten: 'Nhập liệu PMKT', duyet: true });
    expect(cot_cua_mau(c, null)).toBeNull();
    expect(cot_cua_mau(c, 'khong-co')).toBeNull();
  });

  it('tên cột bỏ chữ chỉ chu kỳ', () => {
    expect(ten_cot_tu_mau('Tờ khai GTGT theo quý (mẫu 01) -')).toBe('Tờ khai GTGT');
    expect(tim_mau_pmkt([], 'M1')).toBeNull();
  });

  it('không nhóm nào có dữ liệu và không tính chất lượng thì 100 điểm', () => {
    const c = chuan_hoa_cau_hinh({ wCL: 0 }, mau);
    expect(diem_bang_viec({}, c, 100).diem).toBe(100);
  });

  it('chưa khai tài khoản thì không phải đối chiếu', () => {
    expect(tai_khoan_doi_chieu(null, '111')).toEqual([]);
  });

  it.each([
    [90, 'A'],
    [89.9, 'B'],
    [75, 'B'],
    [60, 'C'],
    [59.9, 'D'],
  ])('xếp loại %s → %s', (d, x) => expect(xep_loai_kpi(d)).toBe(x));
});

describe('không tự duyệt và Q8', () => {
  const phai_nop: CoQuyTrinh = {
    can_duyet_gd: false,
    can_duyet_kh: false,
    can_xac_nhan: false,
    can_nop_cq: true,
    can_chap_nhan: false,
  };
  const chung = {
    trang_thai: 'cho_duyet',
    nguoi_xem: 'u2',
    nguoi_thuc_hien: 'u1',
    co_quyen: true,
    trong_pham_vi: true,
    so_muc: 0,
    muc_da_tick: [],
    ngay_gui_duyet: null,
    luc: '2026-12-10 08:00:00',
    bao_cao: null,
  };

  it('chính người làm không xác nhận được dù đủ quyền', () => {
    expect(() => xac_nhan_viec({ ...chung, nguoi_xem: 'u1' })).toThrow('Không tự duyệt');
  });

  it.each([{ co_quyen: false }, { trong_pham_vi: false }])('thiếu %o thì chặn', (thieu) => {
    expect(() => xac_nhan_viec({ ...chung, ...thieu })).toThrow('không có quyền');
  });

  it('phiếu đã hoàn tất thì không đụng lại', () => {
    const r = xac_nhan_viec({
      ...chung,
      bao_cao: { trang_thai: 'hoan_tat', co: phai_nop, quy_trinh: QUY_TRINH_MAC_DINH },
    });
    expect(r).toMatchObject({ ngay_hoan_thanh: '2026-12-10', hoan_tat_bao_cao: false });
  });

  const co: CoQuyTrinh = chot_co_quy_trinh(QUY_TRINH_MAC_DINH);

  const bam_hoan_thanh = {
    ...chung,
    trang_thai_muon: 'hoan_thanh' as const,
    checklist: [],
    tk_chua_doi_chieu: [],
  };

  it('người duyệt bấm Hoàn thành cũng không đi vòng qua Q8', () => {
    expect(() =>
      gui_duyet_viec({
        ...bam_hoan_thanh,
        bao_cao: { trang_thai: 'da_duyet', co: phai_nop, quy_trinh: QUY_TRINH_MAC_DINH },
      }),
    ).toThrow('luồng Báo cáo');
  });

  it('người làm bấm Hoàn thành thì chỉ gửi duyệt, dù có quyền duyệt', () => {
    expect(gui_duyet_viec({ ...bam_hoan_thanh, trang_thai: 'dang_lam', nguoi_xem: 'u1' })).toBe(
      'gui_duyet',
    );
  });

  it('việc đã hoàn thành bấm Hoàn thành lại thì không đổi gì', () => {
    const r = gui_duyet_viec({
      ...bam_hoan_thanh,
      trang_thai: 'hoan_thanh',
      nguoi_xem: 'u1',
      bao_cao: null,
    });
    expect(r).toBe('giu_nguyen');
  });

  it('trả lại: bỏ cả người và giờ tick, tính lại tiến độ', () => {
    const tick = { xong: true, nguoi_tick: 'u1', luc: '2026-12-09T01:00:00Z' };
    const tra = {
      ...chung,
      ly_do: 'sai số',
      buoc_sai: [1],
      doi_chieu: {},
      tk_sai: [],
      so_lan_tra_lai: 0,
    };
    const r = tra_lai_viec({ ...tra, checklist: [tick, tick] });
    expect(r.checklist).toEqual([tick, { xong: false, nguoi_tick: null, luc: null }]);
    expect(r.tien_do).toBe(50);
    expect(tra_lai_viec({ ...tra, checklist: [] }).tien_do).toBeNull();
  });

  it('tick đối chiếu: không có quyền hoặc tháng đã khóa thì chặn', () => {
    const tick = {
      duoc_sua: true,
      ky: '2026-11',
      khoa: null,
      trang_thai_viec: 'dang_lam',
      can: ['111'],
      hien_tai: {},
      tai_khoan: '111',
      xong: true,
      nguoi: 'u1',
      luc: '2026-12-10 08:00:00',
    };
    expect(() => tick_doi_chieu({ ...tick, duoc_sua: false })).toThrow('không có quyền');
    expect(() =>
      tick_doi_chieu({ ...tick, khoa: { trang_thai: 'da_khoa', ngay_khoa: null } }),
    ).toThrow('đã khóa sổ');
  });

  it('phiếu đã gửi xét theo cờ chốt, phiếu nháp xét theo quy trình', () => {
    const quy_trinh = { ...QUY_TRINH_MAC_DINH, duyet_kh: true };
    expect(phieu_dong_duoc_qua_bang_viec({ trang_thai: 'cho_tn_duyet', co, quy_trinh })).toBe(true);
    expect(phieu_dong_duoc_qua_bang_viec({ trang_thai: 'nhap', co, quy_trinh })).toBe(false);
    expect(phieu_dong_duoc_qua_bang_viec({ trang_thai: 'hoan_tat', co, quy_trinh })).toBe(true);
  });

  it('quy trình dòng chung và người duyệt cấp 1', () => {
    const dong = { ...QUY_TRINH_MAC_DINH, loai_bc: 'A', tinh_trang_ps: null };
    expect(chon_quy_trinh([dong], 'A', 'co_phat_sinh')).toBe(dong);
    expect(nguoi_duyet_cap_1(null, null)).toBeNull();
  });
});

describe('khóa sổ: phạm vi', () => {
  const khoa = { trang_thai: 'da_khoa' as const, ngay_khoa: null };

  it('ngoài phạm vi thì không khóa, không mở', () => {
    expect(() =>
      kiem_khoa_so({ co_quyen: true, trong_pham_vi: false, khoa: null, trang_thai_viec: null }),
    ).toThrow('ngoài phạm vi');
    expect(() =>
      mo_khoa_so({
        co_quyen: true,
        trong_pham_vi: false,
        khoa,
        ly_do: 'x',
        trang_thai_viec: null,
      }),
    ).toThrow('ngoài phạm vi');
  });

  it('mở khóa khi không có việc thì chỉ ghi lý do', () => {
    const r = mo_khoa_so({
      co_quyen: true,
      trong_pham_vi: true,
      khoa,
      ly_do: ` ${'a'.repeat(400)} `,
      trang_thai_viec: null,
    });
    expect(r.viec).toBeNull();
    expect(r.ly_do).toHaveLength(300);
  });

  it('tháng 1 mặc định mở tháng 12 năm trước', () => {
    expect(ky_nhap_lieu_mac_dinh('2027-01-02')).toBe('2026-12');
  });
});

describe('quyền mới của Bảng việc (Q13)', () => {
  it('5 mã BV_* đã gộp vào MA_QUYEN, nhân viên và khách không có mã nào', () => {
    expect(MA_QUYEN_BANG_VIEC_MOI.map((q) => q.ma)).toEqual([
      'BV_DUYET',
      'BV_KHOASO',
      'BV_MOKHOA',
      'BV_XEMNHOM',
      'BV_CHOT',
    ]);
    for (const q of MA_QUYEN_BANG_VIEC_MOI) {
      expect(MA_QUYEN).toContain(q.ma);
      expect([q.mac_dinh.NV, q.mac_dinh.KH]).toEqual(['Không', 'Không']);
    }
  });
});

describe('quy tắc chứng từ từ cài đặt (ct_rules_)', () => {
  it('ghi đè mặc định, đổi nhãn lĩnh vực và điều kiện sang mã', () => {
    const r = doc_quy_tac_chung_tu(
      JSON.stringify({
        'Bảng lương': { lv: [], dk: '' },
        'Sao kê': { lv: ['Dịch vụ'], dk: 'XNK' },
      }),
    );
    expect(r['Bảng lương']).toEqual({ lv: [], dk: '' });
    expect(r['Sao kê']).toEqual({ lv: ['dich_vu'], dk: 'xnk' });
    expect(r['Bảng chấm công']).toEqual({ lv: [], dk: 'ld' });
  });

  it('trống hoặc hỏng thì dùng mặc định', () => {
    for (const v of ['', null, '{', '1', 'null']) {
      expect(doc_quy_tac_chung_tu(v)).toEqual(QUY_TAC_CHUNG_TU_MAC_DINH);
    }
  });
});
