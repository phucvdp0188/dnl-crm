/**
 * `ZaloGia`: bản giả cho test, e2e và dev. Ghi tin vào bộ nhớ, đếm số lần gọi, mô phỏng refresh token dùng một
 * lần (dùng lại refresh cũ → lỗi token), lỗi tiếp theo và độ trễ để thử tranh chấp. Không bao giờ ra mạng.
 */
import {
  LoiZalo,
  type ChiTietMauZns,
  type HanMucZns,
  type MauZnsZalo,
  type NutZalo,
  type ThongTinOa,
  type TinZaloChat,
  type TokenZalo,
  type ZaloClient,
} from './zalo-client.js';

export interface TinDaGui {
  uid: string;
  text: string;
  nut?: NutZalo;
}

export class ZaloGia implements ZaloClient {
  readonly che_do = 'gia' as const;
  /** Số lần gọi theo hàm: để test khẳng định "chỉ gọi Zalo một lần". */
  readonly goi: Record<string, number> = {};
  readonly daGui: TinDaGui[] = [];
  readonly daGuiZns: {
    sdt: string;
    templateId: string;
    data: Record<string, string>;
    trackingId: string;
  }[] = [];
  /** Mẫu ZNS của OA giả (cho đồng bộ mẫu). */
  mauZns: (ChiTietMauZns & { templateId: string })[] = [];
  /** Tin khách trong hộp của OA giả, mới nhất trước (cho đối soát). */
  tinGanDay: TinZaloChat[] = [];
  oa: ThongTinOa = { ten: 'OA giả', oaId: '1000000000000000001' };
  /** Chờ (ms) trong `lamMoiToken`: giữ chỗ để hai tiến trình đua nhau. */
  doTreLamMoi = 0;
  /** Lỗi cho lần gọi kế tiếp của hàm đó (dùng một lần). */
  private readonly loiKe = new Map<string, LoiZalo>();
  private dem = 0;
  private refreshHopLe: string | null = null;

  datLoi(
    ham:
      | 'doiMa'
      | 'lamMoiToken'
      | 'guiTuVan'
      | 'guiZns'
      | 'layThongTinOa'
      | 'hanMucZns'
      | 'danhSachChatGanDay'
      | 'danhSachMauZns'
      | 'chiTietMauZns',
    loi: LoiZalo,
  ): void {
    this.loiKe.set(ham, loi);
  }

  private vao(ham: string): void {
    this.goi[ham] = (this.goi[ham] ?? 0) + 1;
    const l = this.loiKe.get(ham);
    if (l) {
      this.loiKe.delete(ham);
      throw l;
    }
  }

  private phat(): TokenZalo {
    this.dem++;
    this.refreshHopLe = `gia-refresh-${this.dem}`;
    return { access: `gia-access-${this.dem}`, refresh: this.refreshHopLe, hetHanSauGiay: 90_000 };
  }

  doiMa(code: string, verifier: string): Promise<TokenZalo> {
    this.vao('doiMa');
    if (!code || !verifier) return Promise.reject(new LoiZalo('tu_choi', 'zalo_oauth'));
    return Promise.resolve(this.phat());
  }

  async lamMoiToken(refresh: string): Promise<TokenZalo> {
    this.vao('lamMoiToken');
    if (this.doTreLamMoi) await new Promise((r) => setTimeout(r, this.doTreLamMoi));
    if (refresh !== this.refreshHopLe) throw new LoiZalo('tu_choi', 'zalo_oauth');
    return this.phat();
  }

  layThongTinOa(): Promise<ThongTinOa> {
    this.vao('layThongTinOa');
    return Promise.resolve(this.oa);
  }

  guiTuVan(
    _access: string,
    uid: string,
    text: string,
    nut?: NutZalo,
  ): Promise<{ msgId: string | null }> {
    this.vao('guiTuVan');
    this.daGui.push({ uid, text, ...(nut ? { nut } : {}) });
    return Promise.resolve({ msgId: `gia-${this.daGui.length}` });
  }

  guiZns(
    _access: string,
    sdt: string,
    templateId: string,
    data: Record<string, string>,
    trackingId: string,
  ): Promise<{ msgId: string | null }> {
    this.vao('guiZns');
    this.daGuiZns.push({ sdt, templateId, data, trackingId });
    return Promise.resolve({ msgId: `gia-zns-${this.daGuiZns.length}` });
  }

  danhSachMauZns(): Promise<MauZnsZalo[]> {
    this.vao('danhSachMauZns');
    return Promise.resolve(
      this.mauZns.map((m) => ({ templateId: m.templateId, ten: m.ten, trangThai: m.trangThai })),
    );
  }

  chiTietMauZns(_access: string, templateId: string): Promise<ChiTietMauZns> {
    this.vao('chiTietMauZns');
    const m = this.mauZns.find((x) => x.templateId === templateId);
    if (!m) return Promise.reject(new LoiZalo('tu_choi', 'zalo_khong_co_mau'));
    return Promise.resolve(m);
  }

  hanMuc: HanMucZns = { tong: 500, con: 480 };

  hanMucZns(): Promise<HanMucZns> {
    this.vao('hanMucZns');
    return Promise.resolve({ ...this.hanMuc });
  }

  danhSachChatGanDay(_access: string, offset: number, count: number): Promise<TinZaloChat[]> {
    this.vao('danhSachChatGanDay');
    return Promise.resolve(this.tinGanDay.slice(offset, offset + Math.min(10, count)));
  }
}
