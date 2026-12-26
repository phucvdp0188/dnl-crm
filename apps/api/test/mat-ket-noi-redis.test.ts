import { createServer, type AddressInfo } from 'node:net';
import { setTimeout as cho } from 'node:timers/promises';
import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRedis } from '../src/infra/infra.module.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Redis mất kết nối', () => {
  it('nối lại nhiều lần chỉ ghi một dòng, không lộ URL', async () => {
    const log = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Server ngắt ngay mọi kết nối: client gặp lỗi rồi thử lại.
    let soLanNoi = 0;
    const server = createServer((s) => {
      soLanNoi += 1;
      s.resetAndDestroy();
    });
    await new Promise<void>((xong) => server.listen(0, '127.0.0.1', xong));
    const { port } = server.address() as AddressInfo;
    const redis = createRedis(`redis://:mat-khau-gia@127.0.0.1:${port}`);
    try {
      redis.connect().catch(() => {});
      await vi.waitFor(() => expect(soLanNoi).toBeGreaterThanOrEqual(3), { timeout: 5000 });
      await cho(50);
      expect(log.mock.calls).toEqual([[expect.stringMatching(/^Lỗi kết nối Redis \(\w+\)$/)]]);
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      redis.disconnect();
      server.close();
    }
  });
});
