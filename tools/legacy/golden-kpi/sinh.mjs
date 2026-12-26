// Sinh vector golden KPI, hiệu suất, thù lao (K25) bằng CHÍNH mã cũ (chỉ đọc) trong node:vm.
// Chạy: TZ=Asia/Ho_Chi_Minh node tools/legacy/golden-kpi/sinh.mjs
// Mã cũ: E:/Home_PC/DNL_CRM_v1_moi (3.16.30), đổi bằng LEGACY_DIR. Mọi dữ liệu là dữ liệu bịa.
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { dong_nguon, goi, tao_moi_truong_kpi } from './moi-truong.mjs';
import { CHOT_THANG_NAY, the_gioi_3p } from './the-gioi-3p.mjs';
import { CHOT_CD_THANG_NAY, the_gioi_cong_doan } from './the-gioi-cong-doan.mjs';
import { kich_ban_ke_toan } from './ke-toan.mjs';
import { kich_ban_hieu_suat } from './hieu-suat.mjs';

const GOC = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const RA = resolve(GOC, 'docs/input/golden/kpi');
mkdirSync(RA, { recursive: true });

/** Mỗi file: dòng đầu là nguồn, sau đó các "thế giới" dữ liệu và vector trỏ tới thế giới. */
function ghi(ten, file_nguon, the_gioi, vectors) {
  const dong = [
    { nguon: dong_nguon(file_nguon), so_vector: vectors.length },
    ...Object.entries(the_gioi).map(([ma, du_lieu]) => ({ the_gioi: ma, du_lieu })),
    ...vectors,
  ];
  writeFileSync(resolve(RA, ten), `${dong.map((l) => JSON.stringify(l)).join('\n')}\n`, 'utf8');
  console.log(`${ten}: ${vectors.length} vector`);
}

function may_chay(the_gioi, vectors) {
  return (id, mo_ta, ma_the_gioi, hom_nay, ham, args, fn) => {
    const { ctx } = tao_moi_truong_kpi(the_gioi[ma_the_gioi] ?? {}, hom_nay);
    const ket_qua = goi(() => (fn ? fn(ctx) : ctx[ham](...args)));
    vectors.push({ id, mo_ta, the_gioi: ma_the_gioi, hom_nay, ham, args, ket_qua });
  };
}

const goc = tao_moi_truong_kpi({}, '2027-01-20').ctx;
const CAU_HINH_3P = goc.l3p_mau_().map((r, i) => ({ ID: `L3${String(i + 1).padStart(3, '0')}`, ...r })); // prettier-ignore
const DON_GIA = goc.kpi_mauMacDinh_().map((r, i) => ({ ID: `TL${String(i + 1).padStart(3, '0')}`, ...r })); // prettier-ignore

