import { chuoi, la_ket_qua, phan_tich, so, type KetQua } from './cli.js';
import { lenh_anonymize } from './lenh/anonymize.js';
import { lenh_extract } from './lenh/extract.js';
import { lenh_fake } from './lenh/fake.js';
import { lenh_load } from './lenh/load.js';
import { lenh_transform } from './lenh/transform.js';
import { lenh_verify } from './lenh/verify.js';

/** Chạy một lệnh, trả mã thoát và thông báo (tiếng Việt). */
export async function chay(tham_so: readonly string[]): Promise<KetQua> {
  const p = phan_tich(tham_so);
  if (la_ket_qua(p)) return p;
  const { lenh, co } = p;
  const that = co.has('cho-phep-du-lieu-that');
  try {
    switch (lenh) {
      case 'fake': {
        const dd = chuoi(co, 'dinh-dang', 'xlsx');
        if (dd !== 'xlsx' && dd !== 'csv') throw new Error('--dinh-dang là xlsx hoặc csv');
        const bo = await lenh_fake({
          ra: chuoi(co, 'out'),
          khach: so(co, 'khach', 200),
          seed: so(co, 'seed', 42),
          thang: so(co, 'thang', 24),
          loi: co.has('loi'),
          dinh_dang: dd,
        });
        const tong = [...bo.sheet.values()].reduce((s, d) => s + d.length, 0);
        return { ma_thoat: 0, thong_bao: `Đã sinh ${bo.sheet.size} sheet, ${tong} dòng giả.` };
      }
      case 'extract': {
        const r = await lenh_extract({
          vao: chuoi(co, 'in'),
          ra: chuoi(co, 'out'),
          seq: co.get('seq') as string | undefined,
        });
        const loi = r.issues.dem('loi');
        return {
          ma_thoat: loi ? 3 : 0,
          thong_bao: `Extract ${Object.keys(r.manifest.sheet).length} sheet (nguồn: ${r.manifest.nguon}); ${loi} lỗi, ${r.issues.dem('canh_bao')} cảnh báo.`,
        };
      }
      case 'anonymize': {
        const khoa = process.env.ANON_KEY ?? '';
        const mk = process.env.ANON_TEST_PASSWORD ?? '';
        const r = lenh_anonymize({
          vao: chuoi(co, 'in'),
          ra: chuoi(co, 'out'),
          khoa,
          mat_khau_thu: mk,
        });
        return {
          ma_thoat: 0,
          thong_bao: `Đã ẩn danh ${Object.keys(r.manifest.sheet).length} sheet.`,
        };
      }
      case 'transform': {
        const r = lenh_transform({
          vao: chuoi(co, 'in'),
          ra: chuoi(co, 'out'),
          cho_phep_du_lieu_that: that,
        });
        const dong = [...r.bang.values()].reduce((s, d) => s + d.length, 0);
        return {
          ma_thoat: 0,
          thong_bao: `Transform ${dong} bản ghi; ${r.issues.dem('loi')} lỗi, ${r.issues.dem('canh_bao')} cảnh báo.`,
        };
      }
      case 'load': {
        const r = await lenh_load({
          vao: chuoi(co, 'in'),
          nguon: co.get('nguon') as string | undefined,
          cho_phep_du_lieu_that: that,
        });
        const dong = Object.entries(r.thong_ke)
          .filter(([, t]) => t.them || t.sua || t.xoa)
          .map(([b, t]) => `  ${b}: +${t.them} ~${t.sua} -${t.xoa}`);
        return {
          ma_thoat: 0,
          thong_bao: [
            `Load xong (run ${r.run_id}).`,
            ...(dong.length ? dong : ['  Không có thay đổi.']),
          ].join('\n'),
        };
      }
      case 'verify': {
        const r = await lenh_verify({
          vao: chuoi(co, 'in'),
          nguon: chuoi(co, 'nguon'),
          mau: so(co, 'mau', 1),
          hom_nay: co.get('hom-nay') as string | undefined,
        });
        const dong = r.muc.map(
          (m) =>
            `  ${m.ket_qua} ${m.ten}${m.chi_tiet.length ? ': ' + m.chi_tiet.slice(0, 3).join('; ') : ''}`,
        );
        return {
          ma_thoat: r.ket_qua === 'PASS' ? 0 : 4,
          thong_bao: [`Verify ${r.ket_qua}`, ...dong].join('\n'),
        };
      }
      case 'export-since':
        return { ma_thoat: 2, thong_bao: 'Lệnh "export-since" chưa được cài đặt (kế hoạch: S8).' };
    }
  } catch (e) {
    return { ma_thoat: 1, thong_bao: e instanceof Error ? e.message : String(e) };
  }
}
