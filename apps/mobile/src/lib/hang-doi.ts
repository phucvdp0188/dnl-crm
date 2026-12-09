/**
 * Hàng đợi ghi bền cho mobile (S6b). Thuần: không import module native, kho lưu và hàm gửi được tiêm vào.
 *
 * Bất biến (test ở `hang-doi.test.ts`):
 * - Mọi thao tác ghi được lưu xuống kho TRƯỚC khi gửi; mục chỉ rời hàng đợi khi máy chủ trả 2xx,
 *   khi lần gửi đầu bị từ chối ngay trước mắt người dùng (họ thấy lỗi), hoặc khi người dùng chọn bỏ.
 * - `Idempotency-Key` sinh MỘT lần lúc xếp hàng và giữ nguyên qua mọi lần gửi lại, kể cả sau khi tắt app:
 *   gửi lại một lệnh mà máy chủ đã nhận thì nhận đúng response cũ, không tạo bản ghi thứ hai.
 * - Gửi tuần tự theo thứ tự xếp hàng. Mất mạng hoặc 5xx thì dừng và giữ nguyên mục (không bỏ qua mục để gửi mục sau).
 * - 409/428 → `xung_dot`, 4xx khác → `loi`: giữ lại cho người dùng xem, áp lại hoặc bỏ; không tự ghi đè.
 */

export type ThaoTac =
  | { loai: 'doc_thong_bao'; id: string }
  | { loai: 'doc_tat_ca' }
  | { loai: 'doi_trang_thai_viec'; id: string; trang_thai: string }
  | { loai: 'tick_checklist'; id: string; item_id: string; xong: boolean }
  | {
      loai: 'ghi_hoat_dong';
      id: string;
      hinh_thuc: string;
      noi_dung: string;
      ngay_hen_tiep?: string | null;
    }
  | {
      loai: 'doi_giai_doan';
      id: string;
      giai_doan: string;
      ly_do?: string | null;
      ghi_chu?: string | null;
    };

/** Số phiên bản của bản đang xem (If-Match), hoặc 'moi_nhat': gửi lại sau xung đột, lấy bản mới trước khi gửi. */
export type IfMatch = number | 'moi_nhat' | null;

/**
 * `can_xem`: đã từng gửi mà chưa có phản hồi, và quá hạn nhớ key của máy chủ (24 giờ):
 * không tự gửi lại vì có thể đã ghi rồi (gửi lại sẽ trùng); người dùng chọn gửi lại hoặc bỏ.
 */
export type TrangThaiMuc = 'cho' | 'loi' | 'xung_dot' | 'can_xem';

/** Máy chủ nhớ Idempotency-Key 24 giờ (`idempotency.service.ts`); chừa 1 giờ để không sát giờ. */
export const HAN_KEY_MS = 23 * 3600 * 1000;

export interface Muc {
  id: string;
  khoa: string;
  user_id: string;
  thao_tac: ThaoTac;
  if_match: IfMatch;
  trang_thai: TrangThaiMuc;
  thong_diep?: string;
  tao_luc: number;
  /** Lúc bắt đầu gửi lần đầu (đã lưu trước khi gửi); chưa có nghĩa là chắc chắn chưa tới máy chủ. */
  da_gui_luc?: number;
}

export type KetQuaGui =
  | { kq: 'xong'; version?: number }
  /**
   * Mất mạng, hết giờ, 5xx, hoặc hết phiên (401 sau khi làm mới): giữ mục, thử lại sau.
   * `chua_ra_may`: lỗi tức thì, yêu cầu gần như chắc chắn chưa rời khỏi máy (đang offline): không tính là "đã gửi".
   */
  | { kq: 'mang'; chua_ra_may?: boolean }
  | { kq: 'loi'; status: number; thong_diep: string };

export type KetQuaDau =
  | { kq: 'xong' }
  /** Chưa gửi được (mất mạng): đã lưu, sẽ tự gửi lại. */
  | { kq: 'cho' }
  /** Máy chủ từ chối ngay; mục đã được bỏ vì người dùng đang xem lỗi. */
  | { kq: 'loi'; thong_diep: string; xung_dot: boolean }
  /** Không ghi được xuống máy: không nhận thao tác, người dùng phải thử lại. */
  | { kq: 'khong_luu'; thong_diep: string };

export interface KhoHangDoi {
  doc(): Promise<string | null>;
  ghi(noi_dung: string): Promise<void>;
}