// ── Lương 3P ─────────────────────────────────────────────────────────
{
  const the_gioi = { A: the_gioi_3p(CAU_HINH_3P) };
  const A = the_gioi.A;
  the_gioi.DIEU_CHINH = { ...A, KPI_Chot: [...A.KPI_Chot, CHOT_THANG_NAY] };
  const doi = (ma, o) =>
    CAU_HINH_3P.map((r) => (r.Loai === 'Tham số' && r.Ma === ma ? { ...r, ...o } : r));
  the_gioi.CHOT_PHAN_TRAM = {
    ...A,
    CH_Luong3P: doi('CHOT_CACH', { DieuKien: '% doanh thu' }).map((r) =>
      r.Ma === 'PHAN_KHONG_3P' ? { ...r, DieuKien: 'Công ty' } : r,
    ),
  };
  const dong_moi = (Loai, Ma, o) => ({
    ...CAU_HINH_3P.find((r) => r.Loai === Loai && r.Ma === Ma),
    ID: `L3X${Loai}${Ma}`,
    TuThang: '2027-01',
    ...o,
  });
  the_gioi.DOI_MUC = {
    ...A,
    CH_Luong3P: [
      ...CAU_HINH_3P,
      dong_moi('Tham số', 'P1', { SoTien: 5700000 }),
      dong_moi('Nhóm P3', 'Nhóm 3', { SoTien: 450000 }),
      dong_moi('Bậc P2', 'Bậc 2', { SoTien: 1200000, TinhTheoCong: 'Không', DongBHXH: 'Không' }),
      dong_moi('Phụ cấp', 'PC_DT', { KichHoat: 'Không' }),
    ],
  };
  const vectors = [];
  const chay = may_chay(the_gioi, vectors);
  const NV = ['ND001', 'ND003', 'ND004', 'ND005', 'ND006', 'ND007', 'ND008', 'ND009', 'ND010', 'ND011', 'ND012']; // prettier-ignore
  for (const nv of NV) {
    for (const ky of ['2026-09', '2026-10', '2026-11', '2027-01']) {
      chay(`ap-${nv}-${ky}`, 'Chế độ áp dụng trong tháng', 'A', '2027-01-20', 'l3p_ap_', [nv, ky]);
    }
    chay(`3p-${nv}-2027-01`, `Phiếu 3P tháng 1/2027 của ${nv}`, 'A', '2027-01-20', 'l3p_compute_', [nv, '2027-01']); // prettier-ignore
  }
  for (const [tg, ten] of [
    ['DIEU_CHINH', 'đã chốt, có điều chỉnh'],
    ['CHOT_PHAN_TRAM', 'thưởng chốt theo %, phần người ngoài 3P công ty giữ'],
    ['DOI_MUC', 'đổi mức từ tháng 2027-01'],
  ]) {
    for (const nv of ['ND004', 'ND005', 'ND007']) {
      chay(`3p-${tg}-${nv}`, `Phiếu 3P: ${ten}`, tg, '2027-01-20', 'l3p_compute_', [nv, '2027-01']);
    }
  }
  chay('3p-ky-truoc-doi-muc', 'Tháng trước khi đổi mức vẫn dùng mức cũ', 'DOI_MUC', '2027-01-20', 'l3p_compute_', ['ND004', '2026-12']); // prettier-ignore
  chay('3p-thu-ND004-2026-10', 'Chạy thử song song tháng 10', 'A', '2027-01-20', 'l3p_compute_', ['ND004', '2026-10', true]); // prettier-ignore
  for (const [nv, ky] of [['ND004', '2026-10'], ['ND004', '2027-01'], ['ND006', '2027-01'], ['ND010', '2027-01']]) { // prettier-ignore
    chay(`bang-${nv}-${ky}`, 'Chọn cách tính theo tháng', 'A', '2027-01-20', 'kpi_compute_', [nv, ky]); // prettier-ignore
  }
  chay('staff-3p', 'Người có thể hưởng 3P', 'A', '2027-01-20', 'l3p_staffIds_', []);
  const BIEU = '10000000:5; 30000000:10; 60000000:20; 100000000:30; 0:35';
  for (const tn of [0, 1, 9999999, 10000000, 10000010, 30000000, 30000005, 60000000, 100000000, 100000001, 250000000]) { // prettier-ignore
    chay(`thue-${tn}`, 'Thuế TNCN lũy tiến', 'A', '2027-01-20', 'l3p_thue_', [tn, BIEU]);
  }
  chay('thue-bieu-la', 'Biểu thuế viết dấu phẩy, xuống dòng', 'A', '2027-01-20', 'l3p_thue_', [23456789, '5.000.000 : 5\n10,000,000: 7,5%\n0:12']); // prettier-ignore
  for (const [tu, den] of [['2024-01-15', '2027-01-31'], ['2024-01-31', '2027-02-28'], ['2026-11-20', '2026-11-19'], ['2027-05-01', '2027-01-31'], ['', '2027-01-31']]) { // prettier-ignore
    chay(`tn-${tu}-${den}`, 'Số tháng thâm niên', 'A', '2027-01-20', 'l3p_thangTN_', [tu, den]);
  }
  for (const txt of ['ND004=60; ND005=40', 'ND004 = 2\nND005=1', 'ND004:50%, ND005:50%, ND004=20', 'sai', '']) { // prettier-ignore
    chay(`chia-${txt}`, 'Đọc tỷ lệ chia tay', 'A', '2027-01-20', 'l3p_parseChia_', [txt]);
  }
  for (const txt of ['PC_COM = 900.000; PC_KHAC = 500000', 'PC_XANG: 1,5 00\nbỏ qua', '']) {
    chay(`pc-${txt}`, 'Đọc phụ cấp riêng', 'A', '2027-01-20', 'l3p_pcRieng_', [txt]);
  }
  const nhom = CAU_HINH_3P.filter((r) => r.Loai === 'Nhóm P3').sort((a, b) => a.ThuTu - b.ThuTu);
  for (const ten of [
    'Thành lập công ty + khắc dấu', 'Thanh lap tron goi', 'Trọn gói TLM', 'Thành lập DN', 'Giải-thể công ty', 'Đăng ký HKD', 'Đổi người đại diện', 'Chuyển nhượng vốn', 'Cấp CN_DGHC', 'Việc linh tinh', 'thanh lap/moc ten', 'Địa giới hành chính', // prettier-ignore
  ]) {
    chay(`nhom-${ten}`, 'Nhận nhóm P3 theo từ khóa', 'A', '2027-01-20', 'l3p_nhomAuto_', [ten], (ctx) => ctx.l3p_nhomAuto_({ TenDA: ten }, { nhom })); // prettier-ignore
  }
  chay('cau-hinh-mau', 'Cấu hình 3P mặc định', 'A', '2027-01-20', 'l3p_mau_', []);
  ghi('luong-3p.jsonl', ['Kpi.js', 'Projects.js', 'Qr.js'], the_gioi, vectors);
}

