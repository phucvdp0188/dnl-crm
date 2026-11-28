import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import { stringify } from 'csv-stringify/sync';

export type Dong = Record<string, string>;

export interface Sheet {
  ten: string;
  cot: string[];
  dong: Dong[];
}

/** Nguồn dữ liệu: `fake` (sinh giả), `anon` (đã ẩn danh), `raw` (export thật). */
export type LoaiNguon = 'fake' | 'anon' | 'raw';

export interface Manifest {
  /** Phiên bản định dạng thư mục. */
  phien_ban: 1;
  buoc: 'fake' | 'extract' | 'anonymize' | 'transform';
  nguon: LoaiNguon;
  tao_luc: string;
  /** Tên sheet → số dòng, sha256 nội dung CSV. */
  sheet: Record<string, { so_dong: number; sha256: string }>;
  ghi_chu?: string[];
}

export const TEN_MANIFEST = 'manifest.json';
export const TEN_SEQ = 'seq.csv';

/**
 * Thư mục ra phải nằm ngoài repo để không lỡ commit dữ liệu (`.gitignore` chỉ là lớp thứ hai).
 * Tìm gốc repo bằng cách đi lên tới thư mục có `.git`.
 */
export function kiem_tra_ngoai_repo(thu_muc: string): void {
  const tuyet_doi = path.resolve(thu_muc);
  let d = path.resolve(process.cwd());
  for (;;) {
    if (existsSync(path.join(d, '.git'))) {
      const rel = path.relative(d, tuyet_doi);
      if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
        throw new Error(`Thư mục ${tuyet_doi} nằm trong repo ${d}. Hãy đặt dữ liệu ngoài repo.`);
      }
      return;
    }
    const cha = path.dirname(d);
    if (cha === d) return;
    d = cha;
  }
}

export function tao_thu_muc(thu_muc: string): void {
  kiem_tra_ngoai_repo(thu_muc);
  mkdirSync(thu_muc, { recursive: true });
}

export function sha256(noi_dung: string | Buffer): string {
  return createHash('sha256').update(noi_dung).digest('hex');
}

export function doc_csv(file: string): Sheet {
  const doc = readFileSync(file, 'utf8');
  const noi_dung = doc.charCodeAt(0) === 0xfeff ? doc.slice(1) : doc; // bỏ BOM
  const ban_ghi = parse(noi_dung, { relax_column_count: true }) as string[][];
  const [dau, ...than] = ban_ghi;
  const cot = (dau ?? []).map((c) => c.trim());
  const dong = than
    .filter((r) => r.some((o) => o.trim() !== ''))
    .map((r) => Object.fromEntries(cot.map((c, i) => [c, r[i] ?? ''])));
  return { ten: path.basename(file, '.csv'), cot, dong };
}

export function chuoi_csv(cot: readonly string[], dong: readonly Dong[]): string {
  return stringify([cot, ...dong.map((d) => cot.map((c) => d[c] ?? ''))], {
    record_delimiter: '\n',
  });
}

/** Ghi CSV UTF-8 (không BOM, xuống dòng LF). Trả sha256 nội dung. */
export function ghi_csv(file: string, cot: readonly string[], dong: readonly Dong[]): string {
  const s = chuoi_csv(cot, dong);
  writeFileSync(file, s, 'utf8');
  return sha256(s);
}

/** Đọc mọi `<Sheet>.csv` trong thư mục (trừ `seq.csv`). */
export function doc_thu_muc_csv(thu_muc: string): Map<string, Sheet> {
  const kq = new Map<string, Sheet>();
  for (const f of readdirSync(thu_muc).sort()) {
    if (!f.endsWith('.csv') || f === TEN_SEQ) continue;
    const s = doc_csv(path.join(thu_muc, f));
    kq.set(s.ten, s);
  }
  return kq;
}

/** `seq.csv`: hai cột `khoa,gia_tri` (tên Script Property `seq_<Bảng>` và số). */
export function doc_seq(thu_muc: string): Map<string, number> {
  const f = path.join(thu_muc, TEN_SEQ);
  const kq = new Map<string, number>();
  if (!existsSync(f)) return kq;
  for (const d of doc_csv(f).dong) {
    const khoa = (d.khoa ?? '').trim().replace(/^seq_/, '');
    const n = Number((d.gia_tri ?? '').trim());
    if (khoa && Number.isInteger(n) && n >= 0) kq.set(khoa, n);
  }
  return kq;
}

export function doc_manifest(thu_muc: string): Manifest {
  const f = path.join(thu_muc, TEN_MANIFEST);
  if (!existsSync(f)) throw new Error(`Không thấy ${TEN_MANIFEST} trong ${thu_muc}`);
  return JSON.parse(readFileSync(f, 'utf8')) as Manifest;
}

export function ghi_manifest(thu_muc: string, m: Manifest): void {
  writeFileSync(path.join(thu_muc, TEN_MANIFEST), JSON.stringify(m, null, 2) + '\n', 'utf8');
}

export function ghi_jsonl(file: string, dong: readonly unknown[]): void {
  writeFileSync(
    file,
    dong.map((d) => JSON.stringify(d)).join('\n') + (dong.length ? '\n' : ''),
    'utf8',
  );
}

export function doc_jsonl<T>(file: string): T[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => JSON.parse(l) as T);
}

/** Chặn chạy trên dữ liệu thật ở dev/staging (ADR-005, CLAUDE.md). */
export function kiem_tra_nguon(m: Manifest, cho_phep_that: boolean): void {
  if (m.nguon === 'raw' && !cho_phep_that) {
    throw new Error(
      'Dữ liệu chưa ẩn danh (nguon=raw). Chạy "anonymize" trước; chỉ dùng --cho-phep-du-lieu-that khi chuyển hẳn.',
    );
  }
}
