import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Sheet } from '../io.js';
import { che_dong_cai_dat, cong_tac_bat, CONG_TAC_JOB, tat_cong_tac } from '../mapping/cai-dat.js';
import { an_danh, lenh_anonymize } from './anonymize.js';
import { SoIssue } from '../issue.js';
import { lenh_extract } from './extract.js';
import { BI_MAT_GIA, lenh_fake } from './fake.js';
import { lenh_transform, transform } from './transform.js';

const KHOA = 'khoa-kiem-thu-cai-dat-0123456789abcdef';

const dm = (...gia_tri: string[]): Map<string, Sheet> =>
  new Map([
    [
      'CH_DanhMuc',
      {
        ten: 'CH_DanhMuc',
        cot: ['ID', 'Nhom', 'GiaTri', 'MoTa'],
        dong: gia_tri.map((g, i) => ({ ID: `DM000${i + 1}`, Nhom: 'CaiDat', GiaTri: g, MoTa: '' })),
      },
    ],
  ]);

const noi_dung = (thu_muc: string) =>
  readdirSync(thu_muc)
    .map((f) => readFileSync(path.join(thu_muc, f), 'utf8'))
    .join('\n');

describe('che giá trị cài đặt không được chuyển', () => {
  const dong = (GiaTri: string, Nhom = 'CaiDat') => che_dong_cai_dat({ Nhom, GiaTri }).GiaTri;

  it('giữ khóa được chuyển, còn lại chỉ giữ tên', () => {
    expect(dong('TenCongTy=Công ty = Thử')).toBe('TenCongTy=Công ty = Thử');
    expect(dong('WebKhoa=abc=def')).toBe('WebKhoa=');
    expect(dong(' ZaloCallbackUrl =https://x')).toBe('ZaloCallbackUrl=');
    expect(dong('KhoaLaChuaBiet=123')).toBe('KhoaLaChuaBiet=');
    expect(dong('chuoi-dan-nham')).toBe('');
  });

  it('chuyển mốc nhắc gia hạn (GH_MocNhac), không chuyển tự gửi khách', () => {
    expect(dong('GH_MocNhac=45,15,0')).toBe('GH_MocNhac=45,15,0');
    expect(dong('GH_TuDongGuiKhach=Có')).toBe('GH_TuDongGuiKhach=');
  });

  it('không đụng nhóm khác', () => {
    expect(dong('WebKhoa=abc', 'TenHoSo')).toBe('WebKhoa=abc');
  });
});

describe('công tắc job', () => {
  it('ép bat = false, giữ tham số khác', () => {
    const t = tat_cong_tac('{"bat":"Có","moc":[5,10],"hanDon":20}');
    expect(t.hong).toBe(false);
    expect(JSON.parse(t.gia_tri)).toEqual({ bat: false, moc: [5, 10], hanDon: 20 });
  });

  it.each(['{hỏng', '"Có"', '[1]', 'null'])('giá trị không đọc được: %s', (v) => {
    expect(tat_cong_tac(v)).toEqual({ gia_tri: '{"bat":false}', hong: true });
  });

  it('trống không phải lỗi', () => {
    expect(tat_cong_tac('')).toEqual({ gia_tri: '{"bat":false}', hong: false });
  });

  it('đọc trạng thái như API', () => {
    expect(cong_tac_bat('NhacNo_CauHinh', '{"bat":"Có"}')).toBe(true);
    expect(cong_tac_bat('RuiRoNo_CauHinh', '{"bat":1}')).toBe(true);
    expect(cong_tac_bat('LapPhiTuDong', ' True ')).toBe(true);
    for (const ten of CONG_TAC_JOB) expect(cong_tac_bat(ten, ''), ten).toBe(false);
  });

  it('transform: hai cấu hình trùng tên ra tắt, công tắc riêng của hệ mới không chuyển', () => {
    const kq = transform(
      dm(
        'NhacNo_CauHinh={"bat":true,"toiDaThang":2}',
        'RuiRoNo_CauHinh={hỏng',
        'LapPhiTuDong=true',
        'SinhViecTuDong=true',
        'NhacBaoCaoTuDong=true',
      ),
      new Map(),
    );
    const cd = kq.bang.get('sys.cai_dat')!;
    expect(cd.map((d) => d.ten)).toEqual(['NhacNo_CauHinh', 'RuiRoNo_CauHinh']);
    for (const d of cd) expect(cong_tac_bat(String(d.ten), String(d.gia_tri))).toBe(false);
    expect(JSON.parse(String(cd[0]!.gia_tri))).toEqual({ bat: false, toiDaThang: 2 });
    expect(kq.issues.ds.filter((i) => i.ma_loi === 'cau_hinh_hong')).toHaveLength(1);
  });
});

describe('bí mật không đi qua bước nào', () => {
  let goc: string;
  const d = (x: string) => path.join(goc, x);
  const khong_co_bi_mat = (s: string) => {
    for (const v of Object.values(BI_MAT_GIA)) expect(s).not.toContain(v);
  };

  beforeAll(async () => {
    goc = mkdtempSync(path.join(tmpdir(), 'dnl-cai-dat-'));
    await lenh_fake({ ra: d('fake'), khach: 20, seed: 5, dinh_dang: 'csv' });
    await lenh_extract({ vao: d('fake'), ra: d('extract') });
    lenh_anonymize({
      vao: d('extract'),
      ra: d('anon'),
      khoa: KHOA,
      mat_khau_thu: 'matkhau-thu-123',
    });
    lenh_transform({ vao: d('anon'), ra: d('tf') });
  });
  afterAll(() => {
    rmSync(goc, { recursive: true, force: true });
  });

  it('bộ giả có bí mật ở đầu vào', () => {
    const s = noi_dung(d('fake'));
    for (const v of Object.values(BI_MAT_GIA)) expect(s).toContain(v);
  });

  it.each(['extract', 'anon', 'tf'])('không có trong thư mục %s (kể cả issues)', (thu_muc) => {
    khong_co_bi_mat(noi_dung(d(thu_muc)));
  });

  it('anonymize và transform tự lọc dữ liệu extract bằng bản ETL cũ', () => {
    const tho = dm('WebKhoa=' + BI_MAT_GIA.web, 'WebKhoa=' + BI_MAT_GIA.web, 'TenCongTy=Thử');
    const anon = an_danh(tho, KHOA, 'matkhau-thu-123', new SoIssue('anonymize'));
    khong_co_bi_mat(JSON.stringify([...anon]));
    const kq = transform(tho, new Map());
    expect(kq.bang.get('sys.cai_dat')!.map((x) => x.ten)).toEqual(['TenCongTy']);
    khong_co_bi_mat(JSON.stringify([[...kq.bang], kq.issues.ds]));
    expect(kq.thong_ke.CH_DanhMuc!.so_bo).toBe(2);
  });
});
