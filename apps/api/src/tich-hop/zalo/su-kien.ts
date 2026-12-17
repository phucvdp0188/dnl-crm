/**
 * Sự kiện Zalo vào: ghi (webhook, đối soát) và xử lý (Z62, Z72–Z74, Z46). Webhook chỉ ghi, không xử lý nghiệp vụ
 * (Zalo đòi 200 trong 2 giây); `xuLyChoXuLy` chạy nền. Mọi nhánh đều idempotent: `ma_ngoai` duy nhất ở
 * `zalo_su_kien`, `z:<msg_id>@<khách>` duy nhất ở `trao_doi`.
 */
import { doc_ma_lien_ket, duoc_thu_ma, khi_khach_nhan_lai } from '@dnl/domain';
import { and, asc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { nextCode } from '../../common/code-sequence.js';
import { caiDatChu } from '../../common/du-lieu.js';
import { guiThongBao } from '../../common/thong-bao.js';
import type { DbOrTx } from '../../db/client.js';
import { khachHang, khLienHe, lienHe, traoDoi, zaloSuKien } from '../../db/schema/index.js';
import { khoaSinhMa, timTheoMa } from './ma-lien-ket.js';
import { LoiZalo } from './zalo-client.js';
import type { ZaloCtx } from './zalo-ctx.js';
import { nhanTheoType } from './webhook.js';
import { xepTinZalo } from './xep-tin-zalo.js';

export interface SuKienMoi {
  maNgoai: string;
  nguon: 'webhook' | 'doi_soat';
  uid: string;
  tenZalo?: string | null;
  loai: string;
  noiDung: string;
  lucGui: Date;
}

/** Hai nguồn (webhook, listrecentchat) có thể dùng id khác nhau cho cùng một tin. */
const LECH_TRUNG_MS = 2 * 60_000;

/** Trả `true` nếu ghi mới; `false` nếu trùng. */
export async function ghiSuKien(tx: DbOrTx, ev: SuKienMoi): Promise<boolean> {
  if (ev.nguon === 'doi_soat') {
    const [trung] = await tx
      .select({ id: zaloSuKien.id })
      .from(zaloSuKien)
      .where(
        and(
          eq(zaloSuKien.uid, ev.uid),
          eq(zaloSuKien.noiDung, ev.noiDung),
          gte(zaloSuKien.lucGui, new Date(ev.lucGui.getTime() - LECH_TRUNG_MS)),
          lte(zaloSuKien.lucGui, new Date(ev.lucGui.getTime() + LECH_TRUNG_MS)),
        ),
      )
      .limit(1);
    if (trung) return false;
  }
  const r = await tx
    .insert(zaloSuKien)
    .values({
      code: await nextCode(tx, 'crm.zalo_su_kien'),
      maNgoai: ev.maNgoai,
      nguon: ev.nguon,
      uid: ev.uid,
      tenZalo: ev.tenZalo?.slice(0, 200) ?? null,
      loai: ev.loai,
      noiDung: ev.noiDung,
      lucGui: ev.lucGui,
    })
    .onConflictDoNothing({ target: zaloSuKien.maNgoai })
    .returning({ id: zaloSuKien.id });
  return r.length > 0;
}

export interface KhachCuaUid {
  khachId: string;
  khachCode: string;
  tenDn: string | null;
  nvPhuTrach: string | null;
  truongNhom: string | null;
  lienHeId: string | null;
}

/** Các khách của một uid: qua người liên hệ đã liên kết, và liên kết kiểu cũ (Q18) trên chính khách. */
export async function khachCuaUid(tx: DbOrTx, uid: string): Promise<KhachCuaUid[]> {
  const cot = {
    khachId: khachHang.id,
    khachCode: khachHang.code,
    tenDn: khachHang.tenDn,
    nvPhuTrach: khachHang.nvPhuTrach,
    truongNhom: khachHang.truongNhom,
  };
  const lhs = await tx
    .select({ id: lienHe.id })
    .from(lienHe)
    .where(and(eq(lienHe.zaloUid, uid), isNull(lienHe.deletedAt)));
  const ids = lhs.map((l) => l.id);
  const kq = new Map<string, KhachCuaUid>();
  if (ids.length) {
    const qua = await tx
      .select({ ...cot, lienHeId: khLienHe.lienHeId })
      .from(khLienHe)
      .innerJoin(khachHang, eq(khachHang.id, khLienHe.khachHangId))
      .where(
        and(
          inArray(khLienHe.lienHeId, ids),
          isNull(khLienHe.deletedAt),
          isNull(khachHang.deletedAt),
        ),
      );
    for (const r of qua) kq.set(r.khachId, r);
    const chinh = await tx
      .select({ ...cot, lienHeId: khachHang.lienHeId })
      .from(khachHang)
      .where(and(inArray(khachHang.lienHeId, ids), isNull(khachHang.deletedAt)));
    for (const r of chinh) if (!kq.has(r.khachId)) kq.set(r.khachId, r);
  }
  const cu = await tx
    .select({ ...cot, lienHeId: sql<string | null>`null` })
    .from(khachHang)
    .where(and(eq(khachHang.zaloUid, uid), isNull(khachHang.deletedAt)));
  for (const r of cu) if (!kq.has(r.khachId)) kq.set(r.khachId, r);
  return [...kq.values()];
}

const KHOA_SAI = (uid: string) => `zalo:ma_sai:${uid}`;

async function soLanSai(ctx: ZaloCtx, uid: string): Promise<number> {
  if (!ctx.redis) throw new Error('khong_co_redis');
  return Number((await ctx.redis.get(KHOA_SAI(uid))) ?? 0);
}

async function tangSai(ctx: ZaloCtx, uid: string): Promise<void> {
  const n = await ctx.redis!.incr(KHOA_SAI(uid));
  if (n === 1) await ctx.redis!.expire(KHOA_SAI(uid), 86_400);
}

type KetQuaXuLy = { trang_thai: 'da_xu_ly' | 'chua_lien_ket' | 'bo_qua'; ma: string };

/** Người liên hệ còn dùng được để liên kết: chưa xóa và đang gắn với ít nhất một khách. */
async function ungVien(tx: DbOrTx) {
  return tx
    .select({ id: lienHe.id, code: lienHe.code, zaloMaMoi: lienHe.zaloMaMoi })
    .from(lienHe)
    .where(
      and(
        isNull(lienHe.deletedAt),
        or(
          sql`exists (select 1 from crm.kh_lien_he r join crm.khach_hang k on k.id = r.khach_hang_id
            where r.lien_he_id = crm.lien_he.id and r.deleted_at is null and k.deleted_at is null)`,
          sql`exists (select 1 from crm.khach_hang k where k.lien_he_id = crm.lien_he.id and k.deleted_at is null)`,
        ),
      ),
    );
}

export async function ghiTraoDoiVaoKhach(
  tx: DbOrTx,
  ev: { id: string; maNgoai: string; noiDung: string | null; lucGui: Date; uid: string },
  ds: readonly KhachCuaUid[],
  hom: Date,
): Promise<void> {
  for (const k of ds) {
    await tx
      .insert(traoDoi)
      .values({
        code: await nextCode(tx, 'crm.trao_doi'),
        khachHangId: k.khachId,
        benGui: 'khach',
        kenh: 'zalo',
        noiDung: ev.noiDung,
        maNgoai: `${ev.maNgoai}@${k.khachCode}`,
        luc: ev.lucGui,
      })
      .onConflictDoNothing({ target: traoDoi.maNgoai });
    // Z46: báo người phụ trách, gộp theo khách trong 10 phút.
    const o = Math.floor(ev.lucGui.getTime() / 600_000);
    await guiThongBao(tx, {
      den: [k.nvPhuTrach, k.truongNhom],
      nguoiGui: null,
      loai: 'td',
      tieuDe: `Khách nhắn Zalo: ${k.tenDn ?? k.khachCode}`,
      // Không chép nội dung tin: thông báo không bị xóa sau 90 ngày (Q20) và có thể đi qua push (dịch vụ ngoài).
      link: `customers/${k.khachId}`,
      khoaTrung: `zalo:${k.khachId}:${o}`,
    });
  }
  // Z22, Z53: khách nhắn vào OA mới dời mốc tương tác (chỉ dời tới) và đếm lại tin chưa phản hồi.
  const { khong_ph, uu_tien_email } = khi_khach_nhan_lai();
  await tx
    .update(lienHe)
    .set({
      zaloTuongTacCuoi: sql`greatest(coalesce(${lienHe.zaloTuongTacCuoi}, ${ev.lucGui}), ${ev.lucGui})`,
      zaloKhongPh: khong_ph,
      zaloUuTienEmail: uu_tien_email,
    })
    .where(and(eq(lienHe.zaloUid, ev.uid), isNull(lienHe.deletedAt)));
  await tx
    .update(khachHang)
    .set({
      zaloTuongTacCuoi: sql`greatest(coalesce(${khachHang.zaloTuongTacCuoi}, ${ev.lucGui}), ${ev.lucGui})`,
    })
    .where(and(eq(khachHang.zaloUid, ev.uid), isNull(khachHang.deletedAt)));
  void hom;
}

/**
 * Mã đúng nhưng người liên hệ đang giữ Zalo khác: báo người phụ trách kiểm tra. Không trả lời uid lạ (người đoán
 * mã không biết thêm gì), thông báo không chứa uid hay nội dung.
 */
async function baoCanGo(tx: DbOrTx, lienHeId: string, hom: Date): Promise<void> {
  const ds = await tx
    .select({
      id: khachHang.id,
      code: khachHang.code,
      ten: khachHang.tenDn,
      nv: khachHang.nvPhuTrach,
      tn: khachHang.truongNhom,
    })
    .from(khachHang)
    .where(
      and(
        isNull(khachHang.deletedAt),
        or(
          eq(khachHang.lienHeId, lienHeId),
          sql`exists (select 1 from crm.kh_lien_he r where r.khach_hang_id = crm.khach_hang.id
            and r.lien_he_id = ${lienHeId} and r.deleted_at is null)`,
        ),
      ),
    );
  for (const k of ds) {
    await guiThongBao(tx, {
      den: [k.nv, k.tn],
      nguoiGui: null,
      loai: 'td',
      // Không `noiDung`: thông báo Zalo chỉ có tiêu đề (Q20).
      tieuDe: `Zalo khác nhắn mã của ${k.ten ?? k.code}: gỡ liên kết cũ nếu khách đổi Zalo`,
      link: `customers/${k.id}`,
      khoaTrung: `zalo-ghi-de:${k.id}:${lienHeId}:${hom.toISOString().slice(0, 10)}`,
    });
  }
}

async function xuLyMot(
  ctx: ZaloCtx,
  tx: DbOrTx,
  ev: typeof zaloSuKien.$inferSelect,
  hom: Date,
): Promise<KetQuaXuLy> {
  const noiDung = ev.noiDung ?? '';
  // Mã liên kết (Z60–Z62). Chỉ người liên hệ (`LH`) tạo liên kết mới; `DT`, `GT` chưa có bảng (ngoài lát này),
  // `KH` là mã cũ theo doanh nghiệp (Q18): nhận diện nhưng không tạo.
  const ma =
    ev.loai === 'user_send_text'
      ? doc_ma_lien_ket(noiDung, await caiDatChu(tx, 'TenVietTat'))
      : null;
  let ketMa = 'tin_thuong';
  if (ma?.loai === 'LH') {
    let lienKet: 'khong' | 'chan' | 'loi_redis' | 'khop' = 'khong';
    let lh: { id: string } | null = null;
    try {
      if (!duoc_thu_ma(await soLanSai(ctx, ev.uid))) {
        lienKet = 'chan';
      } else {
        const km = await khoaSinhMa(tx, ctx.khoa);
        lh = timTheoMa(km, ma.ma, await ungVien(tx));
        if (lh) lienKet = 'khop';
        else await tangSai(ctx, ev.uid);
      }
    } catch {
      // Redis hoặc khóa lỗi: không liên kết (fail-closed), tin vẫn được xử lý như tin thường.
      lienKet = 'loi_redis';
    }
    if (lienKet === 'chan') return { trang_thai: 'bo_qua', ma: 'bi_chan_do_ma' };
    let daCoZaloKhac = false;
    if (lienKet === 'khop' && lh) {
      // S43: không ghi đè liên kết cũ (đổi Z62). Điều kiện nằm trong câu UPDATE để hai tiến trình không đè nhau.
      const gan = await tx
        .update(lienHe)
        .set({
          zaloUid: ev.uid,
          zaloTen: ev.tenZalo,
          zaloTuongTacCuoi: ev.lucGui,
          zaloKhongPh: 0,
          zaloUuTienEmail: false,
        })
        .where(and(eq(lienHe.id, lh.id), or(isNull(lienHe.zaloUid), eq(lienHe.zaloUid, ev.uid))))
        .returning({ id: lienHe.id });
      daCoZaloKhac = !gan.length;
    }
    if (daCoZaloKhac && lh) {
      await baoCanGo(tx, lh.id, hom);
      ketMa = 'da_lien_ket_khac';
    } else if (lienKet === 'khop' && lh) {
      // Z62: gỡ uid khỏi người liên hệ khác (cùng loại).
      await tx
        .update(lienHe)
        .set({ zaloUid: null, zaloTen: null, zaloTuongTacCuoi: null })
        .where(and(eq(lienHe.zaloUid, ev.uid), ne(lienHe.id, lh.id)));
      await tx.update(zaloSuKien).set({ lienHeId: lh.id }).where(eq(zaloSuKien.id, ev.id));
      const tienTo = await caiDatChu(tx, 'TenVietTat', 'chúng tôi');
      // Không nêu tên người hay doanh nghiệp: người đoán trúng mã không được biết thêm gì.
      await xepTinZalo(tx, {
        loai: 'xac_nhan_lien_ket',
        den: ev.uid,
        noiDung: {
          text: `Đã liên kết Zalo này. Từ nay ${tienTo} sẽ gửi thông báo qua Zalo này. Quý khách cứ nhắn tin trực tiếp tại đây.`,
        },
        khoaTrung: `lien-ket:${ev.id}`,
        lienHeId: lh.id,
        hetHanLuc: new Date(hom.getTime() + 86_400_000),
      });
      return { trang_thai: 'da_xu_ly', ma: 'lien_ket' };
    }
    if (!daCoZaloKhac) ketMa = lienKet === 'loi_redis' ? 'redis_loi' : 'ma_sai';
  }
  const ds = await khachCuaUid(tx, ev.uid);
  if (!ds.length) return { trang_thai: 'chua_lien_ket', ma: ketMa };
  await ghiTraoDoiVaoKhach(tx, ev, ds, hom);
  return { trang_thai: 'da_xu_ly', ma: ketMa };
}

/** Xử lý một lô sự kiện `cho_xu_ly`, từ cũ đến mới (Z72). Mỗi sự kiện một transaction nhỏ. */
export async function xuLyChoXuLy(
  ctx: ZaloCtx,
  toiDa = 50,
  bayGio: () => Date = () => new Date(),
): Promise<Record<string, number>> {
  const dem: Record<string, number> = {};
  for (let i = 0; i < toiDa; i++) {
    const hom = bayGio();
    const ma = await ctx.db.transaction(async (tx) => {
      const [ev] = await tx
        .select()
        .from(zaloSuKien)
        .where(eq(zaloSuKien.trangThai, 'cho_xu_ly'))
        .orderBy(asc(zaloSuKien.lucGui), asc(zaloSuKien.code))
        .limit(1)
        .for('update', { skipLocked: true });
      if (!ev) return null;
      let kq: KetQuaXuLy;
      try {
        // Savepoint: lỗi một sự kiện không làm mất các sự kiện khác, cũng không kẹt vòng.
        kq = await tx.transaction((sp) => xuLyMot(ctx, sp, ev, hom));
      } catch {
        kq = { trang_thai: 'bo_qua', ma: 'loi_xu_ly' };
        await tx
          .update(zaloSuKien)
          .set({ trangThai: 'bo_qua', ketQuaMa: kq.ma })
          .where(eq(zaloSuKien.id, ev.id));
        return kq.trang_thai + ':' + kq.ma;
      }
      await tx
        .update(zaloSuKien)
        .set({ trangThai: kq.trang_thai, ketQuaMa: kq.ma })
        .where(eq(zaloSuKien.id, ev.id));
      return `${kq.trang_thai}:${kq.ma}`;
    });
    if (!ma) break;
    dem[ma] = (dem[ma] ?? 0) + 1;
  }
  return dem;
}

/**
 * Đối soát 30 phút (R7): lấy tin gần đây từ Zalo, thêm sự kiện còn thiếu. Dừng khi gặp trang có tin đã có.
 * Chỉ tin khách gửi (`src = 1`). Gọi Zalo **ngoài** transaction, ghi mỗi trang bằng một transaction ngắn: `nextCode`
 * khóa dòng bộ đếm đến khi commit, nên giữ transaction qua lời gọi mạng sẽ làm webhook phải chờ. Khóa advisory xếp
 * hàng phần ghi của hai lần chạy đôi, để bước chống trùng theo nội dung thấy được dòng của nhau.
 */
export async function doiSoat(ctx: ZaloCtx, toiDaTrang = 10): Promise<{ moi: number }> {
  const oaId = await ctx.tokens.oaId();
  let moi = 0;
  for (let trang = 0; trang < toiDaTrang; trang++) {
    const ds = await ctx.tokens.goi((a) => ctx.client.danhSachChatGanDay(a, trang * 10, 10));
    const tin = [...ds]
      .reverse()
      .filter((m) => m.src === 1 && m.fromId && !(oaId && m.fromId === oaId) && m.messageId);
    const ghiTrang = await ctx.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('zalo.doi_soat'))`);
      let them = 0;
      for (const m of tin) {
        const ghi = await ghiSuKien(tx, {
          maNgoai: `z:${m.messageId}`,
          nguon: 'doi_soat',
          uid: m.fromId,
          tenZalo: m.fromTen,
          loai: m.type === 'text' ? 'user_send_text' : `user_send_${m.type.toLowerCase()}`,
          noiDung: nhanTheoType(m.type, m.message, m.url),
          lucGui: new Date(m.time),
        });
        if (ghi) them++;
      }
      return them;
    });
    moi += ghiTrang;
    if (ds.length < 10 || ghiTrang < tin.length) break;
  }
  return { moi };
}

/** Mã lỗi ngắn của lần đối soát hỏng, để log; không kèm thông điệp. */
export function maLoi(e: unknown): string {
  return e instanceof LoiZalo ? e.ma : e instanceof Error ? e.name : 'Error';
}
