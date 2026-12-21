import {
  BUOC_NHAP_LIEU_MAC_DINH,
  buoc_cua_viec,
  ma_enum,
  tach_tai_khoan,
  type KhachSinhViec,
} from '@dnl/domain';
import { Faker, base, en, vi } from '@faker-js/faker';
import type { Dong } from '../io.js';
import { TIEU_DE_SHEET } from '../legacy/sheets.js';

/**
 * Dữ liệu giả của việc định kỳ, Bảng việc, báo cáo thuế (S7-M2, ADR-008).
 *
 * Dùng một Faker **riêng** để dãy ngẫu nhiên của `fake.ts` không đổi: e2e của web và bộ golden công nợ
 * dựng trên dữ liệu đó. Chỗ duy nhất sửa sheet đã có: `MaMau`, `Ky`, `MaBC`, `MaNo` của `CongViec`
 * (để việc ↔ phiếu ↔ khoản nợ khớp nhau), thêm dòng `CH_DanhMuc`, và `KhachHang.NhapLieuRieng`.
 *
 * Nhãn là nhãn tiếng Việt của hệ cũ (`Config.js:E`), ghi đúng như dữ liệu export.
 */

const p2 = (n: number) => String(n).padStart(2, '0');
const ma = (tien_to: string, n: number, dem: number) => tien_to + String(n).padStart(dem, '0');

/** Số mẫu việc giả (`M01`…): `CongViec.MaMau` của `fake.ts` rút trong khoảng này. */
const SO_MAU = 22;

interface MauGia {
  ten: string;
  chu_ky: 'Tháng' | 'Quý' | 'Năm' | 'Sự vụ';
  loai_bc?: string;
}

const MAU_DAU: readonly MauGia[] = [
  { ten: 'Thu chứng từ', chu_ky: 'Tháng' },
  { ten: 'Khai thuế GTGT tháng', chu_ky: 'Tháng', loai_bc: 'Tờ khai GTGT' },
  { ten: 'Báo tăng giảm BHXH', chu_ky: 'Tháng', loai_bc: 'Báo cáo BHXH' },
  { ten: 'Nhập liệu PMKT', chu_ky: 'Tháng' },
  { ten: 'Khai thuế GTGT quý', chu_ky: 'Quý', loai_bc: 'Tờ khai GTGT' },
  { ten: 'Lập báo cáo tài chính', chu_ky: 'Năm', loai_bc: 'Báo cáo tài chính' },
  { ten: 'Quyết toán thuế TNCN', chu_ky: 'Năm', loai_bc: 'Quyết toán TNCN' },
  { ten: 'Tạm nộp thuế TNDN', chu_ky: 'Quý' },
];

/** Mẫu việc thứ `i` (0-based). Ngoài danh sách đầu: xen việc tháng và việc sự vụ. */
function mau_thu(i: number): MauGia {
  return (
    MAU_DAU[i] ??
    (i % 3 === 0
      ? { ten: `Việc sự vụ ${i + 1}`, chu_ky: 'Sự vụ' }
      : { ten: `Công việc tháng ${i + 1}`, chu_ky: 'Tháng' })
  );
}

const LOAI_CHUNG_TU = ['Hóa đơn đầu vào', 'Hóa đơn đầu ra', 'Sổ phụ ngân hàng', 'Bảng lương'];
const TAI_KHOAN: ReadonlyArray<readonly [string, string]> = [
  ['111', 'Tiền mặt'],
  ['1111', 'Tiền Việt Nam'],
  ['112', 'Tiền gửi ngân hàng'],
  ['131', 'Phải thu của khách hàng'],
  ['133', 'Thuế GTGT được khấu trừ'],
  ['152', 'Nguyên liệu, vật liệu'],
  ['156', 'Hàng hóa'],
  ['211', 'Tài sản cố định'],
  ['214', 'Hao mòn tài sản cố định'],
  ['331', 'Phải trả cho người bán'],
  ['333', 'Thuế và các khoản phải nộp'],
  ['3331', 'Thuế GTGT phải nộp'],
  ['334', 'Phải trả người lao động'],
  ['338', 'Phải trả, phải nộp khác'],
  ['511', 'Doanh thu bán hàng'],
  ['632', 'Giá vốn hàng bán'],
  ['911', 'Xác định kết quả kinh doanh'],
];

export interface DauVaoViecDinhKy {
  seed: number;
  sheet: Map<string, Dong[]>;
  khach: number;
  /** Số tháng dữ liệu (như công nợ). */
  thang: number;
  nv: readonly string[];
  tn: readonly string[];
  ql: readonly string[];
}

