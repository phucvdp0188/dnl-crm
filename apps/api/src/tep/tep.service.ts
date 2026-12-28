/**
 * Tải và xem file có kiểm quyền (ADR-003, ADR-004). Quyền và phạm vi tính theo bản ghi mà file gắn vào,
 * kiểm lại ở mỗi lần cấp URL; mã khách trong khóa lấy từ bản ghi, không nhận từ client.
 */
import { randomUUID } from 'node:crypto';
import { kiem_tep, LOAI_TEP, tham_chieu_tep, type LoaiTep, type MaQuyen } from '@dnl/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { AuditService, type RequestContext } from '../audit/audit.service.js';
import { can, type UserActor } from '../auth/actor.js';
import { BanGiaoKhService } from '../ban-giao/ban-giao-kh.service.js';
import { BanGiaoNvService } from '../ban-giao/ban-giao-nv.service.js';
import { BaoCaoService } from '../bao-cao/bao-cao.service.js';
import { GoiHddtService } from '../ho-so/goi-hddt.service.js';
import { NoBaoHiemService } from '../ho-so/no.service.js';
import { notFound, tenNguoiDung } from '../common/chung.js';
import { ProblemError } from '../common/problem.js';
import { DB, type Db, type DbOrTx } from '../db/client.js';
import { tepTin } from '../db/schema/index.js';
import { ProjectsService } from '../ops/projects.service.js';
import { TasksService } from '../ops/tasks.service.js';
import { ContractsService } from '../sales/contracts.service.js';
import { DeXuatViewService } from '../de-xuat/de-xuat-view.service.js';
import { ThuChiService } from '../thu-chi/thu-chi.service.js';
import { DocumentChecklistsService } from '../viec-dinh-ky/document-checklists.service.js';
import { HAN_URL_TAI_LEN, HAN_URL_TAI_VE, KhoFile } from './kho-file.js';

export const FileCreateBody = z.strictObject({
  loai: z.enum(LOAI_TEP),
  doi_tuong_id: z.uuid(),
  ten_file: z.string().min(1).max(500),
  kich_thuoc: z.number().int().min(1),
});
export const FileQuery = z.object({ loai: z.enum(LOAI_TEP), doi_tuong_id: z.uuid() });

const QUYEN: Record<LoaiTep, { doc: MaQuyen; ghi: MaQuyen }> = {
  chung_tu: { doc: 'KH_XEM', ghi: 'HS_SUA' },
  bao_cao: { doc: 'KH_XEM', ghi: 'BC_LAP' },
  hop_dong: { doc: 'HD_XEM', ghi: 'HD_SUA' },
  cong_viec: { doc: 'KH_XEM', ghi: 'CV_SUA' },
  // Mọi người mở được dự án đều đính file vào trao đổi (`da_post_`).
  du_an: { doc: 'DA_XEM', ghi: 'DA_XEM' },
  goi_hddt: { doc: 'KH_XEM', ghi: 'TK_SUA' },
  // PDF thông báo C12; mảng Pháp lý không xem (service chặn).
  no_bao_hiem: { doc: 'KH_XEM', ghi: 'HS_SUA' },
  thu_chi: { doc: 'CN_XEM', ghi: 'DT_QL' },
  // Ai xem được đề xuất thì xem và đính chứng từ.
  de_xuat: { doc: 'DX_TAO', ghi: 'DX_TAO' },
  // Biên bản đã ký; phạm vi xét theo biên bản.
  ban_giao_nv: { doc: 'BG_NV', ghi: 'BG_NV' },
  ban_giao_kh: { doc: 'KH_XEM', ghi: 'BG_KH' },
};

const KHONG_CAN_KHACH: readonly LoaiTep[] = ['thu_chi', 'de_xuat', 'ban_giao_nv'];

type Tep = typeof tepTin.$inferSelect;

const khongThay = () => notFound('Không tìm thấy file hoặc bạn không có quyền.');
const sauGiay = (giay: number) => new Date(Date.now() + giay * 1000).toISOString();

