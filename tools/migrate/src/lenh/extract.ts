import { copyFileSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  doc_manifest,
  doc_thu_muc_csv,
  ghi_csv,
  ghi_jsonl,
  ghi_manifest,
  tao_thu_muc,
  TEN_MANIFEST,
  TEN_SEQ,
  type LoaiNguon,
  type Manifest,
  type Sheet,
} from '../io.js';
import { SoIssue } from '../issue.js';
import {
  SHEET_CHINH,
  SHEET_LUU_TRU as BAN_DO_LUU_TRU,
  SHEET_PILOT,
  SHEET_THAM_CHIEU,
  TIEU_DE_SHEET,
  sheet_goc,
} from '../legacy/sheets.js';
import { che_sheet } from '../mapping/cai-dat.js';
import { BANG } from '../mapping/spec.js';
import { doc_xlsx } from '../xlsx.js';

/** Sheet lưu trữ có thể có (`Archive.js`), cùng tiêu đề với sheet chính. */
export const SHEET_LUU_TRU = Object.values(BAN_DO_LUU_TRU);

export interface TuyChonExtract {
  /** File `.xlsx` tải từ bản sao Sheet, hoặc thư mục CSV (mỗi sheet một file `<Tên>.csv`). */
  vao: string;
  ra: string;
  /** `seq.csv` (khoa,gia_tri). Mặc định tìm cạnh file vào. */
  seq?: string;
}

const COT_SO = new Map(
  BANG.map((b) => [
    b.sheet,
    new Set(b.cot.filter(([, , , qt]) => /^(tien|so|phan_tram)!?$/.test(qt)).map(([n]) => n)),
  ]),
);

/**
 * Lệnh `extract`: chỉ đọc file export đặt trên máy (không gọi Google API), ghi mỗi sheet pilot
 * thành CSV UTF-8 toàn chuỗi và `manifest.json`. Kiểm tiêu đề so với `legacy/sheets.ts`.
 */
export async function lenh_extract(tc: TuyChonExtract) {
  const issues = new SoIssue('extract');
  const can_doc = [...SHEET_PILOT, ...SHEET_LUU_TRU, ...Object.keys(SHEET_THAM_CHIEU)];
  const la_file = existsSync(tc.vao) && statSync(tc.vao).isFile();
  const thu_muc_vao = la_file ? path.dirname(tc.vao) : tc.vao;
  let sheets: Map<string, Sheet>;
  if (la_file) {
    if (!tc.vao.toLowerCase().endsWith('.xlsx'))
      throw new Error('Chỉ nhận file .xlsx hoặc thư mục CSV');
    const r = await doc_xlsx(tc.vao, can_doc);
    sheets = r.sheet;
    for (const o of r.o_so) {
      const goc = sheet_goc(o.sheet);
      if (COT_SO.get(goc)?.has(o.cot)) continue;
      // Không ghi giá trị của cột không đọc (lương, số tiền đề xuất) vào issue.
      if (SHEET_THAM_CHIEU[goc] && !SHEET_THAM_CHIEU[goc].includes(o.cot)) continue;
      issues.them({
        muc_do: 'canh_bao',
        bang: o.sheet,
        code: o.ma || `#${o.dong}`,
        cot: o.cot,
        gia_tri: o.gia_tri,
        ma_loi: 'o_so_trong_cot_chuoi',
        thong_diep: 'Ô là số trong cột chuỗi: Sheets có thể đã làm mất số 0 đầu',
      });
    }
  } else {
    sheets = new Map([...doc_thu_muc_csv(tc.vao)].filter(([ten]) => can_doc.includes(ten)));
  }

  // Nguồn: thư mục do lệnh `fake` tạo thì giữ `fake`; còn lại coi là dữ liệu thật.
  let nguon: LoaiNguon = 'raw';
  if (existsSync(path.join(thu_muc_vao, TEN_MANIFEST))) {
    const m = doc_manifest(thu_muc_vao);
    if (m.nguon === 'fake' || m.nguon === 'anon') nguon = m.nguon;
  }

  tao_thu_muc(tc.ra);
  const manifest: Manifest = {
    phien_ban: 1,
    buoc: 'extract',
    nguon,
    tao_luc: new Date().toISOString(),
    sheet: {},
  };
  for (const ten of can_doc) {
    if (ten in SHEET_THAM_CHIEU) continue;
    const s = sheets.get(ten);
    const mong_doi = TIEU_DE_SHEET[sheet_goc(ten)]!;
    if (!s) {
      if (!(ten in SHEET_CHINH)) {
        issues.them({
          muc_do: 'loi',
          bang: ten,
          ma_loi: 'thieu_sheet',
          thong_diep: 'Không thấy sheet trong file export',
        });
      }
      continue;
    }
    for (const c of mong_doi) {
      if (!s.cot.includes(c)) {
        issues.them({
          muc_do: 'canh_bao',
          bang: ten,
          cot: c,
          ma_loi: 'thieu_cot',
          thong_diep: 'Thiếu cột so với SCHEMA 3.16.26, coi như trống',
        });
      }
    }
    for (const c of s.cot) {
      if (!mong_doi.includes(c)) {
        issues.them({
          muc_do: 'thong_tin',
          bang: ten,
          cot: c,
          ma_loi: 'cot_them',
          thong_diep: 'Cột không có trong SCHEMA, không chuyển',
        });
      }
    }
    const cot = [...mong_doi, ...s.cot.filter((c) => !mong_doi.includes(c))];
    // Bí mật trong cài đặt cũ không rời file export (`mapping/cai-dat.ts`).
    const sha = ghi_csv(path.join(tc.ra, `${ten}.csv`), cot, che_sheet({ ...s, ten }).dong);
    manifest.sheet[ten] = { so_dong: s.dong.length, sha256: sha };
  }

  for (const [ten, cot] of Object.entries(SHEET_THAM_CHIEU)) {
    const s = sheets.get(ten);
    const thieu = s ? cot.filter((c) => !s.cot.includes(c)) : [];
    // Sheet bàn giao chỉ để cảnh báo ở transform; vắng thì không mất gì.
    if ((!s || thieu.length > 0) && ten === 'KPI_Chot') {
      issues.them({
        muc_do: 'canh_bao',
        bang: ten,
        ma_loi: s ? 'thieu_cot' : 'thieu_sheet',
        thong_diep: 'Phiếu chi từ đề xuất hoặc lương sẽ không được đánh dấu nguồn',
      });
    }
    if (!s) continue;
    const dong = s.dong.map((d) => Object.fromEntries(cot.map((c) => [c, d[c] ?? ''])));
    const sha = ghi_csv(path.join(tc.ra, `${ten}.csv`), [...cot], dong);
    manifest.sheet[ten] = { so_dong: dong.length, sha256: sha };
  }

  const seq = tc.seq ?? path.join(thu_muc_vao, TEN_SEQ);
  if (existsSync(seq)) copyFileSync(seq, path.join(tc.ra, TEN_SEQ));
  else {
    issues.them({
      muc_do: 'canh_bao',
      bang: 'seq',
      ma_loi: 'thieu_seq',
      thong_diep: 'Không có seq.csv: bộ đếm mã mới chỉ dựa vào mã lớn nhất hiện có',
    });
  }
  ghi_jsonl(path.join(tc.ra, 'issues.jsonl'), issues.ds);
  ghi_manifest(tc.ra, manifest);
  return { manifest, issues };
}
