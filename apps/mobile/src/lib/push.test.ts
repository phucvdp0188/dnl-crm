import { afterEach, describe, expect, it, vi } from 'vitest';
import { taoPush, type PhuThuocPush } from './push';

const TOKEN = 'ExponentPushToken[abc_123-XYZ]';

function lap(ghiDe: Partial<PhuThuocPush> = {}) {
  const p = {
    xinQuyen: vi.fn(async () => true),
    layToken: vi.fn(async (): Promise<string | null> => TOKEN),
    guiToken: vi.fn<(t: string) => Promise<void>>(async () => undefined),
    xoaToken: vi.fn<(t: string) => Promise<void>>(async () => undefined),
    ...ghiDe,
  };
  return { p, push: taoPush(p) };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('đăng ký push', () => {
  it('cấp quyền: lấy token rồi gửi lên máy chủ', async () => {
    const { p, push } = lap();
    expect(await push.dangKy()).toBe(true);
    expect(p.guiToken).toHaveBeenCalledWith(TOKEN);
  });
  it('từ chối quyền: không lấy token, không gọi API, không ném', async () => {
    const { p, push } = lap({ xinQuyen: async () => false });
    expect(await push.dangKy()).toBe(false);
    expect(p.layToken).not.toHaveBeenCalled();
    expect(p.guiToken).not.toHaveBeenCalled();
  });
  it('không lấy được token (thiếu projectId, Expo Go): bỏ qua', async () => {
    const { p, push } = lap({ layToken: async () => null });
    expect(await push.dangKy()).toBe(false);
    expect(p.guiToken).not.toHaveBeenCalled();
  });
  it('lấy token ném lỗi: nuốt lỗi', async () => {
    const { push } = lap({
      layToken: async () => {
        throw new Error('Expo Go không hỗ trợ');
      },
    });
    expect(await push.dangKy()).toBe(false);
  });
  it('API lỗi: nuốt lỗi và không coi là đã đăng ký (huy sau đó không gọi DELETE)', async () => {
    const { p, push } = lap({
      guiToken: async () => {
        throw new Error('mạng');
      },
    });
    expect(await push.dangKy()).toBe(false);
    await push.huy();
    expect(p.xoaToken).not.toHaveBeenCalled();
  });
  it('gọi đồng thời chỉ đăng ký một lần', async () => {
    const { p, push } = lap();
    await Promise.all([push.dangKy(), push.dangKy()]);
    expect(p.guiToken).toHaveBeenCalledTimes(1);
  });
  it('không ghi token ra console', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((k) =>
      vi.spyOn(console, k).mockImplementation(() => undefined),
    );
    const { push } = lap({
      guiToken: async () => {
        throw new Error(TOKEN);
      },
    });
    await push.dangKy();
    for (const s of spies) expect(s).not.toHaveBeenCalled();
  });
});

describe('hủy push khi đăng xuất', () => {
  it('có token: gọi xóa đúng token một lần', async () => {
    const { p, push } = lap();
    await push.dangKy();
    await push.huy();
    expect(p.xoaToken).toHaveBeenCalledWith(TOKEN);
    await push.huy();
    expect(p.xoaToken).toHaveBeenCalledTimes(1);
  });
  it('chưa có token: không gọi API', async () => {
    const { p, push } = lap();
    await push.huy();
    expect(p.xoaToken).not.toHaveBeenCalled();
  });
  it('lỗi mạng khi xóa không ném', async () => {
    const { push } = lap({
      xoaToken: async () => {
        throw new Error('mạng');
      },
    });
    await push.dangKy();
    await expect(push.huy()).resolves.toBeUndefined();
  });
  it('máy chủ treo: hết thời gian chờ thì đi tiếp', async () => {
    vi.useFakeTimers();
    const { push } = lap({ xoaToken: () => new Promise(() => undefined), choToiDa: 3000 });
    await push.dangKy();
    let xong = false;
    const h = push.huy().then(() => {
      xong = true;
    });
    await vi.advanceTimersByTimeAsync(2999);
    expect(xong).toBe(false);
    await vi.advanceTimersByTimeAsync(2);
    await h;
    expect(xong).toBe(true);
  });
});