@Injectable()
export class TepService {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly kho: KhoFile,
    private readonly audit: AuditService,
    private readonly chungTu: DocumentChecklistsService,
    private readonly baoCao: BaoCaoService,
    private readonly hopDong: ContractsService,
    private readonly congViec: TasksService,
    private readonly duAn: ProjectsService,
    private readonly goiHddt: GoiHddtService,
    private readonly noBaoHiem: NoBaoHiemService,
    private readonly thuChi: ThuChiService,
    private readonly deXuat: DeXuatViewService,
    private readonly banGiaoNv: BanGiaoNvService,
    private readonly banGiaoKh: BanGiaoKhService,
  ) {}

  /** Kiểm mã quyền rồi phạm vi (ngoài phạm vi: 404) qua service sở hữu bản ghi. */
  private async doiTuong(
    tx: DbOrTx,
    actor: UserActor,
    loai: LoaiTep,
    id: string,
    viec: 'doc' | 'ghi',
  ) {
    if (!can(actor, QUYEN[loai][viec])) {
      throw new ProblemError(403, 'forbidden', 'Bạn không có quyền với file này.');
    }
    if (loai === 'chung_tu') return this.chungTu.choTep(tx, actor, id);
    if (loai === 'bao_cao') return this.baoCao.choTep(tx, actor, id);
    if (loai === 'cong_viec') return this.congViec.choTep(tx, actor, id);
    if (loai === 'du_an') return this.duAn.choTep(tx, actor, id);
    if (loai === 'goi_hddt') return this.goiHddt.choTep(tx, actor, id);
    if (loai === 'no_bao_hiem') return this.noBaoHiem.choTep(tx, actor, id);
    if (loai === 'thu_chi') return this.thuChi.choTep(tx, actor, id);
    if (loai === 'de_xuat') return this.deXuat.choTep(tx, actor, id);
    if (loai === 'ban_giao_nv') return this.banGiaoNv.choTep(tx, actor, id);
    if (loai === 'ban_giao_kh') return this.banGiaoKh.choTep(tx, actor, id);
    return this.hopDong.choTep(tx, actor, id);
  }

  private async views(tx: DbOrTx, ds: readonly Tep[]) {
    const ten = await tenNguoiDung(
      tx,
      ds.map((t) => t.createdBy),
    );
    return ds.map((t) => ({
      id: t.id,
      tham_chieu: tham_chieu_tep(t.id),
      loai: t.loai,
      doi_tuong_id: t.doiTuongId,
      ten_file: t.tenGoc,
      content_type: t.contentType,
      kich_thuoc: t.kichThuoc,
      trang_thai: t.trangThai,
      nguoi_tai: t.createdBy,
      ten_nguoi_tai: ten(t.createdBy),
      tai_luc: t.createdAt.toISOString(),
    }));
  }

  private async view(tx: DbOrTx, row: Tep) {
    return (await this.views(tx, [row]))[0]!;
  }

  /** File theo id, đã kiểm quyền và phạm vi của bản ghi đích. */
  private async tim(tx: DbOrTx, actor: UserActor, id: string, viec: 'doc' | 'ghi') {
    const [row] = await tx.select().from(tepTin).where(eq(tepTin.id, id));
    if (!row) throw khongThay();
    const dich = await this.doiTuong(tx, actor, row.loai, row.doiTuongId, viec);
    if (dich.khach_hang_id !== row.khachHangId) throw khongThay();
    return { row, dich };
  }

  /** Chỉ người đã khai báo file mới tải nội dung lên và xác nhận. */
  private async timDeGhi(tx: DbOrTx, actor: UserActor, id: string): Promise<Tep> {
    const { row, dich } = await this.tim(tx, actor, id, 'ghi');
    if (row.createdBy !== actor.id) throw khongThay();
    if (dich.khong_tai) throw new ProblemError(409, 'khong_tai_duoc', dich.khong_tai);
    return row;
  }

  async create(
    tx: DbOrTx,
    actor: UserActor,
    input: z.infer<typeof FileCreateBody>,
    ctx: RequestContext,
  ) {
    this.kho.yeuCau();
    const dich = await this.doiTuong(tx, actor, input.loai, input.doi_tuong_id, 'ghi');
    if (dich.khong_tai) throw new ProblemError(409, 'khong_tai_duoc', dich.khong_tai);
    // Phiếu thu chi, đề xuất, bàn giao nhân viên không gắn khách: quyền xét theo phiếu.
    if (!dich.khach_hang_id && !KHONG_CAN_KHACH.includes(input.loai)) {
      throw new ProblemError(409, 'khong_tai_duoc', 'Bản ghi chưa gắn khách hàng.');
    }
    const tep = kiem_tep(input);
    const [row] = await tx
      .insert(tepTin)
      .values({
        khachHangId: dich.khach_hang_id,
        loai: input.loai,
        doiTuongId: input.doi_tuong_id,
        khoa: `${dich.khach_hang_id ? `khach_hang/${dich.khach_hang_id}` : 'noi_bo'}/${input.loai}/${randomUUID()}.${tep.duoi}`,
        tenGoc: tep.ten_file,
        contentType: tep.content_type,
        kichThuoc: input.kich_thuoc,
        createdBy: actor.id,
      })
      .returning();
    await this.audit.record(
      { actor, action: 'file.tao', entity: 'sys.file', entityId: row!.id, after: row, ctx },
      tx,
    );
    return this.view(tx, row!);
  }

  /**
   * URL `PUT` cho file vừa khai báo. Ký lúc trả response (kể cả khi gửi lại cùng Idempotency-Key) nên
   * quyền luôn được kiểm lại và URL không nằm trong DB.
   */
  async taiLen(actor: UserActor, id: string) {
    const row = await this.timDeGhi(this.db, actor, id);
    const { content_disposition } = kiem_tep({ ten_file: row.tenGoc, kich_thuoc: row.kichThuoc });
    const headers = {
      'content-type': row.contentType,
      'content-disposition': content_disposition,
      'if-none-match': '*',
    };
    return {
      method: 'PUT' as const,
      // `content-length` trình duyệt tự đặt theo nội dung; đã ký nên sai cỡ là bị từ chối.
      url: await this.kho.urlTaiLen(row.khoa, {
        ...headers,
        'content-length': String(row.kichThuoc),
      }),
      headers,
      het_han: sauGiay(HAN_URL_TAI_LEN),
    };
  }

  async complete(tx: DbOrTx, actor: UserActor, id: string, ctx: RequestContext) {
    const cur = await this.timDeGhi(tx, actor, id);
    if (cur.trangThai === 'san_sang') return this.view(tx, cur);
    const object = await this.kho.thongTin(cur.khoa);
    if (!object) {
      throw new ProblemError(409, 'tep_chua_tai', 'Chưa nhận được nội dung file, hãy tải lại.');
    }
    if (object.kich_thuoc !== cur.kichThuoc || object.content_type !== cur.contentType) {
      throw new ProblemError(409, 'tep_khong_khop', 'File tải lên không khớp thông tin đã khai.');
    }
    const [row] = await tx
      .update(tepTin)
      .set({ trangThai: 'san_sang', hoanTatLuc: new Date() })
      .where(and(eq(tepTin.id, id), eq(tepTin.trangThai, 'cho_tai')))
      .returning();
    // Một lệnh khác vừa hoàn tất file này: trả bản hiện tại, không ghi nhật ký lần hai.
    if (!row) return this.view(tx, (await this.tim(tx, actor, id, 'ghi')).row);
    await this.audit.record(
      {
        actor,
        action: 'file.hoan_tat',
        entity: 'sys.file',
        entityId: id,
        before: cur,
        after: row,
        ctx,
      },
      tx,
    );
    return this.view(tx, row);
  }

  /** Mọi phiên bản đã tải xong của một bản ghi, mới nhất trước. */
  async list(actor: UserActor, query: z.infer<typeof FileQuery>) {
    const dich = await this.doiTuong(this.db, actor, query.loai, query.doi_tuong_id, 'doc');
    const ds =
      dich.khach_hang_id || KHONG_CAN_KHACH.includes(query.loai)
        ? await this.db
            .select()
            .from(tepTin)
            .where(
              and(
                eq(tepTin.loai, query.loai),
                eq(tepTin.doiTuongId, query.doi_tuong_id),
                dich.khach_hang_id
                  ? eq(tepTin.khachHangId, dich.khach_hang_id)
                  : isNull(tepTin.khachHangId),
                eq(tepTin.trangThai, 'san_sang'),
              ),
            )
            .orderBy(desc(tepTin.createdAt), desc(tepTin.id))
        : [];
    return { rows: await this.views(this.db, ds) };
  }

  /** URL tải về ngắn hạn; mỗi lần cấp ghi nhật ký (ADR-004 mục 7). */
  async taiVe(actor: UserActor, id: string, ctx: RequestContext) {
    this.kho.yeuCau();
    const { row } = await this.tim(this.db, actor, id, 'doc');
    if (row.trangThai !== 'san_sang') throw khongThay();
    const url = await this.kho.urlTaiVe(row.khoa);
    await this.audit.record({
      actor,
      action: 'file.tai_xuong',
      entity: 'sys.file',
      entityId: id,
      ctx,
    });
    return { url, ten_file: row.tenGoc, het_han: sauGiay(HAN_URL_TAI_VE) };
  }
}
