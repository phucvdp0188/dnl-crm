/**
 * Vòng nền Zalo trong tiến trình API: xử lý sự kiện (5 giây), gửi tin `zalo_tu_van` (15 giây), đối soát (30 phút),
 * báo khách sắp mất Zalo (10 phút, chỉ gửi trong khung 09:00–12:00), xếp tin chiến dịch ZNS (10 phút, tắt
 * mặc định).
 * Test không chạy vòng nền; gọi thẳng `xuLyChoXuLy`, `doiSoat`, `guiTinZaloCho`, `baoSapMat`. Log chỉ có số đếm và mã ngắn.
 */
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ENV, type Env } from '../../config/env.js';
import { baoLoi } from '../../observability/sentry.js';
import { baoSapMat } from './sap-mat.js';
import { guiTinZaloCho } from './tin-zalo.js';
import { doiSoat, maLoi, xuLyChoXuLy } from './su-kien.js';
import { xepTinChienDich } from '../zns/vong-chien-dich.js';
import { ZALO_CTX, type ZaloCtx } from './zalo-ctx.js';

const SU_KIEN_MS = 5_000;
const GUI_MS = 15_000;
const DOI_SOAT_MS = 30 * 60_000;
const SAP_MAT_MS = 10 * 60_000;
const CHIEN_DICH_MS = 10 * 60_000;

@Injectable()
export class ZaloWorker implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Zalo');
  private readonly timers: NodeJS.Timeout[] = [];
  private readonly dang = new Set<string>();

  constructor(
    @Inject(ZALO_CTX) private readonly ctx: ZaloCtx | null,
    @Inject(ENV) private readonly env: Env,
  ) {}

  onModuleInit(): void {
    if (!this.ctx || this.env.NODE_ENV === 'test') return;
    const bat = (ten: string, ms: number, f: (c: ZaloCtx) => Promise<string | null>) => {
      const t = setInterval(() => void this.chay(ten, f), ms);
      t.unref();
      this.timers.push(t);
    };
    bat('su_kien', SU_KIEN_MS, async (c) => {
      const d = await xuLyChoXuLy(c);
      return Object.keys(d).length ? JSON.stringify(d) : null;
    });
    bat('gui', GUI_MS, async (c) => {
      const { ma_loi, ...dem } = await guiTinZaloCho(c);
      const co = Object.entries(dem).filter(([, n]) => n > 0);
      return co.length ? JSON.stringify({ ...Object.fromEntries(co), ma_loi }) : null;
    });
    bat('doi_soat', DOI_SOAT_MS, async (c) => {
      const r = await doiSoat(c);
      return r.moi ? `moi ${r.moi}` : null;
    });
    bat('sap_mat', SAP_MAT_MS, async (c) => {
      const n = await baoSapMat(c.db, new Date());
      return n ? `bao ${n}` : null;
    });
    bat('chien_dich', CHIEN_DICH_MS, async (c) => {
      const n = await xepTinChienDich(c);
      return n ? `xep ${n}` : null;
    });
    this.log.log(`Bật vòng nền Zalo, ZALO_CHE_DO=${this.ctx.che_do}`);
  }

  onModuleDestroy(): void {
    for (const t of this.timers) clearInterval(t);
  }

  private async chay(ten: string, f: (c: ZaloCtx) => Promise<string | null>): Promise<void> {
    if (this.dang.has(ten)) return;
    this.dang.add(ten);
    try {
      const kq = await f(this.ctx!);
      if (kq) this.log.log(`${ten}: ${kq}`);
    } catch (e) {
      // Chưa kết nối OA là trạng thái bình thường, không báo lỗi.
      const ma = maLoi(e);
      if (ma !== 'chua_ket_noi') {
        this.log.error(`${ten}: lỗi (${ma})`);
        baoLoi(e);
      }
    } finally {
      this.dang.delete(ten);
    }
  }
}
