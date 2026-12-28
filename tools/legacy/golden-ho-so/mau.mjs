// File mẫu BỊA cho golden K33: tờ khai XML và chữ của PDF C12-TS. MST, tên, số tiền đều không có thật.
// Cấu trúc suy từ mã cũ (tên thẻ, thứ tự dòng, vị trí cột), CHƯA so với file thật của cơ quan thuế, BHXH.

const to_khai = ({ ma, ten, mo_ta = '', ky, kieu, loai = 'C', so_lan = 0, ct, them = '', khoang = '' }) => `﻿<?xml version="1.0" encoding="UTF-8"?>
<HSoThueDTu xmlns="http://kekhaithue.gdt.gov.vn/TKhaiThue">
  <HSoKhaiThue>
    <TTinChung>
      <TTinTKhaiThue>
        <TKhaiThue>
          <maTKhai>${ma}</maTKhai>
          <tenTKhai>${ten}</tenTKhai>
          <moTaBMau>${mo_ta}</moTaBMau>
          <loaiTKhai>${loai}</loaiTKhai>
          <soLan>${so_lan}</soLan>
          <KyKKhaiThue>
            <kieuKy>${kieu}</kieuKy>
            <kyKKhai>${ky}</kyKKhai>
            ${khoang}
          </KyKKhaiThue>
          <tenCQTNoiNop>Chi cục Thuế Giả Định</tenCQTNoiNop>
          <ngayLapTKhai>2026-10-01</ngayLapTKhai>
        </TKhaiThue>
        <NNT>
          <mst>0300000001</mst>
          <tenNNT>Công ty TNHH Mẫu &amp; Thử</tenNNT>
        </NNT>
      </TTinTKhaiThue>
    </TTinChung>
    ${them}
    <CTieuTKhaiChinh>${ct}</CTieuTKhaiChinh>
  </HSoKhaiThue>
</HSoThueDTu>`;

const gtgt = { ma: '842', ten: 'TỜ KHAI THUẾ GIÁ TRỊ GIA TĂNG (Mẫu số 01/GTGT)', mo_ta: 'Ban hành kèm theo Thông tư số 80/2021/TT-BTC', ky: '3/2026', kieu: 'Q' }; // prettier-ignore

export const TO_KHAI = [
  { id: 'gtgt quý', xml: to_khai({ ...gtgt, ct: '<ct22>0</ct22><ct40>12500000</ct40><ct43>0</ct43>' }) },
  { id: 'gtgt tháng, còn khấu trừ', xml: to_khai({ ...gtgt, ky: '09/2026', kieu: 'M', ct: '<ct40>0</ct40><ct43>3400000</ct43>' }) },
  { id: 'gtgt bổ sung', xml: to_khai({ ...gtgt, loai: 'B', so_lan: 2, ct: '<ct40>700000</ct40>' }) },
  { id: 'gtgt namespace và số âm', xml: to_khai({ ...gtgt, ct: '<tk:ct40 >-150000</tk:ct40>' }).replace('<tk:ct40 >', '<tk:ct40>') },
  { id: 'tncn khấu trừ', xml: to_khai({ ma: '864', ten: 'TỜ KHAI KHẤU TRỪ THUẾ THU NHẬP CÁ NHÂN (05/KK-TNCN)', ky: '12/2026', kieu: 'M', ct: '<ct29>2100000</ct29><ct32>100000</ct32>' }) },
  { id: 'qtt tncn nộp thừa', xml: to_khai({ ma: '953', ten: 'TỜ KHAI QUYẾT TOÁN THUẾ TNCN (05/QTT-TNCN)', ky: '2025', kieu: 'Y', khoang: '<kyKKhaiTuNgay>01/01/2025</kyKKhaiTuNgay><kyKKhaiDenNgay>31/12/2025</kyKKhaiDenNgay>', ct: '<ct31>5000000</ct31><ct40>0</ct40><ct41>250000</ct41>' }) },
  { id: 'tndn giữa năm', xml: to_khai({ ma: '892', ten: 'TỜ KHAI QUYẾT TOÁN THUẾ TNDN (03/TNDN)', ky: '2026', kieu: 'Y', khoang: '<kyKKhaiTuThang>01/2026</kyKKhaiTuThang><kyKKhaiDenThang>06/2026</kyKKhaiDenThang>', them: '<ten_THQuyetToan>Giải thể doanh nghiệp</ten_THQuyetToan>', ct: '<ctE>9000000</ctE><ctI>4000000</ctI>' }) },
  { id: 'mẫu lạ chưa có quy tắc', xml: to_khai({ ma: '999', ten: 'TỜ KHAI MỚI (09/ABC)', mo_ta: 'Thông tư 99/2027', ky: '1/2027', kieu: 'Q', ct: '<ct10>5</ct10><tongThue>1.000</tongThue><ct10>7</ct10>' }) },
  { id: 'mẫu lạ có quy tắc riêng', quy_tac: [['999 | Khác | ct10+tongThue | ct10', 'Quy tắc thử']], xml: to_khai({ ma: '999', ten: 'TỜ KHAI MỚI (09/ABC)', ky: '1/2027', kieu: 'Q', ct: '<ct10>5</ct10><tongThue>1000</tongThue>' }) },
  { id: 'quy tắc riêng theo mẫu đè mặc định', quy_tac: [['01/GTGT | GTGT | ct40-ct43', '']], xml: to_khai({ ...gtgt, ma: '111', ct: '<ct40>1000</ct40><ct43>400</ct43>' }) },
  { id: 'thiếu chỉ tiêu', xml: to_khai({ ...gtgt, ct: '<ct22>1</ct22>' }) },
  { id: 'thiếu phần chỉ tiêu', xml: to_khai({ ...gtgt, ct: '' }).replace('<CTieuTKhaiChinh></CTieuTKhaiChinh>', '') },
  { id: 'kỳ phát sinh', xml: to_khai({ ...gtgt, ky: '', kieu: '', khoang: '<kyKKhaiTuNgay>05/11/2026</kyKKhaiTuNgay><kyKKhaiDenNgay>05/11/2026</kyKKhaiDenNgay>', ct: '<ct40>10</ct40>' }) },
  { id: 'xml khác', xml: '<?xml version="1.0"?><Invoice><so>1</so></Invoice>' },
  { id: 'file hỏng', xml: 'PK\u0003\u0004 rác nhị phân <HSoKhaiThue' },
];

