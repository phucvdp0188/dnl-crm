/* eslint-disable @typescript-eslint/no-explicit-any -- vector golden giữ hình dạng hệ cũ */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { SoIssue } from '../issue.js';
import { an_danh } from './anonymize.js';
import { phieu_ke_toan_moi, phieu_luong_moi } from './kpi.js';

/** Vector golden chạy từ mã cũ: `ket_qua` chính là `DuLieu` hệ cũ lưu khi chốt. */
const vector = (ten: string, ham: string) =>
  readFileSync(new URL(`../../../../docs/input/golden/kpi/${ten}`, import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.includes(`"${ham}`))
    .map((l) => JSON.parse(l) as { id: string; ham: string; ket_qua: any })
    .filter((v) => v.ham === ham);

/** Mọi số trong một cây, để so bản chụp mới với bản cũ. */
const cac_so = (v: unknown): number[] =>
  typeof v === 'number'
    ? [v]
    : v !== null && typeof v === 'object'
      ? Object.values(v).flatMap(cac_so)
      : [];

const tong_cot = (ds: any[], cot: string) => ds.reduce((s, x) => s + Number(x[cot] ?? 0), 0);

describe('đổi DuLieu cũ sang phiếu mới', () => {
  const phieu = [
    ...vector('luong-3p.jsonl', 'l3p_compute_'),
    ...vector('luong-3p.jsonl', 'kpi_compute_'),
    ...vector('cong-doan.jsonl', 'kpi_computeCD_'),
  ];

  it('có vector của cả hai cách tính', () => {
    expect(phieu.some((v) => v.ket_qua.CheDoLuong === '3P')).toBe(true);
    expect(phieu.some((v) => v.ket_qua.CheDoLuong !== '3P')).toBe(true);
  });

  it.each(phieu)('$id: giữ nguyên tổng, khóa đã tính và từng dòng', ({ ket_qua: cu }) => {
    const moi = phieu_luong_moi(cu);
    expect(moi.phuong_phap).toBe(cu.CheDoLuong === '3P' ? '3p' : 'cong_doan');
    expect(moi.tong.net).toBe(cu.tong.net);
    expect(moi.tong.gross).toBe(cu.tong.gross);
    expect(moi.tong.dot1 + moi.tong.dot2).toBe(cu.tong.dot1 + cu.tong.dot2);
    expect(moi.tong.quy_tet).toBe(cu.tong.quyTet);
    expect(moi.keys).toEqual(cu.keys ?? []);
    if (moi.phuong_phap === '3p') {
      expect(moi.p3).toHaveLength(cu.p3.length);
      expect(tong_cot(moi.p3, 'tien')).toBe(tong_cot(cu.p3, 'Tien'));
      expect(moi.treo).toHaveLength(cu.treo.length);
      expect(tong_cot(moi.phu_cap, 'tien')).toBe(tong_cot(cu.phuCap, 'Tien'));
    } else {
      expect(moi.ho_so).toHaveLength(cu.rows.length);
      expect(tong_cot(moi.ho_so, 'tong')).toBe(tong_cot(cu.rows, 'tong'));
      expect(moi.up_sell).toHaveLength(cu.upsell.length);
    }
    expect(cac_so(moi).every(Number.isFinite)).toBe(true);
  });

  it.each(vector('ke-toan.jsonl', 'kk_compute2_'))('$id: KPI kế toán', ({ ket_qua: cu }) => {
    const moi = phieu_ke_toan_moi(cu);
    expect([moi.diem, moi.xep_loai, moi.thu_lao, moi.so_hd]).toEqual([
      cu.diem,
      cu.xepLoai,
      cu.thuLao,
      cu.soHD,
    ]);
    expect(tong_cot(moi.dong, 'tien')).toBe(
      (cu.thuLaoDong as [string, string, number][]).reduce((s, x) => s + x[2], 0),
    );
  });
});

describe('ẩn danh số lương', () => {
  const sheet = (ten: string, dong: Record<string, string>[]): [string, Sheet] => [
    ten,
    { ten, cot: Object.keys(dong[0]!), dong },
  ];
  const du_lieu = {
    HoTen: 'Nguyễn Văn Thật',
    ten: 'x',
    tong: { net: 12345000, p1: 5310000 },
    p3: [{ TenDA: 'Hồ sơ Công ty Thật', Tien: 1270000, TyLe: 40 }],
    keys: ['DA000012:cd1'],
    dong: [['Theo khách', '12 khách × 200.000', 2400000]],
  };
  const kq = an_danh(
    new Map([
      sheet('NV_CheDo', [{ ID: 'CD0001', LuongCB: '5310000', PhuCapRieng: 'AN = 730000' }]),
      sheet('KPI_Chot', [
        {
          ID: 'KP000001',
          DuLieu: JSON.stringify(du_lieu),
          ThucLinh: '12345000',
          Dot1: '12345000',
          MaTT1: 'PT000001',
        },
      ]),
      sheet('ThanhToan', [
        { MaTT: 'PT000001', SoTien: '12345000' },
        { MaTT: 'PT000002', SoTien: '12345000' },
      ]),
      sheet('CH_DanhMuc', [
        {
          ID: 'DM0001',
          Nhom: 'CaiDat',
          GiaTri: 'KPIKT_MucThuong={"ND002":[{"tu":"2026-01","muc":3510000}]}',
        },
      ]),
    ]),
    'k'.repeat(32),
    'mat-khau-thu',
    new SoIssue('anonymize'),
  );
  const chu = JSON.stringify([...kq.values()].map((s) => s.dong));
  const chot = kq.get('KPI_Chot')!.dong[0]!;
  const phieu = JSON.parse(chot.DuLieu!) as typeof du_lieu;

  it('không còn số lương, tên thật', () => {
    const khong_phieu_khac = chu.replace(kq.get('ThanhToan')!.dong[1]!.SoTien!, '');
    for (const x of ['5310000', '730000', '1270000', '2400000', '200.000', '3510000', 'Thật']) {
      expect(khong_phieu_khac).not.toContain(x);
    }
    expect(chot.ThucLinh).not.toBe('12345000');
  });

  it('cùng số gốc vẫn khớp nhau; phiếu chi không phải lương giữ nguyên', () => {
    expect(chot.Dot1).toBe(chot.ThucLinh);
    expect(String(phieu.tong.net)).toBe(chot.ThucLinh);
    expect(kq.get('ThanhToan')!.dong[0]!.SoTien).toBe(chot.ThucLinh);
    expect(kq.get('ThanhToan')!.dong[1]!.SoTien).toBe('12345000');
    expect(phieu.p3[0]!.TyLe).toBe(40);
    expect(phieu.keys).toEqual(['DA000012:cd1']);
  });
});
