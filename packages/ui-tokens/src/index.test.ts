import { describe, expect, it } from 'vitest';
import { colors } from './index.js';

describe('colors', () => {
  it('chế độ sáng và tối có cùng tập tên màu', () => {
    expect(Object.keys(colors.dark)).toEqual(Object.keys(colors.light));
  });

  it('mọi màu là mã hex 6 chữ số', () => {
    for (const mau of [...Object.values(colors.light), ...Object.values(colors.dark)]) {
      expect(mau).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