/* ---------- C12-TS ---------- */
// Mỗi dòng: [y, [chữ, x], ...]. Cột số canh theo tâm: BHXH 300, BHYT 370, BHTN 440, BHTNLĐ 510, CỘNG 580.
const COT = { xh: 300, yt: 370, tn: 440, ld: 510, cong: 580 };
const manh = (s, x, y) => ({ s, x, y, w: s.length * 4 });
const so = (s, cot, y) => ({ s, x: COT[cot] - s.length * 2, y, w: s.length * 4 });
const van = (y, ...ds) => ds.map(([s, x]) => manh(s, x, y));
const hang = (y, nhan, gia_tri) => [
  ...(Array.isArray(nhan) ? nhan.map(([s, x]) => manh(s, x, y)) : [manh(nhan, 40, y)]),
  ...Object.entries(gia_tri).map(([c, s]) => so(s, c, y + 1)),
];
const tieu_de = (y) => [manh('STT', 40, y), manh('Nội dung', 80, y), ...[['BHXH', 'xh'], ['BHYT', 'yt'], ['BHTN', 'tn'], ['BHTNLĐ', 'ld'], ['CỘNG', 'cong']].map(([s, c]) => so(s, c, y))]; // prettier-ignore

const dau = (thang, ten, ma) => [
  ...van(800, ['BẢO HIỂM XÃ HỘI TỈNH GIẢ ĐỊNH', 40], ['Mẫu C12-TS', 450]),
  ...van(786, ['THÔNG BÁO KẾT QUẢ ĐÓNG BHXH, BHYT, BHTN', 140]),
  ...van(772, [`Tháng ${thang} năm 2026`, 240]),
  ...van(758, ['Kính gửi:', 40], [ten, 90]),
  ...van(744, [`Mã đơn vị: ${ma}`, 40]),
  ...van(730, ['BHXH Quận Giả Định', 40]),
  ...van(716, ['Địa chỉ: 1 Đường Không Có, Quận Giả', 40]),
  ...van(702, ['Điện thoại: 0280 000 0000', 40]),
  ...van(688, ['Số TK ngân hàng: 1234567890', 40]),
  ...van(674, ['Tại ngân hàng: Ngân hàng Thử', 40]),
  ...van(660, ['Số TK kho bạc: 3741.0.000', 40]),
  ...van(646, ['Tại kho bạc: KBNN Giả Định', 40]),
];
const cuoi = (y) => [
  ...van(y, ['a) Kết quả đóng: đơn vị còn phải đóng theo số chuyển kỳ sau', 40]),
  ...van(y - 14, ['b) Số nộp thừa được chuyển kỳ sau', 40]),
  ...van(y - 28, ['Đề nghị đơn vị đối chiếu trước ngày 10/11/2026', 40]),
  ...van(y - 56, ['Giả Định, ngày 3 tháng 11 năm 2026', 380]),
];

