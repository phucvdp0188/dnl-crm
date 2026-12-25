/** Loại đề xuất (`CH_LoaiDeXuat`): biểu mẫu và cấp duyệt. Sửa bằng quyền `CAIDAT`. */
import { MA_QUYEN, MA_VAI_TRO } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { nextCode } from '../common/code-sequence.js';
import { daGui, invalid, notFound, text } from '../common/chung.js';
import { chiNhanVien } from '../common/du-lieu.js';
import { versionConflict } from '../common/version.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { loaiDeXuat } from '../db/schema/index.js';

const TRUONG = z.strictObject({
  k: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,39}$/),
  t: z.string().trim().min(1).max(100),
  type: z.enum(['text', 'textarea', 'number', 'money', 'date', 'select', 'kh', 'user']),
  req: z.boolean().optional(),
  opts: z.string().max(2000).optional(),
  ph: z.string().max(100).optional(),
});

/** `dx_resolve_` chỉ hiểu các dạng này. */
const AI = z
  .string()
  .max(1000)
  .refine((v) => {
    if (v === 'QLTT' || v === 'QLTT2') return true;
    const [loai, ma] = [v.slice(0, v.indexOf(':')), v.slice(v.indexOf(':') + 1)];
    if (loai === 'ROLE') return (MA_VAI_TRO as readonly string[]).includes(ma);
    if (loai === 'PERM') return (MA_QUYEN as readonly string[]).includes(ma);
    return loai === 'ND' && ma.split(',').every((id) => z.uuid().safeParse(id).success);
  });

const CHUNG = {
  ten_loai: z.string().trim().min(1).max(100),
  nhom: z.enum(['nhan_su', 'tai_chinh', 'hanh_chinh', 'nghiep_vu', 'khac']),
  icon: text(10),
  mo_ta: text(500),
  truong: z.array(TRUONG).min(1).max(30),
  luong_duyet: z
    .array(z.strictObject({ ten: z.string().trim().max(100), ai: AI }))
    .min(1)
    .max(6),
  che_do: z.enum(['noi_tiep', 'song_song']),
  chi_ho: z.boolean(),
  can_chi: z.boolean(),
  vai_tam_ung: z.enum(['tam_ung', 'hoan_ung']).nullable(),
  kich_hoat: z.boolean(),
  thu_tu: z.number().int().min(0).max(999).nullable(),
};
export const RequestTypeBody = z.strictObject({
  ...CHUNG,
  che_do: CHUNG.che_do.default('noi_tiep'),
  chi_ho: CHUNG.chi_ho.default(false),
  can_chi: CHUNG.can_chi.default(false),
  vai_tam_ung: CHUNG.vai_tam_ung.default(null),
  kich_hoat: CHUNG.kich_hoat.default(true),
  thu_tu: CHUNG.thu_tu.optional(),
});
export const RequestTypePatch = z.strictObject(CHUNG).partial();

export type Loai = typeof loaiDeXuat.$inferSelect;

export const loaiView = (l: Loai) => ({
  id: l.id,
  code: l.code,
  version: l.version,
  ten_loai: l.tenLoai,
  nhom: l.nhom,
  icon: l.icon,
  mo_ta: l.moTa,
  truong: l.truong,
  luong_duyet: l.luongDuyet,
  che_do: l.cheDo,
  chi_ho: l.chiHo,
  can_chi: l.canChi,
  vai_tam_ung: l.vaiTamUng,
  kich_hoat: l.kichHoat,
  thu_tu: l.thuTu,
});