export function sinh_viec_dinh_ky(vao: DauVaoViecDinhKy): void {
  const { sheet } = vao;
  const f = new Faker({ locale: [vi, en, base] });
  f.seed(vao.seed + 7001);
  const chon = <T>(ds: readonly T[]): T => f.helpers.arrayElement(ds as T[]);
  const co = (p: number) => f.number.float({ min: 0, max: 1 }) < p;
  const so = (min: number, max: number) => f.number.int({ min, max });
  const tien = (min: number, max: number) => so(min / 1000, max / 1000) * 1000;
  const cau = () => f.lorem.sentence({ min: 3, max: 10 });
  const cong_ngay = (ng: string, n: number) => {
    const d = new Date(`${ng}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const luc = (ng: string) => `${ng} ${p2(so(7, 18))}:${p2(so(0, 59))}:${p2(so(0, 59))}`;
  const link = () => `https://drive.google.com/file/d/${f.string.alphanumeric(28)}`;
  const dong = (ten: string, gia_tri: Dong): Dong => ({
    ...(Object.fromEntries(TIEU_DE_SHEET[ten]!.map((c) => [c, ''])) as Dong),
    ...gia_tri,
  });
  const so_dong = (ti_le: number, toi_thieu: number) =>
    Math.max(toi_thieu, Math.round(vao.khach * ti_le));

  /** Các tháng `YYYY-MM` kết thúc ở 2026-11, cũ trước. */
  const thang_ds = Array.from({ length: Math.max(vao.thang, 6) }, (_, i) => {
    const d = new Date(Date.UTC(2026, 10 - i, 1));
    return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}`;
  }).reverse();

  const kh = sheet.get('KhachHang')!;
  const MA_KH = kh.map((k) => k.MaKH!);
  const nhan_su = [...vao.tn, ...vao.nv];

  // ── Danh mục và cài đặt: nối sau dòng đã có để mã cũ không đổi ──────────────────────
  const dm = sheet.get('CH_DanhMuc')!;
  const them_dm = (Nhom: string, GiaTri: string, MoTa = '') =>
    dm.push({ ID: ma('DM', dm.length + 1, 4), Nhom, GiaTri, MoTa });
  for (const g of LOAI_CHUNG_TU) them_dm('LoaiChungTu', g);
  for (const g of ['2026-01-01', '2026-04-30', '2026-05-01', '2026-09-02']) them_dm('NgayLe', g);
  const cau_hinh = {
    wCL: 15,
    qlRieng: 40,
    qlNhom: 40,
    qlDuyet: 20,
    hanPMKT: 15,
    pmktMau: 'M04',
    pmktTu: thang_ds[thang_ds.length - 6]!,
    nhom: [
      { id: 'thue', ten: 'Thuế', w: 25, bat: true },
      { id: 'pmkt', ten: 'Nhập liệu', w: 20, bat: true },
    ],
    cot: [
      {
        id: 'c1',
        ten: 'GTGT',
        nhom: 'thue',
        bat: true,
        kpi: true,
        duyet: false,
        mau: ['M02', 'M05'],
      },
      { id: 'c2', ten: 'Nhập liệu', nhom: 'pmkt', bat: true, kpi: true, duyet: true, mau: ['M04'] },
    ],
    chiKhach: { M09: MA_KH.slice(0, 3) },
  };
  them_dm('CaiDat', `BangViec_CauHinh=${JSON.stringify(cau_hinh)}`, 'Bảng việc tháng');
  them_dm('CaiDat', 'MauSinhChecklist=M01', 'Mẫu sinh checklist chứng từ');

  for (const k of kh) {
    if (co(0.05)) k.NhapLieuRieng = JSON.stringify({ them: ['Kiểm kê kho'], bo: [] });
  }

  // ── Mẫu việc và lịch nghĩa vụ ───────────────────────────────────────────────────────
  const mau: Dong[] = [];
  const ma_dv_kt = [...new Set(sheet.get('CH_DichVu')!.map((d) => d.MaDV!))].filter((m) =>
    m.startsWith('KT'),
  );
  for (let i = 0; i < SO_MAU; i++) {
    const m = mau_thu(i);
    mau.push(
      dong('CH_MauCongViec', {
        MaMau: ma('M', i + 1, 2),
        TenViec: m.ten,
        ApDung_DichVu: co(0.4) ? ma_dv_kt.slice(0, so(1, 2)).join(',') : '',
        ApDung_KyKeKhai: i === 1 ? 'Tháng' : i === 4 ? 'Quý' : '',
        ApDung_LinhVuc: co(0.15) ? 'Sản xuất, Xây dựng' : '',
        ApDung_LaoDong: i === 2 ? 'Có' : '',
        ChuKy: m.chu_ky,
        ThangSinh: m.chu_ky === 'Năm' ? String(chon([1, 3])) : '',
        NgaySinh: '1',
        HanNgay: String(m.chu_ky === 'Sự vụ' ? so(2, 10) : chon([15, 20, 28, 30])),
        HanCongThang: String(m.chu_ky === 'Năm' ? 2 : 0),
        LoaiBC: m.loai_bc ?? '',
        UuTien: chon(['Thấp', 'Trung bình', 'Cao']),
        KichHoat: i === SO_MAU - 1 ? 'Không' : 'Có',
        DanhMuc: chon(['Kế toán', 'Thuế', 'Bảo hiểm']),
        Checklist: i === 3 ? '' : '- Nhận số liệu\n- Kiểm tra\n- Gửi khách',
        EmailKH: chon(['', 'Không', 'Nhân viên gửi']),
        EmailTieuDe: co(0.2) ? cau() : '',
      }),
    );
  }
  sheet.set('CH_MauCongViec', mau);

  const lich: Dong[] = [];
  const MANG = [
    'Thuế',
    'Kế toán – Kiểm toán',
    'Bảo hiểm – Lao động',
    'Đầu tư – Doanh nghiệp',
    'Môi trường – Khác',
    'Nội bộ DNL',
  ];
  for (let i = 0; i < 33; i++) {
    const phap_luat = i % 4 !== 3;
    const chu_ky = chon(['Tháng', 'Quý', '6 tháng', 'Năm', 'Một lần']);
    // Hai dòng cũ / mới của cùng một nghĩa vụ cùng trỏ `M05`.
    const doi = i === 0 || i === 1;
    lich.push(
      dong('CH_LichNam', {
        ID: ma('LN', i + 1, 4),
        Loai: phap_luat ? 'Pháp luật' : 'Quản lý DNL',
        Mang: MANG[i % MANG.length]!,
        TenViec: `Nghĩa vụ giả ${i + 1}`,
        ChuKy: doi ? 'Quý' : chu_ky,
        Thang: doi ? '1,4,7,10' : chu_ky === 'Một lần' ? '6' : '',
        Ngay: doi ? (i === 0 ? '30' : 'cuối') : chon(['20', 'cuối', '5,10', '30']),
        KhongLui: co(0.1) ? 'Có' : '',
        NamTu: i === 1 ? '2026' : chu_ky === 'Một lần' ? '2026' : '',
        NamDen: i === 0 ? '2025' : '',
        ApDung: 'Mọi doanh nghiệp',
        CanCu: phap_luat ? `Thông tư ${so(1, 200)}/2024/TT-BTC` : '',
        HuongDan: co(0.5) ? cau() : '',
        MaMau: doi ? 'M05' : i === 2 ? 'M02' : '',
        NgayRaSoat: co(0.2) ? '2026-03-01' : '',
        NguoiRaSoat: co(0.2) ? chon(vao.ql) : '',
        ThuTu: String(i + 1),
        KichHoat: 'Có',
      }),
    );
  }
  sheet.set('CH_LichNam', lich);

  // ── Phân mảng: như `mang_macDinh_`, cố ý có một giá trị lạ (cảnh báo) ─
  const mnv = (ID: string, Mang: string, LoaiDuLieu: string, GiaTri: string, GhiChu = '') =>
    dong('CH_MangNghiepVu', { ID, Mang, LoaiDuLieu, GiaTri, GhiChu });
  sheet.set('CH_MangNghiepVu', [
    mnv('MNV001', 'Kế toán', 'DanhMucCV', 'Thuế, Kế toán, Hóa đơn, Bảo hiểm'),
    mnv(
      'MNV002',
      'Pháp lý',
      'DanhMucCV',
      'Pháp lý – ĐKKD',
      'Chữ ký số, Hành chính, Khác: dùng chung',
    ),
    mnv('MNV003', 'Kế toán', 'NhomDV', 'Kế toán, Thuế, Bảo hiểm'),
    mnv('MNV004', 'Pháp lý', 'NhomDV', 'Pháp lý'),
    mnv('MNV005', 'Kế toán', 'LoaiBC', 'Tờ khai thuế GTGT, Báo cáo tài chính năm'),
    mnv('MNV006', 'Kế toán', 'LoaiHD', 'Dịch vụ kế toán'),
    mnv('MNV007', 'Pháp lý', 'LoaiHD', 'Dịch vụ pháp lý - ĐKKD, Không có loại này'),
    mnv('MNV008', 'Kế toán', 'Bang', 'HoSoChungTu, HoaDonThang, NoThue, NoBaoHiem'),
  ]);

  // ── Quy trình duyệt: cố ý thiếu "Quyết toán TNCN", "Báo cáo BHXH" (chạy theo mặc định ngầm) ─
  const qt = (ID: string, v: Dong) => dong('CH_QuyTrinhDuyet', { ID, DuyetTN: 'Có', ...v });
  sheet.set('CH_QuyTrinhDuyet', [
    qt('QT001', {
      LoaiBC: 'Tờ khai GTGT',
      Ky: 'Tháng/Quý',
      TinhTrangPS: 'Tất cả',
      DuyetGD: 'Không',
      DuyetKH: 'Không',
      XacNhanSauNop: 'Có',
      NopCQ: 'Có',
      ChoChapNhan: 'Có',
      BatBuocFile: 'Có',
    }),
    // Chỉ cấu hình "Có phát sinh", để trống nhiều cờ.
    qt('QT002', {
      LoaiBC: 'Báo cáo tài chính',
      Ky: 'Năm',
      TinhTrangPS: 'Có phát sinh',
      DuyetGD: 'Có',
    }),
  ]);

  // ── CongViec: gắn mẫu, kỳ, phiếu cho khớp nhau ──────────────────────────────────────
  const cv_tat_ca = [...sheet.get('CongViec')!, ...sheet.get('CongViec_LT')!];
  const ky_cua = (chu_ky: MauGia['chu_ky'], ngay_tao: string) => {
    const nam = Number(ngay_tao.slice(0, 4));
    const t = Number(ngay_tao.slice(5, 7));
    if (chu_ky === 'Năm') return String(nam - 1);
    const q = Math.floor((t - 1) / 3);
    if (chu_ky === 'Quý') return q === 0 ? `${nam - 1}-Q4` : `${nam}-Q${q}`;
    return t === 1 ? `${nam - 1}-12` : `${nam}-${p2(t - 1)}`;
  };
  const khoa_dinh_ky = new Set<string>();
  const viec_co_bc: Array<{ viec: Dong; loai_bc: string }> = [];
  const viec_nhap_lieu: Dong[] = [];
  for (const v of cv_tat_ca) {
    v.MaBC = '';
    if (!v.MaMau) continue;
    const m = mau_thu(Number(v.MaMau.slice(1)) - 1);
    if (v.Loai !== 'Định kỳ' || m.chu_ky === 'Sự vụ') {
      v.Loai = 'Sự vụ';
      continue;
    }
    v.Ky = ky_cua(m.chu_ky, v.NgayTao!);
    const khoa = `${v.MaKH}|${v.MaMau}|${v.Ky}`;
    if (khoa_dinh_ky.has(khoa)) {
      v.MaMau = '';
      continue;
    }
    khoa_dinh_ky.add(khoa);
    if (m.loai_bc) viec_co_bc.push({ viec: v, loai_bc: m.loai_bc });
    if (v.MaMau === 'M04') viec_nhap_lieu.push(v);
  }

  // ── Báo cáo, lịch sử, yêu cầu bổ sung ───────────────────────────────────────────────
  const TT_BC = [
    'Nháp',
    'Chờ TN duyệt',
    'Chờ GĐ duyệt',
    'Chờ KH duyệt',
    'Trả về',
    'Đã duyệt',
    'Đã nộp – chờ chấp nhận',
    'Chờ QL xác nhận',
    'Hoàn tất',
  ];
  const LOAI_BC = ['Tờ khai GTGT', 'Báo cáo tài chính', 'Quyết toán TNCN', 'Báo cáo BHXH'];
  const bc: Dong[] = [];
  const ls: Dong[] = [];
  const yc: Dong[] = [];
  const them_ls = (MaBC: string, ng: string, NguoiThaoTac: string, HanhDong: string) =>
    ls.push(
      dong('BaoCao_LichSu', {
        ID: ma('LS', ls.length + 1, 7),
        MaBC,
        ThoiGian: luc(ng),
        NguoiThaoTac,
        HanhDong,
        NoiDung: co(0.5) ? `${cau()} ${MaBC}` : '',
        FileDinhKem: co(0.1) ? link() : '',
      }),
    );
  const them_yc = (MaBC: string, cap: number, ng: string, da_xu_ly: boolean) =>
    yc.push(
      dong('BaoCao_YeuCau', {
        ID: ma('YC', yc.length + 1, 6),
        MaBC,
        Cap: String(cap),
        NoiDung: cau(),
        HanXuLy: cong_ngay(ng, 2),
        NguoiYeuCau: cap === 3 ? '' : chon(vao.tn),
        TrangThai: da_xu_ly ? 'Đã xử lý' : 'Chưa xử lý',
        GhiChuXuLy: da_xu_ly ? cau() : '',
        NgayXuLy: da_xu_ly ? cong_ngay(ng, 1) : '',
      }),
    );

  const so_bc = so_dong(1, 20);
  for (let i = 0; i < so_bc; i++) {
    const MaBC = ma('BC', i + 1, 6);
    const gan = i < viec_co_bc.length && co(0.85) ? viec_co_bc[i]! : undefined;
    const tt = TT_BC[i % TT_BC.length]!;
    const nhap = tt === 'Nháp';
    const buoc = TT_BC.indexOf(tt);
    const ngay_lap = gan?.viec.NgayTao ?? `${chon(thang_ds)}-${p2(so(1, 20))}`;
    const khach = gan?.viec.MaKH ?? chon(MA_KH);
    const nguoi_lap = gan?.viec.NguoiThucHien ?? chon(vao.nv);
    const co_gd = co(0.3);
    const co_kh = co(0.4);
    const da_nop = ['Đã nộp – chờ chấp nhận', 'Chờ QL xác nhận', 'Hoàn tất'].includes(tt);
    const qua_tn = buoc > TT_BC.indexOf('Chờ TN duyệt') && tt !== 'Trả về';
    bc.push(
      dong('BaoCao', {
        MaBC,
        MaKH: khach,
        LoaiBC: gan?.loai_bc ?? chon(LOAI_BC),
        Ky: gan?.viec.Ky ?? ngay_lap.slice(0, 7),
        TinhTrangPS: co(0.85) ? 'Có phát sinh' : 'Không phát sinh',
        NguoiLap: nguoi_lap,
        NgayLap: ngay_lap,
        HanNop: gan?.viec.HanXuLy ?? cong_ngay(ngay_lap, 20),
        CanDuyetGD: nhap ? '' : co_gd ? 'Có' : 'Không',
        CanDuyetKH: nhap ? '' : co_kh ? 'Có' : 'Không',
        CanXacNhan: nhap ? '' : 'Có',
        CanNopCQ: nhap ? '' : 'Có',
        CanChapNhan: nhap ? '' : co(0.7) ? 'Có' : 'Không',
        TrangThai: tt,
        FileDinhKem: nhap ? '' : `${link()}\n${link()}`,
        NguoiDuyetC1: qua_tn ? chon(vao.tn) : '',
        NgayDuyetC1: qua_tn ? cong_ngay(ngay_lap, 2) : '',
        NguoiDuyetC2: qua_tn && co_gd ? chon(vao.ql) : '',
        NgayDuyetC2: qua_tn && co_gd ? cong_ngay(ngay_lap, 3) : '',
        NgayGuiKH: co_kh && buoc >= 3 && tt !== 'Trả về' ? luc(cong_ngay(ngay_lap, 3)) : '',
        // Token duyệt qua email của hệ cũ: không được chuyển.
        KH_Token: tt === 'Chờ KH duyệt' ? `${f.string.alphanumeric(40)}|2026-12-30` : '',
        KH_DuyetLuc: co_kh && da_nop ? luc(cong_ngay(ngay_lap, 4)) : '',
        KH_DuyetBoi: co_kh && da_nop ? f.person.fullName() : '',
        KH_YKien: co_kh && co(0.3) ? cau() : '',
        LanNop: da_nop ? '1' : '',
        NgayNopCQ: da_nop ? cong_ngay(ngay_lap, 5) : '',
        MaGiaoDich: da_nop ? `GD${f.string.numeric(10)}` : '',
        SoTiepNhan: da_nop ? f.string.numeric(8) : '',
        FileDaKy: da_nop ? link() : '',
        FileTiepNhan: da_nop ? link() : '',
        KetQuaCQ: tt === 'Chờ QL xác nhận' || tt === 'Hoàn tất' ? 'Chấp nhận' : '',
        NgayChapNhan: tt === 'Hoàn tất' ? cong_ngay(ngay_lap, 6) : '',
        FileChapNhan: tt === 'Hoàn tất' ? link() : '',
        NguoiXacNhan: tt === 'Hoàn tất' ? chon(vao.tn) : '',
        NgayXacNhan: tt === 'Hoàn tất' ? cong_ngay(ngay_lap, 7) : '',
        NgayGuiKetQua:
          tt === 'Hoàn tất' && co(0.4)
            ? `${luc(cong_ngay(ngay_lap, 8))} → ${f.internet.email().toLowerCase()} + ZNS`
            : '',
        MaCV: gan?.viec.MaCV ?? '',
        GhiChu: co(0.2) ? cau() : '',
        BoHoSo: nhap
          ? ''
          : JSON.stringify([
              { ten: cau(), url: link(), dd: 'pdf', ky: true, dau: false, bb: true },
            ]),
      }),
    );
    if (gan) gan.viec.MaBC = MaBC;

    them_ls(MaBC, ngay_lap, nguoi_lap, 'Tạo phiếu');
    if (!nhap) them_ls(MaBC, cong_ngay(ngay_lap, 1), nguoi_lap, 'Gửi duyệt');
    if (tt === 'Trả về') {
      const cap = chon([1, 2]);
      them_ls(MaBC, cong_ngay(ngay_lap, 2), chon(vao.tn), `Trả về (cấp ${cap})`);
      them_yc(MaBC, cap, cong_ngay(ngay_lap, 2), false);
    }
    if (qua_tn) them_ls(MaBC, cong_ngay(ngay_lap, 2), chon(vao.tn), 'Trưởng nhóm duyệt');
    if (qua_tn && co_gd) them_ls(MaBC, cong_ngay(ngay_lap, 3), chon(vao.ql), 'Ban QL/GĐ duyệt');
    if (co_kh && da_nop) {
      if (co(0.2)) {
        them_ls(MaBC, cong_ngay(ngay_lap, 3), nguoi_lap, 'Khách yêu cầu chỉnh sửa');
        them_yc(MaBC, 3, cong_ngay(ngay_lap, 3), true);
        them_ls(MaBC, cong_ngay(ngay_lap, 4), nguoi_lap, 'Gửi lại sau bổ sung');
      }
      them_ls(MaBC, cong_ngay(ngay_lap, 4), nguoi_lap, 'Khách hàng duyệt');
    }
    if (da_nop) {
      if (co(0.1)) {
        them_ls(MaBC, cong_ngay(ngay_lap, 5), nguoi_lap, 'Cơ quan KHÔNG chấp nhận');
        them_yc(MaBC, 4, cong_ngay(ngay_lap, 5), true);
      }
      them_ls(MaBC, cong_ngay(ngay_lap, 5), nguoi_lap, 'Nộp cơ quan (lần 1)');
    }
    if (tt === 'Hoàn tất') {
      them_ls(MaBC, cong_ngay(ngay_lap, 7), chon(vao.tn), 'QL xác nhận nộp thành công');
      them_ls(MaBC, cong_ngay(ngay_lap, 7), nguoi_lap, 'Hoàn tất');
    }
    if (co(0.1)) them_ls(MaBC, ngay_lap, nguoi_lap, 'Thêm 2 file vào bộ hồ sơ');
  }

  /** Phần cũ nhất sang sheet lưu trữ, như `Archive.js` (phiếu kéo theo lịch sử và yêu cầu). */
  const bc_lt = new Set(
    bc
      .filter((b) => b.TrangThai === 'Hoàn tất')
      .slice(0, Math.round(so_bc * 0.05))
      .map((b) => b.MaBC!),
  );
  const tach = (ten: string, ds: Dong[], la_lt: (d: Dong) => boolean) => {
    sheet.set(
      ten,
      ds.filter((d) => !la_lt(d)),
    );
    sheet.set(`${ten}_LT`, ds.filter(la_lt));
  };
  tach('BaoCao', bc, (d) => bc_lt.has(d.MaBC!));
  tach('BaoCao_LichSu', ls, (d) => bc_lt.has(d.MaBC!));
  tach('BaoCao_YeuCau', yc, (d) => bc_lt.has(d.MaBC!));

  // ── Hồ sơ chứng từ: duy nhất theo (khách, kỳ, loại) ─────────────────────────────────
  const ct: Dong[] = [];
  const so_ct = so_dong(10, 60);
  const moi_khach = LOAI_CHUNG_TU.length * thang_ds.length;
  for (let i = 0; i < Math.min(so_ct, moi_khach * MA_KH.length); i++) {
    const MaKH = MA_KH[i % MA_KH.length]!;
    const n = Math.floor(i / MA_KH.length);
    const Ky = thang_ds[thang_ds.length - 1 - Math.floor(n / LOAI_CHUNG_TU.length)]!;
    const tt = chon(['Chưa nhận', 'Đã nhận', 'Đã nhận', 'Thiếu', 'Không phát sinh']);
    ct.push(
      dong('HoSoChungTu', {
        ID: ma('CT', i + 1, 6),
        MaKH,
        Ky,
        LoaiChungTu: LOAI_CHUNG_TU[n % LOAI_CHUNG_TU.length]!,
        TrangThai: tt,
        NgayNhan: tt === 'Đã nhận' ? `${Ky}-${p2(so(1, 28))}` : '',
        LinkFile: tt === 'Đã nhận' && co(0.5) ? link() : '',
        NguoiCapNhat: tt === 'Chưa nhận' ? '' : chon(nhan_su),
        GhiChu: co(0.1) ? cau() : '',
      }),
    );
  }
  const moc_lt = thang_ds[2]!;
  tach('HoSoChungTu', ct, (d) => d.Ky! < moc_lt);

  // ── Khóa sổ và phần mềm kế toán ─────────────────────────────────────────────────────
  const khoa_so: Dong[] = [];
  for (let i = 0; i < so_dong(0.15, 6); i++) {
    const viec = viec_nhap_lieu[i];
    const MaKH = viec?.MaKH ?? MA_KH[i % MA_KH.length]!;
    const Ky = viec?.Ky ?? thang_ds[i % 3]!;
    if (khoa_so.some((x) => x.MaKH === MaKH && x.Ky === Ky)) continue;
    const mo = i % 4 === 3;
    const ngay_khoa = luc(`${Ky}-25`);
    const nguoi = chon(vao.tn);
    khoa_so.push(
      dong('PMKT_KhoaSo', {
        ID: ma('KS', khoa_so.length + 1, 6),
        MaKH,
        Ky,
        TrangThai: mo ? 'Đã mở khóa' : 'Đã khóa',
        NguoiKhoa: nguoi,
        NgayKhoa: ngay_khoa,
        NguoiMo: mo ? vao.ql[0]! : '',
        NgayMo: mo ? luc(`${Ky}-27`) : '',
        LyDoMo: mo ? cau() : '',
        MaCV: viec?.MaCV ?? '',
        LichSu: JSON.stringify([
          { at: ngay_khoa, u: nguoi, hd: 'khoa' },
          ...(mo ? [{ at: luc(`${Ky}-27`), u: vao.ql[0]!, hd: 'mo', ly: cau() }] : []),
        ]),
      }),
    );
  }
  sheet.set('PMKT_KhoaSo', khoa_so);

  const pm: Dong[] = [];
  for (let i = 0; i < Math.min(so_dong(0.2, 6), MA_KH.length); i++) {
    const pq = () => chon(['Có', 'Chưa', 'Không áp dụng']);
    const tk = TAI_KHOAN.slice(0, so(6, 12)).map(([s]) => s);
    pm.push(
      dong('PMKT_ThongTin', {
        ID: ma('PM', i + 1, 5),
        MaKH: MA_KH[i]!,
        PhanMem: chon(['MISA SME', 'MISA AMIS', 'Fast Accounting', 'Excel']),
        HinhThuc: chon(['Online', 'Cài máy']),
        TenCSDL: `DuLieu_${f.company.name()}`,
        HanBanQuyen: cong_ngay('2026-12-01', so(0, 400)),
        PQ_TaiKhoanRieng: pq(),
        PQ_QuanLyKhoaSo: pq(),
        PQ_DoiMKQuanTri: pq(),
        PQ_KhachChiXem: pq(),
        PQ_KhoaNVNghi: pq(),
        NgaySaoLuu: co(0.6) ? `${chon(thang_ds)}-15` : '',
        CapNhatLuc: luc('2026-10-01'),
        CapNhatBoi: chon(nhan_su),
        CheDoKT: chon(['TT 133', 'TT 99', 'TT 200 (cũ)']),
        TaiKhoan: tk.join(', '),
        TKChiTiet: `1311 = ${f.company.name()}\n3311 = ${f.person.fullName()}`,
        TKDoiChieu: tk.slice(0, 3).join(', '),
      }),
    );
  }
  sheet.set('PMKT_ThongTin', pm);
  checklist_nhap_lieu(viec_nhap_lieu, kh, pm);

  const he_thong: Dong[] = [];
  for (const CheDo of ['TT 133', 'TT 99']) {
    TAI_KHOAN.forEach(([SoHieu, Ten], i) => {
      he_thong.push(
        dong('CH_HeThongTK', {
          ID: ma('HT', he_thong.length + 1, 5),
          CheDo,
          SoHieu,
          Cap: String(SoHieu.length - 2),
          TKCha: SoHieu.length > 3 ? SoHieu.slice(0, 3) : '',
          Ten,
          Nhom: `Loại ${SoHieu[0]!}`,
          ThuTu: String(i + 1),
          KichHoat: 'Có',
        }),
      );
    });
  }
  sheet.set('CH_HeThongTK', he_thong);

  const mau_tk: Dong[] = [];
  for (const CheDo of ['TT 133', 'TT 99']) {
    for (const LinhVuc of ['Dịch vụ', 'Sản xuất', 'Xây dựng']) {
      mau_tk.push(
        dong('CH_MauTK', {
          ID: ma('MT', mau_tk.length + 1, 4),
          CheDo,
          LinhVuc,
          DanhSach: TAI_KHOAN.slice(0, 10)
            .map(([s]) => s)
            .join(', '),
          DoiChieu: '111, 112, 131, 331',
        }),
      );
    }
  }
  sheet.set('CH_MauTK', mau_tk);

  // ── Nợ thuế, nợ bảo hiểm ────────────────────────────────────────────────────────────
  const no_thue: Dong[] = [];
  for (let i = 0; i < so_dong(0.15, 5); i++) {
    const phai = tien(500_000, 50_000_000);
    const da = co(0.4) ? phai : co(0.5) ? Math.round(phai / 2000) * 1000 : 0;
    const Ky = chon(thang_ds);
    no_thue.push(
      dong('NoThue', {
        ID: ma('NT', i + 1, 6),
        MaKH: chon(MA_KH),
        LoaiThue: chon(['GTGT', 'TNDN', 'TNCN', 'Khác']),
        Ky,
        SoPhaiNop: String(phai),
        SoDaNop: String(da),
        ConNo: String(phai - da),
        HanNop: `${Ky}-20`,
        TienPhat: co(0.1) ? String(tien(10_000, 500_000)) : '',
        TrangThai: phai === da ? 'Đã nộp đủ' : 'Còn nợ',
        GhiChu: co(0.2) ? cau() : '',
      }),
    );
  }
  sheet.set('NoThue', no_thue);

  const no_bh: Dong[] = [];
  for (let i = 0; i < so_dong(0.15, 5); i++) {
    const phai = tien(1_000_000, 80_000_000);
    const da = co(0.5) ? phai : 0;
    const Ky = chon(thang_ds);
    const c12 = co(0.5);
    no_bh.push(
      dong('NoBaoHiem', {
        ID: ma('NB', i + 1, 6),
        MaKH: chon(MA_KH),
        Ky,
        SoLaoDong: String(so(1, 80)),
        SoPhaiNop: String(phai),
        SoDaNop: String(da),
        ConNo: String(phai - da),
        HanNop: `${Ky}-28`,
        TrangThai: phai === da ? 'Đã nộp đủ' : chon(['Còn nợ', 'Đã chuyển kỳ sau']),
        GhiChu: co(0.2) ? cau() : '',
        Khoan: c12 ? 'BHXH, BHYT, BHTN' : 'Kinh phí công đoàn',
        PhatSinh: c12 ? String(phai) : '',
        QuyLuong: c12 ? String(phai * 3) : '',
        ChiTiet: c12 ? JSON.stringify({ phatSinh: phai, coQuan: f.company.name() }) : '',
        MaDonVi: c12 ? `TE${f.string.numeric(5)}` : '',
        NgayThongBao: c12 ? `${Ky}-05` : '',
        FileThongBao: c12 ? link() : '',
      }),
    );
  }
  sheet.set('NoBaoHiem', no_bh);

  // Việc "thông báo nợ": gắn khoản nợ vào việc của chính khách đó (`CongViec.MaNo`).
  const viec_cua = new Map<string, Dong[]>();
  for (const v of sheet.get('CongViec')!) {
    const ds = viec_cua.get(v.MaKH!) ?? [];
    ds.push(v);
    viec_cua.set(v.MaKH!, ds);
  }
  for (const no of [...no_thue, ...no_bh]) {
    const viec = viec_cua.get(no.MaKH!)?.find((v) => (v.MaNo ?? '').split(',').length < 2);
    if (viec && co(0.6)) viec.MaNo = viec.MaNo ? `${viec.MaNo},${no.ID!}` : no.ID!;
  }

  // ── Email gửi khách theo việc ───────────────────────────────────────────────────────
  const ek: Dong[] = [];
  const viec_gui = sheet.get('CongViec')!.filter((v) => v.MaNo || v.MaMau);
  for (let i = 0; i < Math.min(so_dong(0.1, 5), viec_gui.length); i++) {
    const v = viec_gui[i]!;
    const ng = v.NgayTao!;
    ek.push(
      dong('CV_EmailKH', {
        ID: ma('EK', i + 1, 6),
        MaCV: v.MaCV!,
        MaKH: v.MaKH!,
        MaMau: v.MaMau ?? '',
        Thang: ng.slice(0, 7),
        LanGui: '1',
        ThoiGian: luc(ng),
        NguoiGui: v.NguoiThucHien!,
        Kieu: chon(['Thủ công', 'Tự động']),
        GuiToi: f.internet.email().toLowerCase(),
        TieuDe: cau(),
        KetQua: co(0.9) ? 'Đã gửi' : `Lỗi: ${cau()}`,
      }),
    );
  }
  sheet.set('CV_EmailKH', ek);
}

/**
 * Việc nhập liệu (`M04` = `pmktMau`, kỳ tháng): checklist là các bước `bv_checklistFor_` sinh cho khách
 * (cấu hình giả không khai `buoc` nên dùng 14 bước mặc định). Không rút số ngẫu nhiên: dãy Faker không đổi.
 */
function checklist_nhap_lieu(viec: readonly Dong[], kh: readonly Dong[], pm: readonly Dong[]) {
  const theo_ma = new Map(kh.map((k) => [k.MaKH!, k]));
  const tk = new Map(pm.map((p) => [p.MaKH!, tach_tai_khoan(p.TaiKhoan)]));
  const co = (x: string | undefined) => (x === 'Có' ? true : x === 'Không' ? false : null);
  const json = (x: string | undefined) => {
    try {
      return x ? (JSON.parse(x) as KhachSinhViec['nhap_lieu_rieng']) : null;
    } catch {
      return null;
    }
  };
  viec.forEach((v, i) => {
    const k = theo_ma.get(v.MaKH!);
    if (!k || !/^\d{4}-\d{2}$/.test(v.Ky ?? '')) return;
    const khach: KhachSinhViec = {
      ma: k.MaKH!,
      trang_thai: ma_enum('TT_KH', k.TrangThai ?? '') ?? null,
      ngay_bat_dau: k.NgayBatDau || null,
      ky_ke_khai_thue: ma_enum('KY_KE_KHAI', k.KyKeKhaiThue ?? '') ?? null,
      co_lao_dong: co(k.CoLaoDong),
      co_xnk: co(k.CoXNK),
      linh_vuc: ma_enum('LINH_VUC', k.LinhVuc ?? '') ?? null,
      nv_phu_trach: k.NV_PhuTrach || null,
      nhap_lieu_rieng: json(k.NhapLieuRieng),
      ky_ket_xuat: ma_enum('KY_KET_XUAT', k.KyKetXuat ?? '') ?? null,
      ky_kiem_ke: ma_enum('KY_KIEM_KE', k.KyKiemKe ?? '') ?? null,
    };
    const buoc = buoc_cua_viec({
      buoc: BUOC_NHAP_LIEU_MAC_DINH,
      khach,
      ky: v.Ky!,
      tai_khoan: tk.get(k.MaKH!) ?? [],
    });
    // Không bước nào thì hệ cũ giữ checklist của mẫu.
    if (!buoc.length) return;
    const xong = v.TrangThai === 'Hoàn thành' || v.TrangThai === 'Chờ duyệt';
    v.Checklist = JSON.stringify(buoc.map((t, j) => ({ t, x: xong || j < i % buoc.length })));
  });
}

/** Lỗi có chủ đích của S7-M2, mỗi loại một dòng (`fake --loi`). */
export function gay_loi_viec_dinh_ky(sheet: Map<string, Dong[]>): void {
  const lay = (ten: string) => sheet.get(ten)!;
  // Chứng từ trùng (khách, kỳ, loại) → giữ một dòng (lỗi)
  const ct = lay('HoSoChungTu');
  ct.push({ ...ct[0]!, ID: 'CT999999', LinkFile: '' });
  // Hành động lạ → "khac" (cảnh báo)
  lay('BaoCao_LichSu')[0]!.HanhDong = 'Thao tác không có trong mã cũ';
  // Lịch sử trỏ phiếu không tồn tại → bỏ dòng (lỗi)
  lay('BaoCao_LichSu')[1]!.MaBC = 'BC999999';
  // Hai việc định kỳ trùng (khách, mẫu, kỳ) → gỡ mẫu ở việc sau (cảnh báo)
  const cv = lay('CongViec');
  const goc = cv.find((v) => v.Loai === 'Định kỳ' && v.MaMau)!;
  cv.push({ ...goc, MaCV: 'CV999999', MaBC: '', MaNo: '', Checklist: '', ChoViec: '' });
  // Việc nhập liệu thiếu một bước so với cấu hình → `verify` cảnh báo `checklist_lech_buoc`
  // (bộ nhỏ có thể không có việc nhập liệu định kỳ nào).
  const nl = cv.find(
    (v) =>
      v.MaMau === 'M04' &&
      v.Loai === 'Định kỳ' &&
      /^\d{4}-\d{2}$/.test(v.Ky ?? '') &&
      v.Checklist?.startsWith('[{'),
  );
  if (nl) nl.Checklist = JSON.stringify((JSON.parse(nl.Checklist!) as unknown[]).slice(1));
}
