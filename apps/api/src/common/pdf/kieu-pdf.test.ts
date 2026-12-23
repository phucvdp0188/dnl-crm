import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { logo_hop_le, MAU, mau_hop_le } from './kieu-pdf.js';

describe('màu PDF', () => {
  it('khớp bảng màu sáng của ui-tokens', () => {
    const nguon = readFileSync(
      new URL('../../../../../packages/ui-tokens/src/index.ts', import.meta.url),
      'utf8',
    );
    const sang = nguon.slice(nguon.indexOf('light:'), nguon.indexOf('dark:'));
    for (const ten of ['navy', 'pri', 'ink', 'line', 'bg'] as const) {
      expect(sang, ten).toContain(`${ten}: '${MAU[ten]}'`);
    }
  });

  it('màu thương hiệu sai định dạng thì dùng màu chính', () => {
    expect(mau_hop_le('#0071BC')).toBe('#0071BC');
    expect(mau_hop_le('')).toBe(MAU.pri);
    expect(mau_hop_le('xanh')).toBe(MAU.pri);
  });
});

describe('logo công ty', () => {
  const PNG = `data:image/png;base64,${Buffer.from('89504e470d0a1a0a0000', 'hex').toString('base64')}`;
  const JPG = `data:image/jpeg;base64,${Buffer.from('ffd8ffe000104a46', 'hex').toString('base64')}`;

  it('nhận data URL PNG, JPEG', () => {
    expect(logo_hop_le(` ${PNG}\n`)).toBe(PNG);
    expect(logo_hop_le(JPG)).toBe(JPG);
  });

  it('bỏ link, đường dẫn, loại khác, nội dung không khớp loại, giá trị quá lớn', () => {
    for (const s of [
      '',
      'https://example.test/logo.png',
      'C:/logo.png',
      'data:image/svg+xml;base64,PHN2Zz4=',
      JPG.replace('jpeg', 'png'),
      `${PNG}${'A'.repeat(400_000)}`,
    ]) {
      expect(logo_hop_le(s), s.slice(0, 40)).toBeNull();
    }
  });
});