// ── Thù lao công đoạn ────────────────────────────────────────────────
{
  const the_gioi = { B: the_gioi_cong_doan(DON_GIA) };
  the_gioi.DIEU_CHINH = { ...the_gioi.B, KPI_Chot: [...the_gioi.B.KPI_Chot, CHOT_CD_THANG_NAY] };
  const vectors = [];
  const chay = may_chay(the_gioi, vectors);
  const HN = '2026-10-10';
  for (const nv of ['ND003', 'ND004', 'ND005', 'ND006', 'ND009']) {
    for (const ky of ['2026-09', '2026-08']) {
      chay(`cd-${nv}-${ky}`, `Bảng công đoạn ${ky} của ${nv}`, 'B', HN, 'kpi_computeCD_', [nv, ky]);
    }
  }
  chay('cd-dieu-chinh', 'Đã chốt, điều chỉnh đợt 1 và 2', 'DIEU_CHINH', HN, 'kpi_computeCD_', ['ND004', '2026-09']); // prettier-ignore
  chay('ho-so', 'Toàn bộ hồ sơ có nhóm KPI', 'B', HN, 'kpi_files_', []);
  chay('don-gia-mau', 'Đơn giá công đoạn mặc định', 'B', HN, 'kpi_mauMacDinh_', []);
  const gia = (o) => ({ CachTinh: '% giá bán', CD1: 0, CD2: 0, CD3: 0, CD4: 0, PhanTramGiaBan: 18, ...o }); // prettier-ignore
  for (const [id, rate, ban] of [
    ['mac-dinh', gia({}), 7777777],
    ['nua', gia({}), 2502778],
    ['ti-le', gia({ CD1: 33, CD2: 33, CD3: 17, CD4: 17, PhanTramGiaBan: 17.5 }), 12345678],
    ['pt-trong', gia({ PhanTramGiaBan: '' }), 1000000],
    ['gia-0', gia({}), 0],
    ['co-dinh', { CachTinh: 'Cố định', CD1: 1, CD2: 2, CD3: '', CD4: 4 }, 999],
    ['khong-don-gia', null, 999],
  ]) {
    chay(`tien-${id}`, 'Số tiền 4 công đoạn', 'B', HN, 'kpi_amounts_', [rate, ban]);
  }
  ghi('cong-doan.jsonl', ['Kpi.js', 'Auth.js', 'Projects.js'], the_gioi, vectors);
}

// ── KPI kế toán, hiệu suất ───────────────────────────────────────────
{
  const { the_gioi, chay_kich_ban } = kich_ban_ke_toan();
  const vectors = [];
  chay_kich_ban(may_chay(the_gioi, vectors));
  ghi('ke-toan.jsonl', ['Manage.js'], the_gioi, vectors);
}
{
  const { the_gioi, chay_kich_ban } = kich_ban_hieu_suat();
  const vectors = [];
  chay_kich_ban(may_chay(the_gioi, vectors));
  ghi('hieu-suat.jsonl', ['Workflow.js', 'Bosung.js', 'Auth.js'], the_gioi, vectors);
}