function kiemDinhNghia(l: {
  truong: readonly { k: string; type: string; opts?: string }[];
  chiHo: boolean;
  canChi: boolean;
  vaiTamUng: string | null;
}): void {
  const khoa = l.truong.map((f) => f.k);
  if (new Set(khoa).size !== khoa.length) throw invalid('Mã trường bị trùng.');
  if (l.truong.some((f) => f.type === 'select' && !f.opts?.trim())) {
    throw invalid('Trường lựa chọn phải có danh sách lựa chọn.');
  }
  const co = (k: string, type: string) => l.truong.some((f) => f.k === k && f.type === type);
  if ((l.chiHo || l.canChi || l.vaiTamUng) && !co('SoTien', 'money')) {
    throw invalid('Loại có chi tiền cần trường số tiền mã "SoTien".');
  }
  if (l.chiHo && !co('MaKH', 'kh')) throw invalid('Loại chi hộ cần trường khách hàng mã "MaKH".');
  if (l.vaiTamUng && !l.canChi) throw invalid('Tạm ứng, hoàn ứng phải là loại cần chi tiền.');
}

@Injectable()
export class LoaiDeXuatService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly audit: AuditService,
  ) {}

  async list(actor: UserActor) {
    chiNhanVien(actor);
    const rows = await this.db
      .select()
      .from(loaiDeXuat)
      .where(
        and(
          isNull(loaiDeXuat.deletedAt),
          // Loại đã ngừng chỉ người cài đặt thấy.
          can(actor, 'CAIDAT') ? undefined : eq(loaiDeXuat.kichHoat, true),
        ),
      )
      .orderBy(asc(loaiDeXuat.thuTu), asc(loaiDeXuat.code));
    return { rows: rows.map(loaiView) };
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof RequestTypeBody>,
    ctx: RequestContext,
  ) {
    const gia_tri = {
      tenLoai: input.ten_loai,
      nhom: input.nhom,
      icon: input.icon ?? null,
      moTa: input.mo_ta ?? null,
      truong: input.truong,
      luongDuyet: input.luong_duyet,
      cheDo: input.che_do,
      chiHo: input.chi_ho,
      canChi: input.can_chi,
      vaiTamUng: input.vai_tam_ung,
      kichHoat: input.kich_hoat,
      thuTu: input.thu_tu ?? null,
    };
    kiemDinhNghia(gia_tri);
    const [row] = await tx
      .insert(loaiDeXuat)
      .values({
        ...gia_tri,
        code: await nextCode(tx, 'ops.loai_de_xuat'),
        createdBy: actor.id,
        updatedBy: actor.id,
      })
      .returning();
    await this.audit.record(
      {
        actor,
        action: 'loai_de_xuat.tao',
        entity: 'ops.loai_de_xuat',
        entityId: row!.id,
        after: row,
        ctx,
      },
      tx,
    );
    return loaiView(row!);
  }

  async update(
    actor: UserActor,
    id: string,
    version: number,
    input: z.infer<typeof RequestTypePatch>,
    ctx: RequestContext,
  ) {
    return this.db.transaction(async (tx) => {
      const [cur] = await tx
        .select()
        .from(loaiDeXuat)
        .where(and(eq(loaiDeXuat.id, id), isNull(loaiDeXuat.deletedAt)))
        .for('update');
      if (!cur) throw notFound('Không tìm thấy loại đề xuất.');
      if (cur.version !== version) throw versionConflict();
      const doi = daGui({
        tenLoai: input.ten_loai,
        nhom: input.nhom,
        icon: input.icon,
        moTa: input.mo_ta,
        truong: input.truong,
        luongDuyet: input.luong_duyet,
        cheDo: input.che_do,
        chiHo: input.chi_ho,
        canChi: input.can_chi,
        vaiTamUng: input.vai_tam_ung,
        kichHoat: input.kich_hoat,
        thuTu: input.thu_tu,
      });
      kiemDinhNghia({ ...cur, ...doi });
      const [row] = await tx
        .update(loaiDeXuat)
        .set({ ...doi, version: cur.version + 1, updatedBy: actor.id, updatedAt: new Date() })
        .where(eq(loaiDeXuat.id, id))
        .returning();
      await this.audit.record(
        {
          actor,
          action: 'loai_de_xuat.sua',
          entity: 'ops.loai_de_xuat',
          entityId: id,
          before: cur,
          after: row,
          ctx,
        },
        tx,
      );
      return loaiView(row!);
    });
  }
}
