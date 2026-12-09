// Sinh vector golden bằng CHÍNH mã cũ (chỉ đọc) trong node:vm.
// Chạy: node tools/legacy/golden-cong-no/sinh.mjs [--bo a] [--ra docs/input/golden/cong-no]
// Biến môi trường: LEGACY_DIR (mặc định E:/Home_PC/DNL_CRM_v1), TZ (bắt buộc Asia/Ho_Chi_Minh).
process.env.TZ = process.env.TZ || 'Asia/Ho_Chi_Minh';

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { KICH_BAN_KY_HAN } from './bo-a/ky-han.mjs';
import { KICH_BAN_LAP } from './bo-a/lap.mjs';
import { KICH_BAN_NHAC } from './bo-a/nhac.mjs';
import { KICH_BAN_PHI } from './bo-a/phi.mjs';
import { KICH_BAN_SO } from './bo-a/so.mjs';
import { KICH_BAN_THU } from './bo-a/thu.mjs';
import { tao_moi_truong } from './moi-truong.mjs';
import { dong_nguon, doc_nguon } from './nguon.mjs';

const GOC_REPO = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** Bộ A: mỗi file một nhóm quy tắc (`docs/golden-test-cong-no.md` mục 1). */
const NHOM_BO_A = [
  { file: 'a-phi.jsonl', nhom: 'G1–G4', kich_ban: KICH_BAN_PHI },
  { file: 'a-ky-han.jsonl', nhom: 'G5–G6', kich_ban: KICH_BAN_KY_HAN },
  { file: 'a-lap-tinh-lai.jsonl', nhom: 'G7–G8', kich_ban: KICH_BAN_LAP },
  { file: 'a-thu-trang-thai.jsonl', nhom: 'G9–G12', kich_ban: KICH_BAN_THU },
  { file: 'a-so-doi-chieu.jsonl', nhom: 'G13', kich_ban: KICH_BAN_SO },
  { file: 'a-nhac-rui-ro.jsonl', nhom: 'G14–G17', kich_ban: KICH_BAN_NHAC },
];

function doc_tham_so(argv) {
  const t = { bo: 'a', ra: 'docs/input/golden/cong-no' };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--bo') t.bo = String(argv[i + 1] ?? '').toLowerCase();
    if (argv[i] === '--ra') t.ra = String(argv[i + 1] ?? '');
  }
  return t;
}

/** Thứ tự khóa cố định để file vector không đổi giữa hai lần sinh. */
function on_dinh(v) {
  if (v === undefined) return null;
  if (v === null || typeof v !== 'object') return typeof v === 'number' && !Number.isFinite(v) ? String(v) : v; // prettier-ignore
  if (Array.isArray(v)) return v.map(on_dinh);
  const ra = {};
  for (const k of Object.keys(v).sort()) {
    if (k === '_row') continue;
    ra[k] = on_dinh(v[k]);
  }
  return ra;
}

export function chay_kich_ban(kb, nguon) {
  const { ctx, ghi, goi } = tao_moi_truong({
    du_lieu: kb.du_lieu,
    hom_nay: kb.hom_nay,
    nguon,
  });
  const dong = {
    id: kb.id,
    mo_ta: kb.mo_ta,
    ham: kb.ham,
    hom_nay: kb.hom_nay,
    dau_vao: on_dinh({ du_lieu: kb.du_lieu, args: kb.args }),
  };
  try {
    dong.ket_qua = on_dinh(kb.chay(ctx, kb.args, kb.du_lieu));
  } catch (e) {
    dong.ket_qua = { loi: String(e?.message ?? e) };
  }
  if (ghi.length) dong.ghi = on_dinh(ghi);
  if (goi.length) dong.goi = on_dinh(goi.map((g) => g.ham));
  return dong;
}

function kiem_trung_id(kich_ban) {
  const thay = new Set();
  for (const kb of kich_ban) {
    if (thay.has(kb.id)) throw new Error(`Trùng id vector: ${kb.id}`);
    thay.add(kb.id);
  }
}

function main() {
  const t = doc_tham_so(process.argv.slice(2));
  if (t.bo !== 'a') {
    throw new Error(`Lát a chỉ sinh bộ A. Bộ "${t.bo}" thuộc lát b2 (dữ liệu giả) hoặc bộ C.`);
  }
  if (process.env.GOLDEN_DIR && resolve(process.env.GOLDEN_DIR).startsWith(GOC_REPO)) {
    throw new Error('GOLDEN_DIR không được nằm trong repo (ràng buộc dữ liệu khách, ADR-005).');
  }

  const nguon = doc_nguon();
  const { ctx } = tao_moi_truong({ nguon });
  const dau = dong_nguon(nguon, ctx);
  const thu_muc = resolve(GOC_REPO, t.ra);
  mkdirSync(thu_muc, { recursive: true });

  let tong = 0;
  let loi = 0;
  for (const nhom of NHOM_BO_A) {
    kiem_trung_id(nhom.kich_ban);
    const dong = [JSON.stringify({ ...dau, nhom: nhom.nhom, so_vector: nhom.kich_ban.length })];
    for (const kb of nhom.kich_ban) {
      const v = chay_kich_ban(kb, nguon);
      if (v.ket_qua && typeof v.ket_qua === 'object' && 'loi' in v.ket_qua) loi += 1;
      dong.push(JSON.stringify(v));
    }
    writeFileSync(resolve(thu_muc, nhom.file), `${dong.join('\n')}\n`, 'utf8');
    tong += nhom.kich_ban.length;
    console.log(`${nhom.file}: ${nhom.kich_ban.length} vector (${nhom.nhom})`);
  }
  console.log(`Tổng ${tong} vector, trong đó ${loi} vector kỳ vọng lỗi (ca từ chối).`);
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}`) main();
else if (process.argv[1]?.endsWith('sinh.mjs')) main();