export function khoHangDoiBoNho(
  dau: string | null = null,
): KhoHangDoi & { gia_tri: () => string | null } {
  let v = dau;
  return {
    doc: async () => v,
    ghi: async (s) => {
      v = s;
    },
    gia_tri: () => v,
  };
}

export interface TuyChonHangDoi {
  kho: KhoHangDoi;
  gui: (muc: Muc) => Promise<KetQuaGui>;
  /** Người đang đăng nhập; mục của người khác nằm yên, không bao giờ được gửi. */
  nguoiHienTai: () => string | null;
  sinhKhoa: () => string;
  bayGio?: () => number;
}

export interface AnhChup {
  muc: readonly Muc[];
  /** Mục của người đang đăng nhập. */
  cuaToi: readonly Muc[];
  dangGui: boolean;
}

const VERSION_KHO = 1;

/** Đối tượng bị tác động: các mục cùng đối tượng chia sẻ số phiên bản. */
export function doiTuong(t: ThaoTac): string {
  switch (t.loai) {
    case 'doi_trang_thai_viec':
    case 'tick_checklist':
      return `viec:${t.id}`;
    case 'ghi_hoat_dong':
    case 'doi_giai_doan':
      return `co_hoi:${t.id}`;
    case 'doc_thong_bao':
    case 'doc_tat_ca':
      return 'thong_bao';
  }
}

/** Thao tác bị coi là xung đột phiên bản. */
export function laXungDot(status: number): boolean {
  return status === 409 || status === 428;
}

/** Chờ bao lâu (ms) trước lần thử lại thứ `soLan` (0 = lần đầu): 5s, 15s, 45s … tối đa 5 phút. */
export function lichThuLai(soLan: number): number {
  return Math.min(5_000 * 3 ** Math.max(0, soLan), 300_000);
}

function docKho(s: string | null): Muc[] {
  if (!s) return [];
  try {
    const v = JSON.parse(s) as { v?: number; muc?: Muc[] };
    if (v.v !== VERSION_KHO || !Array.isArray(v.muc)) return [];
    return v.muc.filter(
      (m) => typeof m?.id === 'string' && typeof m.khoa === 'string' && m.thao_tac !== undefined,
    );
  } catch {
    return [];
  }
}

