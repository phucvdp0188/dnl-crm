import { describe, expect, it } from 'vitest';
import { colors, colorsGh } from './index.js';

describe.each([
  ['colors', colors],
  ['colorsGh', colorsGh],
])('%s', (_ten, colors) => {
  it('chế độ sáng và tối có cùng tập tên màu', () => {
    expect(Object.keys(colors.dark)).toEqual(Object.keys(colors.light));
  });

  it('mọi màu là mã hex 6 chữ số', () => {
    for (const mau of [...Object.values(colors.light), ...Object.values(colors.dark)]) {
      expect(mau).toMatch(/^#[0-9A-F]{6}$/);
    }
  });
});
