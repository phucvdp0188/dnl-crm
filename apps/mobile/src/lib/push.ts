/**
 * Đăng ký và hủy token push Expo (S6h). Thuần: phần native và API được truyền vào để test được.
 * Token chỉ nằm trong bộ nhớ, không ghi kho, không ghi nhật ký, không đưa vào thông điệp lỗi.
 * Mọi lỗi đều bị nuốt: push là phần thêm, không được làm hỏng đăng nhập hay đăng xuất.
 */
export interface PhuThuocPush {
  /** Xin quyền thông báo; `false` khi bị từ chối. */
  xinQuyen: () => Promise<boolean>;
  /** Lấy token Expo; `null` khi không có (thiếu projectId, Expo Go, giả lập...). */
  layToken: () => Promise<string | null>;
  guiToken: (token: string) => Promise<void>;
  xoaToken: (token: string) => Promise<void>;
  /** Thời gian chờ tối đa khi hủy lúc đăng xuất (ms). */
  choToiDa?: number;
}

const CHO_MAC_DINH_MS = 3000;

export function taoPush(p: PhuThuocPush) {
  let token: string | null = null;
  let dangKy: Promise<boolean> | null = null;

  return {
    /** Gọi sau đăng nhập và mỗi lần mở app đã có phiên; idempotent theo token. `true` khi đã đăng ký. */
    dangKy(): Promise<boolean> {
      dangKy ??= (async () => {
        try {
          if (!(await p.xinQuyen())) return false;
          const t = await p.layToken();
          if (!t) return false;
          await p.guiToken(t);
          token = t;
          return true;
        } catch {
          return false;
        }
      })().finally(() => {
        dangKy = null;
      });
      return dangKy;
    },
    /** Gọi TRƯỚC khi đăng xuất. Không bao giờ ném, và không chờ quá `choToiDa`. */
    async huy(): Promise<void> {
      // Đăng ký đang bay thì chờ xong để không bỏ sót token vừa nhận.
      const cho = p.choToiDa ?? CHO_MAC_DINH_MS;
      if (dangKy) await Promise.race([dangKy, hen(cho)]);
      const t = token;
      token = null;
      if (!t) return;
      await Promise.race([p.xoaToken(t).catch(() => undefined), hen(cho)]);
    },
  };
}

function hen(ms: number): Promise<void> {
  return new Promise((xong) => setTimeout(xong, ms));
}