const bang = [
  ...tieu_de(620),
  ...van(606, ['A', 40], ['B', 80]), ...['1', '2', '3', '4', '5 = 1+2+3+4'].map((s, i) => so(s, Object.keys(COT)[i], 606)), // prettier-ignore
  ...hang(590, [['A', 40], ['Kỳ trước mang sang', 80]], {}),
  ...hang(576, [['1', 40], ['Số lao động', 80]], { xh: '5', yt: '5', tn: '4' }),
  ...hang(562, [['2.1', 40], ['Số thừa', 80]], { xh: '100.000', cong: '100.000' }),
  ...hang(548, [['2.2', 40], ['Số thiếu', 80]], { xh: '1.000.000', yt: '200.000', tn: '80.000', cong: '1.280.000' }),
  ...hang(534, [['3', 40], ['Lãi chậm đóng kỳ trước', 80]], { cong: '12.800' }),
  ...hang(520, [['B', 40], ['Phát sinh trong kỳ', 80]], {}),
  ...hang(506, [['2', 40], ['Quỹ lương', 80]], { xh: '36.000.000', yt: '36.000.000', tn: '36.000.000' }),
  ...hang(492, [['3', 40], ['Số phải đóng', 80]], { xh: '9.180.000', yt: '1.620.000', tn: '720.000', cong: '11.520.000' }),
  ...hang(478, [['4.1', 40], ['Điều chỉnh tăng', 80]], { cong: '50.000' }),
  ...hang(464, [['4.2', 40], ['Điều chỉnh giảm', 80]], { cong: '20.000' }),
  ...hang(450, [['5.3', 40], ['Lãi trong kỳ', 80]], { cong: '1.200' }),
  ...hang(436, [['6', 40], ['Số được để lại', 80]], { cong: '2.000' }),
  ...hang(422, [['C', 40], ['Số đã đóng', 80]], { cong: '1.280.000' }),
  ...hang(408, [['Đ', 40], ['Chuyển kỳ sau', 80]], {}),
  ...hang(394, [['1', 40], ['Số lao động', 80]], { xh: '6', yt: '6', tn: '5' }),
  ...hang(380, [['2.1', 40], ['Số thừa', 80]], {}),
  ...hang(366, [['2.2', 40], ['Số thiếu', 80]], { xh: '9.180.000', yt: '1.620.000', tn: '720.000', cong: '11.460.800' }),
  ...hang(352, [['3', 40], ['Lãi', 80]], { cong: '1.200' }),
];

export const C12 = [
  { id: 'đủ bảng, số cân', trang: [[...dau('10', 'Công ty TNHH Mẫu Thử', 'TZ0001Z'), ...bang, ...cuoi(320)]] },
  {
    id: 'số không cân, không có cột cộng ở dòng lẻ',
    trang: [[...dau('09', 'CÔNG TY CỔ PHẦN GIẢ ĐỊNH', 'TZ0002Z'), ...tieu_de(620), ...hang(590, [['B', 40], ['Phát sinh', 80]], {}), ...hang(576, [['3', 40], ['Số phải đóng', 80]], { xh: '4,860,000', yt: '850,000' }), ...hang(562, [['C', 40], ['Đã đóng', 80]], { cong: '1,000,000' }), ...hang(548, [['Đ', 40], ['Chuyển kỳ sau', 80]], {}), ...hang(534, [['2.1', 40], ['Thừa', 80]], { xh: '300,000' })]], // prettier-ignore
  },
  { id: 'bảng sang trang 2', trang: [[...dau('8', 'HKD Bình Minh', 'TZ0003Z'), ...bang.filter((m) => m.y >= 478)], [...bang.filter((m) => m.y < 478), ...cuoi(320)]] },
  { id: 'không có bảng', trang: [[...dau('7', 'Công ty Trống', 'TZ0004Z'), ...cuoi(600)]] },
  { id: 'thiếu cột', trang: [[...dau('6', 'Công ty Thiếu Cột', 'TZ0005Z'), ...van(620, ['BHXH BHYT CỘNG', 300])]] },
  { id: 'không phải C12', trang: [[...van(800, ['Bảng lương tháng 10', 40])]] },
  { id: 'trang trống (ảnh quét)', trang: [[]] },
];