export function taoHangDoi(tc: TuyChonHangDoi) {
  const bayGio = tc.bayGio ?? Date.now;
  let muc: Muc[] = [];
  let anh: AnhChup = { muc, cuaToi: [], dangGui: false };
  const nguoiNghe = new Set<() => void>();
  let chay: Promise<void> | null = null;
  let lai = false;
  let ghiKho: Promise<void> = Promise.resolve();
  /** Kết quả lần gửi đầu của mục vừa xếp hàng (để trả cho người dùng đang chờ). */
  const ketQuaDau = new Map<string, KetQuaDau>();
  const dangCho = new Set<string>();
  /**
   * Chưa đọc được kho (ví dụ không lấy được khóa mã hóa) thì TUYỆT ĐỐI không ghi: ghi lúc này sẽ đè file thật
   * bằng danh sách rỗng và mất các mục chưa gửi.
   */
  let napLoi = false;
  let dangNap: Promise<unknown> | null = null;

  function capNhat(dangGui = chay !== null) {
    const toi = tc.nguoiHienTai();
    anh = { muc, cuaToi: toi ? muc.filter((m) => m.user_id === toi) : [], dangGui };
    for (const f of nguoiNghe) f();
  }

  /** Ghi xuống kho theo thứ tự; lỗi ghi được ném cho người gọi. */
  function luu(): Promise<void> {
    const t = ghiKho
      .then(() => dangNap)
      .then(() => {
        if (napLoi) throw new Error('chua_doc_duoc_kho');
        return tc.kho.ghi(JSON.stringify({ v: VERSION_KHO, muc }));
      });
    ghiKho = t.catch(() => undefined);
    return t;
  }

  async function guiMotMuc(m: Muc): Promise<KetQuaGui> {
    try {
      return await tc.gui(m);
    } catch {
      return { kq: 'mang' };
    }
  }

  async function vong() {
    const daThu = new Set<string>();
    for (;;) {
      const toi = tc.nguoiHienTai();
      if (!toi) return;
      // Mục can_xem chặn các mục sau trên cùng đối tượng cho tới khi người dùng xử lý (giữ thứ tự ghi).
      const chan = new Set(
        muc.filter((x) => x.trang_thai === 'can_xem').map((x) => doiTuong(x.thao_tac)),
      );
      const m = muc.find(
        (x) =>
          x.trang_thai === 'cho' &&
          x.user_id === toi &&
          !daThu.has(x.id) &&
          !chan.has(doiTuong(x.thao_tac)),
      );
      if (!m) return;
      daThu.add(m.id);
      if (m.da_gui_luc !== undefined && bayGio() - m.da_gui_luc > HAN_KEY_MS) {
        // Máy chủ có thể đã quên key này: gửi lại có thể tạo bản ghi trùng.
        muc = muc.map((x) =>
          x.id === m.id
            ? {
                ...x,
                trang_thai: 'can_xem',
                thong_diep:
                  'Thay đổi này đã thử gửi hơn 24 giờ trước mà chưa nhận được phản hồi. Có thể máy chủ đã ghi rồi: kiểm tra dữ liệu trước khi gửi lại, vì gửi lại có thể bị trùng.',
              }
            : x,
        );
        capNhat(true);
        await luu().catch(() => undefined);
        continue;
      }
      if (m.da_gui_luc === undefined) {
        // Ghi nhớ lần gửi đầu TRƯỚC khi gửi, để sau khi tắt app còn biết mục này có thể đã tới máy chủ.
        muc = muc.map((x) => (x.id === m.id ? { ...x, da_gui_luc: bayGio() } : x));
        try {
          await luu();
        } catch {
          // Không ghi được: vẫn gửi, mục chưa có da_gui_luc nên coi như chưa gửi (key giữ nguyên nên không trùng trong hạn).
        }
      }
      const kq = await guiMotMuc(muc.find((x) => x.id === m.id) ?? m);
      // Mục có thể đã bị bỏ trong lúc chờ gửi.
      const con = muc.find((x) => x.id === m.id);
      if (kq.kq === 'mang') {
        if (kq.chua_ra_may && con) {
          // Yêu cầu lần này chưa ra khỏi máy nên không tạo mốc mới, nhưng KHÔNG xóa mốc của một lần gửi trước
          // đã thật sự ra khỏi máy (`m` là bản trước khi đặt mốc ở vòng này): trả về đúng giá trị cũ.
          muc = muc.map((x) => (x.id === m.id ? { ...x, da_gui_luc: m.da_gui_luc } : x));
          await luu().catch(() => undefined);
        }
        if (dangCho.has(m.id)) ketQuaDau.set(m.id, { kq: 'cho' });
        return;
      }
      if (kq.kq === 'xong') {
        if (con) {
          muc = muc.filter((x) => x.id !== m.id);
          // Việc vừa đổi phiên bản: các mục chờ sau đó trên cùng đối tượng dùng số mới.
          if (kq.version !== undefined) {
            const dt = doiTuong(m.thao_tac);
            muc = muc.map((x) =>
              x.trang_thai === 'cho' &&
              typeof x.if_match === 'number' &&
              doiTuong(x.thao_tac) === dt
                ? { ...x, if_match: kq.version as number }
                : x,
            );
          }
        }
        if (dangCho.has(m.id)) ketQuaDau.set(m.id, { kq: 'xong' });
      } else if (con) {
        const xung_dot = laXungDot(kq.status);
        if (dangCho.has(m.id)) {
          // Người dùng đang nhìn màn hình: báo lỗi tại chỗ và không giữ lại.
          muc = muc.filter((x) => x.id !== m.id);
          ketQuaDau.set(m.id, { kq: 'loi', thong_diep: kq.thong_diep, xung_dot });
        } else {
          muc = muc.map((x) =>
            x.id === m.id
              ? { ...x, trang_thai: xung_dot ? 'xung_dot' : 'loi', thong_diep: kq.thong_diep }
              : x,
          );
        }
      }
      capNhat(true);
      try {
        await luu();
      } catch {
        // Không ghi được trạng thái mới: lần khởi động sau mục có thể được gửi lại, nhưng key giữ nguyên nên không trùng.
      }
    }
  }

  function xa(): Promise<void> {
    if (chay) {
      lai = true;
      return chay;
    }
    chay = (async () => {
      do {
        lai = false;
        await vong();
      } while (lai);
    })().finally(() => {
      chay = null;
      capNhat();
    });
    capNhat(true);
    return chay;
  }

  return {
    /** Nạp từ kho khi mở app. Mục từng ở trạng thái đang gửi vẫn là `cho`, cùng key. */
    async nap(): Promise<boolean> {
      const viec = (async () => {
        try {
          muc = docKho(await tc.kho.doc());
          napLoi = false;
        } catch {
          // Lỗi đọc kho (khác với kho trống hay nội dung hỏng): giữ nguyên file, không ghi đè, thử nạp lại sau.
          napLoi = true;
        }
        capNhat();
        return !napLoi;
      })();
      dangNap = viec;
      return viec;
    },

    /** false khi chưa đọc được kho (xem `napLoi`); khi đó mọi thao tác ghi bị từ chối. */
    sanSang: () => !napLoi,

    /** Lưu rồi gửi ngay; trả kết quả lần gửi đầu để màn hình báo cho người dùng. */
    async xepHang(thao_tac: ThaoTac, if_match: IfMatch = null): Promise<KetQuaDau> {
      const user_id = tc.nguoiHienTai();
      if (!user_id) return { kq: 'khong_luu', thong_diep: 'Chưa đăng nhập.' };
      const m: Muc = {
        id: tc.sinhKhoa(),
        khoa: tc.sinhKhoa(),
        user_id,
        thao_tac,
        if_match,
        trang_thai: 'cho',
        tao_luc: bayGio(),
      };
      muc = [...muc, m];
      dangCho.add(m.id);
      try {
        await luu();
      } catch {
        dangCho.delete(m.id);
        muc = muc.filter((x) => x.id !== m.id);
        capNhat();
        return {
          kq: 'khong_luu',
          thong_diep: napLoi
            ? 'Chưa đọc được dữ liệu đã lưu trên máy (không lấy được khóa mã hóa). Thử lại sau ít giây; thay đổi này chưa được nhận.'
            : 'Không lưu được thay đổi vào máy. Kiểm tra dung lượng rồi thử lại.',
        };
      }
      capNhat();
      try {
        await xa();
      } finally {
        dangCho.delete(m.id);
      }
      const kq = ketQuaDau.get(m.id) ?? { kq: 'cho' as const };
      ketQuaDau.delete(m.id);
      return kq;
    },

    /** Gửi các mục đang chờ (mở app, về foreground, hết giờ chờ). */
    xa,

    /** Sau xung đột hoặc lỗi: gửi lại, lần này lấy phiên bản mới nhất. Cùng key. */
    async apLai(id: string) {
      const co = muc.find((x) => x.id === id && x.trang_thai !== 'cho');
      if (!co) return;
      muc = muc.map((x) =>
        x.id === id
          ? {
              ...x,
              trang_thai: 'cho',
              thong_diep: undefined,
              da_gui_luc: undefined,
              if_match: typeof x.if_match === 'number' ? 'moi_nhat' : x.if_match,
            }
          : x,
      );
      capNhat();
      await luu().catch(() => undefined);
      await xa();
    },

    /** Người dùng bỏ rõ ràng một mục. */
    async bo(id: string) {
      muc = muc.filter((x) => x.id !== id);
      capNhat();
      await luu().catch(() => undefined);
    },

    /** Đăng xuất có xác nhận: xóa mục của người đang đăng nhập (mục của người khác giữ nguyên). */
    async xoaCuaToi() {
      const toi = tc.nguoiHienTai();
      muc = muc.filter((x) => x.user_id !== toi);
      capNhat();
      await luu().catch(() => undefined);
    },

    /** Hết phiên hay về màn đăng nhập: không để dữ liệu của ai lại trên máy. */
    async xoaTatCa() {
      muc = [];
      capNhat();
      await luu().catch(() => undefined);
    },

    /** Gọi khi người dùng đăng nhập/đăng xuất để `cuaToi` tính lại. */
    lamMoiAnh: () => capNhat(),
    doc: () => anh,
    theoDoi(f: () => void) {
      nguoiNghe.add(f);
      return () => {
        nguoiNghe.delete(f);
      };
    },
  };
}

export type HangDoi = ReturnType<typeof taoHangDoi>;

/** UUID v4 cho Idempotency-Key (8–200 ký tự chữ, số, . _ : -). Hermes có thể không có `crypto.randomUUID`. */
export function sinhKhoaMoi(): string {
  const g = globalThis as { crypto?: { randomUUID?: () => string } };
  if (typeof g.crypto?.randomUUID === 'function') return g.crypto.randomUUID();
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${hex(3)}-${hex(12)}`;
}
