import { describe, expect, it } from 'vitest';
import {
  bao_dam_mau_hop_le,
  dong_ben_khach,
  dung_van_ban,
  kiem_mau,
  so_tien_thanh_chu,
  tach_ky_ten,
} from './mau-van-ban.js';

const MAU = [
  '[QUOC_HIEU]',
  '# HỢP ĐỒNG',
  '> Số: **{{SoVB}}**',
  '?{{SoBaoGia}} Theo báo giá {{SoBaoGia}}',
  'Giá trị {{TongTien}} đồng?{{ThueVAT}}[, đã gồm {{ThueVAT}}].',
  '- Mục *nghiêng*',
  '[KY_TEN: BÊN A = {{TenKH}} | BÊN B = {{TenCongTy}}]',
].join('\n');

describe('dung_van_ban', () => {
  it('thay biến, bỏ dòng và đoạn thiếu biến, tách đậm', () => {
    const out = dung_van_ban(MAU, {
      SoVB: '001/2026',
      TongTien: '1.000',
      TenKH: 'A',
      TenCongTy: 'B',
    });
    expect(out.map((d) => d.kieu)).toEqual(['khoi', 'h1', 'giua', 'doan', 'gach', 'khoi']);
    expect(out[2]).toEqual({
      kieu: 'giua',
      doan: [{ text: 'Số: ' }, { text: '001/2026', dam: true }],
    });
    expect(out[3]).toEqual({ kieu: 'doan', doan: [{ text: 'Giá trị 1.000 đồng.' }] });
    const ky = out[5]!;
    expect(ky.kieu === 'khoi' && tach_ky_ten(ky.tham_so)).toEqual([
      { nhan: 'BÊN A', ten: 'A' },
      { nhan: 'BÊN B', ten: 'B' },
    ]);
  });

  it('giữ dòng và đoạn có điều kiện khi biến có giá trị', () => {
    const out = dung_van_ban(MAU, { SoBaoGia: 'BG1', TongTien: '5', ThueVAT: '8%' });
    expect(out.some((d) => d.kieu === 'doan' && d.doan[0]!.text === 'Theo báo giá BG1')).toBe(true);
    expect(out.find((d) => d.kieu === 'doan' && d.doan[0]!.text.startsWith('Giá trị'))).toEqual({
      kieu: 'doan',
      doan: [{ text: 'Giá trị 5 đồng, đã gồm 8%.' }],
    });
  });

  it('giá trị biến chứa * hay {{X}} không bị phân tích lại', () => {
    const out = dung_van_ban('Tên: {{A}}', { A: '**x** {{B}}', B: 'bí mật' });
    expect(out).toEqual([{ kieu: 'doan', doan: [{ text: 'Tên: **x** {{B}}' }] }]);
  });
});

describe('kiem_mau', () => {
  it('liệt kê biến; khối chưa vẽ chỉ cảnh báo', () => {
    const kq = kiem_mau('[DOI_SOAT]\n{{A}} ?{{B}}[x {{C}}]');
    expect(kq.loi).toEqual([]);
    expect(kq.bien.sort()).toEqual(['A', 'B', 'C']);
    expect(kq.canh_bao[0]).toContain('DOI_SOAT');
  });
  it('chặn khối lạ, mẫu rỗng, {{ hỏng', () => {
    expect(kiem_mau('[KHOI_LA]').loi[0]).toContain('KHOI_LA');
    expect(kiem_mau('  ').loi.length).toBe(1);
    expect(kiem_mau('xin {{chao').loi.length).toBe(1);
    expect(() => bao_dam_mau_hop_le('[KHOI_LA]')).toThrow();
  });
  it('không cho phép HTML hay mã chạy: chỉ là chữ', () => {
    const out = dung_van_ban('<script>alert(1)</script>', {});
    expect(out).toEqual([{ kieu: 'doan', doan: [{ text: '<script>alert(1)</script>' }] }]);
  });
});

describe('so_tien_thanh_chu', () => {
  it.each([
    [0, 'không đồng'],
    [1_000, 'một nghìn đồng'],
    [1_200_000, 'một triệu hai trăm nghìn đồng'],
    [15_000, 'mười lăm nghìn đồng'],
    [21_000_000, 'hai mươi mốt triệu đồng'],
    [1_005_000, 'một triệu không trăm lẻ năm nghìn đồng'],
    [2_500_000_000, 'hai tỷ năm trăm triệu đồng'],
    [101, 'một trăm lẻ một đồng'],
  ])('%i', (n, chu) => expect(so_tien_thanh_chu(n)).toBe(chu));
});

describe('dong_ben_khach (DN, hộ kinh doanh, cá nhân)', () => {
  const co = {
    ten: 'X',
    ten_dn_du_kien: 'Y',
    mst: '0101',
    dia_chi: 'HN',
    dai_dien: 'Nguyễn A',
    chuc_vu: 'GĐ',
    sdt: null,
    email: null,
    cccd: '012',
    ngay_cap_cccd: '2020-01-02',
    noi_cap_cccd: 'CA',
  };
  it('doanh nghiệp có MST, đại diện, chức vụ', () => {
    const ds = dong_ben_khach({ loai_kh: 'doanh_nghiep', ...co }).map((d) => d.nhan);
    expect(ds).toEqual(['Tên doanh nghiệp', 'Mã số thuế', 'Địa chỉ', 'Người đại diện', 'Chức vụ']);
  });
  it('hộ kinh doanh có chủ hộ và CCCD', () => {
    const ds = dong_ben_khach({ loai_kh: 'ho_kinh_doanh', ...co }).map((d) => d.nhan);
    expect(ds).toContain('Chủ hộ');
    expect(ds).toContain('CCCD');
  });
  it('cá nhân dự kiến lập doanh nghiệp có tên DN dự kiến, không MST', () => {
    const ds = dong_ben_khach({ loai_kh: 'ca_nhan', ...co });
    expect(ds.map((d) => d.nhan)).toContain('Doanh nghiệp dự kiến thành lập');
    expect(ds.map((d) => d.nhan)).not.toContain('Mã số thuế');
    expect(ds.find((d) => d.nhan.startsWith('Cấp'))?.gia_tri).toBe('02/01/2020 CA');
  });
});
