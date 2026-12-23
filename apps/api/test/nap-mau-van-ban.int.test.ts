/** Lệnh `nap-mau-van-ban` (S76) trên database giả riêng. */
import { chon_mau, ENUM_NGHIEP_VU, ma_goc_theo_mau_vb, nhan_enum } from '@dnl/domain';
import { eq, sql } from 'drizzle-orm';
import { cpSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { auditLog, mauVanBan } from '../src/db/schema/index.js';
import {
  BO_MAU,
  bao_cao_nap,
  doc_tham_so_nap,
  napMauVanBan,
  type TuyChonNap,
} from '../src/sales/nap-mau-van-ban.js';
import { createTestDatabase, type TestDatabase } from './support/test-db.js';

const THU_MUC = fileURLToPath(new URL('../../../docs/mau-van-ban/', import.meta.url));

let tdb: TestDatabase;
const tam: string[] = [];

beforeAll(async () => {
  tdb = await createTestDatabase({ seed: false });
});
afterAll(async () => {
  for (const d of tam) rmSync(d, { recursive: true, force: true });
  await tdb.drop();
});
beforeEach(async () => {
  await tdb.db.execute(sql`truncate sales.mau_van_ban, mig.load_ledger, sys.code_sequence cascade`);
});

const nap = (tuy_chon: TuyChonNap = {}, thu_muc = THU_MUC) =>
  napMauVanBan(tdb.db, thu_muc, tuy_chon);
const daNapDuLieuCu = () =>
  tdb.db.execute(sql`insert into mig.load_ledger (bang, code) values ('crm.khach_hang', 'KH0001')`);
const tatCa = () => tdb.db.select().from(mauVanBan).orderBy(mauVanBan.code);
const theoMaGoc = async (ma: string) => (await tatCa()).find((m) => m.maGoc === ma)!;
const viec = (r: Awaited<ReturnType<typeof nap>>, ma: string) =>
  r.mau.find((m) => m.ma_goc === ma)!;

/** Như `load`: đặt bộ đếm sau các mã đã chèn tay. */
const datBoDem = () =>
  tdb.db.execute(
    sql`insert into sys.code_sequence (bang, tien_to, do_dem, gia_tri_ke) values ('sales.mau_van_ban', 'MVB', 3, 3)`,
  );

async function themMau(v: Partial<typeof mauVanBan.$inferInsert> & { code: string }) {
  await tdb.db
    .insert(mauVanBan)
    .values({ tenMau: 'Mẫu cũ', loaiVb: 'hop_dong', noiDung: '# CŨ', ...v });
}

function banSao() {
  const d = mkdtempSync(join(tmpdir(), 'mau-'));
  tam.push(d);
  cpSync(THU_MUC, d, { recursive: true });
  return d;
}

describe('bảng mẫu', () => {
  it('trùng bảng trong README', () => {
    const readme = readFileSync(join(THU_MUC, 'README.md'), 'utf8');
    const dong = readme
      .split('\n')
      .filter((l) => /^\| `[\w-]+\.txt`/.test(l))
      .map((l) =>
        l
          .split('|')
          .slice(1, -1)
          .map((c) => c.trim()),
      );
    expect(dong).toEqual(
      expect.arrayContaining(
        BO_MAU.map((m) => [
          `\`${m.tep}.txt\``,
          m.ten_mau,
          nhan_enum('LOAI_VB', m.loai_vb),
          m.ap_dung ?? '',
          m.mac_dinh ? 'Có' : 'Không',
        ]),
      ),
    );
    expect(dong).toHaveLength(BO_MAU.length);
    for (const m of BO_MAU) expect(ENUM_NGHIEP_VU.LOAI_VB.ma).toContain(m.loai_vb);
  });

  it('từ chối cờ lạ để gõ sai không thành ghi thật', () => {
    expect(() => doc_tham_so_nap(['/mau', '--xem-truoc '])).toThrow('Không có cờ');
    expect(() => doc_tham_so_nap([])).toThrow('Cú pháp');
    expect(doc_tham_so_nap(['--ghi-de', '/mau'])).toEqual({ ghi_de: true, thu_muc: '/mau' });
  });
});

describe('nạp', () => {
  it('chưa nạp dữ liệu cũ: từ chối ghi, xem trước vẫn được và cảnh báo', async () => {
    await expect(nap()).rejects.toThrow('chưa nạp dữ liệu cũ');
    const r = await nap({ xem_truoc: true });
    expect(r.mau.map((m) => m.viec)).toEqual(BO_MAU.map(() => 'them'));
    expect(bao_cao_nap(r)).toContain('CẢNH BÁO');
    expect(await tatCa()).toEqual([]);
    const seq = await tdb.db.execute(sql`select 1 from sys.code_sequence`);
    expect(seq.rows).toEqual([]);

    await nap({ chua_nap_du_lieu_cu: true });
    expect(await tatCa()).toHaveLength(10);
  });

  it('nạp mười mẫu, chạy lại không đổi gì, nhật ký không có nội dung', async () => {
    await daNapDuLieuCu();
    // Nhật ký chỉ ghi thêm, không xóa được giữa các test.
    const truoc = (await tdb.db.select().from(auditLog)).length;
    const nhatKy = async () => (await tdb.db.select().from(auditLog)).slice(truoc);
    await nap();
    const lan1 = await tatCa();
    expect(lan1.map((m) => [m.code, m.maGoc, m.loaiVb, m.apDung, m.macDinh])).toEqual(
      BO_MAU.map((m, i) => [
        `MVB${String(i + 1).padStart(3, '0')}`,
        m.ma_goc,
        m.loai_vb,
        m.ap_dung,
        m.mac_dinh,
      ]),
    );

    const log = await nhatKy();
    expect(log).toHaveLength(10);
    expect(log[0]!.actorName).toBe('system:cli-nap-mau-van-ban');
    expect(JSON.stringify(log)).not.toContain('[QUOC_HIEU]');

    for (const ghi_de of [false, true]) {
      const r = await nap({ ghi_de });
      expect(r.mau.map((m) => m.viec)).toEqual(BO_MAU.map(() => 'khong_doi'));
    }
    expect(await tatCa()).toEqual(lan1);
    expect(await nhatKy()).toHaveLength(10);
  });

  it('kiểu mẫu chọn trên hồ sơ lấy đúng mẫu vừa nạp', async () => {
    await daNapDuLieuCu();
    await nap();
    const ds = (await tatCa()).map((m) => ({
      id: m.id,
      code: m.code,
      loai_vb: m.loaiVb,
      ap_dung: m.apDung,
      mac_dinh: m.macDinh,
      kich_hoat: m.kichHoat,
      ma_goc: m.maGoc,
    }));
    const chon = (loai_vb: string, mau_vb: string | null, nhom_dv: string[] = []) =>
      chon_mau(ds, { loai_vb, nhom_dv, ma_goc: ma_goc_theo_mau_vb(loai_vb, mau_vb) })?.ma_goc;
    expect(chon('bao_gia', 'thu_de_xuat_dich_vu')).toBe('BG_TV');
    expect(chon('bao_gia', null)).toBe('BG');
    expect(chon('hop_dong', 'hop_dong_chuan', ['ke_toan'])).toBe('HD');
    expect(chon('hop_dong', null, ['ke_toan'])).toBe('HD_KT');
    expect(chon('hop_dong', null, ['phap_ly'])).toBe('HD');
  });

  it('giữ mẫu người dùng đã sửa; chỉ --ghi-de mới thay', async () => {
    await daNapDuLieuCu();
    await themMau({ code: 'MVB001', maGoc: 'HD', macDinh: true, kichHoat: false });
    // Mẫu khác đang giữ mặc định của Phụ lục: không bị giành.
    await themMau({ code: 'MVB002', loaiVb: 'phu_luc_hop_dong', macDinh: true });
    await datBoDem();

    const r = await nap();
    expect(viec(r, 'HD')).toMatchObject({ viec: 'giu_nguyen', code: 'MVB001' });
    expect((await theoMaGoc('HD')).noiDung).toBe('# CŨ');
    expect((await theoMaGoc('PL')).macDinh).toBe(false);
    expect(viec(r, 'PL').ghi_chu.join()).toContain('MVB002');

    const r2 = await nap({ ghi_de: true });
    expect(viec(r2, 'HD')).toMatchObject({ viec: 'sua', code: 'MVB001' });
    const hd = await theoMaGoc('HD');
    expect(hd).toMatchObject({ tenMau: 'Hợp đồng dịch vụ', kichHoat: false, version: 2 });
    expect(hd.noiDung).toContain('[QUOC_HIEU]');
    expect((await theoMaGoc('PL')).macDinh).toBe(true);
    const [cu] = await tdb.db.select().from(mauVanBan).where(eq(mauVanBan.code, 'MVB002'));
    expect(cu!.macDinh).toBe(false);
  });

  it('nhận mẫu dán tay theo tên; không tạo lại mẫu đã xóa', async () => {
    await daNapDuLieuCu();
    await themMau({ code: 'MVB001', tenMau: 'Báo giá dịch vụ', loaiVb: 'bao_gia' });
    await themMau({ code: 'MVB002', maGoc: 'XN', deletedAt: new Date() });
    await datBoDem();

    const r = await nap();
    expect(viec(r, 'BG')).toMatchObject({ viec: 'giu_nguyen', code: 'MVB001' });
    expect(viec(r, 'XN')).toMatchObject({ viec: 'giu_nguyen', code: null });
    expect(await tatCa()).toHaveLength(10); // 2 có sẵn + 8 mới

    await nap({ ghi_de: true });
    expect(await theoMaGoc('BG')).toMatchObject({ code: 'MVB001' });
    expect((await tatCa()).filter((m) => !m.deletedAt)).toHaveLength(10);
  });

  it('thiếu file hoặc mẫu lỗi thì không ghi gì', async () => {
    await daNapDuLieuCu();
    const thieu = banSao();
    unlinkSync(join(thieu, 'uq.txt'));
    await expect(nap({}, thieu)).rejects.toThrow('uq.txt');
    const hong = banSao();
    writeFileSync(join(hong, 'tl.txt'), '[KHOI_LA]\n');
    await expect(nap({}, hong)).rejects.toThrow('tl.txt');
    expect(await tatCa()).toEqual([]);
  });

  it('file CRLF và BOM coi như giống hệt', async () => {
    await daNapDuLieuCu();
    await nap();
    const d = banSao();
    const bg = join(d, 'bg.txt');
    writeFileSync(bg, '\uFEFF' + readFileSync(bg, 'utf8').replace(/\r?\n/g, '\r\n'));
    expect(viec(await nap({ ghi_de: true }, d), 'BG').viec).toBe('khong_doi');
  });
});
